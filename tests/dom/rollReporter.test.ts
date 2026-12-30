import { describe, expect, it, vi } from 'vitest';

import { GATHER_MS } from '../../src/rollposts/RollReporter.js';
import type { RollOutcome } from '../../src/rollposts/RollReporter.js';
import { NOW, roll, table } from './support/rollTable.js';

/** The GM's browser posting players' rolls, once each, 2026-12-30. */
describe("the active GM's browser", () => {
  it('gathers rolls made close together into one post', async () => {
    const t = table();
    await t.reporter.onCreated(roll('17'));
    await t.reporter.onCreated(roll('9'));
    expect(t.reporter.busy()).toBe(true);
    await t.pass(GATHER_MS);
    expect(t.totals()).toEqual([['C00', 17, 9]]);
    expect(t.reporter.busy()).toBe(false);
    expect(t.marked.size).toBe(0);
  });

  it("keeps to each roller's own campaign, and to ten rolls a post", async () => {
    const t = table({ campaignOf: (message) => (message.id === '99' ? 'C01' : 'C00') });
    for (const id of ['1', '2', '99', '3']) await t.reporter.onCreated(roll(id));
    await t.reporter.onCreated(
      roll('4', { rolls: Array.from({ length: 12 }, () => ({ total: 4 })) })
    );
    await t.pass(GATHER_MS);
    expect(t.totals()).toEqual([
      ['C00', 1, 2, 3],
      ['C00', ...Array.from({ length: 10 }, () => 4)],
      ['C01', 99],
    ]);
  });

  it('posts what waited while no GM was on, once, saying how old it is', async () => {
    const t = table();
    t.marked.add(roll('17', { timestamp: NOW - 35 * 60_000 - 5 }));
    t.marked.add(roll('3', { timestamp: undefined as never }));
    t.reporter.catchUp();
    t.reporter.catchUp();
    await t.pass(GATHER_MS);
    t.reporter.catchUp();
    expect(t.timers).toHaveLength(0);
    expect(t.post.mock.calls).toEqual([
      [
        'C00',
        [
          { name: 'Max', total: 17, minutesAgo: 35 },
          { name: 'Max', total: 3, minutesAgo: 0 },
        ],
      ],
    ]);
    expect(t.marked.size).toBe(0);
  });

  it('never posts a roll twice when it hears of it again mid-post', async () => {
    let answer: (outcome: RollOutcome) => void = () => undefined;
    const post = vi.fn(async () => new Promise<RollOutcome>((done) => (answer = done)));
    const t = table({ post });
    const waiting = roll('17');
    t.marked.add(waiting);
    t.reporter.catchUp();
    await t.pass(GATHER_MS);
    t.reporter.catchUp();
    expect(t.timers).toHaveLength(0);
    expect(t.reporter.busy()).toBe(true);
    answer('sent');
    await t.pass(GATHER_MS);
    expect(post).toHaveBeenCalledTimes(1);
    expect(t.marked.size).toBe(0);
  });

  it('keeps a roll that could not go out, and sends it with the next one', async () => {
    const t = table();
    t.post.mockResolvedValueOnce('later').mockRejectedValueOnce(new Error('offline'));
    await t.reporter.onCreated(roll('17'));
    await t.pass(GATHER_MS);
    expect(t.marked.size).toBe(1);
    t.reporter.catchUp();
    await t.pass(GATHER_MS);
    expect(t.marked.size).toBe(1);
    await t.reporter.onCreated(roll('9'));
    await t.pass(GATHER_MS);
    expect(t.totals().at(-1)).toEqual(['C00', 9, 17]);
    expect(t.marked.size).toBe(0);
  });

  it('lets go of a roll nothing can take: refused, in no campaign, or without a number', async () => {
    const t = table({ campaignOf: (message) => (message.id === '1' ? null : 'C00') });
    t.post.mockResolvedValue('never');
    [roll('1'), roll('2'), roll('3', { rolls: [{}] })].forEach((message) => t.marked.add(message));
    t.reporter.catchUp();
    await t.pass(GATHER_MS);
    expect(t.totals()).toEqual([['C00', 2]]);
    expect(t.marked.size).toBe(0);
  });

  it('carries on past a message deleted meanwhile, and past a campaign that cannot be read', async () => {
    const campaignOf = vi.fn((): string => 'C00');
    const t = table({ campaignOf, mark: async () => Promise.reject(new Error('gone')) });
    t.marked.add(roll('1'));
    t.reporter.catchUp();
    await t.pass(GATHER_MS);
    t.marked.clear();
    campaignOf.mockImplementationOnce(() => {
      throw new Error('no parties');
    });
    await t.reporter.onCreated(roll('2'));
    await t.pass(GATHER_MS);
    expect(t.reporter.busy()).toBe(false);
    await t.reporter.onCreated(roll('3'));
    await t.pass(GATHER_MS);
    expect(t.totals()).toEqual([
      ['C00', 1],
      ['C00', 3],
    ]);
  });
});
