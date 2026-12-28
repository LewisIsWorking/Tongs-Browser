import { describe, expect, it } from 'vitest';

import type { DamageCard } from '../../src/bands/damageUndo.js';
import { repeatedByHand, undoneAgain, undoneTwice } from '../../src/hpcheck/doubleHp.js';
import type { TrailEntry } from '../../src/hpcheck/hpTrail.js';

/** HP given back twice. Written 2026-12-27 from what happened to Vladimir and Melody in C01. */
const HOUR = 3_600_000;
const change = (hour: number, before: number, after: number, by = 'Tongs Helper'): TrailEntry => ({
  at: hour * HOUR,
  before,
  after,
  by,
  undo: false,
});
const undo = (hour: number, before: number, after: number): TrailEntry => ({
  ...change(hour, before, after, 'lewis'),
  undo: true,
});
/* A card lands just after the change it describes. */
const card = (hour: number, amount: number, healing = false): DamageCard => ({
  hitId: `card${String(hour)}`,
  actorUuid: 'Actor.V',
  healing,
  undone: false,
  hitAt: new Date(hour * HOUR + 200).toISOString(),
  amount,
  soaked: 0,
});

describe('damage undone after it was already given back by hand', () => {
  it('says Vladimir should be on 63, not 78', () => {
    const cleave = card(1, 66);
    const fall = card(2, 15);
    const byHand = [change(3, 48, 53, 'Marco'), change(4, 53, 63, 'Marco')];
    const trail = [change(1, 129, 63), change(2, 63, 48), ...byHand, undo(5, 63, 78)];

    expect(undoneTwice(trail, fall, [cleave, fall], 129)).toEqual({
      kind: 'twice',
      amount: 15,
      healing: false,
      now: 78,
      expected: 63,
      edits: byHand,
    });
  });

  it('says Melody should be on 118, not 133, when another hit landed in between', () => {
    const cards = [card(1, 66), card(2, 15), card(4, 33)];
    const trail = [
      change(1, 151, 85),
      change(2, 85, 70),
      change(3, 70, 151, 'Theaitetos'),
      change(4, 151, 118),
      undo(5, 118, 133),
    ];
    expect(undoneTwice(trail, cards[1]!, cards, 151)).toMatchObject({ now: 133, expected: 118 });
  });

  it('counts only what was given back, and never past the maximum', () => {
    const fall = card(2, 15);
    const trail = [change(2, 63, 48), change(3, 48, 53, 'Marco'), undo(5, 53, 68)];
    expect(undoneTwice(trail, fall, [fall], 129)?.expected).toBe(63);
    /* At the maximum the undo could not raise it twice, so nothing is wrong. */
    const full = [change(2, 60, 45), change(3, 45, 55, 'Marco'), undo(5, 55, 60)];
    expect(undoneTwice(full, fall, [fall], 60)).toBeNull();
  });

  it('reads undone healing the other way round', () => {
    const heal = card(1, 20, true);
    const trail = [change(1, 40, 60), change(2, 60, 40, 'Marco'), undo(3, 40, 20)];
    expect(undoneTwice(trail, heal, [heal], 100)).toMatchObject({ healing: true, expected: 40 });
  });
});

describe('an undo with nothing wrong', () => {
  it('is not flagged after healing or more damage that has its own card', () => {
    const cards = [card(1, 15), card(2, 20, true), card(3, 5)];
    const trail = [change(1, 60, 45), change(2, 45, 65), change(3, 65, 60), undo(4, 60, 75)];
    expect(undoneTwice(trail, cards[0]!, cards, 100)).toBeNull();
  });

  it('is not flagged for a hand edit older than the hit, one put right since, or no trail', () => {
    const hit = card(2, 15);
    const old = [change(1, 40, 60, 'Marco'), change(2, 60, 45), undo(3, 45, 60)];
    expect(undoneTwice(old, hit, [hit], 100)).toBeNull();
    const fixed = [
      change(2, 60, 45),
      change(3, 45, 60, 'Marco'),
      change(4, 60, 45, 'lewis'),
      undo(5, 45, 60),
    ];
    expect(undoneTwice(fixed, hit, [hit], 100)).toBeNull();
    expect(undoneTwice([], hit, [hit], 100)).toBeNull();
  });
});

describe('the other ways round', () => {
  it('flags the same amount added by hand right after an undo, and nothing else', () => {
    const edit = change(2, 63, 78, 'Marco');
    expect(repeatedByHand([undo(1, 48, 63), edit])).toEqual({
      kind: 'after',
      amount: 15,
      healing: false,
      now: 78,
      expected: 63,
      edits: [edit],
    });
    expect(repeatedByHand([undo(1, 48, 63), change(2, 63, 70)])).toBeNull();
    expect(repeatedByHand([change(1, 48, 63), edit])).toBeNull();
    expect(repeatedByHand([undo(1, 48, 63), undo(2, 63, 78)])).toBeNull();
    expect(repeatedByHand([undo(1, 48, 63)])).toBeNull();
  });

  it('says what a second undo of the same hit should be put back to', () => {
    expect(undoneAgain(undo(1, 63, 78))).toMatchObject({ kind: 'again', now: 78, expected: 63 });
  });
});

describe('a hit Temporary HP soaked whole', () => {
  it('is not checked against the undo of another hit', () => {
    const trail = [change(1, 60, 50), change(2, 50, 60), undo(3, 60, 70)];
    expect(undoneTwice(trail, card(1, 10), [card(1, 10)], 100)).not.toBeNull();
    expect(undoneTwice(trail, { ...card(1, 0), soaked: 5 }, [card(1, 10)], 100)).toBeNull();
  });
});
