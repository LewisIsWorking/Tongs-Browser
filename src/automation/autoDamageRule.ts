import type { StrikeMessage } from './strikeFacts.js';

/**
 * Whether a new attack card should have its damage rolled straight away. Added 2026-12-25.
 *
 * Lewis, 2026-12-25, after Fangerous's rapier hit in C06 and the card just sat there: "TONGs didn't auto
 * roll damage". Tongs never had. It applied damage somebody had rolled, and the rolling was PF2e Workbench's
 * "Autoroll damage for strikes that hit", a CLIENT setting: kept per browser, so lost on another computer.
 *
 * ⛔ THE ROLLER'S OWN BROWSER ONLY. Every browser hears the card; the author's is the one that rolls, so a
 * hit gets one damage roll however many GMs are on.
 */
export type WhoAutoRolls = 'off' | 'gm' | 'everyone';

/** What to press on the card: PF2e's own two buttons, by the `data-outcome` they carry. */
export interface DamagePress {
  readonly outcome: 'success' | 'critical-success';
  /** ⛔ A hidden attack's damage stays hidden: pressed with Ctrl, which PF2e reads as GM only. */
  readonly secret: boolean;
}

export interface AttackMessage extends StrikeMessage {
  readonly whisper?: readonly unknown[];
  readonly blind?: boolean;
}

export interface AutoDamageUser {
  readonly id?: string;
  readonly isGM?: boolean;
}

/**
 * ⛔ A FLAT CHECK COMES FIRST. A hit on a target that is concealed or hidden, or by an attacker who is dazzled
 * or blinded, may still miss, and with auto-apply on the damage would land before anyone rolled that check.
 */
const NEEDS_FLAT_CHECK: ReadonlySet<unknown> = new Set([
  'self:condition:blinded',
  'self:condition:dazzled',
  'target:condition:concealed',
  'target:condition:hidden',
  'target:condition:invisible',
  'target:condition:undetected',
]);

const PRESS_FOR: Readonly<Record<string, DamagePress['outcome']>> = {
  success: 'success',
  criticalSuccess: 'critical-success',
};

interface AttackContext {
  readonly type?: string;
  readonly outcome?: string | null;
  readonly isReroll?: boolean;
  readonly options?: readonly unknown[];
}

function mayRoll(who: WhoAutoRolls, user: AutoDamageUser): boolean {
  return who === 'everyone' || (who === 'gm' && user.isGM === true);
}

/**
 * ⚠️ A REROLL is left alone: PF2e replaces the old card with the new one, and the old hit's damage may be in
 * chat already, so rolling again could damage the target twice for one Strike.
 */
export function damagePressFor(
  message: AttackMessage,
  systemId: string,
  user: AutoDamageUser | undefined,
  who: WhoAutoRolls
): DamagePress | null {
  if (user?.id === undefined || message.author?.id !== user.id || !mayRoll(who, user)) {
    return null;
  }
  const flags = message.flags?.[systemId] as { readonly context?: AttackContext } | undefined;
  const context = flags?.context;
  if (context?.type !== 'attack-roll' || context.isReroll === true) {
    return null;
  }
  const outcome = PRESS_FOR[context.outcome ?? ''];
  if (outcome === undefined || context.options?.some((each) => NEEDS_FLAT_CHECK.has(each))) {
    return null;
  }
  const secret = message.blind === true || (message.whisper?.length ?? 0) > 0;
  /* ⚠️ A player's Ctrl-press rolls blind, hiding their own damage from them, so theirs is left to them. */
  return secret && user.isGM !== true ? null : { outcome, secret };
}
