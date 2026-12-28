import { describe, expect, it, vi } from 'vitest';

import type { CooClient } from '../../src/bands/CooClient.js';
import { activity } from '../../src/bands/activityLog.js';
import { startBands } from '../../src/bands/startBands.js';
import { topicOutcome } from '../../src/bands/topicOutcome.js';
import type { BandPost, PostOutcome } from '../../src/bands/cooTypes.js';
import { CooClient as RealClient } from '../../src/bands/CooClient.js';
import { world } from './support/bandsWorld.js';

/**
 * What the combat topic really got (2026-12-28). In C01 the activity window said 200 for two hits, and neither
 * Lewis nor anybody else could tell a posted band from an unchanged one or one Telegram had refused.
 */
const answer = (status: number, body: unknown = {}) => ({
  status,
  json: () => Promise.resolve(body),
});

describe("COO's answer to a post", () => {
  it('is sent, refused by Telegram, failed or signed out', async () => {
    expect(await topicOutcome(answer(200, { announced: true }), 'announced')).toBe('sent');
    expect(await topicOutcome(answer(200, { announced: false }), 'announced')).toBe('refused');
    expect(await topicOutcome(answer(200, { posted: false }), 'posted')).toBe('refused');
    expect(await topicOutcome(answer(404, { announced: true }), 'announced')).toBe('failed');
    expect(await topicOutcome('signed-out', 'posted')).toBe('signed-out');
  });

  it('counts as sent when it cannot be read', async () => {
    const unreadable = { status: 200, json: () => Promise.reject(new Error('not JSON')) };
    expect(await topicOutcome(unreadable, 'announced')).toBe('sent');
    expect(await topicOutcome(answer(200, null), 'announced')).toBe('sent');
  });

  it('is no refusal for a band COO was not asked to announce', async () => {
    const client = new RealClient({
      fetch: (url) =>
        Promise.resolve(
          answer(200, url.endsWith('refresh') ? TOKENS : { announced: false, messaged: true })
        ),
      serverUrl: () => 'https://coo.test',
      refreshToken: () => 'kept',
      saveRefreshToken: () => Promise.resolve(),
      now: () => 0,
    });
    const post = { name: 'The Cleaver', announce: false } as BandPost;
    expect(await client.postBand('C01', post)).toBe('sent');
    expect(await client.postBand('C01', { ...post, announce: true })).toBe('refused');
  });
});

const TOKENS = {
  accessToken: 'access',
  refreshToken: 'next',
  accessTokenExpiresAt: '2026-12-28T16:00:00Z',
};

describe("a band's line in the activity window", () => {
  const hitFor = async (hp: number, outcome: PostOutcome) => {
    const { handlers, hooks, goblin, globals, settings, warn } = world();
    const record = vi.spyOn(activity, 'record').mockClear();
    startBands(hooks, settings, globals, {
      postBand: () => Promise.resolve(outcome),
    } as unknown as CooClient);
    goblin.system.attributes.hp.value = hp;
    handlers.get('updateActor')?.(goblin, { system: { attributes: { hp: { value: hp } } } });
    const lines = () => record.mock.calls.filter(([kind]) => kind === 'band' || kind === 'warning');
    await vi.waitFor(() => {
      expect(lines()).toHaveLength(1);
    });
    return { lines: lines(), warn };
  };

  it('says a new band was posted', async () => {
    const { lines, warn } = await hitFor(13, 'sent');
    expect(lines).toEqual([['band', 'Goblin, 13/28 HP (Wounded): posted to the combat topic']]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('says why a hit inside the same band was not', async () => {
    const { lines } = await hitFor(27, 'sent');
    expect(lines).toEqual([
      [
        'band',
        'Goblin, 27/28 HP (Unhurt): same band as before, so nothing was posted to the combat topic',
      ],
    ]);
  });

  it('warns the GM when Telegram refused it', async () => {
    const { lines, warn } = await hitFor(13, 'refused');
    const told =
      "Telegram did not take Goblin's health band (Wounded), so the players have not seen it.";
    expect(lines).toEqual([['warning', told]]);
    expect(warn).toHaveBeenCalledWith(told);
  });
});
