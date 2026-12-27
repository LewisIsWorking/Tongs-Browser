import type { HpChangePost } from './hpChange.js';
import type { HpLogQueue } from './hpLogQueue.js';

/**
 * Sending waiting HP changes to ComeOnOverUno, in order, one at a time. Added 2026-12-26.
 *
 * ⚠️ One in-flight promise: a 60 s retry timer and a new change can never send the same entry twice.
 * ⚠️ A change waits with its `changeId` and original `at` until COO says it recorded it, so a deploy or a
 * network blip loses no history; only a 400 COO refuses drops the change.
 */
export type HpLogOutcome =
  'sent' | 'signed-out' | 'failed' | 'not-deployed' | 'refused' | 'forbidden';

export interface HpLogTimers {
  readonly set: (run: () => void, ms: number) => unknown;
  readonly clear: (handle: unknown) => void;
}

export interface HpLogFlushPorts {
  readonly post: (campaign: string, change: HpChangePost) => Promise<HpLogOutcome>;
  readonly warn: (message: string) => void;
  readonly pending: HpLogQueue;
  readonly timers: HpLogTimers;
}

export const NOT_DEPLOYED =
  'ComeOnOverUno does not keep HP records yet (the server has not been updated), so Tongs Browser is not ' +
  'recording HP and Stamina changes. Nothing else is affected.';

function refusedWarning(change: HpChangePost): string {
  const before = change.hpBefore === undefined ? '?' : String(change.hpBefore);
  return `COO refused ${change.name}'s HP change (${before} to ${String(change.hpAfter)}, ${change.at}), so Tongs Browser removed it.`;
}

export class HpLogFlusher {
  private readonly ports: HpLogFlushPorts;
  private readonly warned = new Set<string>();
  private flushing: Promise<void> | null = null;
  private timer: unknown = null;
  private outageWarned = false;

  public constructor(ports: HpLogFlushPorts) {
    this.ports = ports;
  }

  public flush(): Promise<void> {
    this.flushing ??= this.flushOnce().finally(() => {
      this.flushing = null;
      /* A change added after flushOnce saw an empty queue needs its own retry timer. */
      if (this.timer === null && this.ports.pending.size() > 0) {
        this.schedule();
      }
    });
    return this.flushing;
  }

  private async flushOnce(): Promise<void> {
    try {
      for (;;) {
        const first = this.ports.pending.first();
        if (first === undefined) break;
        const outcome = await this.ports
          .post(first.campaign, first.change)
          .catch((): HpLogOutcome => 'failed');
        if (outcome === 'sent') {
          this.ports.pending.remove(first.change.changeId);
          this.outageWarned = false;
          continue;
        }
        if (outcome === 'refused') {
          this.ports.pending.remove(first.change.changeId);
          this.ports.warn(refusedWarning(first.change));
          continue;
        }
        if (outcome === 'not-deployed') {
          this.warnOnce('not-deployed', NOT_DEPLOYED);
        } else if (outcome === 'forbidden') {
          this.warnOnce(
            'forbidden',
            `COO will not let this sign-in record HP changes in ${first.campaign}. Tongs Browser keeps them and tries again.`
          );
        } else if (outcome === 'failed' && !this.outageWarned) {
          this.outageWarned = true;
          this.ports.warn(
            `Tongs Browser could not record the HP change of ${first.change.name}. Tongs Browser will keep trying.`
          );
        }
        /* Signed out is the band reporter's to say: one sign-in serves all three. */
        break;
      }
    } finally {
      this.schedule();
    }
  }

  private warnOnce(key: string, message: string): void {
    if (!this.warned.has(key)) {
      this.warned.add(key);
      this.ports.warn(message);
    }
  }

  /** One 60 s timer while entries wait, cleared as soon as the queue is empty. */
  private schedule(): void {
    if (this.timer !== null) {
      this.ports.timers.clear(this.timer);
      this.timer = null;
    }
    if (this.ports.pending.size() > 0) {
      this.timer = this.ports.timers.set(() => {
        this.timer = null;
        void this.flush();
      }, 60_000);
    }
  }
}
