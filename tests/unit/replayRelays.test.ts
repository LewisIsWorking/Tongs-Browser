import { describe, expect, it, vi } from 'vitest';

import { MAX_AGE_MS, RELAY_FLAG } from '../../src/helper/automationsRelay.js';
import type { RelayEntry } from '../../src/helper/automationsRelay.js';
import { pendingRelays, replayRelays, startReplayRelays } from '../../src/helper/replayRelays.js';
import type { ReplayGlobals } from '../../src/helper/replayRelays.js';
import { startAutomationsRelay } from '../../src/helper/startAutomationsRelay.js';

/** The designated GM's browser replays what players kept with no GM online. 2026-12-01. */
const CHANNEL = 'module.pf2e-automations';
const NOW = 10_000_000;

const entry = (id: string, at = NOW - 1000): RelayEntry => ({
  id,
  channel: CHANNEL,
  data: { type: 'rollSave', payload: { id } },
  at,
});

function user(name: string | null, kept: unknown) {
  const u = {
    id: name ?? 'nameless',
    name,
    value: kept,
    getFlag: (scope: string, key: string) =>
      scope === 'tongs-browser' && key === RELAY_FLAG ? u.value : undefined,
    setFlag: vi.fn(async (_s: string, _k: string, value: unknown) => {
      await Promise.resolve();
      u.value = value;
    }),
    unsetFlag: vi.fn(async () => {
      await Promise.resolve();
      u.value = undefined;
    }),
  };
  return u;
}

function world(
  users: ReturnType<typeof user>[],
  {
    me = 'gm',
    active = 'gm',
    isGM = true,
    listeners = [vi.fn()] as ((d: unknown) => unknown)[],
  } = {}
) {
  const globals = {
    game: {
      user: { id: me, isGM },
      users: { activeGM: active === '' ? null : { id: active }, contents: users },
      socket: { listeners: (event: string) => (event === CHANNEL ? listeners : []) },
    },
  } as ReplayGlobals;
  return { globals, listeners };
}

describe('replaying kept messages', () => {
  it("hands each kept message to the module's own listener, in order, then clears the flag", async () => {
    const ryo = user('Ryo', [entry('a'), entry('b')]);
    const { globals, listeners } = world([ryo, user('Kai', undefined)]);
    await expect(replayRelays(globals, () => NOW)).resolves.toBe(2);
    expect(listeners[0]).toHaveBeenNthCalledWith(1, { type: 'rollSave', payload: { id: 'a' } });
    expect(listeners[0]).toHaveBeenNthCalledWith(2, { type: 'rollSave', payload: { id: 'b' } });
    expect(ryo.unsetFlag).toHaveBeenCalledWith('tongs-browser', RELAY_FLAG);
  });

  it('keeps what a player added while it was replaying', async () => {
    const ryo = user('Ryo', [entry('a')]);
    const late = entry('late');
    const listener = vi.fn(() => {
      ryo.value = [entry('a'), late];
    });
    const { globals } = world([ryo], { listeners: [listener] });
    await replayRelays(globals, () => NOW);
    expect(ryo.setFlag).toHaveBeenCalledWith('tongs-browser', RELAY_FLAG, [late]);
    expect(ryo.unsetFlag).not.toHaveBeenCalled();
  });

  it('drops a message too old to be right, unreplayed', async () => {
    const ryo = user('Ryo', [entry('old', NOW - MAX_AGE_MS)]);
    const { globals, listeners } = world([ryo]);
    await expect(replayRelays(globals, () => NOW)).resolves.toBe(0);
    expect(listeners[0]).not.toHaveBeenCalled();
    expect(ryo.value).toBeUndefined();
  });

  it('carries on past a listener that throws, and past a channel nothing listens on', async () => {
    const ryo = user(null, [entry('a'), entry('b')]);
    const second = vi.fn();
    const { globals } = world([ryo], {
      listeners: [
        () => {
          throw new Error('boom');
        },
        second,
      ],
    });
    await expect(replayRelays(globals, () => NOW)).resolves.toBe(2);
    expect(second).toHaveBeenCalledTimes(2);

    const kai = user('Kai', [entry('c')]);
    const quiet = world([kai], { listeners: [] });
    await expect(replayRelays(quiet.globals, () => NOW)).resolves.toBe(1);
    expect(kai.value).toBeUndefined();
  });

  it('replays nothing outside the designated GM, failing closed', async () => {
    const ryo = user('Ryo', [entry('a')]);
    for (const options of [
      { me: 'player', active: 'gm', isGM: false },
      { me: 'gm2', active: 'gm', isGM: true },
      { me: 'gm', active: '', isGM: true },
      { me: 'gm', active: 'gm', isGM: false },
    ]) {
      const { globals, listeners } = world([ryo], options);
      await expect(replayRelays(globals, () => NOW)).resolves.toBeNull();
      expect(listeners[0]).not.toHaveBeenCalled();
    }
    await expect(replayRelays({}, () => NOW)).resolves.toBeNull();
  });

  it('drops an old message from a nameless user, and copes with a socket that cannot list listeners', async () => {
    const nameless = user(null, [entry('old', NOW - MAX_AGE_MS), entry('new')]);
    const globals = {
      game: {
        user: { id: 'gm', isGM: true },
        users: { activeGM: { id: 'gm' }, contents: [nameless] },
        socket: {},
      },
    } as ReplayGlobals;
    await expect(replayRelays(globals, () => NOW)).resolves.toBe(1);
    expect(nameless.value).toBeUndefined();
  });

  it('copes with a world that has no users or socket', async () => {
    const globals = {
      game: { user: { id: 'gm', isGM: true }, users: { activeGM: { id: 'gm' } } },
    } as ReplayGlobals;
    await expect(replayRelays(globals)).resolves.toBe(0);
    expect(pendingRelays(globals)).toEqual([]);
  });
});

