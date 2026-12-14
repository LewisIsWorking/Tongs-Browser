import type { RoleGlobals } from '../automation/automationRole.js';
import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { BandReporter } from './BandReporter.js';
import { combatSubjects, subjectsForActor } from './bandTokens.js';
import { sharedBandPorts } from './bandPorts.js';
import { registerPlayerHitSetting, buildPlayerHits } from './startPlayerHits.js';
import { buildHpLog } from './startHpLog.js';
import { LOST_SESSION, NO_SESSION, registerSignInMenu } from './cooSignIn.js';
import { registerTelegramSignInMenu } from './telegramSignIn.js';
import { watchSignInLabel } from './signInLabel.js';
import type { SignInGlobals } from './cooSignIn.js';
import { readPartyCampaigns } from '../foundry/PartyAccess.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import { registerPartyCampaignsMenu } from './partyCampaignsMenu.js';
import type { PartyCampaignGlobals } from './partyCampaignsMenu.js';
import type { MenuSettings } from './settingsMenu.js';
import type { BandGlobals } from './bandTokens.js';
import { CooClient } from './CooClient.js';
import type { CooPorts } from './cooTypes.js';
import { activity, requestText } from './activityLog.js';
import { registerActivityMenu, startStatusHeartbeat, STATUS_PATH } from './tongsStatus.js';

/**
 * Health bands' settings, and connecting them to Foundry. Added 2026-09-14.
 *
 * ⛔ OFF UNTIL A PARTY HAS A CAMPAIGN. A combat whose player characters are in no party with a campaign
 * (Module Settings, Party campaigns) posts nothing; see `partyCampaign.ts`.
 *
 * ⛔ THE REFRESH TOKEN IS A CLIENT SETTING, hidden from the settings form: it lives in the GM's own browser
 * and is never synced to anyone. See `CooClient`.
 */
export const SERVER_SETTING = 'cooServerUrl';
export const REFRESH_SETTING = 'cooRefreshToken';
/**
 * 🩺 When and why COO last ended this browser's sign-in, kept beside it (2026-12-14). Lewis: "TONGs signed me out
 * again". The banner alone could not say whether COO refused the sign-in or the browser lost its site data, so a
 * page load with no sign-in now says which in the activity log and the status heartbeat (`signInHistory`).
 */
export const SIGN_OUT_SETTING = 'cooSignOut';
export const DEFAULT_SERVER = 'https://cooserver.duckdns.org';

export interface BandSettings {
  register(namespace: string, key: string, data: FoundrySettingRegistration): void;
  get(namespace: string, key: string): unknown;
  set(namespace: string, key: string, value: unknown): Promise<unknown>;
}

interface HooksLike {
  on(name: string, fn: (...args: never[]) => unknown): number;
  off(name: string, id: number): void;
}

export type StartGlobals = BandGlobals &
  RoleGlobals & {
    readonly game?: {
      readonly system?: { readonly id?: string };
      readonly world?: { readonly id?: string };
      readonly modules?: { get?(id: string): { readonly version?: string } | undefined };
    };
    readonly fetch?: CooPorts['fetch'];
    readonly fromUuidSync?: (uuid: string) => { readonly name?: string } | null | undefined;
    readonly ui?: {
      readonly notifications?: {
        warn?(message: string, options?: { permanent?: boolean }): unknown;
      };
    };
  };

export function registerBandSettings(settings: BandSettings): void {
  settings.register(MODULE_ID, SERVER_SETTING, {
    name: 'ComeOnOverUno server',
    hint: 'Where health bands are sent. Only change this for testing.',
    scope: 'client',
    config: true,
    type: String,
    default: DEFAULT_SERVER,
  });
  settings.register(MODULE_ID, REFRESH_SETTING, {
    name: 'ComeOnOverUno session',
    scope: 'client',
    config: false,
    type: String,
    default: '',
  });
  settings.register(MODULE_ID, SIGN_OUT_SETTING, {
    name: 'ComeOnOverUno last sign-out',
    scope: 'client',
    config: false,
    type: String,
    default: '',
  });
  registerPlayerHitSetting(settings);
}

export type MenuStartGlobals = SignInGlobals & PartyCampaignGlobals & { readonly game?: unknown };

/** The GM's buttons in the module settings: signing in (by code or by Telegram), and each party's campaign. */
export function registerBandMenus(
  settings: MenuSettings & { get?(namespace: string, key: string): unknown },
  client: CooClient,
  globals: MenuStartGlobals
): void {
  registerSignInMenu(settings, client, globals);
  registerTelegramSignInMenu(settings, client, globals);
  registerPartyCampaignsMenu(settings, globals, () =>
    readPartyCampaigns({ getGame: () => globals.game as FoundryGame | undefined })
  );
  /* 🩺 What Tongs has done, 2026-10-19: see tongsStatus.ts. */
  registerActivityMenu(settings, globals, activity, () => isSignedIn(settings));
  watchSignInLabel(globals.Hooks, () => isSignedIn(settings));
}

