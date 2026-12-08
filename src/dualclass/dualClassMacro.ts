import { automationRole } from '../automation/automationRole.js';
import type { RoleGlobals } from '../automation/automationRole.js';
import { MODULE_ID } from '../constants.js';
import { DUAL_CLASS_EVENT } from './startDualClassPlayer.js';

/**
 * "Coo PF2e/SF2e Dual Class Item Creator" in every world's Macro Directory, and the module API call behind it.
 * Added 2026-12-08; named by Lewis the same day, the same name COO's nightly copy carries.
 *
 * Lewis, mid-fight in C05: "There's no macro for Dual class from TONGs only from workbench". COO's nightly job
 * adds the community macro only to CLOSED worlds, so a world that is always running never got it, and the
 * tray button was the only way in. This macro opens the same window from the Macro Directory: a player's
 * request, or the GM's own (`startDualClassGm.ts`). The "Tongs Macros" compendium carries it too, and its
 * command must stay equal to DUAL_CLASS_COMMAND.
 *
 * ⭐ Made again WHENEVER it is missing (unlike the breather macro, which is made once): Lewis wants it there.
 *    Found by our flag, by its name, or as COO's own managed copy (`flags.coo.managed = "dual-class"`, which
 *    opens this same window when Tongs is on), so a world only ever has ONE dual class macro.
 * ⚠️ Only the active full GM's browser makes it, so two GMs online make one.
 */
export const DUAL_CLASS_TITLE = 'Coo PF2e/SF2e Dual Class Item Creator';
const MACRO_FLAG = 'dualClassMacro';
/** COO's nightly copy (ComeOnOverUno infra/foundry/provisioner/dual-class.mjs `MACRO_FLAG`). */
const COO_MACRO_FLAG = 'dual-class';

export const DUAL_CLASS_COMMAND =
  "const tongs = game.modules.get('tongs-browser');\n" +
  'if (tongs?.active && tongs.api?.openDualClass) tongs.api.openDualClass();\n' +
  "else ui.notifications.warn('Dual class needs the Tongs Browser module switched on.');";

interface MacroLike {
  readonly name?: string;
  getFlag?(scope: string, key: string): unknown;
}

interface MacroClass {
  create?(data: object): Promise<unknown>;
}

export type DualClassMacroGlobals = RoleGlobals & {
  readonly game?: RoleGlobals['game'] & {
    readonly system?: { readonly id?: string };
    readonly macros?: { find?(test: (macro: MacroLike) => boolean): MacroLike | undefined };
  };
  readonly document?: { dispatchEvent?(event: Event): boolean };
  readonly Macro?: MacroClass & { readonly implementation?: MacroClass };
};

/** The module `api`'s call: opens "Dual class…" in this browser, for a player or a GM. */
export function dualClassApi(globals: object): { openDualClass(): void } {
  return {
    openDualClass: () => {
      (globals as DualClassMacroGlobals).document?.dispatchEvent?.(new Event(DUAL_CLASS_EVENT));
    },
  };
}

/** Makes the macro if this browser should and it is missing; true when it made one. */
export async function ensureDualClassMacro(globals: DualClassMacroGlobals): Promise<boolean> {
  const game = globals.game;
  const system = game?.system?.id;
  if (automationRole(globals) !== 'act' || (system !== 'pf2e' && system !== 'sf2e')) {
    return false;
  }
  const existing = game?.macros?.find?.(
    (macro) =>
      macro.getFlag?.(MODULE_ID, MACRO_FLAG) === true ||
      macro.getFlag?.('coo', 'managed') === COO_MACRO_FLAG ||
      macro.name === DUAL_CLASS_TITLE
  );
  const macro = globals.Macro?.implementation ?? globals.Macro;
  if (existing !== undefined || macro?.create === undefined) {
    return false;
  }
  await macro.create({
    name: DUAL_CLASS_TITLE,
    type: 'script',
    scope: 'global',
    img: `systems/${system}/icons/spells/guidance.webp`,
    command: DUAL_CLASS_COMMAND,
    ownership: { default: 1 },
    flags: { [MODULE_ID]: { [MACRO_FLAG]: true } },
  });
  return true;
}
