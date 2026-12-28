import type { AutomationRole } from '../automation/automationRole.js';
import type { BandCause } from './bandCause.js';
import { hpChangeReason, poolsOf, readHpChange } from './hpChange.js';
import type { HpChangePost, Pools } from './hpChange.js';
import { HpLogFlusher } from './hpLogFlush.js';
import type { HpLogOutcome, HpLogTimers } from './hpLogFlush.js';
import type { HpLogQueue } from './hpLogQueue.js';
import type { CampaignChoice } from './partyCampaign.js';
import { isUndo } from './damageUndo.js';

export type { HpLogOutcome } from './hpLogFlush.js';
export { NOT_DEPLOYED } from './hpLogFlush.js';

/**
 * Recording every HP and Stamina change on a player character in ComeOnOverUno. Added 2026-10-17, beside
 * `PlayerHitReporter`, which tells the combat topic about hits; see `hpChange.ts` for what is recorded.
 *
 * ⛔ ONE BROWSER RECORDS: the active full GM's (`automationRole`), as for bands and hits. But EVERY browser
 * remembers each character's pools on every update, so a GM who takes over mid-session compares against the
 * real "before", not one remembered at page load.
 *
 * ⚠️ IN OR OUT OF COMBAT, token or not: a sheet edited in the actors directory is a change too. Remembered
 * from every world character at start (`seed`), so the first change after a reload has a "before".
 *
 * ⚠️ One post at a time, in order, and a change COO does not record waits with its `changeId` until a later
 * send succeeds, so a deploy or a network blip loses nothing. See `hpLogFlush.ts` and `hpLogQueue.ts`.
 */
export interface HpLogPorts {
  readonly role: () => AutomationRole;
  /** Every world actor, read live; only characters are kept. */
  readonly actors: () => Iterable<unknown>;
  /** The campaign of the parties that list this character's world actor. */
  readonly campaignOf: (actor: unknown) => CampaignChoice;
  readonly post: (campaign: string, change: HpChangePost) => Promise<HpLogOutcome>;
  /** Called at once, awaited later; see `causeWatch.ts`. */
  readonly causeFor: (actor: unknown, undone: boolean) => Promise<BandCause>;
  readonly warn: (message: string) => void;
  readonly now: () => number;
  /** Made once per change in `onActorUpdated`, so every retry sends the same id. */
  readonly newChangeId: () => string;
  readonly pending: HpLogQueue;
  readonly timers: HpLogTimers;
}

interface CharacterLike {
  readonly id?: unknown;
  readonly uuid?: unknown;
  readonly name?: unknown;
  readonly type?: unknown;
}

/**
 * Why a character's change could not be recorded, for the GM. ⚠️ It says "HP history", because the same hit can
 * still reach the combat topic: "did not record" alone read as if the hit had been lost (Lewis, 2026-12-25).
 */
function hpLogProblem(
  name: string,
  choice: Exclude<CampaignChoice, { readonly kind: 'one' }>
): string {
  return choice.kind === 'mixed'
    ? `Tongs Browser did not add ${name}'s HP change to their HP history: their parties are in ${choice.codes.join(' and ')}, so it cannot tell which campaign it belongs to.`
    : `Tongs Browser did not add ${name}'s HP change to their HP history: no party with a Path Wars campaign lists them. Add them to one.`;
}

export class HpLogReporter {
  private readonly ports: HpLogPorts;
  private readonly flusher: HpLogFlusher;
  private readonly pools = new Map<string, Pools>();
  private readonly warned = new Set<string>();
  private queue: Promise<void> = Promise.resolve();

  public constructor(ports: HpLogPorts) {
    this.ports = ports;
    this.flusher = new HpLogFlusher({
      post: ports.post,
      warn: ports.warn,
      pending: ports.pending,
      timers: ports.timers,
    });
  }

  /** Remembers every world character's pools without recording, so the first change has a "before". */
  public seed(): void {
    for (const actor of this.ports.actors()) {
      const character = actor as CharacterLike | null;
      const pools = poolsOf(actor);
      if (character?.type === 'character' && typeof character.uuid === 'string' && pools !== null) {
        if (!this.pools.has(character.uuid)) {
          this.pools.set(character.uuid, pools);
        }
      }
    }
  }

  /** Foundry's `updateActor`: only a change to a character's HP or Stamina Points is looked at. */
  public async onActorUpdated(actor: unknown, changes: unknown, options?: unknown): Promise<void> {
    const hp = (
      changes as {
        system?: { attributes?: { hp?: { value?: unknown; sp?: { value?: unknown } } } };
      } | null
    )?.system?.attributes?.hp;
    const character = actor as CharacterLike | null;
    const after = poolsOf(actor);
    if (
      (hp?.value === undefined && hp?.sp?.value === undefined) ||
      character?.type !== 'character' ||
      typeof character.uuid !== 'string' ||
      after === null
    ) {
      return;
    }
    const before = this.pools.get(character.uuid);
    this.pools.set(character.uuid, after);
    if (this.ports.role() !== 'act') {
      return;
    }
    const name = typeof character.name === 'string' ? character.name : 'An unnamed character';
    const actorId = typeof character.id === 'string' ? character.id : character.uuid;
    const change = readHpChange(
      actorId,
      name,
      before,
      after,
      new Date(this.ports.now()).toISOString()
    );
    if (change === null) {
      return;
    }
    const choice = this.ports.campaignOf(actor);
    if (choice.kind !== 'one') {
      this.warnOnce(`${character.uuid}:${choice.kind}`, hpLogProblem(name, choice));
      return;
    }
    await this.enqueue(choice.code, change, this.ports.causeFor(actor, isUndo(options)));
  }

  /** Sends the changes waiting in the queue, once at start and again on the retry timer. */
  public flush(): Promise<void> {
    return this.flusher.flush();
  }

  private warnOnce(key: string, message: string): void {
    if (!this.warned.has(key)) {
      this.warned.add(key);
      this.ports.warn(message);
    }
  }

  private async enqueue(
    campaign: string,
    change: Omit<HpChangePost, 'reason' | 'changeId'>,
    cause: Promise<BandCause>
  ): Promise<void> {
    /*
     * ⚠️ A promise cannot be saved, so the reason is resolved inside the existing in-order chain before the
     * complete change is put in the queue. Every entry there survives a reload.
     */
    this.queue = this.queue.then(async () => {
      const reason = hpChangeReason(await cause, change.name);
      this.ports.pending.add({
        campaign,
        change: { ...change, changeId: this.ports.newChangeId(), reason },
      });
      await this.flush();
    });
    return this.queue;
  }
}
