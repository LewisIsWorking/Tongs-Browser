import type { TreatDc, TreatWoundsJob } from './rollJob.js';
import type { RollActor } from './rollTypes.js';

/**
 * Treat Wounds in numbers: 2d8 (4d8 on a critical), and more against a harder DC. Added 2026-12-28.
 *
 * Read from PF2e 8.7.2's `treat-wounds.ts` and the feats' own text. Medic Dedication adds 5, 10 and 15 at DC 20, 30
 * and 40. Magic Hands makes the dice d10s and adds the healer's level.
 */
export const RANK_FOR_DC: Readonly<Record<TreatDc, number>> = { 15: 1, 20: 2, 30: 3, 40: 4 };
const EXTRA: Readonly<Record<TreatDc, number>> = { 15: 0, 20: 10, 30: 30, 40: 50 };

export const hasFeat = (actor: RollActor, slug: string): boolean =>
  [...actor.items].some((item) => item.type === 'feat' && item.slug === slug);

/** ⚠️ PF2e names its effect "Effect: Treat Wounds Immunity"; a world may hold one made by hand. */
export const isImmune = (actor: RollActor): boolean =>
  [...actor.items].some(
    (item) => item.type === 'effect' && item.slug?.endsWith('treat-wounds-immunity') === true
  );

/** The healing, or the damage of a critical failure, or null for a failure. */
export function treatFormula(
  healer: RollActor,
  job: TreatWoundsJob,
  outcome: string
): string | null {
  if (outcome === 'criticalFailure') {
    return '{1d8}';
  }
  if (outcome !== 'success' && outcome !== 'criticalSuccess') {
    return null;
  }
  const medic = hasFeat(healer, 'medic-dedication') ? (RANK_FOR_DC[job.dc] - 1) * 5 : 0;
  const hands = job.magicHands ? healer.system.details.level.value : 0;
  const bonus = EXTRA[job.dc] + medic + hands;
  const dice = `${outcome === 'success' ? '2' : '4'}d${job.magicHands ? '10' : '8'}`;
  return `{(${dice}${bonus > 0 ? ` + ${String(bonus)}` : ''})[healing]}`;
}
