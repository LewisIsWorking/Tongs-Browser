import { describe, expect, it } from 'vitest';

import type { StrikeAttackFacts, StrikeDamageFacts } from '../../src/automation/strikeFacts.js';
import { validateStrike } from '../../src/automation/validateStrike.js';

/**
 * Damage after two attacks rolled back to back, as multi-strike macros do. Written 2026-12-13.
 */
const TARGET = 'Scene.S.Token.X';

const attack = (overrides: Partial<StrikeAttackFacts> = {}): StrikeAttackFacts => ({
  id: 'attack',
  timestamp: 1_000,
  actorId: 'A',
  itemUuid: 'Actor.A.Item.W',
  targetToken: TARGET,
  outcome: 'success',
  ...overrides,
});

const damage = (overrides: Partial<StrikeDamageFacts> = {}): StrikeDamageFacts => ({
  ...attack({ id: 'damage', timestamp: 1_088 }),
  authorId: 'player',
  strikeIndex: 1,
  spell: false,
  formula: '1d8 + 3 bludgeoning',
  total: 7,
  min: 4,
  max: 11,
  dice: [],
  ...overrides,
});

const history = (attacks: StrikeAttackFacts[], damages: StrikeDamageFacts[] = []) => ({
  attacks,
  damages,
});

/*
 * ⛔ Found live 2026-12-13 (Illiani's Flurry of Blows in C05): multi-strike macros roll BOTH attacks before any
 * damage. A hit followed by a miss paired the damage with the miss and declined a genuine hit.
 */
describe('two attacks rolled before their damage', () => {
  const first = (outcome: string) => attack({ id: 'first', timestamp: 900, outcome });
  const second = (outcome: string) => attack({ id: 'second', timestamp: 950, outcome });

  it('pairs a hit then a miss with the hit', () => {
    expect(validateStrike(damage(), history([first('success'), second('failure')]))).toMatchObject({
      kind: 'valid',
      attackId: 'first',
    });
  });

  it('pairs a miss then a hit with the hit', () => {
    expect(validateStrike(damage(), history([first('failure'), second('success')]))).toMatchObject({
      kind: 'valid',
      attackId: 'second',
    });
  });

  it('gives two hits a damage roll each, and refuses a third', () => {
    const attacks = [first('success'), second('success')];
    const one = damage({ id: 'one', timestamp: 1_000 });
    const two = damage({ id: 'two', timestamp: 1_050 });
    const three = damage({ id: 'three', timestamp: 1_088 });

    expect(validateStrike(one, history(attacks)).kind).toBe('valid');
    expect(validateStrike(two, history(attacks, [one])).kind).toBe('valid');
    expect(validateStrike(three, history(attacks, [one, two]))).toMatchObject({
      kind: 'deck',
      reason: expect.stringContaining('already rolled') as unknown,
    });
  });

  it('pairs crit damage with the crit, whichever came first', () => {
    const crit = damage({ outcome: 'criticalSuccess', min: 8, max: 22, total: 20 });

    expect(
      validateStrike(crit, history([first('criticalSuccess'), second('success')]))
    ).toMatchObject({ kind: 'valid', attackId: 'first' });
  });
});

describe('an earlier damage roll that fits no hit', () => {
  /** ⛔ Assumed spent: the GM may have applied it by hand, so the hit cannot pay out twice. */
  it('still spends a hit, so the next roll is refused', () => {
    const hit = attack({ timestamp: 900 });
    const wrongDegree = damage({ id: 'crit', timestamp: 950, outcome: 'criticalSuccess' });

    expect(validateStrike(damage(), history([hit], [wrongDegree]))).toMatchObject({
      kind: 'deck',
      reason: expect.stringContaining('already rolled') as unknown,
    });
  });
});
