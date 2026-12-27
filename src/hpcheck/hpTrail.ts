import { isUndo } from '../bands/damageUndo.js';
import { poolsOf } from '../bands/hpChange.js';
import { MODULE_ID } from '../constants.js';

/**
 * A character's last HP changes, kept on the character. Added 2026-12-27; the reasons are in this folder's README.
 *
 * ⚠️ HP and Stamina Points are one number here, as everywhere a hit is counted. PF2e clamps an edit to the maximum
 * before Foundry's `preUpdateActor` runs, so what is kept is what is saved.
 */
const TRAIL_FLAG = 'hpTrail';
export const TRAIL_LENGTH = 30;

export interface TrailEntry {
  /** Milliseconds since 1970. */
  readonly at: number;
  readonly before: number;
  readonly after: number;
  /** The Foundry user whose browser made the change. */
  readonly by: string;
  /** PF2e's undo button made it. */
  readonly undo: boolean;
}

interface Flagged {
  readonly flags?: Readonly<Record<string, unknown>> | null;
}

function isEntry(value: unknown): value is TrailEntry {
  const entry = value as Partial<Record<keyof TrailEntry, unknown>> | null;
  return (
    typeof entry?.at === 'number' &&
    typeof entry.before === 'number' &&
    typeof entry.after === 'number' &&
    typeof entry.by === 'string' &&
    typeof entry.undo === 'boolean'
  );
}

/** Oldest first. A player can write their own character's flags, so a malformed entry is skipped. */
export function readTrail(actor: unknown): TrailEntry[] {
  const ours = (actor as Flagged | null)?.flags?.[MODULE_ID] as
    Readonly<Record<string, unknown>> | undefined;
  const trail = ours?.[TRAIL_FLAG];
  return Array.isArray(trail) ? (trail as unknown[]).filter(isEntry) : [];
}

interface HpChanges {
  readonly system?: {
    readonly attributes?: {
      readonly hp?: { readonly value?: unknown; readonly sp?: { readonly value?: unknown } | null };
    };
  };
}

const numberOr = (value: unknown, other: number) => (typeof value === 'number' ? value : other);

/** What this update does to a character's HP, or null when it does nothing the trail should hold. */
export function trailEntry(
  actor: unknown,
  changes: unknown,
  options: unknown,
  by: string,
  at: number
): TrailEntry | null {
  const pools = poolsOf(actor);
  const hp = (changes as HpChanges | null)?.system?.attributes?.hp;
  const how = options as { allowHPOverage?: unknown; recursive?: unknown } | null | undefined;
  if (
    (actor as { type?: unknown } | null)?.type !== 'character' ||
    pools === null ||
    how?.allowHPOverage === true ||
    how?.recursive === false
  ) {
    return null;
  }
  const sp = pools.sp ?? 0;
  const before = pools.hp + sp;
  const after =
    numberOr(hp?.value, pools.hp) + (pools.sp === null ? 0 : numberOr(hp?.sp?.value, sp));
  return after === before ? null : { at, before, after, by, undo: isUndo(options) };
}

/** Adds the entry to the update itself, so it is saved with the HP or not at all. */
export function addToUpdate(actor: unknown, changes: unknown, entry: TrailEntry): void {
  const update = changes as { flags?: Record<string, Record<string, unknown> | undefined> };
  update.flags ??= {};
  const ours = (update.flags[MODULE_ID] ??= {});
  ours[TRAIL_FLAG] = [...readTrail(actor), entry].slice(-TRAIL_LENGTH);
}
