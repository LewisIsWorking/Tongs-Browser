import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { F, ITEM, settle, table, W } from './support/dualClassWorld.js';

/**
 * A dual class waiting on the player's user: a request (the welcome's, or one an older Tongs left for a GM),
 * or the answer a GM's browser had built. 2026-10-12; requests since 2026-12-30.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

const REQUEST = { id: 'r1', actorId: 'A1', first: F, second: W, at: 1 };
const built = (actorId = 'A1') => ({ kind: 'built', requestId: 'r1', actorId, item: ITEM });

describe('a request left for a GM', () => {
  it('is given when its player next opens the world, with no GM online, and cleared', async () => {
    const world = table({ flags: { dualClassRequest: REQUEST } });
    await settle();
    expect(world.items.map((item) => item.name)).toEqual(['Fighter - Wizard']);
    expect(world.text()).toContain('Kibwe is now a Fighter - Wizard.');
    expect(world.flags['dualClassRequest']).toBeUndefined();
  });

  it('is given when the welcome writes one', async () => {
    const world = table();
    await settle();
    expect(world.text()).toBe('');
    world.flags['dualClassRequest'] = REQUEST;
    world.hooks['updateUser']?.();
    await settle();
    expect(world.items).toHaveLength(1);
  });

  it('is refused with the reason, and cleared', async () => {
    const world = table({ flags: { dualClassRequest: { ...REQUEST, actorId: 'GONE' } } });
    await settle();
    expect(world.text()).toContain('That character sheet is not in this world any more.');
    expect(world.flags['dualClassRequest']).toBeUndefined();
  });

  it('is only cleared when its own class landed before the tab closed', async () => {
    const world = table();
    world.items.push({ id: 'C', type: 'class', name: 'Fighter - Wizard', getFlag: () => 'r1' });
    world.flags['dualClassRequest'] = REQUEST;
    world.hooks['updateUser']?.();
    await settle();
    expect(world.create).not.toHaveBeenCalled();
    expect(world.text()).toContain('Kibwe is now a Fighter - Wizard.');
    expect(world.flags['dualClassRequest']).toBeUndefined();
  });
});

describe('an answer a GM’s browser had built', () => {
  it('lands on the sheet, says so, and is cleared', async () => {
    const world = table({ flags: { dualClassResult: built() } });
    await settle();
    expect(world.create).toHaveBeenCalledExactlyOnceWith('Item', [ITEM]);
    expect(world.info).toHaveBeenCalledExactlyOnceWith('Kibwe is now a Fighter - Wizard.');
    expect(world.flags['dualClassResult']).toBeUndefined();
  });

  it('says so when the sheet is not theirs any more', async () => {
    const world = table({ flags: { dualClassResult: built('GONE') } });
    await settle();
    expect(world.create).not.toHaveBeenCalled();
    expect(world.text()).toContain('That character sheet is not yours to change any more.');
  });

  it('shows a refusal with its reason, and clears it', async () => {
    const refused = { kind: 'refused', requestId: 'r1', reason: 'Not this one.' };
    const world = table({ flags: { dualClassResult: refused } });
    await settle();
    expect(world.text()).toContain('Not this one.');
    expect(world.flags['dualClassResult']).toBeUndefined();
  });
});

describe('either one', () => {
  it('lands once when the user changes again while PF2e asks its questions', async () => {
    let answer: () => void = () => undefined;
    const world = table({
      flags: { dualClassRequest: REQUEST },
      create: async () => new Promise<void>((resolve) => (answer = resolve)),
    });
    await settle();
    world.hooks['updateUser']?.();
    await settle();
    expect(world.create).toHaveBeenCalledOnce();
    answer();
  });

  it('is kept for next time when landing fails, and logs why', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    for (const thrown of [new Error('socket closed'), 'down']) {
      const world = table({
        flags: { dualClassRequest: REQUEST },
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
        create: async () => Promise.reject(thrown),
      });
      await settle();
      const text = thrown instanceof Error ? thrown.message : thrown;
      expect(warn).toHaveBeenCalledWith(`Dual class did not land: ${text}`);
      expect(world.flags['dualClassRequest']).toEqual(REQUEST);
    }
  });
});
