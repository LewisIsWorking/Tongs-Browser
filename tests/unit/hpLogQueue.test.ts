import { describe, expect, it } from 'vitest';

import type { HpChangePost } from '../../src/bands/hpChange.js';
import { DROPPED_OLDEST, MAX_PENDING } from '../../src/bands/hpLogQueue.js';
import type { HpLogOutcome } from '../../src/bands/HpLogReporter.js';
import {
  AT,
  buildHpLogReporter,
  makeChange as change,
  makeQueue,
  OUTAGE_WARNING,
  storage,
} from './support/hpLogHarness.js';

/** HP changes waiting in the GM's browser while ComeOnOverUno is down. Added 2026-12-26. */

function harness(
  options: {
    store?: ReturnType<typeof storage>;
    initial?: string | null;
    post?: (campaign: string, change: HpChangePost) => Promise<HpLogOutcome>;
  } = {}
) {
  const store = options.store ?? storage(options.initial ?? null);
  const warnings: string[] = [];
  const pending = makeQueue(store, warnings);
  const built = buildHpLogReporter({
    pending,
    warn: (message) => warnings.push(message),
    post: options.post ?? (() => Promise.resolve('sent')),
  });
  return { store, pending, warnings, log: built.log, posts: built.posts, change: built.change };
}

describe('the waiting HP change queue', () => {
  it('sends the oldest change first and keeps the order', async () => {
    const { pending, log, posts } = harness();
    const first = change('Daichi', 30, 40);
    const second = change('Daichi', 20, 30);
    const third = change('Daichi', 10, 20);
    pending.add({ campaign: 'C06', change: first });
    pending.add({ campaign: 'C06', change: second });
    pending.add({ campaign: 'C06', change: third });

    await log.flush();

    expect(posts.map(([, sent]) => sent.changeId)).toEqual([
      first.changeId,
      second.changeId,
      third.changeId,
    ]);
    expect(pending.size()).toBe(0);
  });

  it('stops at a failed post and keeps that change and every later one', async () => {
    const { pending, log, posts, warnings } = harness({
      post: () => Promise.reject(new Error('offline')),
    });
    const first = change('Daichi Kenshin', 30, 40);
    const second = change('Lorn', 20, 30);
    pending.add({ campaign: 'C06', change: first });
    pending.add({ campaign: 'C06', change: second });

    await log.flush();

    expect(posts).toHaveLength(1);
    expect(posts[0]?.[1].changeId).toBe(first.changeId);
    expect(pending.size()).toBe(2);
    expect(pending.first()?.change.changeId).toBe(first.changeId);
    expect(warnings).toEqual([OUTAGE_WARNING]);
  });

  it('removes a change COO refused and names it to the GM', async () => {
    const first = change('Daichi', 30, 40);
    const second = change('Lorn', 20, 30);
    const { pending, log, posts, warnings } = harness({
      post: (_campaign, sent) =>
        Promise.resolve(sent.changeId === first.changeId ? 'refused' : 'sent'),
    });
    pending.add({ campaign: 'C06', change: first });
    pending.add({ campaign: 'C06', change: second });

    await log.flush();

    expect(posts.map(([, sent]) => sent.changeId)).toEqual([first.changeId, second.changeId]);
    expect(pending.size()).toBe(0);
    expect(warnings).toEqual([
      `COO refused Daichi's HP change (40 to 30, ${first.at}), so Tongs Browser removed it.`,
    ]);

    const noBefore: HpChangePost = {
      changeId: 'id-no-before',
      actorId: 'lorn',
      name: 'Lorn',
      hpAfter: 20,
      maxHp: 40,
      reason: 'manual change',
      at: new Date(AT).toISOString(),
    };
    const other = harness({ post: () => Promise.resolve('refused') });
    other.pending.add({ campaign: 'C06', change: noBefore });
    await other.log.flush();
    expect(other.warnings).toEqual([
      `COO refused Lorn's HP change (? to 20, ${noBefore.at}), so Tongs Browser removed it.`,
    ]);
  });

  it('keeps the waiting changes across a page reload', async () => {
    const store = storage();
    const first = change('Daichi', 30, 40);
    const { pending } = harness({ store });
    pending.add({ campaign: 'C06', change: first });
    expect(store.read()).not.toBeNull();

    const warnings: string[] = [];
    const reloaded = makeQueue(store, warnings);
    const { log, posts } = buildHpLogReporter({ pending: reloaded });

    expect(reloaded.size()).toBe(1);
    expect(reloaded.first()).toEqual({ campaign: 'C06', change: first });

    await log.flush();

    expect(posts).toEqual([['C06', first]]);
    expect(reloaded.size()).toBe(0);
  });

  it('keeps at most 500 and says so once when it drops the oldest', () => {
    const { pending, warnings } = harness();
    for (let index = 1; index <= MAX_PENDING + 2; index += 1) {
      pending.add({ campaign: 'C06', change: change(`P${String(index)}`, index) });
    }

    expect(pending.size()).toBe(MAX_PENDING);
    expect(pending.first()?.change.name).toBe('P3');
    expect(warnings).toEqual([DROPPED_OLDEST]);
  });

  it('falls back to memory when storage throws or is missing', async () => {
    const blocked = harness({ store: storage(null, true) });
    const first = change('Daichi', 30, 40);
    blocked.pending.add({ campaign: 'C06', change: first });

    await blocked.log.flush();

    expect(blocked.posts).toEqual([['C06', first]]);
    expect(blocked.warnings).toEqual([]);

    const missing = storage();
    missing.load = () => null;
    missing.save = () => undefined;
    const other = harness({ store: missing });
    other.pending.add({ campaign: 'C06', change: first });
    await other.log.flush();
    expect(other.posts).toEqual([['C06', first]]);
  });

  it('skips an entry it cannot read instead of throwing', () => {
    const good = change('Daichi', 30, 40);
    const initial = JSON.stringify([
      { campaign: 'C06', change: good },
      { campaign: 7, change: null },
      { campaign: 'C06', change: { changeId: 'bad' } },
      'nonsense',
      null,
    ]);

    const { pending } = harness({ initial });

    expect(pending.size()).toBe(1);
    expect(pending.first()).toEqual({ campaign: 'C06', change: good });
    expect(harness({ initial: 'not json' }).pending.size()).toBe(0);
    expect(harness({ initial: '{}' }).pending.size()).toBe(0);
  });

  it('never sends the same entry twice when two flushes start together', async () => {
    let release: (outcome: HpLogOutcome) => void = () => undefined;
    const { pending, log, posts } = harness({
      post: () =>
        new Promise<HpLogOutcome>((resolve) => {
          release = resolve;
        }),
    });
    pending.add({ campaign: 'C06', change: change('Daichi', 30, 40) });

    const first = log.flush();
    const second = log.flush();
    expect(posts).toHaveLength(1);

    release('sent');
    await Promise.all([first, second]);

    expect(posts).toHaveLength(1);
    expect(pending.size()).toBe(0);
  });
});
