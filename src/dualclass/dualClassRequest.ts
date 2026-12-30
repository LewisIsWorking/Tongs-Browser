import { isBag } from './classFields.js';
import type { DualClassItem } from './buildDualClass.js';

/**
 * What a dual class is asked for with, and what comes of it. Added 2026-10-12.
 *
 * ⭐ The Dual class window hands its request straight on. The welcome's waits on the player's OWN user as a
 *    flag until their new sheet exists (`startWaitingDualClass.ts`). The answer flag is only read: a GM's
 *    browser wrote it until 2026-12-30, so one may still be waiting for its player.
 */
export const DUAL_REQUEST_FLAG = 'dualClassRequest';
export const DUAL_RESULT_FLAG = 'dualClassResult';
/** On the dual class item itself, so an answer landed twice (two tabs, a reload) adds one class. */
export const DUAL_FOR_FLAG = 'dualClassFor';

/**
 * Where classes come from: the macro's list, in its order, plus SF2e's own.
 *
 * ⚠️ `sf2e.classes` is the one addition. The macro predates the SF2e system, and Lewis wants this in
 *    every PF2e AND SF2e world; without it an SF2e world offers no classes at all. A pack this world
 *    does not have is skipped, as the macro's `game.packs.filter` skipped it.
 * ⛔ `pf2e-anachronism.classes` (2026-12-11, Bella in C09): an SF2e world gets Pathfinder's classes from the
 *    Pathfinder Anachronism module, not from `pf2e.classes`, which only a PF2e world has. Without it an SF2e
 *    world offered only Starfinder classes. (`sf2e-anachronism.classes` is the mirror: Starfinder in PF2e.)
 */
export const CLASS_PACKS: readonly string[] = [
  'pf2e.classes',
  'battlezoo-eldamon-pf2e.classes',
  'sf2e-anachronism.classes',
  'starfinder-field-test-for-pf2e.classes',
  'pf2e-playtest-data.battlecry-playtest-classes',
  'pf2e-playtest-data.impossible-playtest-classes',
  'sf2e.classes',
  'pf2e-anachronism.classes',
];

/** The pack a compendium UUID names (`Compendium.pf2e.classes.Item.abc` is `pf2e.classes`), or null. */
export function packOf(uuid: string): string | null {
  return /^Compendium\.([^.]+\.[^.]+)\./.exec(uuid)?.[1] ?? null;
}

export interface DualClassRequest {
  readonly id: string;
  /** A world actor's id: the player's own character sheet. */
  readonly actorId: string;
  /** The 1st class, which the item is built on (Kineticist must be this one). */
  readonly first: string;
  readonly second: string;
  readonly at: number;
}

export type DualClassResult =
  | {
      readonly kind: 'built';
      readonly requestId: string;
      readonly actorId: string;
      readonly item: DualClassItem;
    }
  | { readonly kind: 'refused'; readonly requestId: string; readonly reason: string };

const text = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** ⚠️ Untrusted: any player can write this flag by hand. Anything off-shape is no request at all. */
export function readDualClassRequest(raw: unknown): DualClassRequest | null {
  if (!isBag(raw)) {
    return null;
  }
  const { id, actorId, first, second, at } = raw;
  return text(id) && text(actorId) && text(first) && text(second) && typeof at === 'number'
    ? { id, actorId, first, second, at }
    : null;
}

/** An answer a GM's browser left before 2026-12-30, read in the player's. Still read as untrusted. */
export function readDualClassResult(raw: unknown): DualClassResult | null {
  if (!isBag(raw) || !text(raw['requestId'])) {
    return null;
  }
  const requestId = raw['requestId'];
  const item = raw['item'];
  if (
    raw['kind'] === 'built' &&
    text(raw['actorId']) &&
    isBag(item) &&
    item['type'] === 'class' &&
    text(item['name']) &&
    isBag(item['system'])
  ) {
    return {
      kind: 'built',
      requestId,
      actorId: raw['actorId'],
      item: item as unknown as DualClassItem,
    };
  }
  if (raw['kind'] === 'refused' && text(raw['reason'])) {
    return { kind: 'refused', requestId, reason: raw['reason'] };
  }
  return null;
}
