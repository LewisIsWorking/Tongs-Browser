import type { CooResponse } from './cooTypes.js';

/** The refresh answers that mean COO no longer accepts the kept token. */
export const REFUSED = new Set([400, 401, 403]);

/**
 * 🔁 Retrying a refresh whose answer never arrived, 2026-12-14. Lewis: "TONGs signed me out again". COO may have spent
 * the token and sent its successor into a dropped connection (a reload, a redeploy, a full disk). Tongs used to keep
 * the old token and present it an hour later, which COO reads as a stolen copy and ends the sign-in. COO forgives a
 * repeat for 30 seconds, so the retries all land inside that window and say `lostAnswer`: COO then hands out a fresh
 * successor instead of answering 409. A 409 means exactly that (spent moments ago), a 504 may, and a failed fetch (TypeError) may.
 */
export const LOST_ANSWER_RETRY_MS = [2_000, 8_000] as const;
const ANSWER_MAYBE_LOST = new Set([409, 504]);

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** One refresh, retried inside COO's 30-second window while its answer may have been lost. */
export async function refreshOnce(
  send: (body: object) => Promise<CooResponse>,
  refreshToken: string,
  wait: (ms: number) => Promise<void> = sleep
): Promise<CooResponse> {
  let body: object = { refreshToken };
  for (const delay of LOST_ANSWER_RETRY_MS) {
    try {
      const response = await send(body);
      if (!ANSWER_MAYBE_LOST.has(response.status)) {
        return response;
      }
    } catch (error) {
      /* A dropped connection is a TypeError (the fetch standard); anything else is no lost answer. */
      if (!(error instanceof TypeError)) {
        throw error;
      }
    }
    await wait(delay);
    body = { refreshToken, lostAnswer: true };
  }
  return send(body);
}
