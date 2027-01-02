import { MODULE_ID } from '../constants.js';
import { isCompanionSheet } from '../welcome/companionDocuments.js';
import type { WelcomeActor } from '../welcome/welcomeDocuments.js';
import { DUAL_FOR_FLAG } from './dualClassRequest.js';
import type { SheetFacts } from './dualClassResult.js';
import { dualClassOf } from './landDualClass.js';
import type { ClassLike } from './landDualClass.js';

/**
 * The character sheets dual class reads. Added 2026-10-12, and in `check:documents`' BOUNDARY because
 * `gmSheets` lists the world's actors, GM only, failing closed on `game.user.isGM !== true`.
 *
 * ⚠️ It no longer reads any user (2026-12-30): a player's request is finished in that player's own browser,
 *    so no GM's browser has to look for requests.
 */
export interface DualClassSheet {
  readonly name?: string | null;
  readonly type?: string;
  readonly isOwner?: boolean;
  readonly items?: { readonly contents?: readonly ClassLike[] };
}

/**
 * One character sheet as the checks read it, and whether THIS user owns it (a GM owns every sheet). ⛔ Owner
 * means Foundry's OWNER level: a sheet they can only observe is not theirs to change.
 */
export function dualClassSheet(actor: DualClassSheet | undefined): SheetFacts | null {
  if (actor?.type !== 'character') {
    return null;
  }
  /* 2026-10-20: any dual class already there, the community macro's included, so it gets no second one. */
  const dual = dualClassOf(actor.items?.contents);
  const dualFor = dual?.getFlag?.(MODULE_ID, DUAL_FOR_FLAG);
  return {
    name: actor.name ?? 'That character',
    owned: actor.isOwner === true,
    ...(dual === undefined ? {} : { dualClass: dual.name ?? 'a dual class' }),
    ...(typeof dualFor === 'string' ? { dualFor } : {}),
  };
}

/** What `gmSheets` reads: the GM's own user and the world's actors. */
export interface GmSheetGame {
  readonly user?: { readonly isGM?: boolean };
  readonly actors?: { readonly contents?: readonly WelcomeActor[] };
}

/**
 * GM only (2026-12-08): every counted character sheet in the world, for the GM to pick from. A GM sees
 * every sheet anyway; a player's browser gets nothing.
 */
export function gmSheets(game: GmSheetGame | undefined): { id: string; name: string }[] {
  if (game?.user?.isGM !== true) {
    return [];
  }
  return (game.actors?.contents ?? []).flatMap((actor) =>
    actor.type === 'character' && actor.id !== null && !isCompanionSheet(actor)
      ? [{ id: actor.id, name: actor.name ?? 'A character' }]
      : []
  );
}
