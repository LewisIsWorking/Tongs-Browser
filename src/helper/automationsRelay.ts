import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';

/**
 * Keeping another module's "GM, please do this" socket messages when no GM is online. Added 2026-12-01.
 *
 * Lewis, 2026-12-01: a player's critical hit on an NPC applied nothing (no crushing rune effect, no flail
 * critical specialization save) because no GM was in the world. PF2e Automations does that work in the
 * attacker's browser, and when the attacker cannot edit the target it sends the job to the GM's browser
 * over `module.pf2e-automations`, a socket message that only the active GM handles. With no GM connected
 * the message reaches nobody and is gone.
 *
 * So, in a browser with NO GM connected, each message on a relayed channel is also stored in this user's own
 * flag (`flags.tongs-browser.automationsRelay`). That write calls ComeOnOverUno's helper GM
 * (`startHelperCall`), whose browser hands each stored message to that module's own socket listener
 * (`replayRelays.ts`), exactly as if it had arrived live, then clears it.
 *
 * ⚠️ `game.users.activeGM === null`, not Tongs' `automationRole`. The module's listener runs in whichever
 *    browser is `activeGM`, an Assistant GM's included, so a message sent while only an Assistant is on WAS
 *    handled live; storing it too would do it twice.
 * ⚠️ The message is still sent as normal: a GM who connects in the same instant still gets it live.
 * ⚠️ A user may write their own flags, so no permission is needed and nothing new is exposed: the payload is
 *    the module's own, ids and item data the sender could already see.
 * ⚠️ Writes are chained, one at a time: a crit sends an effect and a save in the same tick, and two
 *    concurrent `setFlag` calls would each write the list without the other's entry.
 */
export const RELAY_FLAG = 'automationsRelay';

/** The channels kept. Only modules whose GM side is "replay the message to the listener" belong here. */
const RELAYED_CHANNELS: readonly string[] = ['module.pf2e-automations'];

/** Older than this is dropped unreplayed: a "clumsy until your next turn" six hours late is wrong. */
export const MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** At most this many per user, newest kept, so a broken loop cannot grow a user document forever. */
export const MAX_ENTRIES = 40;

export interface RelayEntry {
  readonly id: string;
  readonly channel: string;
  readonly data: unknown;
  readonly at: number;
}

const isEntry = (value: unknown): value is RelayEntry => {
  const entry = value as Partial<RelayEntry> | null;
  return (
    typeof entry === 'object' &&
    entry !== null &&
    typeof entry.id === 'string' &&
    typeof entry.channel === 'string' &&
    RELAYED_CHANNELS.includes(entry.channel) &&
    typeof entry.at === 'number' &&
    'data' in entry
  );
};

/** The stored list, keeping only well-formed entries on a relayed channel. Anything else reads as empty. */
export function readRelay(value: unknown): RelayEntry[] {
  return Array.isArray(value) ? value.filter(isEntry) : [];
}

/** Whether a write's changes stored relayed messages, for the helper call. */
export function storesRelay(flags: Readonly<Record<string, unknown>> | undefined): boolean {
  return readRelay(flags?.[RELAY_FLAG]).length > 0;
}

/** A plain JSON copy of a socket payload, or undefined if it cannot be stored as a flag. */
export function storable(data: unknown): unknown {
  try {
    const text = JSON.stringify(data) as string | undefined;
    return text === undefined ? undefined : (JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
}

export interface RelayUser {
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
}

export interface RelayPorts {
  /** Whether any GM, Assistant included, is connected. */
  readonly gmOnline: () => boolean;
  readonly user: () => RelayUser | undefined;
  readonly now: () => number;
  readonly newId: () => string;
}

export interface SocketLike {
  emit(event: string, ...args: unknown[]): unknown;
}

/** Stores one relayed message on this user, after every earlier store has finished. */
export class RelayStore {
  private chain: Promise<unknown> = Promise.resolve();

  public constructor(private readonly ports: RelayPorts) {}

  /** What the wrapped `emit` calls for every message. Stores only relayed ones, with no GM online. */
  public offer(channel: unknown, data: unknown): void {
    if (
      typeof channel !== 'string' ||
      !RELAYED_CHANNELS.includes(channel) ||
      this.ports.gmOnline()
    ) {
      return;
    }
    const copy = storable(data);
    if (copy === undefined) {
      return;
    }
    const entry: RelayEntry = { id: this.ports.newId(), channel, data: copy, at: this.ports.now() };
    this.chain = this.chain
      .then(async () => this.store(entry))
      .catch((error: unknown) => {
        logger.warn(`Could not keep a ${channel} message for the GM: ${String(error)}`);
      });
  }

  /** Resolves once every store offered so far has finished. */
  public async settled(): Promise<void> {
    await this.chain;
  }

  private async store(entry: RelayEntry): Promise<void> {
    const user = this.ports.user();
    if (user === undefined) {
      return;
    }
    const fresh = readRelay(user.getFlag(MODULE_ID, RELAY_FLAG)).filter(
      (each) => entry.at - each.at < MAX_AGE_MS
    );
    await user.setFlag(MODULE_ID, RELAY_FLAG, [...fresh, entry].slice(-MAX_ENTRIES));
  }
}

/** Makes `socket.emit` also offer each message to the store. Wraps once; the original still sends. */
export function wrapSocketEmit(socket: SocketLike | null | undefined, store: RelayStore): boolean {
  if (socket === null || socket === undefined) {
    return false;
  }
  const marked = socket as SocketLike & { __tongsRelay?: true };
  if (marked.__tongsRelay === true) {
    return false;
  }
  const original = socket.emit.bind(socket);
  socket.emit = (event: string, ...args: unknown[]): unknown => {
    try {
      store.offer(event, args[0]);
    } catch (error) {
      logger.warn(`Relay check failed: ${String(error)}`);
    }
    return original(event, ...args);
  };
  marked.__tongsRelay = true;
  return true;
}
