import type { BandCause } from '../../../src/bands/bandCause.js';
import type { HpChangePost } from '../../../src/bands/hpChange.js';
import { HpLogQueue } from '../../../src/bands/hpLogQueue.js';
import type { HpLogQueuePorts } from '../../../src/bands/hpLogQueue.js';
import type { HpLogTimers } from '../../../src/bands/hpLogFlush.js';
import { HpLogReporter } from '../../../src/bands/HpLogReporter.js';
import type { HpLogOutcome } from '../../../src/bands/HpLogReporter.js';
import type { CampaignChoice } from '../../../src/bands/partyCampaign.js';

/** Shared setup for the HP log and its waiting queue. Added 2026-12-26. */
export const AT = Date.UTC(2026, 8, 1, 19, 30);
export const OUTAGE_WARNING =
  'Tongs Browser could not record the HP change of Daichi Kenshin. Tongs Browser will keep trying.';
export const manual: BandCause = { gm: 'manual change', shown: null };
const noTimers = { set: () => 0, clear: () => undefined };

export const daichi = (hp: number, sp: number) => ({
  id: 'daichi',
  uuid: 'Actor.daichi',
  name: 'Daichi Kenshin',
  type: 'character',
  system: { attributes: { hp: { value: hp, max: 40, sp: { value: sp, max: 35 } } } },
});

/** A complete change post to put in the queue directly, with a stable id and time. */
export function makeChange(name: string, hpAfter: number, hpBefore = hpAfter + 10): HpChangePost {
  return {
    changeId: `id-${name}-${String(hpAfter)}`,
    actorId: name.toLowerCase(),
    name,
    hpBefore,
    hpAfter,
    maxHp: 40,
    reason: 'manual change',
    at: new Date(AT).toISOString(),
  };
}

/** A browser's localStorage, or a store whose reads and writes throw. */
export function storage(initial: string | null = null, throws = false) {
  let text = initial;
  return {
    load: () => {
      if (throws) throw new Error('storage blocked');
      return text;
    },
    save: (next: string) => {
      if (throws) throw new Error('storage blocked');
      text = next;
    },
    read: () => text,
  };
}

export function makeQueue(
  store: Pick<ReturnType<typeof storage>, 'load' | 'save'>,
  warnings: string[]
): HpLogQueue {
  const ports: HpLogQueuePorts = { ...store, warn: (message) => warnings.push(message) };
  return new HpLogQueue(ports);
}

export function buildHpLogReporter(
  options: {
    actors?: unknown[];
    role?: 'act' | 'leave';
    choice?: CampaignChoice;
    cause?: BandCause;
    outcome?: HpLogOutcome | ((attempt: number) => HpLogOutcome);
    post?: (campaign: string, change: HpChangePost) => Promise<HpLogOutcome>;
    pending?: HpLogQueue;
    warn?: (message: string) => void;
    timers?: HpLogTimers;
  } = {}
) {
  const warnings: string[] = [];
  const posts: [string, HpChangePost][] = [];
  const pending =
    options.pending ?? makeQueue({ load: () => null, save: () => undefined }, warnings);
  let ids = 0;
  const send: (campaign: string, change: HpChangePost) => Promise<HpLogOutcome> =
    options.post ?? (() => Promise.resolve('sent'));
  const log = new HpLogReporter({
    role: () => options.role ?? 'act',
    actors: () => options.actors ?? [],
    campaignOf: () => options.choice ?? { kind: 'one', code: 'C06' },
    post: (campaign, change) => {
      posts.push([campaign, change]);
      if (options.outcome !== undefined) {
        const outcome: HpLogOutcome =
          typeof options.outcome === 'function' ? options.outcome(posts.length) : options.outcome;
        return Promise.resolve(outcome);
      }
      return send(campaign, change);
    },
    causeFor: () => Promise.resolve(options.cause ?? manual),
    warn: (message) => {
      warnings.push(message);
      options.warn?.(message);
    },
    now: () => AT,
    newChangeId: () => `change-${String(++ids)}`,
    pending,
    timers: options.timers ?? noTimers,
  });
  /* ⚠️ Foundry's update carries only what changed; the actor already shows the new values. */
  const change = async (actor: ReturnType<typeof daichi>, pool: object) =>
    log.onActorUpdated(actor, { system: { attributes: { hp: pool } } });
  return { log, posts, warnings, pending, change };
}
