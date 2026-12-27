/**
 * Harm charges: which slots on a sheet they are, and what they are called. Added 2026-12-27.
 *
 * Lewis, 2026-12-27: "We should also provide a macro for handling harm charges and the bleeding harm and void
 * nightmare", and "It would be nice when Selenor gains and/or loses a charge that it gets posted to the combat topic."
 *
 * ⭐ THE SHEET ALREADY COUNTS THEM, as the slots of a spontaneous spellcasting entry whose only spell is Harm
 *    (measured on Selenor, 2026-12-27). PF2e lowers that number when Harm is cast from it and refills it on a
 *    night's rest, so Tongs reads and writes the same slots and never keeps a second count.
 * ⚠️ Found by the shape, not by the entry's name or id: a rename keeps working, and a copied sheet with the
 *    same entry at 0 of 0 is not one. A cleric's font is a PREPARED entry, so it is not one either.
 */

import { CHARGE_NAME } from './harmRules.js';

export interface EntryLike {
  readonly id?: unknown;
  readonly type?: unknown;
  readonly parent?: unknown;
  readonly system?: {
    readonly prepared?: { readonly value?: unknown };
    readonly slots?: Readonly<Record<string, { value?: unknown; max?: unknown } | undefined>>;
  };
  readonly statistic?: { readonly dc?: { readonly value?: unknown } | null } | null;
  update?(data: object, options?: object): Promise<unknown>;
}

interface SpellLike {
  readonly type?: unknown;
  readonly slug?: unknown;
  readonly name?: unknown;
  readonly system?: {
    readonly location?: { readonly value?: unknown };
    readonly traits?: { readonly value?: readonly string[] };
  };
}

export interface WardenLike {
  readonly name?: string | null;
  readonly isOwner?: boolean;
  readonly items?: Iterable<unknown>;
}

export interface HarmPool {
  readonly entry: EntryLike;
  readonly rank: number;
  readonly value: number;
  readonly max: number;
  /** The entry's spell DC, or null when PF2e does not give one. */
  readonly dc: number | null;
}

const MAX_RANK = 10;

const isHarm = (spell: SpellLike): boolean =>
  spell.slug === 'harm' || (typeof spell.name === 'string' && /^harm$/i.test(spell.name.trim()));

/** Whether a spellcasting entry holds harm charges: spontaneous, and Harm is its only spell but cantrips. */
export function isHarmEntry(item: unknown): boolean {
  const entry = item as EntryLike | null;
  if (entry?.type !== 'spellcastingEntry' || entry.system?.prepared?.value !== 'spontaneous') {
    return false;
  }
  const owner = entry.parent as WardenLike | null | undefined;
  const spells = ([...(owner?.items ?? [])] as SpellLike[]).filter(
    (spell) =>
      spell.type === 'spell' &&
      spell.system?.location?.value === entry.id &&
      spell.system?.traits?.value?.includes('cantrip') !== true
  );
  return spells.length > 0 && spells.every(isHarm);
}

/** A character's harm charges: the highest rank of slot the entry has, or null when they have none. */
export function harmPool(actor: unknown): HarmPool | null {
  for (const item of (actor as WardenLike | null)?.items ?? []) {
    if (!isHarmEntry(item)) {
      continue;
    }
    const entry = item as EntryLike;
    for (let rank = MAX_RANK; rank > 0; rank -= 1) {
      const slot = entry.system?.slots?.[`slot${String(rank)}`];
      const max = Number(slot?.max);
      if (max > 0) {
        const dc = entry.statistic?.dc?.value;
        const value = Number(slot?.value) || 0;
        return { entry, rank, value, max, dc: typeof dc === 'number' ? dc : null };
      }
    }
  }
  return null;
}

/** Harm's die: Harming Hands (a cleric feat) makes it a d10, as PF2e's own rule for that feat does. */
export function harmDie(actor: unknown): 'd8' | 'd10' {
  const items = [...((actor as WardenLike | null)?.items ?? [])] as SpellLike[];
  return items.some((item) => item.type === 'feat' && item.slug === 'harming-hands') ? 'd10' : 'd8';
}

export const chargesText = (count: number): string =>
  `${String(count)} ${count === 1 ? CHARGE_NAME.one : CHARGE_NAME.many}`;
