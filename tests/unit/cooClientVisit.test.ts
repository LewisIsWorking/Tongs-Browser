import { describe, expect, it } from 'vitest';

import { CooClient, VISIT_HEADER } from '../../src/bands/CooClient.js';
import type { CooPorts } from '../../src/bands/cooTypes.js';

/**
 * COO's helper GM posting with its visit's key (2026-12-08): C05's helper applied a player's 12 damage with no GM
 * on and no band reached Telegram, because that hidden browser was never signed in to COO.
 */
interface Sent {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: unknown;
}

function recording(refreshToken = '', status = 200) {
  const sent: Sent[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ports: CooPorts = {
    fetch: async (url, init) => {
      sent.push({
        url,
        headers: init.headers,
        body: init.body === undefined ? undefined : JSON.parse(init.body),
      });
      await gate;
      const tokens = { accessToken: 'a', refreshToken: 'r2' };
      return {
        status: url.endsWith('/refresh') ? 200 : status,
        json: async () => Promise.resolve(tokens),
      };
    },
    serverUrl: () => 'https://coo.test/',
    refreshToken: () => refreshToken,
    saveRefreshToken: async () => Promise.resolve(),
    now: () => 0,
    version: () => '0.71.0',
  };
  return { ports, sent, release };
}

describe("the helper visit's key", () => {
  it('posts with the key, not a sign-in, and counts the call until COO answers', async () => {
    const { ports, sent, release } = recording();
    const client = new CooClient(ports);
    client.useVisitKey(' k3y ');
    const call = client.call('POST', '/api/pathwars/campaigns/C05/combat-band', { hp: 3 });
    expect(client.pending).toBe(1);
    release();
    expect(await call).toMatchObject({ status: 200 });
    expect(client.pending).toBe(0);
    expect(sent).toEqual([
      {
        url: 'https://coo.test/api/pathwars/campaigns/C05/combat-band',
        headers: { 'Content-Type': 'application/json', [VISIT_HEADER]: 'k3y' },
        body: { hp: 3, tongsVersion: '0.71.0' },
      },
    ]);
    expect(await client.call('GET', '/api/x')).toMatchObject({ status: 200 });
    expect(sent[1]?.body).toBeUndefined();
  });

  it('reads a refused key as signed out, and no key, or a blank one, as no visit', async () => {
    const refused = recording('', 401);
    refused.release();
    const client = new CooClient(refused.ports);
    client.useVisitKey('old');
    expect(await client.call('POST', '/api/x', {})).toBe('signed-out');
    client.useVisitKey('  ');
    expect(await client.call('POST', '/api/x', {})).toBe('signed-out');
    client.useVisitKey(42);
    expect(await client.call('POST', '/api/x', {})).toBe('signed-out');
    expect(refused.sent).toHaveLength(1);
  });

  it("leaves a GM's own sign-in in charge", async () => {
    const signedIn = recording('r1');
    signedIn.release();
    const client = new CooClient(signedIn.ports);
    client.useVisitKey('k3y');
    await client.call('POST', '/api/x', {});
    expect(signedIn.sent.map((s) => s.headers[VISIT_HEADER])).toEqual([undefined, undefined]);
    expect(signedIn.sent[1]?.headers['Authorization']).toBe('Bearer a');
  });
});
