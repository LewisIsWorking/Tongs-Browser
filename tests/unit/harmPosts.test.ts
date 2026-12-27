import { describe, expect, it, vi } from 'vitest';

import { waitingChanges } from '../../src/resources/resourceLedger.js';
import { makeWarden } from './support/harmWorld.js';
import { browser, makeWorld } from './support/resourceWorld.js';

/** A harm charge spent or regained reaches ComeOnOverUno with the words for the combat topic. 2026-12-27. */
const LEWIS = { id: 'gm', name: 'Lewis', isGM: true };
const PLAYER = { id: 'sam', name: 'Sam', isGM: false };

const answer = (body: object) =>
  vi.fn<(method: string, path: string, body: object) => Promise<object>>(() =>
    Promise.resolve({ status: 200, json: () => Promise.resolve(body) })
  );

/** Selenor's entry on the world's one character, and a player's browser that spends a charge. */
async function spent(campaign: unknown, options: unknown, call: ReturnType<typeof answer>) {
  const { lorn, actors } = makeWorld(campaign);
  const { entry, items, slot } = makeWarden();
  Object.assign(lorn, { items });
  entry.parent = lorn;
  const harmKept = vi.fn();
  const player = browser(actors, PLAYER, null, vi.fn(), harmKept);
  player.hooks.fire('preUpdateItem', entry, {}, {}, 'sam');
  slot.value = 5;
  player.hooks.fire('updateItem', entry, {}, options, 'sam');
  await vi.waitFor(() => {
    expect(waitingChanges(lorn)).toHaveLength(1);
    expect(harmKept).toHaveBeenCalledTimes(1);
  });
  const gm = browser(actors, LEWIS, { id: 'gm' }, call);
  const waiting = gm.sender?.harmWaiting();
  await gm.sender?.flush();
  return { gm, waiting, lorn };
}

describe('telling the combat topic about a harm charge', () => {
  it('sends the charges’ name and the reason, and the helper sees it waiting until then', async () => {
    const call = answer({ recorded: true, posted: true });
    const { gm, waiting, lorn } = await spent(
      'C01',
      { 'tongs-browser': { reason: 'Void Nightmare' } },
      call
    );
    expect(waiting).toEqual(["Lorn's harm charges"]);
    expect(call).toHaveBeenCalledTimes(1);
    const [, path, body] = call.mock.calls[0]!;
    expect(path).toBe('/api/pathwars/campaigns/C01/resource-change');
    expect(body).toMatchObject({
      before: 6,
      after: 5,
      max: 7,
      announce: { one: 'harm charge', many: 'harm charges', reason: 'Void Nightmare' },
    });
    expect(body).not.toHaveProperty('harm');
    expect(body).not.toHaveProperty('reason');
    expect(waitingChanges(lorn)).toEqual([]);
    expect(gm.sender?.harmWaiting()).toEqual([]);
    expect(gm.warn).not.toHaveBeenCalled();
  });

  it('sends no reason for a plain sheet change, and warns when Telegram did not take the post', async () => {
    for (const options of [undefined, { 'tongs-browser': { reason: 7 } }]) {
      const call = answer({ recorded: true, posted: false });
      const { gm } = await spent('C01', options, call);
      expect(call.mock.calls[0]![2]).toMatchObject({
        announce: { one: 'harm charge', many: 'harm charges' },
      });
      expect(call.mock.calls[0]![2]).not.toHaveProperty('announce.reason');
      expect(gm.warn).toHaveBeenCalledWith(expect.stringContaining('Telegram did not take'));
    }
  });

  it('does not warn for a repeat COO already had, nor keep the helper for a character in no campaign', async () => {
    const repeat = await spent(
      'C01',
      {},
      answer({ recorded: true, posted: false, duplicate: true })
    );
    expect(repeat.gm.warn).not.toHaveBeenCalled();
    const nowhere = await spent(null, {}, answer({ recorded: true }));
    expect(nowhere.waiting).toEqual([]);
  });

  it('is kept with nobody to call, and a clear Foundry refuses neither throws nor sends it twice', async () => {
    const { lorn, actors } = makeWorld('C01');
    const { entry, items, slot } = makeWarden();
    Object.assign(lorn, { items });
    entry.parent = lorn;
    const player = browser(actors, PLAYER, null, vi.fn());
    player.hooks.fire('preUpdateItem', entry, {}, {}, 'sam');
    slot.value = 7;
    player.hooks.fire('updateItem', entry, {}, {}, 'sam');
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)[0]).toMatchObject({ before: 6, after: 7, harm: true });
    });
    lorn.unsetFlag.mockRejectedValue(new Error('refused'));
    const call = answer({ recorded: true, posted: true });
    const gm = browser(actors, LEWIS, { id: 'gm' }, call);
    await gm.sender?.flush();
    await gm.sender?.flush();
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('skips a kept change whose harm mark or reason is not one', () => {
    const base = {
      changeId: 'a',
      actorId: 'PC',
      name: 'Lorn',
      resource: 'r',
      label: 'l',
      before: 1,
      after: 0,
      by: 'Sam',
      at: '2026-12-27T15:00:00.000Z',
    };
    const kept = (extra: object) =>
      waitingChanges({ flags: { 'tongs-browser': { resourceLog: { a: { ...base, ...extra } } } } });
    expect(kept({ harm: true, reason: 'x' })).toHaveLength(1);
    expect(kept({ harm: 'yes' })).toEqual([]);
    expect(kept({ reason: 5 })).toEqual([]);
  });
});
