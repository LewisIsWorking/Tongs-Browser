import { MODULE_ID } from '../constants.js';

/**
 * 🩺 When and why COO last ended this browser's sign-in, kept beside it (2026-12-14). Lewis: "TONGs signed me out
 * again". The "not signed in" banner alone could not say whether COO refused the sign-in or the browser lost its
 * site data, so a page load with no sign-in now says which, in the activity log and so in the status heartbeat.
 *
 * Holds a time and COO's answer only, never a token.
 */
export const SIGN_OUT_SETTING = 'cooSignOut';

interface HistorySettings {
  register(namespace: string, key: string, data: object): void;
  set(namespace: string, key: string, value: unknown): Promise<unknown>;
}

export function registerSignOutSetting(settings: HistorySettings): void {
  settings.register(MODULE_ID, SIGN_OUT_SETTING, {
    name: 'ComeOnOverUno last sign-out',
    scope: 'client',
    config: false,
    type: String,
    default: '',
  });
}

/**
 * Keeps when COO refused the sign-in and what it answered, and returns the activity line saying so. Never throws:
 * losing the note loses nothing else.
 */
export function noteSignOut(settings: HistorySettings, status: number, now = new Date()): string {
  const answer = `refresh answered ${String(status)}`;
  void Promise.resolve(
    settings.set(MODULE_ID, SIGN_OUT_SETTING, `${now.toISOString()} ${answer}`)
  ).catch(() => undefined);
  return `ComeOnOverUno ended the sign-in (${answer})`;
}

/**
 * What this page load found, when it found no sign-in: COO ended one (when, and its answer), or this browser keeps
 * no trace of one, meaning it was never signed in here or its site data was cleared. Null when signed in.
 */
export function signInHistory(
  settings: { get?(namespace: string, key: string): unknown },
  signedIn: boolean
): string | null {
  if (signedIn) {
    return null;
  }
  const last = settings.get?.(MODULE_ID, SIGN_OUT_SETTING);
  return typeof last === 'string' && last.trim() !== ''
    ? `Not signed in: ComeOnOverUno ended the sign-in at ${last.trim()}`
    : 'Not signed in, and this browser keeps no record of a sign-out: it was never signed in here, or its site data was cleared';
}
