import type { BandPost, CooPorts, CooResponse, PostOutcome } from './cooTypes.js';
import { REFUSED, refreshOnce } from './refreshRetry.js';
import { topicOutcome } from './topicOutcome.js';

interface Tokens {
  readonly accessToken?: unknown;
  readonly refreshToken?: unknown;
  readonly accessTokenExpiresAt?: unknown;
}

/** A minute's margin, so a token about to expire is refreshed rather than sent and refused. */
const EARLY_MS = 60_000;

/**
 * The header carrying a helper visit's key (2026-12-08). COO's helper GM is a hidden browser on COO's own server that
 * no GM ever signed in, so a hit it applied for a player posted no band (C05, Lewis: "I want the health bands to
 * post!"). COO now hands each visit a key that lets it post bands, hits, HP and breathers for that visit only.
 */
export const VISIT_HEADER = 'X-Tongs-Visit';

/** What the COO app's list of signed-in devices calls this session, after "Paired: ". */
export const PAIRED_DEVICE_NAME = 'Tongs Browser';

/**
 * Talking to the ComeOnOverUno server from the GM's browser. Added 2026-09-14.
 *
 * ⛔ NO SECRET LIVES IN THIS FILE. Foundry sends a module's code to every player. Decided with Lewis: the
 * GM signs in to COO once, and only the REFRESH token is kept, in a client setting that exists in that
 * one browser. Since 2026-10-14 the sign-in is a one-time PAIRING CODE from the COO app (Settings, Pair a
 * device), because COO accounts no longer have passwords. The COO endpoint requires the Admin role.
 *
 * ⚠️ COO ROTATES REFRESH TOKENS, so two refreshes at once would spend the same token twice and the second
 * would sign the GM out. Every refresh goes through one shared in-flight promise.
 */
export class CooClient {
  private readonly ports: CooPorts;
  private access: { token: string; expiresAt: number } | null = null;
  private refreshing: Promise<string | null> | null = null;
  /** The GM has been told this sign-in is gone, by `lostSession` or `noSession`; cleared by a sign-in. */
  private told = false;
  /** COO's helper visit key, used only while this browser keeps no sign-in of its own. */
  private visitKey: string | null = null;
  private sending = 0;

  public constructor(ports: CooPorts) {
    this.ports = ports;
  }

  /**
   * COO's helper GM, for one visit: posts go out with this key instead of a sign-in (see `VISIT_HEADER`). A GM's
   * own sign-in, when this browser has one, still wins. Kept in memory only, so it ends with the page.
   */
  public useVisitKey(key: unknown): void {
    this.visitKey = typeof key === 'string' && key.trim() !== '' ? key.trim() : null;
  }

  /** Calls still waiting on COO's answer: the helper GM stays until they are done. */
  public get pending(): number {
    return this.sending;
  }

  /** True when COO accepted the pairing code and a refresh token was kept. */
  public async pair(code: string): Promise<boolean> {
    const response = await this.send('/api/auth/pair', { code, deviceName: PAIRED_DEVICE_NAME });
    return response.status === 200 && (await this.keep((await response.json()) as Tokens)) !== null;
  }

  public async postBand(campaign: string, post: BandPost): Promise<PostOutcome> {
    const path = `/api/pathwars/campaigns/${encodeURIComponent(campaign)}/combat-band`;
    const outcome = await topicOutcome(await this.call('POST', path, post), 'announced');
    /* ⚠️ COO says announced: false for a band it was not asked to announce, too. */
    return outcome === 'refused' && !post.announce ? 'sent' : outcome;
  }

  /**
   * One call as the signed-in GM. ⚠️ A 401 refreshes ONCE and retries: an access token can expire between the
   * check and the call. `signed-out` when there is no session to refresh.
   */
  public async call(
    method: 'GET' | 'POST',
    path: string,
    body?: object
  ): Promise<CooResponse | 'signed-out'> {
    this.sending += 1;
    try {
      return await this.callOnce(method, path, body);
    } finally {
      this.sending -= 1;
    }
  }

  private async callOnce(
    method: 'GET' | 'POST',
    path: string,
    body?: object
  ): Promise<CooResponse | 'signed-out'> {
    const stamp = (): object | undefined =>
      body === undefined
        ? undefined
        : { ...body, tongsVersion: this.ports.version?.() ?? 'unknown' };
    if (this.visitKey !== null && this.ports.refreshToken() === '') {
      const response = await this.send(path, stamp(), undefined, method, {
        [VISIT_HEADER]: this.visitKey,
      });
      return response.status === 401 ? 'signed-out' : response;
    }
    for (const attempt of [1, 2]) {
      const token = await this.accessToken(attempt === 2);
      if (token === null) {
        return 'signed-out';
      }
      /* ⚠️ Added 2026-09-16 at Lewis's request: COO shows the version in its messages, for debugging. */
      const response = await this.send(path, stamp(), token, method);
      if (response.status !== 401) {
        return response;
      }
    }
    return 'signed-out';
  }

  /** One call with no session, from any player's browser: only for endpoints that trust nothing sent. */
  public async tell(path: string, body: object): Promise<number> {
    return (await this.send(path, body)).status;
  }

  private async accessToken(forceRefresh: boolean): Promise<string | null> {
    if (
      !forceRefresh &&
      this.access !== null &&
      this.access.expiresAt - EARLY_MS > this.ports.now()
    ) {
      return this.access.token;
    }
    this.refreshing ??= this.refresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async refresh(): Promise<string | null> {
    const refreshToken = this.ports.refreshToken();
    if (refreshToken === '') {
      if (!this.told) {
        this.told = true;
        this.ports.noSession?.();
      }
      return null;
    }
    const response = await refreshOnce(
      (body) => this.send('/api/auth/refresh', body),
      refreshToken,
      this.ports.wait
    );
    if (response.status !== 200) {
      this.access = null;
      /* ⚠️ Only a refusal ends the sign-in: a 502 while COO redeploys says nothing about the token. */
      if (REFUSED.has(response.status)) {
        await this.ports.saveRefreshToken('');
        this.told = true;
        this.ports.lostSession?.(response.status);
      }
      return null;
    }
    return this.keep((await response.json()) as Tokens);
  }

  /** The new access token once both tokens are kept, or null when COO's answer lacks them. */
  private async keep(tokens: Tokens): Promise<string | null> {
    const { accessToken, refreshToken, accessTokenExpiresAt } = tokens;
    if (typeof accessToken !== 'string' || typeof refreshToken !== 'string') {
      return null;
    }
    const expiresAt =
      typeof accessTokenExpiresAt === 'string' ? Date.parse(accessTokenExpiresAt) : NaN;
    this.access = { token: accessToken, expiresAt: Number.isNaN(expiresAt) ? 0 : expiresAt };
    this.told = false;
    await this.ports.saveRefreshToken(refreshToken);
    return accessToken;
  }

  private async send(
    path: string,
    body: object | undefined,
    token?: string,
    method = 'POST',
    extra: Record<string, string> = {}
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...extra };
    if (token !== undefined) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return this.ports.fetch(`${this.ports.serverUrl().replace(/\/+$/, '')}${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
}
