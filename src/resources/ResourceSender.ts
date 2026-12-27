import type { CampaignChoice } from '../bands/partyCampaign.js';
import { CHARGE_NAME } from '../harm/harmRules.js';
import type { ResourceChange } from './resourceLedger.js';
import { waitingChanges } from './resourceLedger.js';

/**
 * Sending the changes kept on characters to ComeOnOverUno, from the designated GM's browser. Added 2026-11-29.
 *
 * ⛔ ONLY THE DESIGNATED GM SENDS (`game.users.activeGM`), so two GMs online send each change once. It sends at
 *    launch and whenever a character's ledger changes, oldest first, and removes a change from the character
 *    only once COO said it was recorded.
 * ⚠️ ANYTHING BUT "recorded" STOPS THE RUN AND KEEPS EVERY CHANGE: signed out, COO not updated yet, or a failure.
 *    They are tried again at the next launch or the next change, with the time they happened, not a new one.
 * ⚠️ EXCEPT A REFUSAL (400): that change is removed and the GM is told what it was, since it would be refused
 *    at every launch and hold up every change behind it. Found by COO's side of this, 2026-11-29.
 * ⚠️ A character in no campaign, or in two, keeps its changes and the GM is told once; the others still go.
 */
/** `refused`: COO answered that this change is not valid, so sending it again cannot help. */
export type SendOutcome = 'sent' | 'refused' | 'signed-out' | 'failed' | 'not-deployed';

export interface SenderPorts {
  readonly isDesignatedGm: () => boolean;
  /** Every world character, in the GM's browser only. */
  readonly characters: () => Iterable<unknown>;
  readonly campaignOf: (character: unknown) => CampaignChoice;
  readonly post: (campaign: string, change: ResourceChange) => Promise<SendOutcome>;
  /** Removes one change from the character's ledger. */
  readonly clear: (character: unknown, changeId: string) => Promise<void>;
  readonly warn: (message: string) => void;
}

export const NOT_DEPLOYED =
  'ComeOnOverUno does not keep resource records yet (the server has not been updated), so Tongs Browser is ' +
  'keeping spell slot, Focus Point and Hero Point changes on each character until it does. Nothing is lost.';

function problem(name: string, choice: Exclude<CampaignChoice, { kind: 'one' }>): string {
  return choice.kind === 'mixed'
    ? `Tongs Browser is keeping ${name}'s resource changes: their parties are in ${choice.codes.join(' and ')}, so it cannot tell which campaign they belong to.`
    : `Tongs Browser is keeping ${name}'s resource changes: no party with a Path Wars campaign lists them.`;
}

const refusedText = (change: ResourceChange): string =>
  `ComeOnOverUno refused ${change.name}'s ${change.label} change (${String(change.before)} to ` +
  `${String(change.after)}, ${change.at}), so Tongs Browser removed it from the character.`;

export class ResourceSender {
  private readonly ports: SenderPorts;
  private readonly warned = new Set<string>();
  /** Sent but perhaps not yet removed, so a run started by the removal does not send it again. */
  private readonly sent = new Set<string>();
  private queue: Promise<void> = Promise.resolve();

  public constructor(ports: SenderPorts) {
    this.ports = ports;
  }

  /** Sends what is waiting, after any run already under way. */
  public async flush(): Promise<void> {
    this.queue = this.queue.then(async () => this.run()).catch(() => undefined);
    return this.queue;
  }

  /** Harm charges a visit can still tell the topic about, in words, for the helper GM's `waiting()`. */
  public harmWaiting(): string[] {
    return [...this.ports.characters()].flatMap((character) => {
      const first = waitingChanges(character).find(
        (change) => change.harm === true && !this.sent.has(change.changeId)
      );
      return first === undefined || this.ports.campaignOf(character).kind !== 'one'
        ? []
        : [`${first.name}'s ${CHARGE_NAME.many}`];
    });
  }

  private async run(): Promise<void> {
    if (!this.ports.isDesignatedGm()) {
      return;
    }
    for (const character of this.ports.characters()) {
      const waiting = waitingChanges(character).filter((change) => !this.sent.has(change.changeId));
      const first = waiting[0];
      if (first === undefined) {
        continue;
      }
      const choice = this.ports.campaignOf(character);
      if (choice.kind !== 'one') {
        this.warnOnce(`${first.actorId}:${choice.kind}`, problem(first.name, choice));
        continue;
      }
      for (const change of waiting) {
        const outcome = await this.ports
          .post(choice.code, change)
          .catch((): SendOutcome => 'failed');
        if (outcome === 'refused') {
          this.ports.warn(refusedText(change));
        } else if (outcome !== 'sent') {
          this.stopped(outcome, change);
          return;
        }
        this.sent.add(change.changeId);
        await this.ports.clear(character, change.changeId);
      }
    }
  }

  /** Signed out is the band reporter's to say: one sign-in serves them all, and one warning is enough. */
  private stopped(outcome: Exclude<SendOutcome, 'sent' | 'refused'>, change: ResourceChange): void {
    if (outcome === 'not-deployed') {
      this.warnOnce('not-deployed', NOT_DEPLOYED);
    } else if (outcome === 'failed') {
      this.warnOnce(
        `failed:${change.actorId}`,
        `Tongs Browser could not record ${change.name}'s resource changes yet; it will try again.`
      );
    }
  }

  private warnOnce(key: string, message: string): void {
    if (!this.warned.has(key)) {
      this.warned.add(key);
      this.ports.warn(message);
    }
  }
}
