import { afterEach, describe, expect, it, vi } from 'vitest';

import { MAX_CAUSE_LENGTH, undoneText } from '../../src/bands/bandCause.js';
import { UNDO_NOT_DEPLOYED } from '../../src/bands/startDamageUndo.js';
import { logger } from '../../src/core/Logger.js';
import { HP, UUID, answer, settle, start } from './support/undoWorld.js';
import type { Answer } from './support/undoWorld.js';

/** When an undone hit is not told, and what the GM hears instead. Written 2026-12-27. */
afterEach(() => {
  vi.restoreAllMocks();
});

describe('what is not an undone hit', () => {
  it('ignores other edits of a card, cards that cost no HP, and cards it cannot read', async () => {
    const w = start({ character: true });
    w.mark(w.card([{ path: HP, value: 15 }]), { content: 'edited' });
    w.mark(w.card([{ path: HP, value: 15 }]), null);
    w.mark(w.card([]));
    w.mark({ ...w.card([{ path: HP, value: 15 }]), id: undefined });
    const bare = w.card([]);
    delete (bare.flags.pf2e.appliedDamage as { updates?: unknown }).updates;
    w.mark(bare);
    await settle();
    expect(w.posts('damage-undone')).toEqual([]);
  });

  it('is not told while hits are not posted, nor by a browser that is not the active GM', async () => {
    const off = start({ character: true, playerHits: false });
    off.mark(off.card([{ path: HP, value: 15 }]));
    const other = start({ character: true });
    other.globals.game.users.activeGM = { id: 'someone-else', role: 4 };
    other.mark(other.card([{ path: HP, value: 15 }]));
    await settle();
    expect([...off.posts('damage-undone'), ...other.posts('damage-undone')]).toEqual([]);
  });
});

describe('an undo with little to go on', () => {
  it('posts nothing when the world has no system or no such actor', async () => {
    const w = start({ character: true });
    const card = w.card([{ path: HP, value: 15 }]);
    card.flags.pf2e.appliedDamage.uuid = 'Actor.Gone';
    w.mark(card);
    Object.assign(w.globals.game, { system: undefined });
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(w.posts('damage-undone')).toEqual([]);
  });

  it('still tells a character with no token and no name', async () => {
    const w = start({ character: true });
    w.globals.game.combats.contents.length = 0;
    w.globals.game.actors[0]!.system.details.members.push({ uuid: UUID });
    Object.assign(w.goblin, { isToken: false, token: null, name: undefined });
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(w.posts('damage-undone')[0]?.body).toMatchObject({ name: 'A character' });
  });
});

describe('when it cannot be told', () => {
  it.each([
    ['a missing route', () => Promise.resolve(answer(404)), UNDO_NOT_DEPLOYED],
    ["an older server's web page", () => Promise.resolve(answer(200, null)), UNDO_NOT_DEPLOYED],
    [
      'a page that is not JSON',
      () => Promise.resolve({ status: 200, json: () => Promise.reject(new Error('html')) }),
      UNDO_NOT_DEPLOYED,
    ],
    [
      'a post Telegram refused',
      () => Promise.resolve(answer(200, { posted: false })),
      expect.stringContaining("Goblin's hit"),
    ],
    ['an error', () => Promise.resolve(answer(500)), expect.stringContaining("Goblin's hit")],
    ['no network', () => Promise.reject(new Error('x')), expect.stringContaining("Goblin's hit")],
  ])('warns the GM of %s', async (_what, reply: Answer, warning) => {
    const w = start({ character: true, reply });
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(w.warn).toHaveBeenCalledWith(warning);
  });

  it('leaves being signed out to the sign-in warning', async () => {
    const w = start({ character: true, reply: () => Promise.resolve('signed-out') });
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(w.warn).not.toHaveBeenCalled();
  });

  it('warns the GM when no campaign can be found', async () => {
    const w = start({ character: true });
    w.globals.game.actors.length = 0;
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(w.posts('damage-undone')).toEqual([]);
    expect(w.warn).toHaveBeenCalledWith(expect.stringContaining('which campaign Goblin belongs'));
  });

  it('logs a failure rather than throwing into Foundry', async () => {
    const log = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const w = start({ character: true });
    w.globals.fromUuidSync = () => {
      throw new Error('not loaded');
    };
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(log).toHaveBeenCalledWith('Undone damage failed: not loaded');
  });
});

it('keeps an undone cause within the limit COO accepts', () => {
  expect(undoneText({ undone: true }, 'x'.repeat(MAX_CAUSE_LENGTH))).toHaveLength(MAX_CAUSE_LENGTH);
});
