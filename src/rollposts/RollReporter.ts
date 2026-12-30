import type { AutomationRole } from '../automation/automationRole.js';
import { isPlayersOpenRoll, readPlayerRolls } from './playerRoll.js';
import type { PlayerRoll, RollMessage } from './playerRoll.js';

/**
 * Which browser tells the combat topic about a player's roll, and when. Added 2026-12-30.
 *
 * ⛔ A PLAYER'S BROWSER CANNOT POST: only a GM's sign-in to ComeOnOverUno may, or COO's helper GM during a visit. So
 *    the active GM's browser posts what it hears, and with no GM on the roller's own browser marks its message as
 *    waiting. The mark brings the helper GM (`src/helper`), and whichever GM comes first posts what is marked. The
 *    roll that started this was made in C00 with no GM on, so posting live rolls alone would have missed it.
 * ⭐ GATHERED FOR A MOMENT, so an attack and the damage after it are one message, and a busy round stays far under
 *    the 20 messages a minute Telegram allows a group.
 * ⚠️ ONCE EACH: the mark comes off when the roll was sent, or can never be. A roll sent with an unsure answer counts
 *    as sent, because twice in the topic is worse than a missing line that Foundry still has.
 */
export const WAITING_FLAG = 'rollWaiting';
export const GATHER_MS = 4_000;
/** As many as ComeOnOverUno takes in one post. */
const MAX_ROLLS = 10;
/** While my roll still waits I ask for the helper again this often: COO limits its visits, so one ask may be refused. */
export const ASK_AGAIN_MS = 5 * 60_000;
export const MAX_ASKS = 6;

export type SentRoll = PlayerRoll & { readonly minutesAgo: number };
/** `later`: not signed in, COO down or Telegram busy. `never`: COO will not take it, however often it is asked. */
export type RollOutcome = 'sent' | 'later' | 'never';

export interface RollPorts {
  readonly enabled: () => boolean;
  readonly role: () => AutomationRole;
  readonly myId: () => string | undefined;
  /** The marked messages in the recent log; empty in a player's browser. */
  readonly waiting: () => readonly RollMessage[];
  readonly isMarked: (message: RollMessage) => boolean;
  readonly mark: (message: RollMessage, waiting: boolean) => Promise<void>;
  /** The campaign whose topic this roll belongs in, or null when nothing names just one. */
  readonly campaignOf: (message: RollMessage) => string | null;
  readonly post: (campaign: string, rolls: readonly SentRoll[]) => Promise<RollOutcome>;
  readonly summon: () => Promise<unknown>;
  readonly now: () => number;
  readonly later: (run: () => void, ms: number) => void;
}

export class RollReporter {
  /** Rolls this browser is about to post or posting, by message, so a second look at the log cannot repeat them. */
  private readonly held = new Set<string>();
  private gathered: RollMessage[] = [];
  /** ⚠️ One flush after the other: two at once could put the later rolls in the topic first. */
  private flushing = Promise.resolve();
  private readonly mine = new Set<RollMessage>();
  private asks = 0;

  public constructor(private readonly ports: RollPorts) {}

  public async onCreated(message: RollMessage): Promise<void> {
    if (!this.ports.enabled() || !isPlayersOpenRoll(message)) {
      return;
    }
    const role = this.ports.role();
    if (role === 'act') {
      this.hold(message);
      /* Whatever an earlier failure left waiting goes with this one. */
      this.catchUp();
    } else if (role === 'queue' && message.author?.id === this.ports.myId()) {
      await this.ports.mark(message, true);
      this.mine.add(message);
      if (this.mine.size === 1) {
        this.asks = 0;
        this.askAgainLater();
      }
    }
  }

  /** Rolls marked while no GM was on. Asked whenever this browser may have become the one that acts. */
  public catchUp(): void {
    if (this.ports.enabled() && this.ports.role() === 'act') {
      this.ports.waiting().forEach((message) => {
        this.hold(message);
      });
    }
  }

  /** Whether the helper GM should stay: something is marked, or on its way out. */
  public busy(): boolean {
    return this.held.size > 0 || (this.ports.enabled() && this.ports.waiting().length > 0);
  }

  private hold(message: RollMessage): void {
    if (this.held.has(message.id)) {
      return;
    }
    this.held.add(message.id);
    this.gathered.push(message);
    if (this.gathered.length === 1) {
      this.ports.later(() => {
        const messages = this.gathered;
        this.gathered = [];
        this.flushing = this.flushing
          .then(async () => this.flush(messages))
          .catch(() => {
            /* Let go of them, so a mark still on one brings it back at the next look. */
            messages.forEach((held) => this.held.delete(held.id));
          });
      }, GATHER_MS);
    }
  }

  private async flush(gathered: readonly RollMessage[]): Promise<void> {
    const posts = new Map<string | null, RollMessage[]>();
    for (const message of gathered) {
      const campaign = this.ports.campaignOf(message);
      posts.set(campaign, [...(posts.get(campaign) ?? []), message]);
    }
    for (const [campaign, messages] of posts) {
      /* One post at a time and in order, so the topic reads as the table played it. */
      for (const batch of batches(messages)) {
        const rolls = batch.flatMap((message) => this.withAge(message));
        const outcome =
          campaign === null || rolls.length === 0
            ? 'never'
            : await this.ports.post(campaign, rolls).catch(() => 'later' as const);
        await this.settle(batch, outcome === 'later');
      }
    }
  }

  private withAge(message: RollMessage): SentRoll[] {
    const now = this.ports.now();
    const minutesAgo = Math.max(0, Math.floor((now - (message.timestamp ?? now)) / 60_000));
    return readPlayerRolls(message)
      .slice(0, MAX_ROLLS)
      .map((roll) => ({ ...roll, minutesAgo }));
  }

  private async settle(batch: readonly RollMessage[], waits: boolean): Promise<void> {
    for (const message of batch) {
      if (this.ports.isMarked(message) !== waits) {
        /* A message deleted meanwhile cannot be marked, and must not stop the rest. */
        await this.ports.mark(message, waits).catch(() => undefined);
      }
      this.held.delete(message.id);
    }
  }

  private askAgainLater(): void {
    this.ports.later(() => {
      this.mine.forEach((message) => {
        if (!this.ports.isMarked(message)) {
          this.mine.delete(message);
        }
      });
      this.asks += 1;
      if (this.mine.size === 0 || this.asks > MAX_ASKS) {
        this.mine.clear();
        return;
      }
      this.ports.summon().catch(() => undefined);
      this.askAgainLater();
    }, ASK_AGAIN_MS);
  }
}

/** Messages in groups of at most `MAX_ROLLS` rolls; one message is never split over two posts. */
function batches(messages: readonly RollMessage[]): RollMessage[][] {
  const groups: RollMessage[][] = [];
  let size = Infinity;
  for (const message of messages) {
    const rolls = Math.min(MAX_ROLLS, readPlayerRolls(message).length);
    if (size + rolls > MAX_ROLLS) {
      groups.push([]);
      size = 0;
    }
    groups.at(-1)?.push(message);
    size += rolls;
  }
  return groups;
}
