import type { SmiteActor, SmiteCreature } from './smiteTypes.js';

/**
 * Channel Smite as Team+'s Clerics+ changes it: the numbers, with no Foundry in them. Added 2026-12-27.
 *
 * ⛔ CLERICS+ IS A PAID BOOK. This repository is public, so no wording from it belongs here: only how the
 *    smite adds up, in our own words.
 *
 * What it does here:
 * - It spends a divine font slot, hit or miss, and works once every 10 minutes.
 * - 1 action adds half the font spell's damage to the Strike, 2 actions add all of it.
 * - 3 actions leave the Strike as it is, and half the spell's damage fills an area with the target in it. The
 *   target's save is one degree worse if the Strike hit.
 *
 * ⚠️ A CALL THE BOOK DOES NOT MAKE, told to Lewis 2026-12-27: a critical hit doubles the spell's damage, as it does
 *    any other damage a Strike deals.
 *
 * ⛔ NO DICE FROM PF1e's PHYLACTERY OF POSITIVE CHANNELING. The first version added its 2d6 by name. Lewis,
 *    2026-12-28: "I didn't want to add it". It counts for nothing until Lewis picks a PF2e version.
 */
export type FontSpell = 'Heal' | 'Harm';
export type SmiteActions = 1 | 2 | 3;

const COOLDOWN_SECONDS = 600;

export function hasFeat(actor: SmiteActor, slug: string): boolean {
  return [...actor.items].some((item) => item.type === 'feat' && item.slug === slug);
}

/** ⚠️ Not only undead: a dhampir is alive and has void healing, so Heal hurts it and Harm heals it. */
export function hurtBy(target: SmiteCreature | null): FontSpell {
  const voidHealing = target?.system?.attributes?.hp?.negativeHealing === true;
  return target?.modeOfBeing === 'undead' || voidHealing ? 'Heal' : 'Harm';
}

export function spellFormula(actor: SmiteActor, spell: FontSpell, rank: number): string {
  /* Healing Hands and Harming Hands make the spell's d8s into d10s. */
  const die = hasFeat(actor, spell === 'Heal' ? 'healing-hands' : 'harming-hands') ? 'd10' : 'd8';
  return `${String(rank)}${die}`;
}

export function smiteDamage(total: number, actions: SmiteActions): number {
  return actions === 2 ? total : Math.floor(total / 2);
}

/** Seconds since the last smite if that is too soon for another, else null. */
export function tooSoon(last: unknown, now: number): number | null {
  if (typeof last !== 'number') {
    return null;
  }
  const since = now - last;
  /* ⚠️ A clock wound back would otherwise read as "too soon" until it caught up. */
  return since >= 0 && since < COOLDOWN_SECONDS ? since : null;
}
