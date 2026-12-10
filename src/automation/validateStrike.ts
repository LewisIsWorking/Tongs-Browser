import type { StrikeAttackFacts, StrikeDamageFacts } from './strikeFacts.js';

/**
 * Whether a player's strike damage is safe to apply without the GM looking. Added 2026-09-14.
 *
 * ⛔ DECIDED WITH LEWIS: apply automatically only when the same character's attack against the same
 * target, just before, succeeded or crit, AND the total is possible for the dice PF2e rolled.
 * Anything else waits in the roll deck for a tap. Why it is needed, measured on pf2e 8.5.0: Foundry
 * accepts a damage card with any total a player writes, a strike's Damage button works with no attack
 * at all, and a MISSED attack's card still rolls damage recorded as "success".
 *
 * Pure: every fact is handed in, so each rule is provable without a Foundry.
 */
export type StrikeVerdict =
  | {
      readonly kind: 'valid';
      readonly attackId: string;
      readonly targetToken: string;
      /** How PF2e applies it: double for a spell attack's critical hit, whose damage card cannot say so. */
      readonly option: 'full' | 'double';
    }
  | { readonly kind: 'deck'; readonly reason: string };

export interface StrikeHistory {
  /** Attack cards posted before the damage, in any order. */
  readonly attacks: readonly StrikeAttackFacts[];
  /** Other strike damage cards posted before this one. */
  readonly damages: readonly StrikeDamageFacts[];
}

/** How long after its attack a damage roll still counts as that attack's. Play-by-post is slow. */
export const ATTACK_WINDOW_MS = 30 * 60 * 1000;

const HITS: readonly string[] = ['success', 'criticalSuccess'];

const sameStrike = (a: StrikeAttackFacts, b: StrikeAttackFacts) =>
  a.actorId === b.actorId && a.itemUuid === b.itemUuid && a.targetToken === b.targetToken;

const deck = (reason: string): StrikeVerdict => ({ kind: 'deck', reason });

/**
 * ⛔ WHY NOT A RECOMPUTED FORMULA (changed 2026-09-17, decided with Lewis). Until now the GM's browser rolled
 * the strike again and required the same formula. Measured live: it cannot agree. Damage that depends on the
 * TARGET - an operative's Aim die, Sneak Attack's precision die - is worked out from the fight as it stands when
 * the GM's browser checks, not when the player attacked: the aim mark is spent, an effect has ended, positions
 * have moved. Diabla's aimed crit was declined for a formula with an extra 1d6 and no Aim die, and every aimed
 * or sneaking hit went the same way.
 *
 * ⭐ So the card is read, not re-derived. PF2e writes a slug for every die a rule element added, so a die PF2e
 * built can be told from one somebody typed. Together with the paired hit, the once-only rule and the total
 * sitting inside the roll's own minimum and maximum, that is what an automatic apply rests on.
 *
 * ⚠️ STATED PLAINLY: this stops a mistaken or hand-edited card, not a player who forges flags from the console.
 * Nothing in a browser can stop that, and the old formula check could not either.
 */
const NAMED = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * ⚠️ The attack is the LATEST matching one before the damage, and it must not already have had damage
 * rolled for it. Otherwise one hit could be followed by two damage rolls, both applied.
 */
function findAttack(damage: StrikeDamageFacts, history: StrikeHistory) {
  const attack = history.attacks
    .filter((each) => sameStrike(each, damage) && each.timestamp <= damage.timestamp)
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  if (attack === undefined || damage.timestamp - attack.timestamp > ATTACK_WINDOW_MS) {
    return null;
  }
  const alreadyDamaged = history.damages.some(
    (each) =>
      each.id !== damage.id &&
      sameStrike(each, damage) &&
      each.timestamp >= attack.timestamp &&
      each.timestamp <= damage.timestamp
  );
  return { attack, alreadyDamaged };
}

export function validateStrike(damage: StrikeDamageFacts, history: StrikeHistory): StrikeVerdict {
  if (damage.targetToken === null) {
    return deck('the damage roll names no target');
  }
  const found = findAttack(damage, history);
  if (found === null) {
    return deck('no attack by that character on that target came just before this damage');
  }
  const attack = found.attack;
  /* ⚠️ Whether it hit is asked first: after a miss, "it did not hit" is the reason, not "already rolled". */
  if (attack.outcome === null || !HITS.includes(attack.outcome)) {
    return deck(`the attack did not hit (${attack.outcome ?? 'no result'})`);
  }
  if (found.alreadyDamaged) {
    return deck('damage was already rolled for that attack');
  }
  /*
   * ⭐ A spell attack's crit (2026-12-10): pf2e rolls a spell's damage as "success" whatever the attack did, so
   * its crit is applied DOUBLE, as the GM would with the card's Double. Should pf2e ever roll a spell's crit
   * damage itself, the outcomes agree and it is applied as rolled, never doubled twice.
   */
  const doubled =
    damage.spell && attack.outcome === 'criticalSuccess' && damage.outcome === 'success';
  if (!doubled && damage.outcome !== attack.outcome) {
    return deck(
      `the attack was a ${attack.outcome} but the damage was rolled as ${String(damage.outcome)}`
    );
  }
  const unnamed = damage.dice.find(
    (die) => die.enabled && die.diceNumber > 0 && !NAMED.test(die.slug)
  );
  if (unnamed !== undefined) {
    return deck(`the die "${unnamed.label}" is not one PF2e added to this strike`);
  }
  if (damage.total < damage.min || damage.total > damage.max) {
    return deck(`a total of ${String(damage.total)} is not possible for ${damage.formula}`);
  }
  return {
    kind: 'valid',
    attackId: attack.id,
    targetToken: damage.targetToken,
    option: doubled ? 'double' : 'full',
  };
}
