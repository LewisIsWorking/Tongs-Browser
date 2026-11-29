import { describe, expect, it, vi } from 'vitest';

import { MAX_WAITING, waitingChanges } from '../../src/resources/resourceLedger.js';
import { itemReadings, actorReadings } from '../../src/resources/resourceReadings.js';
import { startResourceLog } from '../../src/resources/startResourceLog.js';
import { browser, makeWorld, recorded, spendHeroPoint } from './support/resourceWorld.js';

/** The edges of resource tracking: failures, documents that are not a character's, a full ledger. 2026-11-29. */
const player = (actors: unknown[]) =>
  browser(actors, { id: 'sam', name: 'Sam', isGM: false }, null, vi.fn());
const gmWith = (actors: unknown[], call: unknown) =>
  browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, call);

const kept = async (lorn: ReturnType<typeof makeWorld>['lorn']) => {
  await vi.waitFor(() => {
    expect(waitingChanges(lorn)).toHaveLength(1);
  });
};

describe('resource tracking at its edges', () => {
  it('keeps the change and warns once when COO fails or cannot be reached', async () => {
    for (const call of [
      vi.fn(() => Promise.resolve({ status: 500, json: () => Promise.resolve({}) })),
      vi.fn(() => Promise.reject(new Error('offline'))),
    ]) {
      const { lorn, actors } = makeWorld();
      spendHeroPoint(player(actors), lorn);
      await kept(lorn);
      const gm = gmWith(actors, call);
      await gm.sender?.flush();
      await gm.sender?.flush();
      expect(gm.warn).toHaveBeenCalledTimes(1);
      expect(gm.warn).toHaveBeenCalledWith(expect.stringContaining('will try again'));
      expect(waitingChanges(lorn)).toHaveLength(1);
    }
  });

  it('keeps nothing for an NPC, an item with no character, a document with no uuid, or no movement', async () => {
    const { lorn, actors } = makeWorld();
    const sam = player(actors);
    const npc = { ...lorn, uuid: 'Actor.N', type: 'npc' };
    sam.hooks.fire('preUpdateActor', npc);
    npc.system = { resources: { heroPoints: { value: 0, max: 3 }, focus: { value: 2, max: 2 } } };
    sam.hooks.fire('updateActor', npc, {}, {}, 'sam');
    const loose = { id: 'W', uuid: 'Item.W', name: 'Wand', system: { uses: { value: 2, max: 3 } } };
    sam.hooks.fire('preUpdateItem', loose);
    loose.system.uses.value = 1;
    sam.hooks.fire('updateItem', loose, {}, {}, 'sam');
    sam.hooks.fire('preUpdateActor', { system: {} });
    sam.hooks.fire('updateActor', { system: {} }, {}, {}, 'sam');
    sam.hooks.fire('preUpdateActor', lorn);
    sam.hooks.fire('updateActor', lorn, { name: 'Lorn' }, {}, 'sam');
    await Promise.resolve();
    expect(lorn.update).not.toHaveBeenCalled();
  });

  it('makes room on a full ledger by dropping the oldest, and makes its own ids without Foundry’s', async () => {
    const { lorn } = makeWorld();
    const full = Object.fromEntries(
      Array.from({ length: MAX_WAITING }, (_, i) => [
        `old${String(i)}`,
        {
          ...lornChange,
          changeId: `old${String(i)}`,
          at: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}.000Z`,
        },
      ])
    );
    lorn.flags['tongs-browser']!['resourceLog'] = full;
    const hooks = { handlers: new Map<string, (...args: unknown[]) => void>() };
    startResourceLog(
      { on: (name, fn) => (hooks.handlers.set(name, fn as never), 1) },
      { game: { user: { id: 'sam', name: 'Sam' }, users: { activeGM: null } } },
      null
    );
    hooks.handlers.get('preUpdateActor')?.(lorn);
    lorn.system.resources.focus.value = 1;
    hooks.handlers.get('updateActor')?.(lorn, {}, {}, 'sam');
    await vi.waitFor(() => {
      expect(lorn.unsetFlag).toHaveBeenCalledWith('tongs-browser', 'resourceLog.old0');
    });
    const focus = waitingChanges(lorn).find((c) => c.resource === 'resources.focus');
    expect(focus?.changeId).toMatch(/^[a-z0-9]{6,16}$/);
  });

  it('logs, and does not throw, when the character cannot be written', async () => {
    const { lorn, actors } = makeWorld();
    lorn.update.mockRejectedValueOnce(new Error('no permission'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    spendHeroPoint(player(actors), lorn);
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('no permission'));
    });
    warn.mockRestore();
  });

  it('reads past a nested object with no pools, and a prepared rank with no list', () => {
    expect(actorReadings({ system: { resources: { crafting: { formulas: [] } } } }).size).toBe(0);
    const entry = {
      id: 'P',
      name: 'Arcane',
      type: 'spellcastingEntry',
      system: { prepared: { value: 'prepared' }, slots: { slot1: { value: 1, max: 1 } } },
    };
    expect(itemReadings(entry).size).toBe(0);
  });

  it('sends nothing without a COO client, and sends at once to a GM who opens the world', async () => {
    const { lorn, actors } = makeWorld();
    expect(
      browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, null).sender
    ).toBeNull();
    spendHeroPoint(player(actors), lorn);
    await kept(lorn);
    const call = recorded();
    gmWith(actors, call);
    await vi.waitFor(() => {
      expect(call).toHaveBeenCalledTimes(1);
    });
  });
});

describe('resource tracking with less to go on', () => {
  it('keeps the change of a pool with no maximum, by an unnamed user on an unnamed character', async () => {
    const { lorn } = makeWorld();
    const anon = { ...lorn, name: undefined };
    const handlers = new Map<string, (...args: unknown[]) => void>();
    startResourceLog(
      { on: (name, fn) => (handlers.set(name, fn as never), 1) },
      { game: { user: { id: 'sam' } } },
      null
    );
    anon.system = { resources: { heroPoints: { value: 1, max: 0 }, focus: { value: 2, max: 2 } } };
    handlers.get('preUpdateActor')?.(anon);
    anon.system.resources.heroPoints.value = 0;
    handlers.get('updateActor')?.(anon, {}, {}, 'sam');
    await vi.waitFor(() => {
      expect(lorn.update).toHaveBeenCalled();
    });
    const [kept] = Object.values(lorn.update.mock.calls[0]![0]) as Record<string, unknown>[];
    expect(kept).toMatchObject({ name: 'An unnamed character', by: 'Someone' });
    expect(kept).not.toHaveProperty('max');
  });

  it('names both campaigns when a character is in two, and a player’s browser lists nothing', async () => {
    const { lorn, actors } = makeWorld();
    const second = { ...(actors[0] as object), uuid: 'Actor.P2', getFlag: () => 'C07' };
    const both = [...actors, second];
    spendHeroPoint(player(both), lorn);
    await kept(lorn);
    const call = recorded();
    const gm = gmWith(both, call);
    await gm.sender?.flush();
    expect(gm.warn).toHaveBeenCalledWith(expect.stringContaining('C06 and C07'));
    const notGm = browser(both, { id: 'gm', name: 'Lewis', isGM: false }, { id: 'gm' }, call);
    await notGm.sender?.flush();
    expect(call).not.toHaveBeenCalled();
  });

  it('runs with no user, no actor list and no notifications at all', async () => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const sender = startResourceLog(
      { on: (name, fn) => (handlers.set(name, fn as never), 1) },
      { game: { user: { id: 'gm', isGM: true }, users: { activeGM: { id: 'gm' } } } },
      { call: vi.fn() }
    );
    await sender?.flush();
    handlers.get('updateActor')?.({ uuid: 'Actor.X' }, {}, {}, undefined);
    startResourceLog({ on: () => 1 }, {}, null);
    expect(sender).not.toBeNull();
  });
});

const lornChange = {
  actorId: 'PC',
  name: 'Lorn',
  resource: 'resources.heroPoints',
  label: 'Hero Points',
  before: 1,
  after: 0,
  by: 'Sam',
};
