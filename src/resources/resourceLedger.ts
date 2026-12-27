import { MODULE_ID } from '../constants.js';

/**
 * The changes waiting on a character to be recorded in ComeOnOverUno. Added 2026-11-29.
 *
 * ⭐ WHY ON THE CHARACTER: Lewis wants changes tracked "whether I am on the world or off the world". Only a
 * GM's browser holds a COO sign-in, so a player's browser cannot post. It writes each change it made into
 * `flags.tongs-browser.resourceLog.<changeId>` on the character instead, which Foundry keeps in the world's
 * database. The designated GM's browser, Lewis's whenever he next opens the world, posts them with the time
 * they happened and removes each one COO accepted. Nothing is lost while nobody is there to send it.
 *
 * ⚠️ ONE KEY PER CHANGE, never one array. Foundry merges an update's objects key by key, so a player adding a
 *    change while the GM removes another cannot overwrite it. An array would be replaced whole.
 * ⚠️ A player can write their own character's flags, so what is read here is checked, never trusted for
 *    more than a record: a malformed entry is skipped, and COO validates again.
 */
export const LEDGER_FLAG = 'resourceLog';

/** The most kept on one character; past it the oldest goes, so a world with no GM cannot grow forever. */
export const MAX_WAITING = 300;

/** One change, as kept on the character and as posted to COO's `resource-change`. */
export interface ResourceChange {
  /** Unique per change, so a post that is retried can be told apart from a second change. */
  readonly changeId: string;
  readonly actorId: string;
  readonly name: string;
  /** Stable across changes: "resources.heroPoints", "item.<id>.slot3". */
  readonly resource: string;
  /** In words: "Hero Points", "Arcane Spells: rank 3 slots". */
  readonly label: string;
  readonly before: number;
  readonly after: number;
  readonly max?: number;
  /** The Foundry user whose browser made the change. */
  readonly by: string;
  /** When Foundry made it, ISO 8601 UTC. */
  readonly at: string;
  /** A harm charge (2026-12-27): told to the campaign's combat topic too, not only recorded. */
  readonly harm?: true;
  /** What the charge went on, or came from, when Tongs' own window knows: "Void Nightmare". */
  readonly reason?: string;
}

interface Flagged {
  readonly flags?: Readonly<Record<string, unknown>> | null;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isWhole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

function asChange(value: unknown): ResourceChange | null {
  const entry = value as Partial<Record<keyof ResourceChange, unknown>> | null;
  if (
    typeof entry !== 'object' ||
    entry === null ||
    !isText(entry.changeId) ||
    !isText(entry.actorId) ||
    !isText(entry.name) ||
    !isText(entry.resource) ||
    !isText(entry.label) ||
    !isWhole(entry.before) ||
    !isWhole(entry.after) ||
    !isText(entry.by) ||
    !isText(entry.at) ||
    (entry.max !== undefined && !isWhole(entry.max)) ||
    (entry.harm !== undefined && entry.harm !== true) ||
    (entry.reason !== undefined && !isText(entry.reason))
  ) {
    return null;
  }
  return entry as ResourceChange;
}

/** The well-formed changes waiting on an actor, oldest first. */
export function waitingChanges(actor: unknown): ResourceChange[] {
  const flags = (actor as Flagged | null)?.flags?.[MODULE_ID] as
    Readonly<Record<string, unknown>> | undefined;
  const ledger = flags?.[LEDGER_FLAG];
  if (typeof ledger !== 'object' || ledger === null) {
    return [];
  }
  return Object.values(ledger)
    .map(asChange)
    .filter((change): change is ResourceChange => change !== null)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Whether an `updateActor` change touched the ledger: a change added, or one removed. */
export function touchesLedger(changes: unknown): boolean {
  const flags = (changes as Flagged | null)?.flags?.[MODULE_ID] as
    Readonly<Record<string, unknown>> | undefined;
  return (
    flags !== undefined &&
    Object.keys(flags).some((key) => key === LEDGER_FLAG || key === `-=${LEDGER_FLAG}`)
  );
}

/** The ids to remove so that `adding` more fit under `MAX_WAITING`: the oldest first. */
export function overflow(waiting: readonly ResourceChange[], adding: number): string[] {
  const excess = waiting.length + adding - MAX_WAITING;
  return excess > 0 ? waiting.slice(0, excess).map((change) => change.changeId) : [];
}
