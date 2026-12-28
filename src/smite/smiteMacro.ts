import { logger } from '../core/Logger.js';
import { channelSmite } from './channelSmite.js';
import type { SmiteOutcome } from './channelSmite.js';
import { smitesSpentBy } from './smiteEffect.js';
import type { SmiteMessage } from './smiteEffect.js';
import type { SmiteGlobals } from './smiteTypes.js';

/**
 * Where Channel Smite is found: the "Tongs Macros" compendium, and the module `api` call it runs. 2026-12-27.
 *
 * ⚠️ NOT put in every world's Macro Directory, unlike the breather and dual class macros: only a table using
 *    Clerics+ wants it. The command must stay equal to the pack's, held by `tests/unit/smiteMacro.test.ts`.
 */
export const SMITE_COMMAND =
  "const tongs = game.modules.get('tongs-browser');\n" +
  'if (tongs?.active && tongs.api?.channelSmite) tongs.api.channelSmite();\n' +
  "else ui.notifications.warn('Channel Smite needs the Tongs Browser module switched on.');";

export function smiteApi(globals: object): { channelSmite(): Promise<SmiteOutcome> } {
  return { channelSmite: async () => channelSmite(globals as SmiteGlobals) };
}

interface HooksLike {
  on(name: string, fn: (...args: never[]) => unknown): number;
}

interface HookGlobals {
  readonly game: {
    readonly user: { readonly id: string };
    readonly system: { readonly id: string };
  };
}

/** ⚠️ The roller's own browser takes the effect off, so each is deleted once however many are connected. */
export function startSmite(hooks: HooksLike, globals: object): void {
  hooks.on('createChatMessage', (message: SmiteMessage) => {
    const { user, system } = (globals as HookGlobals).game;
    if (message.author?.id !== user.id) {
      return;
    }
    for (const spent of smitesSpentBy(message, system.id)) {
      spent.delete().catch((error: unknown) => {
        logger.warn(
          `Channel Smite's effect was not removed: ${error instanceof Error ? error.message : String(error)}`
        );
      });
    }
  });
}
