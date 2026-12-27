import { automationRole } from '../automation/automationRole.js';
import type { RoleGlobals } from '../automation/automationRole.js';
import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { harmDie, harmPool } from './harmPool.js';
import type { WardenLike } from './harmPool.js';
import { usePower } from './harmPowers.js';
import type { PowerGlobals } from './harmPowers.js';
import { HarmWindow } from './HarmWindow.js';

/**
 * The "Harm Charges" macro, and the module API call behind it. Added 2026-12-27.
 *
 * It opens the window for the selected token, else the user's assigned character, as PF2e's own macros pick.
 * The "Tongs Macros" compendium ships it, and its command must stay equal to HARM_COMMAND. A world with a
 * character who has harm charges also gets it in its Macro Directory, made by the active full GM's browser
 * whenever it is missing, because that is where players look.
 *
 * ⚠️ In `check:documents`' BOUNDARY: it looks through `game.actors` only in the acting GM's browser, for whether
 *    any has harm charges, and shows nobody anything.
 */
export const HARM_TITLE = 'Harm Charges';
const MACRO_FLAG = 'harmCharges';

export const HARM_COMMAND =
  "const tongs = game.modules.get('tongs-browser');\n" +
  'if (tongs?.active && tongs.api?.openHarmCharges) tongs.api.openHarmCharges();\n' +
  "else ui.notifications.warn('Harm Charges needs the Tongs Browser module switched on.');";

export const NO_WARDEN =
  'Select the token of a character who has harm charges first (a spellcasting entry whose only spell is Harm).';

interface MacroLike {
  readonly name?: string;
  getFlag?(scope: string, key: string): unknown;
}

interface MacroClass {
  create?(data: object): Promise<unknown>;
}

export type HarmGlobals = RoleGlobals &
  PowerGlobals & {
    readonly game?: RoleGlobals['game'] & {
      readonly user?: {
        readonly character?: unknown;
        getActiveTokens?(): readonly { readonly actor?: unknown }[];
      };
      readonly actors?: Iterable<unknown>;
      readonly macros?: { find?(test: (macro: MacroLike) => boolean): MacroLike | undefined };
    };
    readonly document?: Document;
    readonly ui?: { readonly notifications?: { warn?(message: string): unknown } };
    readonly Macro?: MacroClass & { readonly implementation?: MacroClass };
  };

/** The selected character with harm charges that this user may change, else their own; null for neither. */
function chosenWarden(globals: HarmGlobals): WardenLike | null {
  const user = globals.game?.user;
  const actors = [
    ...(user?.getActiveTokens?.() ?? []).map((token) => token.actor),
    user?.character,
  ] as (WardenLike | null | undefined)[];
  return actors.find((actor) => actor?.isOwner === true && harmPool(actor) !== null) ?? null;
}

let open: HarmWindow | null = null;

export function openHarmCharges(globals: HarmGlobals): boolean {
  const actor = chosenWarden(globals);
  if (actor === null || globals.document === undefined) {
    globals.ui?.notifications?.warn?.(NO_WARDEN);
    return false;
  }
  open?.close();
  const show = (note?: string): void => {
    const pool = harmPool(actor);
    if (pool === null) {
      window.close();
      return;
    }
    window.show({
      name: actor.name ?? 'A character',
      pool,
      die: harmDie(actor),
      ...(note === undefined ? {} : { note }),
    });
  };
  const window = new HarmWindow(globals.document, (power) => {
    usePower(actor, power, globals)
      .then((problem) => {
        show(problem ?? undefined);
      })
      .catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        logger.warn(`Harm charges failed: ${reason}`);
        show(`That did not work: ${reason}`);
      });
  });
  open = window;
  show();
  return true;
}

/** What the module's `api` gains: the macro's one call. */
export function harmApi(globals: object): { openHarmCharges(): boolean } {
  return { openHarmCharges: () => openHarmCharges(globals) };
}

/** Makes the macro if this browser should and it is missing; true when it made one. */
export async function ensureHarmMacro(globals: HarmGlobals): Promise<boolean> {
  const game = globals.game;
  const macro = globals.Macro?.implementation ?? globals.Macro;
  if (
    automationRole(globals) !== 'act' ||
    macro?.create === undefined ||
    ![...(game?.actors ?? [])].some((actor) => harmPool(actor) !== null) ||
    game?.macros?.find?.(
      (each) => each.getFlag?.(MODULE_ID, MACRO_FLAG) === true || each.name === HARM_TITLE
    ) !== undefined
  ) {
    return false;
  }
  await macro.create({
    name: HARM_TITLE,
    type: 'script',
    scope: 'global',
    img: 'icons/svg/skull.svg',
    command: HARM_COMMAND,
    ownership: { default: 1 },
    flags: { [MODULE_ID]: { [MACRO_FLAG]: true } },
  });
  return true;
}

export function startHarmMacro(globals: HarmGlobals): void {
  ensureHarmMacro(globals).catch((error: unknown) => {
    logger.warn(
      `The harm charges macro was not made: ${error instanceof Error ? error.message : String(error)}`
    );
  });
}
