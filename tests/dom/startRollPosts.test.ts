import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { ROLLS_WORK, startRollPosts } from '../../src/rollposts/startRollPosts.js';
import type { RollMessage } from '../../src/rollposts/playerRoll.js';

/** Players' roll posts against Foundry's own shapes: hooks, flags, parties and ComeOnOverUno's answers. 2026-12-30. */
const party = (uuid: string, code: string, members: string[]) => ({
  type: 'party',
  uuid,
  name: `Party ${code}`,
  getFlag: () => code,
  system: { details: { members: members.map((member) => ({ uuid: member })) } },
});

function message(id: string, over: Record<string, unknown> = {}) {
  const doc = {
    id,
    timestamp: Date.now(),
    visible: true,
    author: {
      id: 'loren',
      name: 'Loren',
      isGM: false,
      character: { uuid: 'Actor.max' } as unknown,
    },
    speaker: { alias: 'Miracle Max', actor: 'max', token: null, scene: null } as unknown,
    rolls: [{ total: 17, formula: '1d20 + 6' }],
    flags: {} as Record<string, Record<string, unknown>>,
    setFlag: vi.fn(async (scope: string, key: string, value: unknown) => {
      doc.flags = { [scope]: { [key]: value } };
      return Promise.resolve();
    }),
    unsetFlag: vi.fn(async () => {
      doc.flags = {};
      return Promise.resolve();
    }),
    ...over,
  };
  return doc;
}
const marked = { flags: { 'tongs-browser': { rollWaiting: true } } };

function world(options: { me?: string; gmOn?: boolean; on?: boolean; log?: unknown[] } = {}) {
  vi.useFakeTimers();
  const me = options.me ?? 'gm';
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const register = vi.fn();
  const answer = { status: 200, body: { posted: true } as unknown };
  const call = vi.fn(async (): Promise<unknown> =>
    Promise.resolve(
      answer.status === 0
        ? 'signed-out'
        : { status: answer.status, json: async () => Promise.resolve(answer.body) }
    )
  );
  const actors = [party('Actor.P0', 'C00', ['Actor.max']), party('Actor.P1', 'C01', ['Actor.lai'])];
  const globals = {
    game: {
      user: { id: me, role: me === 'gm' ? 4 : 1, isGM: me === 'gm' },
      users: { activeGM: options.gmOn === false ? null : { id: 'gm', role: 4 } },
      actors: Object.assign(actors, { party: undefined }),
      messages: { contents: options.log ?? [] },
    },
    fromUuidSync: (uuid: string) => {
      if (uuid === 'Actor.broken') throw new Error('no such compendium');
      if (uuid === 'Scene.s.Token.t') return { actor: { uuid: 'Actor.lai', name: 'Lai' } };
      return uuid === 'Actor.gone' ? undefined : { uuid, name: uuid.slice(6) };
    },
  };
  const summon = vi.fn(async () => Promise.resolve());
  const settings = { register, get: () => options.on ?? true };
  const hooks = {
    on: (name: string, fn: (...args: never[]) => unknown) => handlers.set(name, fn as never),
  };
  const posts = startRollPosts({ hooks, settings, globals, client: { call } as never }, summon);
  const fire = async (name: string, ...args: unknown[]) => {
    handlers.get(name)?.(...args);
    await vi.advanceTimersByTimeAsync(5_000);
  };
  return { posts, fire, call, answer, register, summon, globals };
}

describe('player rolls and Foundry', () => {
  it("posts a player's roll to their party's campaign", async () => {
    const w = world();
    await w.fire('createChatMessage', message('m1'));
    expect(w.call).toHaveBeenCalledWith('POST', '/api/pathwars/campaigns/C00/rolls', {
      rolls: [{ name: 'Miracle Max', total: 17, detail: '1d20 + 6', minutesAgo: 0 }],
    });
    expect(w.register).toHaveBeenCalledWith(
      'tongs-browser',
      'postPlayerRolls',
      expect.objectContaining({ scope: 'world', default: true })
    );
  });

  it.each([
    ["the token's own actor", { actor: 'max', token: 't', scene: 's' }, 'C01'],
    ["the player's character when the speaker is gone", { actor: 'gone' }, 'C00'],
    ["the player's character when the speaker cannot be read", { actor: 'broken' }, 'C00'],
    ["the player's character for a bare roll", undefined, 'C00'],
  ])('finds the campaign by %s', async (_who, speaker, code) => {
    const w = world();
    await w.fire('createChatMessage', message('m1', { speaker }));
    expect(w.call).toHaveBeenCalledWith(
      'POST',
      `/api/pathwars/campaigns/${code}/rolls`,
      expect.anything()
    );
  });

  it('posts nothing for somebody in no campaign, or while the setting is off', async () => {
    const w = world();
    await w.fire(
      'createChatMessage',
      message('m1', { author: { isGM: false }, speaker: undefined })
    );
    const off = world({ on: false });
    await off.fire('createChatMessage', message('m1'));
    expect(w.call).not.toHaveBeenCalled();
    expect(off.call).not.toHaveBeenCalled();
  });

  it('marks a roll in its own browser when no GM is on, and asks for the helper again', async () => {
    const w = world({ me: 'loren', gmOn: false });
    const mine = message('m1');
    await w.fire('createChatMessage', mine);
    expect(mine.flags).toEqual(marked.flags);
    expect(w.call).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(w.summon).toHaveBeenCalledTimes(1);
  });

  it('posts what was waiting when a GM opens the world, and tells the helper meanwhile', async () => {
    const waiting = message('m1', marked);
    const w = world({ log: [message('m0'), waiting] });
    expect(w.posts.work()).toEqual([ROLLS_WORK]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(w.call).toHaveBeenCalledTimes(1);
    expect(waiting.unsetFlag).toHaveBeenCalledWith('tongs-browser', 'rollWaiting');
    expect(w.posts.work()).toEqual([]);
  });

  it("answers a player's late mark, and never its own", async () => {
    const log: unknown[] = [];
    const w = world({ log });
    const late = message('m1', marked);
    log.push(late);
    await w.fire('updateChatMessage', late, {}, {}, 'gm');
    await w.fire('updateChatMessage', message('m2'), {}, {}, 'loren');
    expect(w.call).not.toHaveBeenCalled();
    await w.fire('updateChatMessage', late, {}, {}, 'loren');
    expect(w.call).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['not signed in', 0, {}, true],
    ['the server is down', 502, {}, true],
    ['Telegram is busy', 200, { posted: false, busy: true }, true],
    ['Telegram refused', 200, { posted: false, busy: false }, false],
    ['the campaign has no combat topic', 404, null, false],
    ['sent', 200, { posted: true }, false],
  ])('%s: %i %o', async (_what, status, body, waits) => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const w = world();
    w.answer.status = status;
    w.answer.body = body;
    const made = message('m1');
    await w.fire('createChatMessage', made);
    expect(made.setFlag).toHaveBeenCalledTimes(waits ? 1 : 0);
  });

  it('says so in the log when a mark fails, and when an answer cannot be read it counts as sent', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const w = world({ me: 'loren', gmOn: false });
    const setFlag = vi.fn(async () => Promise.reject(new Error('no permission')));
    await w.fire('createChatMessage', message('m1', { setFlag }));
    expect(warn).toHaveBeenCalledWith('Player rolls failed: no permission');
    const gm = world();
    gm.call.mockResolvedValue({ status: 200, json: async () => Promise.reject(new Error('html')) });
    const made = message('m1') as unknown as RollMessage;
    await gm.fire('createChatMessage', made);
    expect(made.setFlag).not.toHaveBeenCalled();
  });
});
