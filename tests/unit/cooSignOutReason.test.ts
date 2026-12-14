import { describe, expect, it, vi } from 'vitest';

import { SIGN_OUT_SETTING, noteSignOut, signInHistory } from '../../src/bands/signInHistory.js';
import { REFRESH_SETTING, buildCooClient, isSignedIn } from '../../src/bands/startBands.js';

/**
 * Why this browser has no sign-in. Written 2026-12-14 after Lewis: "TONGs signed me out again on Foundry".
 * The "not signed in" banner looked the same whether COO had refused the sign-in or the browser had lost its
 * site data, so nobody could tell which to fix.
 */
const settingsWith = (values: Record<string, unknown>) => ({
  register: vi.fn(),
  get: (_ns: string, key: string) => values[key],
  set: (_ns: string, key: string, value: unknown) => Promise.resolve((values[key] = value)),
});

describe('remembering why the sign-in ended', () => {
  it('keeps when COO refused the sign-in, and its answer, beside the wiped sign-in', async () => {
    const values: Record<string, unknown> = { [REFRESH_SETTING]: 'r1' };
    const fetch = () => Promise.resolve({ status: 401, json: () => Promise.resolve({}) });

    const client = buildCooClient(settingsWith(values), {
      fetch,
      ui: { notifications: { warn: vi.fn() } },
    });
    await client.call('GET', '/api/anything');

    expect(values[REFRESH_SETTING]).toBe('');
    expect(values[SIGN_OUT_SETTING]).toMatch(/^\d{4}-\d\d-\d\dT.* refresh answered 401$/);
  });

  it('says COO ended it, and when, on a later page load', () => {
    const settings = settingsWith({
      [REFRESH_SETTING]: '',
      [SIGN_OUT_SETTING]: '2026-12-14T03:00:00.000Z refresh answered 401',
    });

    expect(signInHistory(settings, isSignedIn(settings))).toBe(
      'Not signed in: ComeOnOverUno ended the sign-in at 2026-12-14T03:00:00.000Z refresh answered 401'
    );
  });

  it('says the browser keeps no trace when there is no record of a sign-out', () => {
    expect(
      signInHistory(
        settingsWith({ [REFRESH_SETTING]: '' }),
        isSignedIn(settingsWith({ [REFRESH_SETTING]: '' }))
      )
    ).toMatch(/site data was cleared/);
  });

  it('says nothing while signed in', () => {
    expect(
      signInHistory(
        settingsWith({ [REFRESH_SETTING]: 'r1', [SIGN_OUT_SETTING]: 'old' }),
        isSignedIn(settingsWith({ [REFRESH_SETTING]: 'r1', [SIGN_OUT_SETTING]: 'old' }))
      )
    ).toBeNull();
  });

  it('still says COO ended it when the browser refuses to keep the note', async () => {
    const settings = { register: vi.fn(), set: () => Promise.reject(new Error('storage full')) };

    expect(noteSignOut(settings, 401)).toBe(
      'ComeOnOverUno ended the sign-in (refresh answered 401)'
    );
    await Promise.resolve();
  });
});
