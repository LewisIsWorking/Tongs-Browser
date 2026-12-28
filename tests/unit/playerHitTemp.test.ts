import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TEMP_NOT_DEPLOYED } from '../../src/bands/startPlayerHits.js';
import { HP, start } from './support/undoWorld.js';

/**
 * Temporary HP through the real hooks. Written 2026-12-28.
 *
 * ⛔ REGRESSION, C01, 28 DEC 2026: the Cleaver's fire took Allisee's last 2 Temporary HP. PF2e changed only
 * `hp.temp`, the reporter looked at HP and Stamina alone, and the combat topic heard nothing.
 */
const TEMP = 'system.attributes.hp.temp';

const fight = (temp: number, options: Parameters<typeof start>[0] = { character: true }) => {
  const w = start(options);
  const hp = w.goblin.system.attributes.hp as { value: number; temp?: number };
  hp.temp = temp;
  /* Any HP update makes the reporter read the character, so the Temporary HP is what the next change is measured from. */
  w.fire('updateActor', w.goblin, { system: { attributes: { hp: { value: 13 } } } }, {});
  const change = (now: { value?: number; temp?: number }, how: object = {}) => {
    Object.assign(hp, now);
    w.fire('updateActor', w.goblin, { system: { attributes: { hp: now } } }, how);
  };
  /* Past the wait for PF2e's damage card. */
  const later = async () => vi.advanceTimersByTimeAsync(4000);
  const hits = () => w.posts('player-hit').map(({ body }) => body);
  return { ...w, change, later, hits };
};

/** The fight above opens on a gain or nothing; only what follows it is under test. */
const opened = async (temp: number, options?: Parameters<typeof start>[0]) => {
  const w = fight(temp, options);
  await w.later();
  const before = w.hits().length;
  return { ...w, hits: () => w.hits().slice(before) };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a hit on Temporary HP', () => {
  it('is posted when it takes no HP at all', async () => {
    const w = await opened(2);
    w.change({ temp: 0 });
    w.fire('createChatMessage', w.card([{ path: TEMP, value: 2 }]));
    await w.later();

    expect(w.hits()).toEqual([
      {
        name: 'Goblin',
        damage: 2,
        hp: 13,
        maxHp: 28,
        tempBefore: 2,
        temp: 0,
        attacker: 'Lai',
        weapon: 'Longsword',
        hitId: 'card1',
      },
    ]);
  });

  it('counts what was soaked with the HP lost in the same hit', async () => {
    const w = await opened(5);
    w.change({ temp: 0, value: 10 });
    await w.later();
    expect(w.hits()).toEqual([
      { name: 'Goblin', damage: 8, hp: 10, maxHp: 28, tempBefore: 5, temp: 0 },
    ]);
  });
});

describe('Temporary HP changing with no hit', () => {
  it('posts a gain with a damage of 0, and no source or history', async () => {
    const w = await opened(0);
    w.change({ temp: 10 });
    await w.later();
    expect(w.hits()).toEqual([
      { name: 'Goblin', damage: 0, hp: 13, maxHp: 28, tempBefore: 0, temp: 10 },
    ]);
  });

  it('posts a loss with no damage card as no hit: its effect ended', async () => {
    const w = await opened(10);
    w.change({ temp: 0 });
    await w.later();
    expect(w.hits()).toEqual([
      { name: 'Goblin', damage: 0, hp: 13, maxHp: 28, tempBefore: 10, temp: 0 },
    ]);
  });

  it('never calls healing a hit because Temporary HP went with it', async () => {
    const w = await opened(4);
    w.change({ temp: 0, value: 20 });
    await w.later();
    expect(w.hits()).toEqual([expect.objectContaining({ damage: 0, hp: 20, temp: 0 })]);
  });

  it('tells the GM once that an older server cannot post it, and still posts hits', async () => {
    const w = start({ character: true, hits: 400 });
    const warn = w.globals.ui.notifications.warn;
    const hp = w.goblin.system.attributes.hp as { value: number; temp?: number };
    w.setHp(13, {});
    for (const temp of [5, 8]) {
      hp.temp = temp;
      w.fire('updateActor', w.goblin, { system: { attributes: { hp: { temp } } } }, {});
      await vi.advanceTimersByTimeAsync(4000);
    }
    expect(warn.mock.calls.filter(([text]) => text === TEMP_NOT_DEPLOYED)).toHaveLength(1);

    w.setHp(9, {});
    await vi.advanceTimersByTimeAsync(4000);
    expect(warn).toHaveBeenLastCalledWith('Tongs Browser could not post the hit on Goblin.');
  });

  it('leaves a missing sign-in to the band reporter, and warns of nothing itself', async () => {
    const w = await opened(6, { character: true, hits: 'signed-out' });
    expect(w.posts('player-hit')).toHaveLength(1);
    expect(w.globals.ui.notifications.warn).not.toHaveBeenCalled();
  });
});

describe('a hit on Temporary HP undone', () => {
  it('is told with what was soaked and the Temporary HP now, and is no gain', async () => {
    const w = await opened(0);
    w.change({ temp: 3, value: 17 }, { damageUndo: true });
    w.mark(
      w.card([
        { path: HP, value: 4 },
        { path: TEMP, value: 3 },
      ])
    );
    await w.later();
    expect(w.posts('damage-undone')[0]?.body).toMatchObject({ amount: 7, hp: 17, temp: 3 });
    expect(w.hits()).toEqual([]);
  });

  it("is never told of an enemy's, whose band never moved", async () => {
    const w = await opened(0, {});
    w.change({ temp: 3 }, { damageUndo: true });
    w.mark(w.card([{ path: TEMP, value: 3 }]));
    await w.later();
    expect(w.posts('damage-undone')).toEqual([]);
    expect(w.posts('player-hit')).toEqual([]);
  });
});
