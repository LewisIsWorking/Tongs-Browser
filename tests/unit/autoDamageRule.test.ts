import { describe, expect, it } from 'vitest';

import { damagePressFor } from '../../src/automation/autoDamageRule.js';
import type { AttackMessage, WhoAutoRolls } from '../../src/automation/autoDamageRule.js';

/** Which attack cards roll their own damage. Written 2026-12-25, for Fangerous's rapier in C06. */
const GM = { id: 'gm', isGM: true };
const PLAYER = { id: 'pia', isGM: false };

const attack = (context: object = {}, more: Partial<AttackMessage> = {}): AttackMessage => ({
  id: 'm1',
  timestamp: 1,
  author: { id: 'gm' },
  flags: {
    pf2e: { context: { type: 'attack-roll', outcome: 'success', options: [], ...context } },
  },
  ...more,
});

const pressed = (message: AttackMessage, who: WhoAutoRolls = 'gm', user: object = GM) =>
  damagePressFor(message, 'pf2e', user, who);

describe('a hit', () => {
  it('presses Damage on a hit and Critical on a critical hit', () => {
    expect(pressed(attack())).toEqual({ outcome: 'success', secret: false });
    expect(pressed(attack({ outcome: 'criticalSuccess' }))).toEqual({
      outcome: 'critical-success',
      secret: false,
    });
  });

  it.each(['failure', 'criticalFailure', null, undefined])('leaves a %s alone', (outcome) => {
    expect(pressed(attack({ outcome }))).toBeNull();
  });

  it('leaves everything that is not an attack roll alone', () => {
    expect(pressed(attack({ type: 'damage-roll' }))).toBeNull();
    expect(pressed(attack({ type: 'saving-throw' }))).toBeNull();
    expect(pressed({ id: 'chat', timestamp: 1, author: { id: 'gm' } })).toBeNull();
  });

  it('reads the flags of the system being played', () => {
    expect(damagePressFor(attack(), 'sf2e', GM, 'gm')).toBeNull();
  });

  it('presses once when the card records no roll options', () => {
    expect(pressed(attack({ options: undefined }))).not.toBeNull();
  });
});

describe('whose browser rolls', () => {
  /** ⛔ Every browser hears the card, so only the author's may press, or one hit rolls damage twice. */
  it("leaves another user's card to that user, a second GM included", () => {
    expect(pressed(attack({}, { author: { id: 'other-gm' } }))).toBeNull();
    expect(pressed(attack({}, { author: null }))).toBeNull();
    expect(damagePressFor(attack({}, { author: {} }), 'pf2e', undefined, 'everyone')).toBeNull();
  });

  it('rolls for a player only when the world says everyone', () => {
    const theirs = attack({}, { author: { id: 'pia' } });

    expect(pressed(theirs, 'gm', PLAYER)).toBeNull();
    expect(pressed(theirs, 'everyone', PLAYER)).not.toBeNull();
    expect(pressed(attack(), 'everyone')).not.toBeNull();
    expect(pressed(attack(), 'off')).toBeNull();
  });
});

describe('what waits for a person', () => {
  /** ⛔ With auto-apply on, damage rolled here would land before anyone made the flat check. */
  it.each([
    'self:condition:blinded',
    'self:condition:dazzled',
    'target:condition:concealed',
    'target:condition:hidden',
    'target:condition:invisible',
    'target:condition:undetected',
  ])('a hit with %s, which needs a flat check first', (option) => {
    expect(pressed(attack({ options: ['item:rapier', option] }))).toBeNull();
  });

  it('but not one on an off-guard target, as in the report', () => {
    expect(pressed(attack({ options: ['target:condition:off-guard'] }))).not.toBeNull();
  });

  it('a reroll, whose first hit may have its damage in chat already', () => {
    expect(pressed(attack({ isReroll: true }))).toBeNull();
  });
});

describe('a hidden attack', () => {
  it("keeps a GM's damage hidden too", () => {
    expect(pressed(attack({}, { whisper: ['gm'] }))?.secret).toBe(true);
    expect(pressed(attack({}, { blind: true }))?.secret).toBe(true);
    expect(pressed(attack({}, { whisper: [], blind: false }))?.secret).toBe(false);
  });

  it('is left to a player, whose Ctrl-press would hide the damage from them', () => {
    const theirs = attack({}, { author: { id: 'pia' }, whisper: ['gm', 'pia'] });
    expect(pressed(theirs, 'everyone', PLAYER)).toBeNull();
  });
});