/** True when this browser keeps a ComeOnOverUno sign-in (not whether COO still honours it). */
export function isSignedIn(settings: { get?(namespace: string, key: string): unknown }): boolean {
  const value = settings.get?.(MODULE_ID, REFRESH_SETTING);
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * What this page load found, when it found no sign-in: COO ended one (when, and its answer), or this browser keeps
 * no trace of one, meaning it was never signed in here or its site data was cleared. Null when signed in.
 */
export function signInHistory(settings: {
  get?(namespace: string, key: string): unknown;
}): string | null {
  if (isSignedIn(settings)) {
    return null;
  }
  const last = settings.get?.(MODULE_ID, SIGN_OUT_SETTING);
  return typeof last === 'string' && last.trim() !== ''
    ? `Not signed in: ComeOnOverUno ended the sign-in at ${last.trim()}`
    : 'Not signed in, and this browser keeps no record of a sign-out: it was never signed in here, or its site data was cleared';
}

export function buildCooClient(settings: BandSettings, globals: StartGlobals): CooClient {
  const text = (key: string) => {
    const value = settings.get(MODULE_ID, key);
    return typeof value === 'string' ? value.trim() : '';
  };
  return new CooClient({
    fetch: async (url, init) => {
      if (globals.fetch === undefined) {
        throw new Error('this browser cannot make requests');
      }
      /* 🩺 Every request's path and answer, never its body or headers; the heartbeat's own are left out. */
      const logged = !url.includes(STATUS_PATH);
      try {
        const response = await globals.fetch(url, init);
        if (logged) activity.record('request', requestText(url, init.method, response.status));
        return response;
      } catch (error) {
        if (logged) activity.record('request', requestText(url, init.method, 'unreachable'));
        throw error;
      }
    },
    serverUrl: () => text(SERVER_SETTING) || DEFAULT_SERVER,
    refreshToken: () => text(REFRESH_SETTING),
    saveRefreshToken: async (token) => {
      await settings.set(MODULE_ID, REFRESH_SETTING, token);
    },
    now: () => Date.now(),
    version: () => globals.game?.modules?.get?.(MODULE_ID)?.version ?? 'unknown',
    /* Lasting, so a GM mid-fight cannot miss it: until they sign in again nothing reaches Telegram. */
    lostSession: (status) => {
      activity.record(
        'session',
        `ComeOnOverUno ended the sign-in (refresh answered ${String(status)})`
      );
      void Promise.resolve(
        settings.set(
          MODULE_ID,
          SIGN_OUT_SETTING,
          `${new Date().toISOString()} refresh answered ${String(status)}`
        )
      ).catch(() => undefined);
      globals.ui?.notifications?.warn?.(LOST_SESSION, { permanent: true });
    },
    noSession: () => {
      activity.record('session', 'Something tried to post, but this browser is not signed in');
      globals.ui?.notifications?.warn?.(NO_SESSION, { permanent: true });
    },
  });
}

export function startBands(
  hooks: HooksLike,
  settings: BandSettings,
  globals: StartGlobals,
  given: CooClient | null
): BandReporter {
  /* The sign-in menu's client when init built one: COO rotates refresh tokens, so they must be one. */
  const client = given ?? buildCooClient(settings, globals);
  const shared = sharedBandPorts(hooks, globals);
  const reporter = new BandReporter({
    ...shared,
    subjectsFor: (actor) => subjectsForActor(actor, globals),
    combatSubjects: () => combatSubjects(globals),
    post: async (campaign, post) => client.postBand(campaign, post),
  });

  /* ⭐ Hits on player characters, 2026-09-28: the same events, the same sign-in, reported beside the bands. */
  const hits = buildPlayerHits(settings, globals, client, shared);
  /* ❤️ Every HP and Stamina change on a player character, 2026-10-17: recorded in ComeOnOverUno, rises too. */
  const hpLog = buildHpLog(globals, client, shared);
  const failed = (what: string) => (error: unknown) => {
    logger.warn(`${what} failed: ${error instanceof Error ? error.message : String(error)}`);
  };
  hooks.on('updateActor', (actor: unknown, changes: unknown) => {
    reporter.onActorUpdated(actor, changes).catch(failed('Health bands'));
    hits.onActorUpdated(actor, changes).catch(failed('Player hits'));
    hpLog.onActorUpdated(actor, changes).catch(failed('HP log'));
  });
  for (const name of ['canvasReady', 'createCombatant', 'updateCombat']) {
    hooks.on(name, () => {
      reporter.seed();
      hits.seed();
      hpLog.seed();
    });
  }
  reporter.seed();
  const history = signInHistory(settings);
  if (history !== null) {
    activity.record('session', history);
  }
  startStatusHeartbeat(client, globals, {
    log: activity,
    signedIn: () => isSignedIn(settings),
    version: () => globals.game?.modules?.get?.(MODULE_ID)?.version ?? 'unknown',
    every: (run, ms) => setInterval(run, ms),
    later: (run, ms) => setTimeout(run, ms),
  });
  return reporter;
}
