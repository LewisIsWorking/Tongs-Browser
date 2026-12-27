import { MODULE_ID } from '../constants.js';
import { isHarmEntry } from '../harm/harmPool.js';
import { REASON_OPTION } from '../harm/harmPowers.js';
import type { ResourceChange } from './resourceLedger.js';
import { actorReadings, changedReadings, itemReadings } from './resourceReadings.js';
import type { Readings } from './resourceReadings.js';

/**
 * Noticing a resource change in the browser that made it, and keeping it on the character. Added 2026-11-29.
 *
 * ⛔ THE BROWSER THAT MADE THE CHANGE KEEPS IT, whoever it belongs to: a player's, a GM's, the helper's. Foundry
 *    passes the user who made an update to every browser's `updateActor` and `updateItem`, so exactly one
 *    browser writes each change, and it is there whether or not a GM is.
 * ⚠️ EVERY BROWSER REMEMBERS each document's pools on every update, as `HpLogReporter` does, so the "before"
 *    is the real one even after someone else's change. A document first seen in its own `preUpdate` is
 *    remembered there, before Foundry applies anything, so the first change after a reload has a "before".
 * ⚠️ A document never seen before its update in another browser is remembered, not recorded: a guessed
 *    "before" would be a wrong one, and only the browser that made it records anyway.
 */
export type WatchedKind = 'actor' | 'item';

interface DocumentLike {
  readonly id?: unknown;
  readonly uuid?: unknown;
  readonly name?: unknown;
  readonly type?: unknown;
  readonly parent?: unknown;
}

export interface WatchPorts {
  /** This browser's user id, or null before Foundry knows it. */
  readonly myUserId: () => string | null;
  readonly myName: () => string;
  readonly now: () => number;
  readonly newId: () => string;
  /** Keeps the changes on the character, in one update. */
  readonly keep: (character: unknown, changes: readonly ResourceChange[]) => Promise<void>;
  /** A harm charge was just kept: with no GM online, somebody has to come and tell the topic. */
  readonly harmKept: () => void;
}

/** What an update was for, when the harm window made it and put the reason in the update's options. */
function reasonIn(options: unknown): string | null {
  const ours = (
    options as Record<string, Record<string, unknown> | undefined> | null | undefined
  )?.[MODULE_ID];
  const reason = ours?.[REASON_OPTION];
  return typeof reason === 'string' && reason !== '' ? reason : null;
}

const readingsOf = (kind: WatchedKind, doc: unknown): Readings =>
  kind === 'actor' ? actorReadings(doc) : itemReadings(doc);

export class ResourceWatch {
  private readonly ports: WatchPorts;
  private readonly known = new Map<string, Readings>();

  public constructor(ports: WatchPorts) {
    this.ports = ports;
  }

  /** Foundry's `preUpdateActor` or `preUpdateItem`: remembers a document not seen yet, as it is now. */
  public beforeUpdate(kind: WatchedKind, doc: unknown): void {
    const uuid = (doc as DocumentLike | null)?.uuid;
    if (typeof uuid === 'string' && !this.known.has(uuid)) {
      this.known.set(uuid, readingsOf(kind, doc));
    }
  }

  /** Foundry's `updateActor` or `updateItem`. Keeps what moved when this browser's user made the change. */
  public async afterUpdate(
    kind: WatchedKind,
    doc: unknown,
    userId: unknown,
    options?: unknown
  ): Promise<void> {
    const found = doc as DocumentLike | null;
    if (typeof found?.uuid !== 'string') {
      return;
    }
    const after = readingsOf(kind, doc);
    const before = this.known.get(found.uuid);
    this.known.set(found.uuid, after);
    const me = this.ports.myUserId();
    if (before === undefined || me === null || userId !== me) {
      return;
    }
    const character = (kind === 'actor' ? doc : found.parent) as DocumentLike | null;
    if (character?.type !== 'character' || typeof character.id !== 'string') {
      return;
    }
    const deltas = changedReadings(before, after);
    if (deltas.length === 0) {
      return;
    }
    const at = new Date(this.ports.now()).toISOString();
    const name = typeof character.name === 'string' ? character.name : 'An unnamed character';
    const by = this.ports.myName();
    const actorId = character.id;
    const harm = kind === 'item' && isHarmEntry(doc);
    const reason = harm ? reasonIn(options) : null;
    await this.ports.keep(
      character,
      deltas.map((delta) => ({
        changeId: this.ports.newId(),
        actorId,
        name,
        resource: delta.key,
        label: delta.label,
        before: delta.before,
        after: delta.value,
        ...(delta.max === null ? {} : { max: delta.max }),
        by,
        at,
        ...(harm ? { harm } : {}),
        ...(reason === null ? {} : { reason }),
      }))
    );
    if (harm) {
      this.ports.harmKept();
    }
  }
}
