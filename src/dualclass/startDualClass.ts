import { logger } from '../core/Logger.js';
import { dualClassImage } from './buildDualClass.js';
import { dualClassSheet } from './dualClassDocuments.js';
import type { DualClassSheet } from './dualClassDocuments.js';
import { ensureDualClassMacro } from './dualClassMacro.js';
import type { DualClassMacroGlobals } from './dualClassMacro.js';
import type { DualClassPorts, LoadedClass } from './dualClassResult.js';
import { giveDualClass } from './giveDualClass.js';
import type { ActorOf } from './giveDualClass.js';
import type { LandingActor } from './landDualClass.js';
import { startClassFeatChoices } from './startClassFeatChoices.js';
import type { ClassFeatChoiceGlobals } from './startClassFeatChoices.js';
import { startDualClassWindow } from './startDualClassWindow.js';
import type { DualClassWindowGlobals } from './startDualClassWindow.js';
import { startWaitingDualClass } from './startWaitingDualClass.js';
import type { WaitingMe } from './startWaitingDualClass.js';

/**
 * Dual class, started at `ready` in every browser. Added 2026-10-12; since 2026-12-30 whoever asks gets it
 * at once, from their own browser (`giveDualClass.ts`).
 *
 * ⚠️ No setting. Lewis wants it in every world, and nothing happens until somebody presses "Dual class…".
 */
export type DualClassGlobals = DualClassWindowGlobals & {
  readonly game?: {
    readonly user?: WaitingMe;
    readonly system?: { readonly id?: string };
    readonly packs?: { get(key: string): object | undefined };
    readonly actors?: { get(id: string): (LandingActor & DualClassSheet) | undefined };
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
  const game = (): DualClassGlobals['game'] => globals.game;
  const actorOf: ActorOf = (id) => game()?.actors?.get(id);
  const ports: DualClassPorts = {
    sheet: (actorId) => dualClassSheet(game()?.actors?.get(actorId)),
    packPresent: (key) => game()?.packs?.get(key) !== undefined,
    loadClass: async (uuid) => loadClass(globals, uuid),
    img: () => dualClassImage(game()?.system?.id ?? 'pf2e'),
  };
  const show = startDualClassWindow(globals, doc, async (request) =>
    giveDualClass(request, ports, actorOf)
  );
  if (game()?.user?.isGM !== true) {
    startWaitingDualClass(hooks, { me: () => game()?.user, ports, actorOf, show });
    return;
  }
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
