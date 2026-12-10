import { describe, expect, it } from 'vitest';

import { DECLINED_FLAG, PENDING_FLAG } from '../../src/automation/AutoApply.js';
import { readStrikeAttack, readStrikeDamage } from '../../src/automation/strikeFacts.js';
import type { StrikeMessage } from '../../src/automation/strikeFacts.js';
import { validateStrike } from '../../src/automation/validateStrike.js';
import { TARGET, harness } from './support/autoApplyWorld.js';

/**
 * Spell attacks applied like strikes. Written 2026-12-10, after Lewis found Báyakan's Phase Bolt (a critical
 * hit on Battle Leader Rekarek, C04) never applied: Tongs only knew weapon strikes and basic-save spells.
 *
 * ⚠️ The cards follow pf2e's source, not a measured card: the spell attack is the same `attack-roll` check
 * with the spell as origin, and its damage card has no `strike` flag and an outcome that is always "success".
 */
const SPELL = { uuid: 'Actor.A.Item.PhaseBolt', type: 'spell', castRank: 1 };

const spellAttack = (outcome: string, id = 'a1', timestamp = 1_000): StrikeMessage => ({
  id,
  timestamp,
  speaker: { actor: 'A' },
  author: { id: 'player' },
  flags: {
    pf2e: { context: { type: 'attack-roll', outcome, target: { token: TARGET } }, origin: SPELL },
  },
});

const spellDamage = (outcome = 'success', origin: object = SPELL): StrikeMessage => ({
  id: 'd1',
  timestamp: 1_088,
  isDamageRoll: true,
  speaker: { actor: 'A' },
  author: { id: 'player' },
  flags: {
    pf2e: {
      context: { type: 'damage-roll', sourceType: 'attack', outcome, target: { token: TARGET } },
      origin,
    },
  },
  rolls: [{ formula: '3d4 piercing', total: 6, minimumValue: 3, maximumValue: 12 }],
});

const verdict = (attackOutcome: string, damageOutcome = 'success') => {
  const damage = readStrikeDamage(spellDamage(damageOutcome), 'pf2e');
  const attack = readStrikeAttack(spellAttack(attackOutcome), 'pf2e');
  if (damage === null || attack === null) {
    throw new Error('the spell cards did not read');
  }
  return validateStrike(damage, { attacks: [attack], damages: [] });
};

describe("a spell attack's cards", () => {
  it('read as an attack and a spell damage, with no strike index', () => {
    expect(readStrikeAttack(spellAttack('success'), 'pf2e')).toMatchObject({
      itemUuid: SPELL.uuid,
      outcome: 'success',
    });
    expect(readStrikeDamage(spellDamage(), 'pf2e')).toMatchObject({
      itemUuid: SPELL.uuid,
      strikeIndex: null,
      spell: true,
      total: 6,
    });
  });

  it('still refuse an attack-sourced damage card that is neither a strike nor a spell', () => {
    expect(
      readStrikeDamage(spellDamage('success', { uuid: 'Actor.A.Item.F', type: 'feat' }), 'pf2e')
    ).toBeNull();
  });
});

describe('a spell attack is applied', () => {
  it('in full after a hit', () => {
    expect(verdict('success')).toMatchObject({ kind: 'valid', option: 'full' });
  });

  /* ⛔ The C04 case: the attack crit, and pf2e rolled the damage as an ordinary hit. */
  it('doubled after a critical hit, because pf2e cannot roll a spell crit', () => {
    expect(verdict('criticalSuccess')).toMatchObject({ kind: 'valid', option: 'double' });
  });

  it('as rolled, never doubled twice, should pf2e roll the critical damage itself', () => {
    expect(verdict('criticalSuccess', 'criticalSuccess')).toMatchObject({
      kind: 'valid',
      option: 'full',
    });
  });

  it('never after a miss', () => {
    expect(verdict('failure')).toEqual({
      kind: 'deck',
      reason: 'the attack did not hit (failure)',
    });
  });
});

describe('the automation', () => {
  it('applies a critical spell hit at double', async () => {
    const { auto, ports } = harness({}, [spellAttack('criticalSuccess'), spellDamage()]);

    await auto.onMessageCreated(spellDamage());

    expect(ports.apply).toHaveBeenCalledWith('d1', TARGET, 'double');
  });

  it('queues a spell attack while no full GM is connected', async () => {
    const { auto, flags } = harness({ role: () => 'queue' });

    await auto.onMessageCreated(spellDamage());

    expect(flags.get(`d1.${PENDING_FLAG}`)).toBe(true);
    expect(flags.has(`d1.${DECLINED_FLAG}`)).toBe(false);
  });
});
