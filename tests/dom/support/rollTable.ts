import { expect, vi } from 'vitest';

import { RollReporter } from '../../../src/rollposts/RollReporter.js';
import type { RollOutcome, RollPorts } from '../../../src/rollposts/RollReporter.js';
import type { RollMessage } from '../../../src/rollposts/playerRoll.js';

/** A chat log and one browser's `RollReporter`, with its timers in hand. 2026-12-30. */
export const NOW = 10_000_000;
export const roll = (id: string, over: Partial<RollMessage> = {}): RollMessage => ({
  id,
  timestamp: NOW,
  author: { id: 'loren', name: 'Loren', isGM: false },
  speaker: { alias: 'Max' },
  rolls: [{ total: Number(id) }],
  ...over,
});

export function table(over: Partial<RollPorts> = {}) {
  const marked = new Set<RollMessage>();
  const timers: { run: () => void; ms: number }[] = [];
  const post = vi.fn(async (): Promise<RollOutcome> => Promise.resolve('sent'));
  const summon = vi.fn(async () => Promise.reject(new Error('COO is down')));
  const ports: RollPorts = {
    enabled: () => true,
    role: () => 'act',
    myId: () => 'loren',
    waiting: () => [...marked],
    isMarked: (message) => marked.has(message),
    mark: async (message, waiting) => {
      if (waiting) marked.add(message);
      else marked.delete(message);
      return Promise.resolve();
    },
    campaignOf: () => 'C00',
    post,
    summon,
    now: () => NOW,
    later: (run, ms) => timers.push({ run, ms }),
    ...over,
  };
  const pass = async (ms: number) => {
    timers.splice(0).forEach((timer) => {
      expect(timer.ms).toBe(ms);
      timer.run();
    });
    await new Promise((done) => setTimeout(done));
  };
  const totals = () =>
    (post.mock.calls as unknown as [string, { total: number }[]][]).map(([code, rolls]) => [
      code,
      ...rolls.map((one) => one.total),
    ]);
  return { reporter: new RollReporter(ports), marked, post, summon, timers, pass, totals };
}
