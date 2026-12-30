import { describe, expect, it } from 'vitest';

import { ASK_AGAIN_MS, MAX_ASKS } from '../../src/rollposts/RollReporter.js';
import { roll, table } from './support/rollTable.js';

/** A roll made with no GM on is marked and the helper GM asked for, 2026-12-30. Everyone else stays quiet. */
describe('every other browser', () => {
  it("leaves a roll to the GM's, and posts nothing while switched off", async () => {
    for (const over of [{ role: () => 'leave' as const }, { enabled: () => false }]) {
      const t = table(over);
      t.marked.add(roll('1'));
      await t.reporter.onCreated(roll('17'));
      t.reporter.catchUp();
      expect(t.timers).toHaveLength(0);
    }
    const off = table({ enabled: () => false });
    off.marked.add(roll('1'));
    expect(off.reporter.busy()).toBe(false);
  });

  it("ignores a GM's roll", async () => {
    const t = table();
    await t.reporter.onCreated(roll('17', { author: { id: 'gm', isGM: true } }));
    expect(t.timers).toHaveLength(0);
  });

  it("marks the roller's own roll when no GM is on, and nobody else's", async () => {
    const t = table({ role: () => 'queue' });
    const mine = roll('17');
    await t.reporter.onCreated(mine);
    await t.reporter.onCreated(roll('9', { author: { id: 'oscar', isGM: false } }));
    expect([...t.marked]).toEqual([mine]);
    expect(t.post).not.toHaveBeenCalled();
  });

  it('asks for the helper again while a roll waits, and stops once it is posted', async () => {
    const t = table({ role: () => 'queue' });
    await t.reporter.onCreated(roll('17'));
    await t.reporter.onCreated(roll('9'));
    expect(t.timers).toHaveLength(1);
    await t.pass(ASK_AGAIN_MS);
    expect(t.summon).toHaveBeenCalledTimes(1);
    t.marked.clear();
    await t.pass(ASK_AGAIN_MS);
    expect(t.summon).toHaveBeenCalledTimes(1);
    expect(t.timers).toHaveLength(0);
  });

  it('gives up asking in the end, and starts afresh with the next roll', async () => {
    const t = table({ role: () => 'queue' });
    await t.reporter.onCreated(roll('17'));
    for (let ask = 0; ask <= MAX_ASKS; ask += 1) await t.pass(ASK_AGAIN_MS);
    expect(t.summon).toHaveBeenCalledTimes(MAX_ASKS);
    expect(t.timers).toHaveLength(0);
    await t.reporter.onCreated(roll('9'));
    await t.pass(ASK_AGAIN_MS);
    expect(t.summon).toHaveBeenCalledTimes(MAX_ASKS + 1);
  });
});
