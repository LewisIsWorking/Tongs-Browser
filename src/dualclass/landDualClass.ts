import { MODULE_ID } from '../constants.js';
import { isBag, slugOf } from './classFields.js';
import { DUAL_FOR_FLAG } from './dualClassRequest.js';
import type { DualClassResult } from './dualClassRequest.js';

/**
 * Putting the dual class item on the sheet, in the browser of whoever asked for it. Added 2026-10-12.
 *
 * ⭐ Why the player's browser and not the GM's: PF2e asks a class's choices (the Fighter's skill, the
 *    Wizard's school) on the screen of whoever adds the class, as the welcome measured live (see
 *    `welcome/README.md`, "An import is applied in the PLAYER's browser"). Added by a GM's browser,
 *    the GM would be asked the player's choices mid-session, and ComeOnOverUno's hidden helper GM would
 *    wait on a dialog nobody can see, holding up every request after it. A player may add items to a
 *    sheet they own, so nothing here needs a GM's permission; Foundry's server still refuses a sheet
 *    they do not own.
 *
 * ⭐ PF2e replaces the class itself. `ItemPF2e.createDocuments` deletes the actor's existing class (and,
 *    through the creature's delete, the features it granted) before it creates a new one, as when a
 *    class is dropped on a sheet. ⚠️ Then exactly ONE class is made sure of: any class left that is not
 *    this request's is deleted, and of two copies of this one (two tabs landing it at once) the same one
 *    is kept in every tab, so the tabs never delete each other's.
 */
export interface LandingItem {
  readonly id: string | null;
  readonly type: string;
  getFlag?(scope: string, key: string): unknown;
}

export interface LandingActor {
  readonly name: string | null;
  readonly isOwner?: boolean;
  readonly items: { readonly contents: readonly ClassLike[] };
  createEmbeddedDocuments(type: 'Item', data: readonly object[]): Promise<unknown>;
  deleteEmbeddedDocuments(type: 'Item', ids: readonly string[]): Promise<unknown>;
}

export type Landing =
  | { readonly kind: 'landed' | 'already'; readonly actorName: string }
  | { readonly kind: 'failed'; readonly reason: string };

type Built = Extract<DualClassResult, { kind: 'built' }>;

export async function landDualClass(
  actor: LandingActor | undefined,
  result: Built
): Promise<Landing> {
  if (actor?.isOwner !== true) {
    return { kind: 'failed', reason: 'That character sheet is not yours to change any more.' };
  }
  const actorName = actor.name ?? 'Your character';
  const ours = (item: LandingItem): boolean =>
    item.type === 'class' && item.getFlag?.(MODULE_ID, DUAL_FOR_FLAG) === result.requestId;
  const already = actor.items.contents.some(ours);
  if (!already) {
    /* 2026-12-30: one given by hand while this waited is kept, never replaced by the older ask. */
    const other = dualClassOf(actor.items.contents);
    if (other !== undefined) {
      const which = other.name ?? 'a dual class';
      return {
        kind: 'failed',
        reason: `${actorName} already has a dual class (${which}), so Tongs did not add another.`,
      };
    }
    await actor.createEmbeddedDocuments('Item', [result.item]);
    if (!actor.items.contents.some(ours)) {
      return {
        kind: 'failed',
        reason: `PF2e would not add the ${result.item.name} class to ${actorName}.`,
      };
    }
  }
  await keepOneClass(actor, ours);
  return { kind: already ? 'already' : 'landed', actorName };
}

async function keepOneClass(
  actor: LandingActor,
  ours: (item: LandingItem) => boolean
): Promise<void> {
  const classes = actor.items.contents.filter((item) => item.type === 'class');
  /* ⚠️ Only real ids: one with none must never be "kept" and get every other copy deleted. */
  const keep = classes
    .filter(ours)
    .flatMap((item) => (item.id === null ? [] : [item.id]))
    .sort()[0];
  const extra = classes.flatMap((item) => (item.id !== null && item.id !== keep ? [item.id] : []));
  if (extra.length > 0) {
    await actor.deleteEmbeddedDocuments('Item', extra);
  }
}

/** A class item as `dualClassOf` reads it: its name, slug and rules, besides the landing's fields. */
export interface ClassLike extends LandingItem {
  readonly name?: string | null;
  readonly system?: { readonly slug?: unknown; readonly rules?: unknown };
}

/**
 * Whether one item is a dual class, whoever made it. Widened 2026-10-20: players already had dual classes
 * from the community macro, which sets no flag of ours. So any of: Tongs' `dualClassFor` flag; the macro's
 * `RollOption` rule naming a class other than the item's own (`class:<2nd class>`, see `mergeRules`); or the
 * macro's name, "Class1 - Class2". ⚠️ No PF2e class is named with " - ", so the name alone is safe.
 */
export function isDualClass(item: ClassLike): boolean {
  if (item.type !== 'class') {
    return false;
  }
  if (typeof item.getFlag?.(MODULE_ID, DUAL_FOR_FLAG) === 'string' || item.name?.includes(' - ')) {
    return true;
  }
  const system = isBag(item.system) ? item.system : {};
  const own = `class:${slugOf(system, item.name ?? '')}`;
  /* ⚠️ Read, never `list()`: that stores a missing array on the bag, and this is a live item's data. */
  const rules: unknown[] = Array.isArray(system.rules) ? system.rules : [];
  return rules.some(
    (rule) =>
      isBag(rule) &&
      rule['key'] === 'RollOption' &&
      typeof rule['option'] === 'string' &&
      rule['option'].startsWith('class:') &&
      rule['option'] !== own
  );
}

/**
 * The dual class on a sheet, if any (`isDualClass`). Added 2026-10-20: the welcome ticks its checklist step
 * on it and never asks for a second, and a second dual class on the same sheet is refused.
 */
export function dualClassOf<T extends ClassLike>(items: readonly T[] | undefined): T | undefined {
  return (items ?? []).find(isDualClass);
}
