import { describe, expect, it, vi } from 'vitest';

import { CooClient } from '../../src/bands/CooClient.js';
import type { CooPorts } from '../../src/bands/cooTypes.js';
import { LOST_ANSWER_RETRY_MS, refreshOnce } from '../../src/bands/refreshRetry.js';

/**
 * A refresh whose answer never arrived. Written 2026-12-14 after Lewis: "TONGs signed me out again on Foundry".
 * COO may already have spent the token, so the retry must land inside its 30-second window and say so.
 */
const ok = { status: 200, json: () => Promise.resolve({}) };
const answer = (status: number) => ({ status, json: () => Promise.resolve({}) });

describe('retrying a refresh whose answer was lost', () => {
  it('retries a dropped connection at once, inside the window, saying the answer was lost', async () => {
    const send = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(ok);
    const wait = vi.fn(() => Promise.resolve());

    expect(await refreshOnce(send, 'r1', wait)).toBe(ok);
    expect(send.mock.calls).toEqual([
      [{ refreshToken: 'r1' }],
      [{ refreshToken: 'r1', lostAnswer: true }],
    ]);
    expect(wait).toHaveBeenCalledWith(LOST_ANSWER_RETRY_MS[0]);
    expect(LOST_ANSWER_RETRY_MS.reduce((a, b) => a + b, 0)).toBeLessThan(30_000);
  });

  it('retries a 409 (spent moments ago) and a 504, then gives the last answer', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(answer(409))
      .mockResolvedValueOnce(answer(504))
      .mockResolvedValueOnce(answer(409));

    expect((await refreshOnce(send, 'r1', () => Promise.resolve())).status).toBe(409);
    expect(send).toHaveBeenCalledTimes(LOST_ANSWER_RETRY_MS.length + 1);
  });

  it('throws the last error when no attempt is answered', async () => {
    const send = vi.fn().mockRejectedValue(new TypeError('down'));

    await expect(refreshOnce(send, 'r1', () => Promise.resolve())).rejects.toThrow('down');
  });

  it('does not retry an error that is no dropped connection', async () => {
    const send = vi.fn().mockRejectedValue(new Error('this browser cannot make requests'));

    await expect(refreshOnce(send, 'r1', () => Promise.resolve())).rejects.toThrow('cannot');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not retry an answer that says something: a refusal, a 502, or success', async () => {
    for (const status of [200, 401, 502]) {
      const send = vi.fn().mockResolvedValue(answer(status));
      expect((await refreshOnce(send, 'r1', () => Promise.resolve())).status).toBe(status);
      expect(send).toHaveBeenCalledTimes(1);
    }
  });

  it('waits with setTimeout when no wait is given', async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn().mockResolvedValueOnce(answer(409)).mockResolvedValueOnce(ok);
      const done = refreshOnce(send, 'r1');
      await vi.advanceTimersByTimeAsync(LOST_ANSWER_RETRY_MS[0]);
      expect(await done).toBe(ok);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the GM signed in when the retry brings the successor', async () => {
    let stored = 'r1';
    let calls = 0;
    const ports: CooPorts = {
      fetch: (url) => {
        if (url.endsWith('/api/auth/refresh') && (calls += 1) === 1) {
          return Promise.reject(new TypeError('connection dropped after COO spent r1'));
        }
        const body = {
          accessToken: 'a',
          refreshToken: 'r2',
          accessTokenExpiresAt: new Date(3_600_000).toISOString(),
        };
        return Promise.resolve({ status: 200, json: () => Promise.resolve(body) });
      },
      serverUrl: () => 'https://coo.test',
      refreshToken: () => stored,
      saveRefreshToken: (token) => Promise.resolve(void (stored = token)),
      now: () => 0,
      wait: () => Promise.resolve(),
    };

    expect(await new CooClient(ports).call('GET', '/api/x')).not.toBe('signed-out');
    expect(stored).toBe('r2');
  });
});
