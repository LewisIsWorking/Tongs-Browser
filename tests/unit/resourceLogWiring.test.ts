import { describe, expect, it, vi } from 'vitest';

import { waitingChanges } from '../../src/resources/resourceLedger.js';
import { browser, makeWorld, recorded, spendHeroPoint } from './support/resourceWorld.js';

/**
 * Resource tracking through its real hooks, ledger and ComeOnOverUno call. Written 2026-11-29.
 * ⚠️ Two browsers on one world: the player's, which made the change and has no GM online, and the GM's,
 * opened later, which sends.
 */
describe('resource tracking, end to end', () => {
  it('keeps a player’s change on the character with no GM online, and the GM sends it later', async () => {
    const { lorn, actors } = makeWorld();
    const player = browser(actors, { id: 'sam', name: 'Sam', isGM: false }, null, vi.fn());

    spendHeroPoint(player, lorn);
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toHaveLength(1);
    });
    expect(waitingChanges(lorn)[0]).toMatchObject({
      actorId: 'PC',
      name: 'Lorn',
      resource: 'resources.heroPoints',
      label: 'Hero Points',
      before: 1,
      after: 0,
      max: 3,
      by: 'Sam',
    });

    const call = recorded();
    browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, call);
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toEqual([]);
    });
    expect(call).toHaveBeenCalledWith(
      'POST',
      '/api/pathwars/campaigns/C06/resource-change',
      expect.objectContaining({ resource: 'resources.heroPoints', before: 1, after: 0, by: 'Sam' })
    );
  });

  it('records nothing in a browser that did not make the change', async () => {
    const { lorn, actors } = makeWorld();
    const other = browser(actors, { id: 'kim', name: 'Kim', isGM: false }, null, vi.fn());
    spendHeroPoint(other, lorn);
    await Promise.resolve();
    expect(lorn.update).not.toHaveBeenCalled();
  });

  it('keeps every change while COO has no resource records yet, and tells the GM once', async () => {
    const { lorn, actors } = makeWorld();
    const player = browser(actors, { id: 'sam', name: 'Sam', isGM: false }, null, vi.fn());
    spendHeroPoint(player, lorn);
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toHaveLength(1);
    });
    const call = vi.fn(() => Promise.resolve({ status: 404, json: () => Promise.resolve({}) }));
    const gm = browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, call);
    await vi.waitFor(() => {
      expect(gm.warn).toHaveBeenCalledTimes(1);
    });
    await gm.sender?.flush();
    expect(gm.warn).toHaveBeenCalledTimes(1);
    expect(waitingChanges(lorn)).toHaveLength(1);
  });

  it('keeps them when the GM is signed out, or COO answers with something that is not a record', async () => {
    for (const answer of ['signed-out', { status: 200, json: () => Promise.resolve('<html>') }]) {
      const { lorn, actors } = makeWorld();
      const player = browser(actors, { id: 'sam', name: 'Sam', isGM: false }, null, vi.fn());
      spendHeroPoint(player, lorn);
      await vi.waitFor(() => {
        expect(waitingChanges(lorn)).toHaveLength(1);
      });
      const gm = browser(
        actors,
        { id: 'gm', name: 'Lewis', isGM: true },
        { id: 'gm' },
        vi.fn(() => Promise.resolve(answer))
      );
      await gm.sender?.flush();
      expect(waitingChanges(lorn)).toHaveLength(1);
    }
  });

  it('keeps a character in no campaign and says why, and a GM who is not the designated one sends nothing', async () => {
    const { lorn, actors } = makeWorld(null);
    const player = browser(actors, { id: 'sam', name: 'Sam', isGM: false }, null, vi.fn());
    spendHeroPoint(player, lorn);
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toHaveLength(1);
    });
    const call = recorded();
    const gm = browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, call);
    await gm.sender?.flush();
    expect(gm.warn).toHaveBeenCalledWith(
      expect.stringContaining('no party with a Path Wars campaign')
    );
    const second = browser(actors, { id: 'gm2', name: 'Ana', isGM: true }, { id: 'gm' }, call);
    await second.sender?.flush();
    expect(call).not.toHaveBeenCalled();
  });

  it('notices a spell slot spent on an item, and sends when the ledger changes on a running world', async () => {
    const { lorn, actors } = makeWorld();
    const call = recorded();
    const gm = browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, call);
    const entry = {
      id: 'E',
      uuid: 'Actor.PC.Item.E',
      name: 'Divine Spells',
      type: 'spellcastingEntry',
      parent: lorn,
      system: { prepared: { value: 'spontaneous' }, slots: { slot2: { value: 3, max: 3 } } },
    };
    gm.hooks.fire('preUpdateItem', entry, {}, {}, 'gm');
    entry.system.slots.slot2.value = 2;
    gm.hooks.fire('updateItem', entry, {}, {}, 'gm');
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toHaveLength(1);
    });
    gm.hooks.fire(
      'updateActor',
      lorn,
      { flags: { 'tongs-browser': { resourceLog: {} } } },
      {},
      'gm'
    );
    await vi.waitFor(() => {
      expect(call).toHaveBeenCalledWith(
        'POST',
        '/api/pathwars/campaigns/C06/resource-change',
        expect.objectContaining({
          label: 'Divine Spells: rank 2 slots',
          before: 3,
          after: 2,
          by: 'Lewis',
        })
      );
    });
  });
});
