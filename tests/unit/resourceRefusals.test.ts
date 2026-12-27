import { describe, expect, it, vi } from 'vitest';

import { waitingChanges } from '../../src/resources/resourceLedger.js';
import { browser, makeWorld, spendHeroPoint } from './support/resourceWorld.js';

/**
 * A change ComeOnOverUno answers 400 for. Written 2026-11-29: COO's side pointed out that Tongs retried anything
 * but a 200, so one invalid change would be sent at every launch and hold up every change behind it.
 */
const player = (actors: unknown[]) =>
  browser(actors, { id: 'sam', name: 'Sam', isGM: false }, null, vi.fn());
const gmWith = (actors: unknown[], call: unknown) =>
  browser(actors, { id: 'gm', name: 'Lewis', isGM: true }, { id: 'gm' }, call);

const kept = async (lorn: ReturnType<typeof makeWorld>['lorn']) => {
  await vi.waitFor(() => {
    expect(waitingChanges(lorn)).toHaveLength(1);
  });
};

describe('a change COO refuses', () => {
  const answering = (error: string) =>
    vi.fn(() => Promise.resolve({ status: 400, json: () => Promise.resolve({ error }) }));

  it('is removed and named to the GM, since it would be refused at every launch', async () => {
    const { lorn, actors } = makeWorld();
    spendHeroPoint(player(actors), lorn);
    await kept(lorn);
    const gm = gmWith(actors, answering('INVALID_RESOURCE_CHANGE'));
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toEqual([]);
    });
    expect(gm.warn).toHaveBeenCalledWith(
      expect.stringContaining("refused Lorn's Hero Points change (1 to 0")
    );
  });

  it('is kept when what COO refused is the campaign code, which is the party’s to fix', async () => {
    const { lorn, actors } = makeWorld();
    spendHeroPoint(player(actors), lorn);
    await kept(lorn);
    const gm = gmWith(actors, answering('INVALID_CAMPAIGN'));
    await gm.sender?.flush();
    expect(waitingChanges(lorn)).toHaveLength(1);
    expect(gm.warn).toHaveBeenCalledWith(expect.stringContaining('will try again'));
  });

  it('is removed when COO’s refusal cannot be read, as a 400 is still a 400', async () => {
    const { lorn, actors } = makeWorld();
    spendHeroPoint(player(actors), lorn);
    await kept(lorn);
    const call = vi.fn(() =>
      Promise.resolve({ status: 400, json: () => Promise.reject(new Error('x')) })
    );
    const gm = gmWith(actors, call);
    await vi.waitFor(() => {
      expect(waitingChanges(lorn)).toEqual([]);
    });
    expect(gm.warn).toHaveBeenCalledTimes(1);
  });
});
