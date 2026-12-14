import { describe, expect, it, vi } from 'vitest';

import { CooClient } from '../../src/bands/CooClient.js';
import type { BandPost } from '../../src/bands/cooTypes.js';
import type { CooPorts } from '../../src/bands/cooTypes.js';
import { LOST_SESSION, NO_SESSION } from '../../src/bands/cooSignIn.js';
import { REFRESH_SETTING, buildCooClient } from '../../src/bands/startBands.js';

/**
 * Losing the sign-in to ComeOnOverUno. Written 2026-10-13.
 *
 * ⚠️ FOUND ON C06: a sign-out in the COO web app ended every session on the account, Tongs's too. The next
 * refresh was refused, the client wiped the kept token and said nothing, so Lorn's 10 damage and every later
 * hit, band and tracker never reached Telegram while Lewis ran the fight.
 */
const POST: BandPost = {
  name: 'Goblin',
  segments: 6,
  word: 'Bloodied',
  hp: 17,
  maxHp: 28,
  announce: true,
  cause: 'manual change',
};

/** A COO whose refresh answers come from `refresh`, in order; every post is accepted. */
const server = (refresh: number[], kept = 'refresh-kept') => {
  let stored = kept;
  const lostSession = vi.fn();
  const noSession = vi.fn();
  const ports: CooPorts = {
    fetch: (url) => {
      const status = url.endsWith('/api/auth/refresh') ? (refresh.shift() ?? 200) : 200;
      const body = {
        accessToken: 'access',
        refreshToken: 'refresh-new',
        accessTokenExpiresAt: new Date(3_600_000).toISOString(),
      };
      return Promise.resolve({ status, json: () => Promise.resolve(body) });
    },
    serverUrl: () => 'https://coo.test',
    refreshToken: () => stored,
    saveRefreshToken: (token) => {
      stored = token;
      return Promise.resolve();
    },
    now: () => 0,
    lostSession,
    noSession,
  };
  return { ports, lostSession, noSession, stored: () => stored };
};

describe('losing the sign-in', () => {
  it('tells the GM once when COO refuses the kept sign-in', async () => {
    const coo = server([401]);
    const client = new CooClient(coo.ports);

    expect(await client.postBand('C06', POST)).toBe('signed-out');
    expect(await client.postBand('C06', POST)).toBe('signed-out');

    expect(coo.stored()).toBe('');
    expect(coo.lostSession).toHaveBeenCalledTimes(1);
    expect(coo.lostSession).toHaveBeenCalledWith(401);
  });

  it('keeps the sign-in through a server error, such as a 502 while COO redeploys', async () => {
    const coo = server([502]);
    const client = new CooClient(coo.ports);

    expect(await client.postBand('C06', POST)).toBe('signed-out');
    expect(coo.stored()).toBe('refresh-kept');
    expect(coo.lostSession).not.toHaveBeenCalled();

    expect(await client.postBand('C06', POST)).toBe('sent');
  });

  it('reaches the GM as a lasting Foundry notice that says how to sign in again', async () => {
    const values: Record<string, unknown> = { [REFRESH_SETTING]: 'r1' };
    const settings = {
      register: vi.fn(),
      get: (_ns: string, key: string) => values[key],
      set: (_ns: string, key: string, value: unknown) => Promise.resolve((values[key] = value)),
    };
    const warn = vi.fn();
    const fetch = () => Promise.resolve({ status: 401, json: () => Promise.resolve({}) });

    const client = buildCooClient(settings, { fetch, ui: { notifications: { warn } } });

    expect(await client.postBand('C06', POST)).toBe('signed-out');
    expect(warn).toHaveBeenCalledWith(LOST_SESSION, { permanent: true });
    expect(LOST_SESSION).toMatch(/Sign in again/);
    expect(values[REFRESH_SETTING]).toBe('');
  });

  /*
   * ⚠️ 2026-10-17: with no kept sign-in at all (never signed in, or the page reloaded after a loss) a player
   * hit said nothing and a band only flashed a passing toast, so a GM could run a whole fight unheard.
   */
  it('tells the GM once when there is no sign-in at all', async () => {
    const coo = server([], '');
    const client = new CooClient(coo.ports);

    expect(await client.postBand('C06', POST)).toBe('signed-out');
    expect(await client.postBand('C06', POST)).toBe('signed-out');

    expect(coo.noSession).toHaveBeenCalledTimes(1);
    expect(coo.lostSession).not.toHaveBeenCalled();
  });

  it('says one thing, not two, when a refusal leaves no sign-in behind', async () => {
    const coo = server([401]);
    const client = new CooClient(coo.ports);

    await client.postBand('C06', POST);
    await client.postBand('C06', POST);

    expect(coo.lostSession).toHaveBeenCalledTimes(1);
    expect(coo.noSession).not.toHaveBeenCalled();
  });

  it('shows the no-sign-in notice as a lasting Foundry warning', async () => {
    const values: Record<string, unknown> = { [REFRESH_SETTING]: '' };
    const settings = {
      register: vi.fn(),
      get: (_ns: string, key: string) => values[key],
      set: (_ns: string, key: string, value: unknown) => Promise.resolve((values[key] = value)),
    };
    const warn = vi.fn();
    const fetch = vi.fn();

    const client = buildCooClient(settings, { fetch, ui: { notifications: { warn } } });

    expect(await client.postBand('C06', POST)).toBe('signed-out');
    expect(warn).toHaveBeenCalledWith(NO_SESSION, { permanent: true });
    expect(NO_SESSION).toMatch(/Sign in from Tongs Browser's module settings/);
    /* 2026-10-18: passwords are retired, so the notice must say where the pairing code comes from. */
    expect(NO_SESSION).toMatch(/Pair a device/);
    expect(LOST_SESSION).toMatch(/Pair a device/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
