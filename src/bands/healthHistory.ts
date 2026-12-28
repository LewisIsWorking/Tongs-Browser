import type { FoundryGame } from '../foundry/PartyAccess.js';
import type { CardPorts } from './bandPorts.js';
import type { DamageTakenMessage } from './causeWatch.js';
import { readDamageCard, sourceOf } from './damageUndo.js';
import type { DamageCard } from './damageUndo.js';
import type { StartGlobals } from './startBands.js';

/**
 * A player character's last few hits and heals, sent with each hit so the topic shows how they got here. Added
 * 2026-12-27.
 *
 * ⭐ LEWIS, 2026-12-27: "TONGs could post health history when damage is applied, including reverted damage with
 * cross through text or something."
 *
 * ⛔ PLAYER CHARACTERS ONLY, and the callers keep it so: the amounts an enemy took would let the table add up HP
 * it must never be told.
 *
 * ⛔ THIS FILE IS ON THE `check-document-access` BOUNDARY LIST, because it enumerates chat messages: GM only, and
 * `visible === true`, both failing closed. A source players may not see is left out by `shownFor`.
 *
 * ⚠️ Read from PF2e's damage cards, which know what was undone. A sheet edited by hand leaves no card, so it is
 * not here; the HP history on the wiki has it as "manual change".
 */
export interface HistoryEntry {
  readonly at: string;
  readonly amount: number;
  readonly healing: boolean;
  readonly undone: boolean;
  readonly attacker?: string;
  readonly weapon?: string;
}

/** COO refuses more, and a longer list buries the hit it is attached to. */
export const HISTORY_LENGTH = 6;

type ListedMessage = DamageTakenMessage & { readonly visible?: boolean };

/** Every damage card of one actor still in the chat log, oldest first; none at all for anybody but a GM. */
export function damageCardsOf(
  actorUuid: string,
  globals: StartGlobals
): { readonly message: DamageTakenMessage; readonly card: DamageCard }[] {
  const game = globals.game as
    | (FoundryGame & {
        readonly user?: { readonly isGM?: boolean };
        readonly messages?: { readonly contents?: readonly ListedMessage[] };
      })
    | undefined;
  if (game?.user?.isGM !== true) {
    return [];
  }
  const systemId = globals.game?.system?.id ?? '';
  return (game.messages?.contents ?? []).flatMap((message) => {
    const card = message.visible === true ? readDamageCard(message, systemId) : null;
    return card?.actorUuid === actorUuid ? [{ message, card }] : [];
  });
}

/** Oldest first, ending with the newest card. */
export function healthHistory(
  actorUuid: string,
  globals: StartGlobals,
  shownFor: CardPorts['shownFor']
): HistoryEntry[] {
  return damageCardsOf(actorUuid, globals)
    .slice(-HISTORY_LENGTH)
    .map(({ message, card }) => ({
      at: card.hitAt,
      amount: card.amount + card.soaked,
      healing: card.healing,
      undone: card.undone,
      ...sourceOf(shownFor(message, actorUuid)),
    }));
}

/** Nothing at all rather than an empty list, so a hit with no cards behind it posts as it always did. */
export function withHistory(entries: readonly HistoryEntry[]): {
  history?: readonly HistoryEntry[];
} {
  return entries.length === 0 ? {} : { history: entries };
}