describe('what the helper reads', () => {
  it("names each player's kept count, to a GM only", () => {
    const { globals } = world([
      user('Ryo', [entry('a'), entry('b')]),
      user(null, [entry('c')]),
      user('Kai', undefined),
    ]);
    expect(pendingRelays(globals)).toEqual([
      "Ryo's 2 PF2e Automations requests",
      "A player's 1 PF2e Automations request",
    ]);
    const player = world([user('Ryo', [entry('a')])], { isGM: false });
    expect(pendingRelays(player.globals)).toEqual([]);
  });
});

describe('starting', () => {
  it('replays at start and when a user stores more, not on other user updates', async () => {
    const ryo = user('Ryo', [entry('a')]);
    const { globals, listeners } = world([ryo]);
    const handlers: Record<string, (...args: unknown[]) => unknown> = {};
    const hooks = {
      on: (name: string, fn: (...args: never[]) => unknown) => (handlers[name] = fn as never),
    };
    startReplayRelays(hooks, globals, () => NOW);
    await replayRelays(globals, () => NOW);
    expect(listeners[0]).toHaveBeenCalledTimes(1);

    handlers['updateUser']?.({}, { flags: { 'tongs-browser': { other: 1 } } });
    handlers['updateUser']?.({}, null);
    await replayRelays(globals, () => NOW);
    expect(listeners[0]).toHaveBeenCalledTimes(1);

    ryo.value = [entry('z')];
    handlers['updateUser']?.({}, { flags: { 'tongs-browser': { [RELAY_FLAG]: [entry('z')] } } });
    await replayRelays(globals, () => NOW);
    expect(listeners[0]).toHaveBeenCalledTimes(2);
  });

  it('logs a failed clear and keeps going: the next replay still runs', async () => {
    const ryo = user('Ryo', [entry('a')]);
    ryo.unsetFlag.mockRejectedValueOnce(new Error('offline'));
    const { globals, listeners } = world([ryo]);
    startReplayRelays({ on: () => 0 }, globals, () => NOW);
    await expect(replayRelays(globals, () => NOW)).resolves.toBe(1);
    expect(listeners[0]).toHaveBeenCalledTimes(2);
    expect(ryo.value).toBeUndefined();
  });

  it('wires the store to the socket and the user, keeping only while no GM is online', async () => {
    const me = user('Ryo', undefined);
    const sent: unknown[] = [];
    const game = {
      user: me,
      users: { activeGM: null as unknown, contents: [me] },
      socket: { emit: (...args: unknown[]) => sent.push(args) },
    };
    const store = startAutomationsRelay({ on: () => 0 }, { game });
    game.socket.emit(CHANNEL, { type: 'x' });
    await store.settled();
    expect(sent).toHaveLength(1);
    expect(me.setFlag).toHaveBeenCalledTimes(1);

    game.users.activeGM = { id: 'gm' };
    game.socket.emit(CHANNEL, { type: 'y' });
    await store.settled();
    expect(me.setFlag).toHaveBeenCalledTimes(1);

    const bare = startAutomationsRelay({ on: () => 0 }, {});
    bare.offer(CHANNEL, {});
    await expect(bare.settled()).resolves.toBeUndefined();
  });
});
