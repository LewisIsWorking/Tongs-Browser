import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { buildSavePorts } from '../deck/buildSavePorts.js';
import type { DeckGlobals } from '../deck/buildApplyPorts.js';
import { WORKBENCH, ruleOn } from '../welcome/variantRules.js';
import { damagePressFor } from './autoDamageRule.js';
import type { AttackMessage, AutoDamageUser, DamagePress, WhoAutoRolls } from './autoDamageRule.js';

/**
 * Rolling a Strike's damage as soon as it hits, by pressing the card's own button. Added 2026-12-25; which
 * hits, and why it exists, are in `autoDamageRule.ts`.
 *
 * ⭐ A WORLD SETTING, because the one it replaces was kept per browser and vanished on Lewis's other computer.
 *
 * ⚠️ ON FOR GMs BY DEFAULT, unlike the rest of this folder, because Lewis asked for it. It only rolls dice;
 * applying them still answers to the auto-apply settings, which stay off until a GM turns them on.
 */
export const AUTO_DAMAGE_SETTING = 'autoRollStrikeDamage';

/**
 * ⛔ PF2e DROPS A CARD CLICK WITHIN 500 ms OF THE LAST ONE, silently (`ChatCards`, read in 8.7.2), and that
 * includes the click on a chat card that rolled the attack. So every press waits this long first, one at a
 * time, which also spaces out two hits rolled together.
 */
export const PRESS_GAP_MS = 600;

interface SettingsLike {
  register(namespace: string, key: string, data: FoundrySettingRegistration): void;
  get(namespace: string, key: string): unknown;
}

interface HooksLike {
  on(name: string, fn: (...args: never[]) => unknown): number;
}

export interface AutoDamageGlobals {
  readonly game?: {
    readonly user?: AutoDamageUser & {
      readonly settings?: { readonly showDamageDialogs?: boolean };
    };
    readonly system?: { readonly id?: string };
    readonly modules?: { get(id: string): { readonly active?: boolean } | undefined };
  };
}

export function registerAutoDamageSetting(settings: SettingsLike): void {
  settings.register(MODULE_ID, AUTO_DAMAGE_SETTING, {
    name: 'Auto-roll damage when a Strike hits',
    hint:
      'Rolls the damage, or the critical damage, as soon as a Strike hits. It waits for you when a flat ' +
      'check comes first (a concealed or hidden target, or a dazzled attacker) and after a reroll.',
    scope: 'world',
    config: true,
    type: String,
    choices: { off: 'Off', gm: 'Strikes a GM rolls', everyone: "Everyone's Strikes" },
    default: 'gm',
  });
}

/** ⛔ Workbench's own auto-roll is about to roll this hit in this browser; two rolls would be two hits. */
export function workbenchRolls(settings: SettingsLike, globals: AutoDamageGlobals): boolean {
  if (
    globals.game?.modules?.get(WORKBENCH)?.active !== true ||
    !ruleOn(settings, WORKBENCH, 'autoRollDamageForStrike')
  ) {
    return false;
  }
  const allowed = settings.get(WORKBENCH, 'autoRollDamageAllow');
  return allowed === 'all' || allowed === (globals.game.user?.isGM === true ? 'gm' : 'players');
}

/** Presses the card's button as a click would. False when the card is gone or offers no such button. */
async function press(
  globals: AutoDamageGlobals,
  doc: Document,
  messageId: string,
  { outcome, secret }: DamagePress
): Promise<boolean> {
  const ports = buildSavePorts(globals as DeckGlobals, doc);
  const card = await ports.renderCard(messageId);
  const button = card?.querySelector(
    `button[data-action="strike-damage"][data-outcome="${outcome}"]`
  );
  if (!card || !button) {
    return false;
  }
  const detach = ports.attachHidden(card);
  try {
    /* ⚠️ Shift inverts PF2e's own "show damage dialogs", so it is held only when that is on. */
    const shiftKey = globals.game?.user?.settings?.showDamageDialogs === true;
    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey, ctrlKey: secret })
    );
  } finally {
    detach();
  }
  return true;
}

export function startAutoDamage(
  hooks: HooksLike,
  settings: SettingsLike,
  globals: AutoDamageGlobals,
  doc: Document
): void {
  let queue = Promise.resolve();
  hooks.on('createChatMessage', (message: AttackMessage) => {
    const game = globals.game;
    const who = settings.get(MODULE_ID, AUTO_DAMAGE_SETTING) as WhoAutoRolls;
    const wanted = damagePressFor(message, game?.system?.id ?? '', game?.user, who);
    if (wanted === null || workbenchRolls(settings, globals)) {
      return;
    }
    queue = queue
      .then(async () => new Promise<void>((resolve) => setTimeout(resolve, PRESS_GAP_MS)))
      .then(async () => {
        if (!(await press(globals, doc, message.id, wanted))) {
          logger.warn('Auto-roll damage: the attack card has no damage button to press.');
        }
      })
      .catch((error: unknown) => {
        logger.warn(
          `Auto-roll damage failed: ${error instanceof Error ? error.message : String(error)}`
        );
      });
  });
}
