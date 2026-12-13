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

const fits = (attack: StrikeAttackFacts, damage: StrikeDamageFacts) =>
  attack.outcome === damage.outcome ||
  (damage.spell && attack.outcome === 'criticalSuccess' && damage.outcome === 'success');

type Found =
  | { readonly kind: 'none' }
  | { readonly kind: 'miss'; readonly attack: StrikeAttackFacts }
  | { readonly kind: 'spent' }
  | { readonly kind: 'mismatch'; readonly attack: StrikeAttackFacts }
  | { readonly kind: 'hit'; readonly attack: StrikeAttackFacts };

/**
 * ⭐ EACH DAMAGE ROLL SPENDS ONE HIT (2026-12-13, Lewis: Illiani's Flurry hit was never applied). Until
 * then the damage paired with the LATEST matching attack. Flurry of Blows, Hunted Shot and Double Slice
 * macros roll BOTH attacks first and the damage after, so a hit followed by a miss paired the damage with
 * the miss and declined it as "did not hit". Now every damage card, oldest first, spends the latest hit
 * before it that is still unspent and whose degree fits; this card gets whatever is left.
 *
 * ⛔ Still one damage roll per hit: a hit already spent by an earlier damage card can never pair again.
 */
function spendHits(damage: StrikeDamageFacts, history: StrikeHistory): Found {
  const attacks = history.attacks
    .filter(
      (each) =>
        sameStrike(each, damage) &&
        each.timestamp <= damage.timestamp &&
        damage.timestamp - each.timestamp <= ATTACK_WINDOW_MS
    )
    .sort((a, b) => a.timestamp - b.timestamp);
  const oldest = attacks.at(0);
  const latest = attacks.at(-1);
  if (oldest === undefined || latest === undefined) {
    return { kind: 'none' };
  }
  const hits = attacks.filter((each) => each.outcome !== null && HITS.includes(each.outcome));
  const spent = new Set<string>();
  const pick = (card: StrikeDamageFacts) =>
    hits
      .filter((hit) => !spent.has(hit.id) && hit.timestamp <= card.timestamp)
      .filter((hit) => fits(hit, card))
      .at(-1);
  const earlier = history.damages
    .filter(
      (each) =>
        each.id !== damage.id &&
        sameStrike(each, damage) &&
        each.timestamp >= oldest.timestamp &&
        each.timestamp <= damage.timestamp
    )
    .sort((a, b) => a.timestamp - b.timestamp);
  for (const card of earlier) {
    const used = pick(card) ?? hits.find((hit) => !spent.has(hit.id));
    if (used !== undefined) {
      spent.add(used.id);
    }
  }
  const hit = pick(damage);
  if (hit !== undefined) {
    return { kind: 'hit', attack: hit };
  }
  const left = hits.filter((each) => !spent.has(each.id)).at(-1);
  if (left !== undefined) {
    return { kind: 'mismatch', attack: left };
  }
  return hits.length > 0 ? { kind: 'spent' } : { kind: 'miss', attack: latest };
}

export function validateStrike(damage: StrikeDamageFacts, history: StrikeHistory): StrikeVerdict {
  if (damage.targetToken === null) {
    return deck('the damage roll names no target');
  }
  const found = spendHits(damage, history);
  if (found.kind === 'none') {
    return deck('no attack by that character on that target came just before this damage');
  }
  /* ⚠️ Whether it hit is asked first: after a miss, "it did not hit" is the reason, not "already rolled". */
  if (found.kind === 'miss') {
    return deck(`the attack did not hit (${found.attack.outcome ?? 'no result'})`);
  }
  if (found.kind === 'spent') {
    return deck('damage was already rolled for that attack');
  }
  if (found.kind === 'mismatch') {
    return deck(
      `the attack was a ${String(found.attack.outcome)} but the damage was rolled as ${String(damage.outcome)}`
    );
  }
  const attack = found.attack;
  /*
   * ⭐ A spell attack's crit (2026-12-10): pf2e rolls a spell's damage as "success" whatever the attack did, so
   * its crit is applied DOUBLE, as the GM would with the card's Double. Should pf2e ever roll a spell's crit
   * damage itself, the outcomes agree and it is applied as rolled, never doubled twice.
   */
  const doubled =
    damage.spell && attack.outcome === 'criticalSuccess' && damage.outcome === 'success';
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
