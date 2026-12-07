import type { AutomationRole } from '../automation/automationRole.js';
import type { BandCause } from './bandCause.js';
import type { BandSkipNotice, BandSubject } from './bandSubject.js';
import type { BandRead } from './bandTokens.js';
import type { BandPost, PostOutcome } from './CooClient.js';
import { campaignProblem } from './partyCampaign.js';
import type { CampaignChoice } from './partyCampaign.js';

/**
 * Telling the table how enemies are faring, from the active full GM's browser. Added 2026-09-14.
 *
 * ⛔ DECIDED WITH LEWIS: the band goes to the campaign's combat topic ONLY WHEN IT CHANGES, so a hit from
 * 85% to 83% posts nothing publicly; the GM gets the exact HP by DM on EVERY change. Only the active full
 * GM's browser reports, so one change is told once however many browsers are open.
 *
 * ⚠️ A CHANGE NEEDS A BEFORE. The bands last told are remembered per token, seeded from the combat when
 * this browser starts or the scene changes, so the first hit of a session compares against the real
 * previous band instead of announcing every token. A token never seen before announces.
 *
 * ⚠️ THE CAUSE IS WATCHED FOR AT ONCE. PF2e creates its damage-taken card after the update that fires
 * this hook, so the watch starts here, before any await, and each post waits for its cause in the queue.
 *
 * ⛔ THE CAMPAIGN COMES FROM THE COMBAT (decided with Lewis 2026-09-15; several campaigns share a world):
 * the parties of the player characters fighting. None, or two, and nothing is posted; the GM is told
 * once per distinct problem. The bands are still remembered, so fixing a party's campaign mid-fight
 * compares the next hit against the real previous band.
 *
 * ⚠️ One post at a time, in order. A burst of hits must not reach the topic shuffled, and COO's rotating
 * refresh token must not be spent by two requests at once.
 */
export interface BandPorts {
  readonly role: () => AutomationRole;
  /** Whether this browser is signed in as a full Gamemaster at all, not merely whether it acts. */
  readonly fullGm: () => boolean;
  /** The campaign of the encounter this token is fighting in; see `combatCampaign.ts`. */
  readonly campaign: (tokenUuid: string) => CampaignChoice;
  /** Everything this actor's tokens say about bands: the subjects, and why each silence happened. */
  readonly readFor: (actor: unknown) => BandRead;
  /** Every token in every encounter in the world. */
  readonly combatSubjects: () => readonly (BandSubject | null)[];
  readonly post: (campaign: string, post: BandPost) => Promise<PostOutcome>;
  /** Why this actor's HP changed, for the GM's DM; see `causeWatch.ts`. Called at once, awaited later. */
  readonly causeFor: (actor: unknown) => Promise<BandCause>;
  readonly warn: (message: string) => void;
}

interface Told {
  readonly segments: number;
  readonly hp: number;
}

export class BandReporter {
  private readonly ports: BandPorts;
  private readonly told = new Map<string, Told>();
  private readonly skipped = new Set<string>();
  private queue: Promise<void> = Promise.resolve();
  private warnedSignedOut = false;
  private warnedNotActive = false;
  private lastProblem: string | null = null;

  public constructor(ports: BandPorts) {
    this.ports = ports;
  }

  /** Remembers the current bands without posting, so later changes compare against them. */
  public seed(): void {
    for (const subject of this.ports.combatSubjects()) {
      if (subject !== null && !this.told.has(subject.tokenUuid)) {
        this.told.set(subject.tokenUuid, { segments: subject.segments, hp: subject.hp });
      }
    }
  }

