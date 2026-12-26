import { describe, expect, it, vi } from 'vitest';

import type { CooClient } from '../../src/bands/CooClient.js';
import { HpLogQueue } from '../../src/bands/hpLogQueue.js';
import type { HpLogOutcome } from '../../src/bands/HpLogReporter.js';
import { buildHpLog } from '../../src/bands/startHpLog.js';
import { buildHpLogReporter, makeChange } from './support/hpLogHarness.js';

/** The 60 s retry timer and the browser wiring that keeps waiting changes. Added 2026-12-26. */
const lorn = (hp: number) => ({
  id: 'lorn',
  uuid: 'Actor.lorn',
  name: 'Lorn',
  type: 'character',
  system: { attributes: { hp: { value: hp, max: 52 } } },
});

const shared = () => ({
  role: () => 'act' as const,
  campaign: () => ({ kind: 'one' as const, code: 'C06' }),
  causeFor: () => Promise.resolve({ gm: 'manual change', shown: null }),
  warn: () => undefined,
});

/** Lets the awaited post and the flush promise's finally block settle under fake timers. */
async function settle(): Promise<void> {
  for (let step = 0; step < 5; step += 1) {
    await Promise.resolve();
  }
}

describe('retrying waiting HP changes', () => {
  it('retries on one 60 s timer and clears it when the queue empties', async () => {
    const scheduled: { run: () => void; ms: number }[] = [];
    let cleared = 0;
    let outcome: HpLogOutcome = 'failed';
    const warnings: string[] = [];
    const pending = new HpLogQueue({
      load: () => null,
      save: () => undefined,
      warn: (message) => warnings.push(message),
    });
    const { log, posts } = buildHpLogReporter({
      pending,
      warn: (message) => warnings.push(message),
      timers: {
        set: (run, ms) => {
          scheduled.push({ run, ms });
          return scheduled.length;
        },
        clear: () => {
          cleared += 1;
        },
      },
      post: () => Promise.resolve(outcome),
    });
    pending.add({ campaign: 'C06', change: makeChange('Daichi', 30, 40) });

    await log.flush();
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.ms).toBe(60_000);
    expect(warnings).toEqual([
      'Tongs Browser could not record the HP change of Daichi. Tongs Browser will keep trying.',
    ]);

    await log.flush();
    expect(scheduled).toHaveLength(2);
    expect(cleared).toBe(1);

    outcome = 'sent';
    scheduled[1]?.run();
    await settle();

    expect(posts).toHaveLength(3);
    expect(pending.size()).toBe(0);
  });

  it('wires throwing storage, a fallback id and the 60 s timer in buildHpLog', async () => {
    vi.useFakeTimers();
    try {
      let status = 500;
      const call = vi.fn<CooClient['call']>();
      call.mockImplementation(() =>
        Promise.resolve({ status, json: () => Promise.resolve({ recorded: true }) })
      );
      const storing = {
        getItem: () => {
          throw new Error('storage blocked');
        },
        setItem: () => {
          throw new Error('storage blocked');
        },
      };
      const log = buildHpLog(
        {
          game: { user: { id: 'gm!1' }, world: { id: 'C06' } },
          localStorage: storing,
        },
        { call },
        shared()
      );

      await log.onActorUpdated(lorn(40), { system: { attributes: { hp: { value: 40 } } } });

      expect(call).toHaveBeenCalledTimes(1);
      const sent = call.mock.calls[0]?.[2] as { changeId: string };
      expect(sent.changeId).toMatch(/^gm1-[0-9a-z]+-1$/);
      expect(vi.getTimerCount()).toBe(1);

      /* A second flush before the timer fires clears it and sets one new timer. */
      await log.flush();
      expect(vi.getTimerCount()).toBe(1);

      status = 200;
      vi.advanceTimersByTime(60_000);
      await settle();

      expect(call).toHaveBeenCalledTimes(3);
      expect((call.mock.calls[2]?.[2] as { changeId: string }).changeId).toBe(sent.changeId);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses crypto.randomUUID when the browser offers it', async () => {
    const call = vi.fn<CooClient['call']>();
    call.mockImplementation(() =>
      Promise.resolve({ status: 200, json: () => Promise.resolve({ recorded: true }) })
    );
    const log = buildHpLog(
      {
        game: { user: { id: 'gm' }, world: { id: 'C06' } },
        crypto: { randomUUID: () => 'uuid-from-browser' },
        localStorage: { getItem: () => null, setItem: () => undefined },
      },
      { call },
      shared()
    );

    await log.onActorUpdated(lorn(40), { system: { attributes: { hp: { value: 40 } } } });

    expect((call.mock.calls[0]?.[2] as { changeId: string }).changeId).toBe('uuid-from-browser');

    for (const user of [{ id: '' }, null]) {
      const fallback = vi.fn<CooClient['call']>();
      fallback.mockImplementation(() =>
        Promise.resolve({ status: 200, json: () => Promise.resolve({ recorded: true }) })
      );
      const anon = buildHpLog(
        { game: { ...(user === null ? {} : { user }), world: { id: 'C06' } } },
        { call: fallback },
        shared()
      );
      await anon.onActorUpdated(lorn(40), { system: { attributes: { hp: { value: 40 } } } });
      expect((fallback.mock.calls[0]?.[2] as { changeId: string }).changeId).toMatch(
        /^anon-[0-9a-z]+-1$/
      );
    }
  });
});
