import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TRAIL_LENGTH, readTrail } from '../../src/hpcheck/hpTrail.js';
import { table } from './support/hpCheckWorld.js';

/** What the browser making an HP change keeps on the character. Written 2026-12-27. */
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 19) });
  return () => vi.useRealTimers();
});

describe('the trail kept on a character', () => {
  it('holds HP and Stamina together, who and when, and only the newest', () => {
    const t = table({ stamina: true });
    const changes = { system: { attributes: { hp: { sp: { value: 7 } } } } };
    delete (t.globals.game.user as { name?: string }).name;
    t.heard.get('preUpdateActor')?.(t.vladimir, changes, undefined);
    expect(readTrail(changes)).toEqual([
      { at: Date.now(), before: 63, after: 70, by: 'someone', undo: false },
    ]);
    for (let i = 0; i < TRAIL_LENGTH + 5; i += 1) t.setHp(20 + i);
    expect(readTrail(t.vladimir)).toHaveLength(TRAIL_LENGTH);
  });

  it('leaves out level ups, whole-sheet imports, enemies and changes to anything else', () => {
    const t = table();
    t.setHp(70, { allowHPOverage: true });
    t.setHp(75, { recursive: false });
    t.setHp(75);
    t.heard.get('preUpdateActor')?.(t.vladimir, { name: 'Vlad' }, {});
    expect(readTrail(t.vladimir)).toEqual([]);
    const goblin = table({ type: 'npc' });
    goblin.setHp(1);
    expect(readTrail(goblin.vladimir)).toEqual([]);
  });

  it('skips an entry somebody has broken', () => {
    expect(readTrail({ flags: { 'tongs-browser': { hpTrail: [null, { at: 1 }] } } })).toEqual([]);
    expect(readTrail({ flags: { 'tongs-browser': { hpTrail: 'x' } } })).toEqual([]);
  });
});