  /**
   * Foundry's `updateActor`: `changes` is what changed, and only a change to HP is reported.
   *
   * ⛔ A BAND DUE IN A BROWSER THAT CANNOT POST IS SAID ONCE (2026-12-07, Kibwe): only the active full GM
   * posts, so a second GM connection took the band silently and the fight looked like Tongs had lost the
   * feature. The first band this browser would have posted now warns in the activity log instead.
   */
  public async onActorUpdated(actor: unknown, changes: unknown): Promise<void> {
    const hp = (changes as { system?: { attributes?: { hp?: { value?: unknown } } } } | null)
      ?.system?.attributes?.hp;
    if (hp?.value === undefined) {
      return;
    }
    const read = this.ports.readFor(actor);
    if (this.ports.role() !== 'act') {
      this.warnNotActive(read.subjects);
      return;
    }
    const cause = this.ports.causeFor(actor);
    for (const subject of read.subjects) {
      if (subject === null) {
        continue;
      }
      const before = this.told.get(subject.tokenUuid);
      if (before?.hp === subject.hp) {
        continue;
      }
      this.told.set(subject.tokenUuid, { segments: subject.segments, hp: subject.hp });
      const choice = this.ports.campaign(subject.tokenUuid);
      if (choice.kind !== 'one') {
        this.warnProblem(choice);
        continue;
      }
      const post: Omit<BandPost, 'cause'> = {
        name: subject.name,
        segments: subject.segments,
        word: subject.word,
        hp: subject.hp,
        maxHp: subject.maxHp,
        announce: before?.segments !== subject.segments,
        ...(before === undefined ? {} : { previousHp: before.hp }),
        ...(subject.image === null ? {} : { targetImage: subject.image }),
      };
      await this.enqueue(choice.code, post, cause);
    }
    this.noteSkips(read.skips);
  }

  /**
   * Once, when a band this browser would have posted belongs to the active GM's browser instead. Nothing is
   * said on a player's browser, which never posts bands and would otherwise warn its owner too.
   */
  private warnNotActive(subjects: readonly (BandSubject | null)[]): void {
    if (this.warnedNotActive || !this.ports.fullGm()) {
      return;
    }
    const due = subjects.some(
      (subject) => subject !== null && this.told.get(subject.tokenUuid)?.hp !== subject.hp
    );
    if (!due) {
      return;
    }
    this.warnedNotActive = true;
    this.ports.warn(
      "A health band was due, but this browser is not Foundry's active GM, so nothing was posted."
    );
  }

  /**
   * One line per creature and reason, so a band that never appears names itself (2026-12-07, Kibwe: the
   * fight lost an enemy's band and nothing anywhere said why). A fight's silence is explained once.
   */
  private noteSkips(skips: readonly BandSkipNotice[]): void {
    for (const skip of skips) {
      const key = `${skip.tokenUuid}|${skip.reason}`;
      if (this.skipped.has(key)) {
        continue;
      }
      this.skipped.add(key);
      this.ports.warn(this.skipLine(skip));
    }
  }

  /** ⚠️ An ally produces no band by design, so its line must not read like a fault. */
  private skipLine(skip: BandSkipNotice): string {
    const name = skip.name.trim() === '' ? 'a token' : skip.name;
    return skip.reason === 'ally'
      ? `${name} is an ally, so no band.`
      : `No health band for ${name}: ${skip.reason}.`;
  }

  /** Once per distinct problem, so a long fight in a mixed combat does not repeat itself every hit. */
  private warnProblem(choice: CampaignChoice): void {
    const problem = campaignProblem(choice);
    if (problem !== null && problem !== this.lastProblem) {
      this.lastProblem = problem;
      this.ports.warn(problem);
    }
  }

  private async enqueue(
    campaign: string,
    post: Omit<BandPost, 'cause'>,
    cause: Promise<BandCause>
  ): Promise<void> {
    this.queue = this.queue.then(async () => {
      const { gm, shown } = await cause;
      const outcome = await this.ports
        .post(campaign, {
          ...post,
          cause: gm,
          ...(shown === null ? {} : { publicCause: shown.text }),
          ...(shown?.attacker.image ? { attackerImage: shown.attacker.image } : {}),
        })
        .catch((): PostOutcome => 'failed');
      if (outcome === 'signed-out' && !this.warnedSignedOut) {
        this.warnedSignedOut = true;
        this.ports.warn(
          'Tongs Browser is not signed in to ComeOnOverUno, so health bands are not being posted.'
        );
      } else if (outcome === 'failed') {
        this.ports.warn(`Tongs Browser could not post ${post.name}'s health band.`);
      } else if (outcome === 'sent') {
        this.warnedSignedOut = false;
        this.warnedNotActive = false;
        this.lastProblem = null;
      }
    });
    return this.queue;
  }
}
