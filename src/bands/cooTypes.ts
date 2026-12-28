/** The shapes CooClient talks in: its ports, COO's answer, and one health band (moved out 2026-12-08). */

export interface CooPorts {
  readonly fetch: (
    url: string,
    init: { method: string; headers: Record<string, string>; body?: string }
  ) => Promise<{ status: number; json: () => Promise<unknown> }>;
  readonly serverUrl: () => string;
  readonly refreshToken: () => string;
  readonly saveRefreshToken: (token: string) => Promise<void>;
  readonly now: () => number;
  /** Waits before retrying a refresh whose answer may be lost; `setTimeout` when left out. */
  readonly wait?: (ms: number) => Promise<void>;
  /** The installed Tongs version, stamped on every signed-in post so a message shows what sent it. */
  readonly version?: () => string;
  /**
   * COO refused the kept sign-in, so nothing posts until the GM signs in again. Called once per loss.
   * ⚠️ Added 2026-10-13: on C06 a COO web logout ended this session and the wipe below was silent, so a
   * whole fight's hits never reached Telegram and nobody knew.
   */
  readonly lostSession?: (status: number) => void;
  /**
   * Something tried to post with no kept sign-in at all. Called once until a sign-in works.
   * ⚠️ Added 2026-10-17: after a page reload a lost sign-in left nothing to refuse, so hits went unheard.
   */
  readonly noSession?: () => void;
}

export interface CooResponse {
  readonly status: number;
  json(): Promise<unknown>;
}

/** One health band, as Tongs posts it to ComeOnOverUno's combat-band endpoint (CooClient.postBand). */
export interface BandPost {
  readonly name: string;
  readonly segments: number;
  readonly word: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly announce: boolean;
  /**
   * The HP last told for this token, for the GM's DM only ("3 → 2/16 HP"). Absent for a token never seen
   * before. Added 2026-10-07: whether Kreski's 2/16 should have reached the topic hung on this number.
   */
  readonly previousHp?: number;
  /** The Foundry chat card this came from, so COO can reply to this post if the hit is undone. */
  readonly hitId?: string;
  /** For the GM's DM only; COO never puts it on the public line. */
  readonly cause: string;
  /** What hit it, for the topic; present only when players can see the attacker (`attackerView.ts`). */
  readonly publicCause?: string;
  readonly attackerImage?: string;
  /** Present only when players can see the creature's name (`bandSubject.ts`). */
  readonly targetImage?: string;
}

/** `refused`: COO took it, but Telegram did not take the message; see `topicOutcome.ts`. */
export type PostOutcome = 'sent' | 'refused' | 'signed-out' | 'failed';
