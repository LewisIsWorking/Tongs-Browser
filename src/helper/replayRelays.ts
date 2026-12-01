import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { readGmPresence } from '../foundry/DesignatedGm.js';
import type { GmGame } from '../foundry/DesignatedGm.js';
import { MAX_AGE_MS, RELAY_FLAG, readRelay, storesRelay } from './automationsRelay.js';
import type { RelayEntry } from './automationsRelay.js';

/**
 * The designated GM's browser replays what players' browsers kept (automationsRelay.ts). Added 2026-12-01.
 *
 * Each kept message is handed to every listener the target module registered on its socket channel, as
 * the live message would have been, then removed from the user's flag. For PF2e Automations that applies
 * the crushing rune effect, rolls the flail critical specialization save, and so on, in the helper GM's
 * browser or in Lewis's when he next opens the world.
 *
 * ⚠️ ONLY THE DESIGNATED GM (`activeGM`) replays, so two GMs online replay once. That is also the only
 *    browser the module's own listener acts in, so a replay anywhere else would do nothing.
 * ⚠️ Removal keeps anything added after the read: the player's browser may append while this one replays,
 *    so the flag is rewritten to "what is there now, minus what was replayed", never simply unset.
 * ⚠️ Entries past MAX_AGE_MS are dropped unreplayed, and say so in the log.
 * ⚠️ In `check:documents`' BOUNDARY: it enumerates `game.users`, designated GM only, failing closed. It
 *    renders nothing; `pendingRelays` gives the helper a user's name and a count, and only to a GM.
 */
interface ReplayUser {
  readonly id?: string;
  readonly name?: string | null;
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
  unsetFlag(scope: string, key: string): Promise<unknown>;
}

type Listener = (data: unknown) => unknown;

export interface ReplaySocket {
  listeners?(event: string): readonly Listener[];
}

export interface ReplayGlobals {
  readonly game?: GmGame & {
    readonly user?: { readonly id?: string; readonly isGM?: boolean };
    readonly users?: GmGame['users'] & { readonly contents?: readonly ReplayUser[] };
    readonly socket?: ReplaySocket | null;
  };
}

interface HooksLike {
  on(name: string, fn: (...args: never[]) => unknown): unknown;
}

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job);
  queue = next.catch(() => undefined);
  return next;
}

async function replayEntry(
  entry: RelayEntry,
  socket: ReplaySocket | null | undefined
): Promise<void> {
  const listeners = socket?.listeners?.(entry.channel) ?? [];
  if (listeners.length === 0) {
    logger.warn(`Nothing listens on ${entry.channel}; a kept message was dropped.`);
  }
  for (const listener of listeners) {
    try {
      await listener(entry.data);
    } catch (error) {
      logger.warn(`Replaying a ${entry.channel} message failed: ${String(error)}`);
    }
  }
}

/** Replays one user's kept messages. Resolves to how many were replayed. */
async function replayUser(user: ReplayUser, globals: ReplayGlobals, now: number): Promise<number> {
  const kept = readRelay(user.getFlag(MODULE_ID, RELAY_FLAG));
  if (kept.length === 0) {
    return 0;
  }
  let replayed = 0;
  for (const entry of kept) {
    if (now - entry.at >= MAX_AGE_MS) {
      logger.warn(`Dropped a ${entry.channel} message from ${user.name ?? 'a player'}: too old.`);
      continue;
    }
    await replayEntry(entry, globals.game?.socket);
    replayed += 1;
  }
  const done = new Set(kept.map((entry) => entry.id));
  const left = readRelay(user.getFlag(MODULE_ID, RELAY_FLAG)).filter(
    (entry) => !done.has(entry.id)
  );
  await (left.length === 0
    ? user.unsetFlag(MODULE_ID, RELAY_FLAG)
    : user.setFlag(MODULE_ID, RELAY_FLAG, left));
  return replayed;
}

const isDesignatedGm = (globals: ReplayGlobals): boolean =>
  globals.game?.user?.isGM === true && readGmPresence({ getGame: () => globals.game }).isMe;

/** Replays every user's kept messages. Resolves to how many, or null in a browser that should not. */
export async function replayRelays(
  globals: ReplayGlobals,
  now: () => number = Date.now
): Promise<number | null> {
  if (!isDesignatedGm(globals)) {
    return null;
  }
  return enqueue(async () => {
    let replayed = 0;
    for (const user of globals.game?.users?.contents ?? []) {
      replayed += await replayUser(user, globals, now());
    }
    return replayed;
  });
}

/** What is still kept, in words, for the helper's `waiting()`. Empty in a non-GM browser. */
export function pendingRelays(globals: ReplayGlobals): string[] {
  if (globals.game?.user?.isGM !== true) {
    return [];
  }
  return (globals.game.users?.contents ?? []).flatMap((user) => {
    const count = readRelay(user.getFlag(MODULE_ID, RELAY_FLAG)).length;
    return count === 0
      ? []
      : [
          `${user.name ?? 'A player'}'s ${String(count)} PF2e Automations request${count === 1 ? '' : 's'}`,
        ];
  });
}

function warnFailed(error: unknown): void {
  logger.warn(`Replaying kept messages failed: ${String(error)}`);
}

/** At start, and whenever a user's kept list grows, the designated GM replays it. */
export function startReplayRelays(
  hooks: HooksLike,
  globals: ReplayGlobals,
  now: () => number = Date.now
): void {
  hooks.on('updateUser', (_user: never, changes: never) => {
    const flags = (
      changes as { flags?: Record<string, Record<string, unknown> | undefined> } | null
    )?.flags?.[MODULE_ID];
    if (storesRelay(flags)) {
      replayRelays(globals, now).catch(warnFailed);
    }
  });
  /* A GM opening the world later, or the helper GM arriving, picks up whatever is already kept. */
  replayRelays(globals, now).catch(warnFailed);
}
