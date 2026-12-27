import { describe, expect, it } from 'vitest';

import {
  MAX_WAITING,
  overflow,
  touchesLedger,
  waitingChanges,
} from '../../src/resources/resourceLedger.js';
import type { ResourceChange } from '../../src/resources/resourceLedger.js';

/** Written 2026-11-29. ⚠️ A player writes these, so the reader is checked against bad ones. */
const change = (changeId: string, at: string): ResourceChange => ({
  changeId,
  actorId: 'PC',
  name: 'Lorn',
  resource: 'resources.heroPoints',
  label: 'Hero Points',
  before: 1,
  after: 0,
  max: 3,
  by: 'Sam',
  at,
});

describe('the changes waiting on a character', () => {
  it('reads them oldest first, skipping anything malformed', () => {
    const actor = {
      flags: {
        'tongs-browser': {
          resourceLog: {
            b: change('b', '2026-11-29T10:00:00.000Z'),
            a: change('a', '2026-11-29T09:00:00.000Z'),
            bad: { ...change('bad', '2026-11-29T08:00:00.000Z'), before: '1' },
            alsoBad: { ...change('x', '2026-11-29T08:00:00.000Z'), max: 1.5 },
            none: null,
          },
        },
      },
    };
    expect(waitingChanges(actor).map((c) => c.changeId)).toEqual(['a', 'b']);
  });

  it('reads none from an actor without the flag', () => {
    expect(waitingChanges(null)).toEqual([]);
    expect(waitingChanges({ flags: { 'tongs-browser': { resourceLog: 'x' } } })).toEqual([]);
  });

  it('knows an update that added to or removed from the ledger, and no other', () => {
    expect(touchesLedger({ flags: { 'tongs-browser': { resourceLog: { a: {} } } } })).toBe(true);
    expect(touchesLedger({ flags: { 'tongs-browser': { '-=resourceLog': null } } })).toBe(true);
    expect(touchesLedger({ flags: { 'tongs-browser': { pendingLevel: 3 } } })).toBe(false);
    expect(touchesLedger({ system: {} })).toBe(false);
  });

  it('makes room by naming the oldest past the limit', () => {
    const full = Array.from({ length: MAX_WAITING }, (_, i) =>
      change(`c${String(i)}`, `2026-11-29T00:00:${String(i % 60).padStart(2, '0')}.000Z`)
    );
    expect(overflow(full, 2)).toEqual(['c0', 'c1']);
    expect(overflow(full.slice(1), 1)).toEqual([]);
  });
});
