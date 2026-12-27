import { describe, expect, it } from 'vitest';

import { HpLogQueue } from '../../src/bands/hpLogQueue.js';
import type { HpLogOutcome } from '../../src/bands/HpLogReporter.js';
import { buildHpLogReporter, makeChange } from './support/hpLogHarness.js';

/** Two narrow ways a waiting HP change could be lost, at the cap or at the end of a flush. Added 2026-12-27. */
function harness(options: {
  post: (changeId: string) => Promise<HpLogOutcome>;
  timers?: {
    set: (run: () => void, ms: number) => unknown;
    clear: (handle: unknown) => void;
  };
  pending?: HpLogQueue;
}) {
  const warnings: string[] = [];
  const pending =
    options.pending ??
    new HpLogQueue({
      load: () => null,
      save: () => undefined,
      warn: (message) => warnings.push(message),
    });
  const built = buildHpLogReporter({
    pending,
    warn: (message) => warnings.push(message),
    ...(options.timers === undefined ? {} : { timers: options.timers }),
    post: (_campaign, change) => options.post(change.changeId),
  });
  return { pending, warnings, log: built.log, posts: built.posts };
}

describe('the waiting HP change flush', () => {
  it('does not remove an unsent change when the one being sent was dropped at the cap', async () => {
    let release: (outcome: HpLogOutcome) => void = () => undefined;
    let calls = 0;
    const { pending, log, posts } = harness({
      post: () => {
        calls += 1;
        return calls === 1
          ? new Promise<HpLogOutcome>((resolve) => {
              release = resolve;
            })
          : Promise.resolve('forbidden');
      },
    });
    const first = makeChange('P1', 1, 11);
    const extra = makeChange('P501', 501, 511);
    pending.add({ campaign: 'C06', change: first });
    for (let index = 2; index <= 500; index += 1) {
      pending.add({ campaign: 'C06', change: makeChange(`P${String(index)}`, index) });
    }
    expect(pending.size()).toBe(500);

    const flushing = log.flush();
    expect(posts.map(([, sent]) => sent.changeId)).toEqual([first.changeId]);

    /* P1 is still in flight when P501 arrives, so the cap drops P1 and keeps P2 through P501. */
    pending.add({ campaign: 'C06', change: extra });
    release('sent');
    await flushing;

    /* P1 was sent and dropped at the cap; the next post is P2, which must stay in the queue. */
    expect(posts.map(([, sent]) => sent.changeId)).toEqual([first.changeId, 'id-P2-2']);
    expect(pending.size()).toBe(500);
    expect(pending.first()?.change.changeId).toBe('id-P2-2');
  });

  it('schedules a retry for a change added as a flush finishes', async () => {
    const scheduled: number[] = [];
    const hooks: { afterRemove?: () => void } = {};
    class RaceQueue extends HpLogQueue {
      public override remove(changeId: string): void {
        super.remove(changeId);
        hooks.afterRemove?.();
      }
    }
    const pending = new RaceQueue({
      load: () => null,
      save: () => undefined,
      warn: () => undefined,
    });
    const { log } = harness({
      pending,
      post: () => Promise.resolve('sent'),
      timers: {
        set: (run, ms) => {
          scheduled.push(ms);
          return run;
        },
        clear: () => undefined,
      },
    });
    const first = makeChange('Daichi', 30, 40);
    const second = makeChange('Lorn', 20, 30);
    pending.add({ campaign: 'C06', change: first });

    /* Queued in the microtask after `remove`, before the flush's `.finally` clears `flushing`. */
    hooks.afterRemove = () => {
      queueMicrotask(() => {
        pending.add({ campaign: 'C06', change: second });
        void log.flush();
      });
    };
    await log.flush();

    expect(scheduled).toEqual([60_000]);
    expect(pending.first()?.change.changeId).toBe(second.changeId);
  });
});
