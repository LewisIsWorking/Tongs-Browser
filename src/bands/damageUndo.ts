import { flagsOf } from './causeWatch.js';
import type { DamageTakenMessage } from './causeWatch.js';
import type { PublicCause } from './bandCause.js';
import type { BandSubject } from './bandSubject.js';
import type { HistoryEntry } from './healthHistory.js';
import type { Pools } from './hpChange.js';

/**
 * Damage (or healing) taken back with the undo button on PF2e's damage-taken card. Added 2026-12-27.
 *
 * ⭐ LEWIS, 2026-12-27: "TONGs should post reverted damage to the Combat Topic, with a reverted message history
 * explanation and all." Until then the topic kept saying Melody took 66 after the GM had struck it through.
 *
 * Read from pf2e's source, 2026-12-27: the button calls `actor.undoDamage`, which updates the actor with the
 * option `damageUndo: true`, and only then sets `appliedDamage.isReverted` on the ORIGINAL card. So by the
 * time that card changes the actor already shows the restored HP, and the card still says who, what, how much
 * and when. `appliedDamage.updates` holds `{ path, value }`, the value being before minus after.
 *
 * ⛔ AN ENEMY'S POST CARRIES NO NUMBER, neither its HP nor the amount: only its band, as everywhere else.
 *
 * Pure: the card, the actor's pools and the cause are handed in.
 */
export interface UndonePost {
  /** The Foundry chat card, which the hit's own post also carried, so COO can reply to that post. */
  readonly hitId: string;
  readonly name: string;
  readonly healing: boolean;
  readonly undoneBy: 'gm' | 'player';
  /** When the original hit landed, ISO 8601 UTC. */
  readonly hitAt: string;
  readonly attacker?: string;
  readonly weapon?: string;
  readonly image?: string;
  /** A player character's: what was undone, and the health after it. */
  readonly amount?: number;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly sp?: number;
  readonly maxSp?: number;
  /** A player character's last hits and heals, this one crossed out; see `healthHistory.ts`. */
  readonly history?: readonly HistoryEntry[];
  /** An enemy's: the band after it. */
  readonly word?: string;
  readonly segments?: number;
}

export interface DamageCard {
  readonly hitId: string;
  readonly actorUuid: string;
  readonly healing: boolean;
  readonly undone: boolean;
  readonly hitAt: string;
  /** HP and Stamina Points together, as the hit's own post counted them; Temporary HP is left out. */
  readonly amount: number;
}

interface AppliedDamage {
  readonly uuid?: unknown;
  readonly isHealing?: unknown;
  readonly isReverted?: unknown;
  readonly updates?: readonly { readonly path?: unknown; readonly value?: unknown }[];
}

const COUNTED = ['system.attributes.hp.value', 'system.attributes.hp.sp.value'];

const appliedOf = (message: DamageTakenMessage, systemId: string) =>
  flagsOf(message, systemId).appliedDamage as AppliedDamage | null | undefined;

/** Foundry's update options say PF2e's undo made this change, on every browser. */
export function isUndo(options: unknown): boolean {
  return (options as { damageUndo?: unknown } | null | undefined)?.damageUndo === true;
}

/** A damage-taken card, undone or not; null when it changed neither HP nor Stamina, and so was never posted. */
export function readDamageCard(message: DamageTakenMessage, systemId: string): DamageCard | null {
  const applied = appliedOf(message, systemId);
  const { id, timestamp } = message;
  if (
    typeof id !== 'string' ||
    typeof timestamp !== 'number' ||
    typeof applied?.uuid !== 'string'
  ) {
    return null;
  }
  const change = (applied.updates ?? []).reduce(
    (sum, { path, value }) =>
      COUNTED.includes(String(path)) && typeof value === 'number' ? sum + value : sum,
    0
  );
  return change === 0
    ? null
    : {
        hitId: id,
        actorUuid: applied.uuid,
        healing: applied.isHealing === true,
        undone: applied.isReverted === true,
        hitAt: new Date(timestamp).toISOString(),
        amount: Math.abs(change),
      };
}

/** Who and with what, as far as players may know. */
export function sourceOf(shown: PublicCause | null): { attacker?: string; weapon?: string } {
  return {
    ...(shown === null ? {} : { attacker: shown.attacker.name }),
    ...(shown?.item ? { weapon: shown.item } : {}),
  };
}

const common = (card: DamageCard, shown: PublicCause | null, byGm: boolean) => ({
  hitId: card.hitId,
  healing: card.healing,
  hitAt: card.hitAt,
  undoneBy: byGm ? ('gm' as const) : ('player' as const),
  ...sourceOf(shown),
});

export function characterUndone(
  card: DamageCard,
  who: { readonly name: string; readonly image: string | null },
  pools: Pools,
  shown: PublicCause | null,
  byGm: boolean
): UndonePost {
  return {
    ...common(card, shown, byGm),
    name: who.name,
    amount: card.amount,
    hp: pools.hp,
    maxHp: pools.maxHp,
    ...(pools.sp === null || pools.maxSp === null ? {} : { sp: pools.sp, maxSp: pools.maxSp }),
    ...(who.image === null ? {} : { image: who.image }),
  };
}

export function enemyUndone(
  card: DamageCard,
  subject: BandSubject,
  shown: PublicCause | null,
  byGm: boolean
): UndonePost {
  return {
    ...common(card, shown, byGm),
    name: subject.name,
    word: subject.word,
    segments: subject.segments,
    ...(subject.image === null ? {} : { image: subject.image }),
  };
}
