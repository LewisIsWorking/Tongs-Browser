import { logger } from '../core/Logger.js';
import { readGmPresence } from '../foundry/DesignatedGm.js';
import type { GmGame } from '../foundry/DesignatedGm.js';
import { dualClassImage } from './buildDualClass.js';
import type { ChoiceGame } from './classChoices.js';
import { answerDualClass, dualClassSheet, pendingDualClasses } from './dualClassDocuments.js';
import type { DualClassGame } from './dualClassDocuments.js';
import { DualClassRequests } from './DualClassRequests.js';
import type { LoadedClass } from './DualClassRequests.js';
import { startClassFeatChoices } from './startClassFeatChoices.js';
import type { ClassFeatChoiceGlobals } from './startClassFeatChoices.js';
import { ensureDualClassMacro } from './dualClassMacro.js';
import type { DualClassMacroGlobals } from './dualClassMacro.js';
import { startDualClassGm } from './startDualClassGm.js';
import { startDualClassPlayer } from './startDualClassPlayer.js';
import type { DualClassPlayerGlobals } from './startDualClassPlayer.js';

/**
 * Dual class, started at `ready`: the GM's side in a GM's browser, the player's side in a player's.
 * Added 2026-10-12; the GM's rules are in `DualClassRequests.ts`, the player's in `startDualClassPlayer`.
 *
 * ⚠️ No setting. Lewis wants it in every world, and a player who never presses "Dual class…" never
 *    writes a request, so the GM's side wakes on `updateUser`, finds nothing, and does nothing.
 */
export type DualClassGlobals = DualClassPlayerGlobals & {
  readonly game?: DualClassGame &
    GmGame &
    ChoiceGame & {
      readonly packs?: { get(key: string): object | undefined };
    };
  readonly fromUuid?: (uuid: string) => Promise<unknown>;
};

interface ClassDocument {
  readonly type?: string;
  readonly name?: string;
  toObject?(): { readonly system?: unknown };
}

export function startDualClass(
  hooks: { on(name: string, fn: () => unknown): unknown },
  globals: DualClassGlobals,
  doc: Document
): void {
  /* 2026-11-23: a dual class's "class feat of your class" questions offer both classes, in every browser. */
  startClassFeatChoices(globals as ClassFeatChoiceGlobals);
  startDualClassPlayer(hooks, globals, doc);
  const game = (): DualClassGlobals['game'] => globals.game;
  if (game()?.user?.isGM !== true) {
    return;
  }
  const requests = new DualClassRequests({
    isDesignatedGm: () => readGmPresence({ getGame: game }).isMe,
    pending: () => pendingDualClasses(game()),
    /* A GM owns every sheet; only the GM's own window (startDualClassGm) asks with a GM's id. */
    sheet: (actorId, userId) => {
      const found = dualClassSheet(game(), actorId, userId);
      return found !== null && userId === game()?.user?.id ? { ...found, owned: true } : found;
    },
    packPresent: (key) => game()?.packs?.get(key) !== undefined,
    loadClass: async (uuid) => loadClass(globals, uuid),
    img: () => dualClassImage(game()?.system?.id ?? 'pf2e'),
    answer: async (userId, result) => answerDualClass(game(), userId, result),
    tellGm: (text) => globals.ui?.notifications?.info?.(text),
  });
  const run = (): void => {
    requests.serve().catch((error: unknown) => {
      logger.warn(
        `Dual class requests failed: ${error instanceof Error ? error.message : String(error)}`
      );
    });
  };
  hooks.on('updateUser', run);
  hooks.on('userConnected', run);
  run();
  startDualClassGm(globals, doc, requests);
  /* 2026-12-08: the Macro Directory entry, made again whenever it is missing. See dualClassMacro.ts. */
  ensureDualClassMacro(globals as DualClassMacroGlobals).catch((error: unknown) => {
    logger.warn(
      `The dual class macro was not made: ${error instanceof Error ? error.message : String(error)}`
    );
  });
}

/** ⚠️ The SOURCE (`toObject`), not the prepared document, so derived values never become the item's. */
async function loadClass(globals: DualClassGlobals, uuid: string): Promise<LoadedClass | null> {
  const found = (await globals.fromUuid?.(uuid)) as ClassDocument | null | undefined;
  const system = found?.toObject?.().system;
  if (typeof found?.name !== 'string' || typeof system !== 'object' || system === null) {
    return null;
  }
  return { type: found.type ?? '', name: found.name, system: system as LoadedClass['system'] };
}
