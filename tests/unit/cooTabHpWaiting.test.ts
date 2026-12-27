import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { AutomationRole } from '../../src/automation/automationRole.js';
import { HpLogQueue } from '../../src/bands/hpLogQueue.js';
import { hpWaitingNote, hpWaitingOf } from '../../src/cootab/cooTabHpWaiting.js';
import { makeChange } from './support/hpLogHarness.js';

/**
 * The Coo tab's line about HP changes waiting for ComeOnOverUno. Added 2026-12-27.
 * ⚠️ The note names the oldest change's local HH:MM, on the GM's own clock.
 */
const ORIGINAL_TZ = process.env['TZ'];
beforeAll(() => {
  /* A zone hours from UTC, so a UTC HH:MM cannot pass this suite by accident. */
  process.env['TZ'] = 'Pacific/Auckland';
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env['TZ'];
  else process.env['TZ'] = ORIGINAL_TZ;
});

function localHHMM(iso: string): string {
  const at = new Date(iso);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

function note(count: number): string {
  return `Tongs Browser is waiting to record ${String(count)} HP ${count === 1 ? 'change' : 'changes'} (the oldest from ${localHHMM(makeChange('P1', 1).at)}). They go to ComeOnOverUno as soon as it answers.`;
}

function queue(entries: readonly [string, number][]): HpLogQueue {
  const pending = new HpLogQueue({
    load: () => null,
    save: () => undefined,
    warn: () => undefined,
  });
  for (const [name, hpAfter] of entries) {
    pending.add({ campaign: 'C06', change: makeChange(name, hpAfter) });
  }
  return pending;
}

function line(over: { count?: number; role?: AutomationRole } = {}): string | null {
  const entries = Array.from(
    { length: over.count ?? 2 },
    (_unused, index) => [`P${String(index + 1)}`, index + 1] as [string, number]
  );
  const waiting = hpWaitingOf(queue(entries), () => over.role ?? 'act');
  return waiting === undefined ? null : hpWaitingNote(waiting.count, waiting.oldestAt);
}

describe('the Coo tab waiting HP line', () => {
  it('shows the waiting count to the active GM', () => {
    expect(line()).toBe(note(2));
    expect(line()).not.toContain('19:30');
  });

  it('says "1 HP change" for one', () => {
    expect(line({ count: 1 })).toBe(note(1));
  });

  it('shows nothing with an empty queue', () => {
    expect(line({ count: 0 })).toBeNull();
    expect(hpWaitingOf(undefined, () => 'act')).toBeUndefined();
  });

  it('shows nothing to a player', () => {
    expect(line({ role: 'leave' })).toBeNull();
    expect(line({ role: 'queue' })).toBeNull();
  });

  it('updates when the queue empties', () => {
    const pending = queue([]);
    const shown: (string | null)[] = [];
    const refresh = () => {
      const waiting = hpWaitingOf(pending, () => 'act');
      shown.push(waiting === undefined ? null : hpWaitingNote(waiting.count, waiting.oldestAt));
    };
    pending.onChange(refresh);

    pending.add({ campaign: 'C06', change: makeChange('P1', 1) });
    pending.add({ campaign: 'C06', change: makeChange('P2', 2) });
    pending.remove('id-P1-1');
    pending.remove('id-P2-2');

    expect(shown).toEqual([note(1), note(2), note(1), null]);
  });
});
