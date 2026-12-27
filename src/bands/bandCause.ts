import type { SeenAttacker } from './attackerView.js';

/**
 * What changed an enemy's HP, in words for the GM's DM. Added 2026-09-15.
 *
 * ⛔ FROM THE PHASE 2 BRIEF: record EVERY HP change, with its cause when known ("Longsword crit from Lai,
 * fire resistance 5 applied"), and anything without a known cause as "manual change". Nothing may change
 * unrecorded.
 *
 * ⛔ THE GM'S EYES ONLY. A cause names weaknesses and resistances, which the public band must never
 * reveal. COO puts it on the DM line and never on the topic line.
 *
 * Read from PF2e's own damage-taken card, measured in pf2e 8.5.0's `applyDamage`: `flags.pf2e.origin`
 * is the item's `getOriginData()` (`{ actor, uuid }`), `appliedDamage.isHealing` says which way it went,
 * and the IWR applied is JSON in the card's `.iwr[data-applications]` as `{ category, type, adjustment }`.
 */
export const MANUAL_CAUSE = 'manual change';

/** What hit it, for the combat topic, and who, when players can see them; see `attackerView.ts`. */
export interface PublicCause {
  readonly text: string;
  readonly attacker: SeenAttacker;
  /** The item's name alone ("Cutlass"), or null when PF2e named none; the player-hit post words it itself. */
  readonly item: string | null;
}

/** Both readings of one HP change: the GM's, always, and the table's, when it may know. */
export interface BandCause {
  readonly gm: string;
  readonly shown: PublicCause | null;
  /** The Foundry chat card it was read from, so a later undo can be told as a reply to this hit's post. */
  readonly hitId?: string;
  /** The change took this hit (or healing) back, with PF2e's undo button; see `damageUndo.ts`. */
  readonly undone?: true;
}

/** COO refuses a longer cause, and a DM line that long is unreadable anyway. */
export const MAX_CAUSE_LENGTH = 200;

export interface IwrApplication {
  readonly category: string;
  readonly type: string;
  readonly adjustment: number;
}

export interface CauseFacts {
  readonly itemName: string | null;
  readonly actorName: string | null;
  readonly healing: boolean;
  readonly iwr: readonly IwrApplication[];
}

const capped = (text: string) =>
  text.length > MAX_CAUSE_LENGTH ? `${text.slice(0, MAX_CAUSE_LENGTH - 3)}...` : text;

/** "undone: Longsword from Lai", for the GM's DM and the HP history, still within COO's limit. */
export function undoneText(cause: Pick<BandCause, 'undone'>, text: string): string {
  return cause.undone === true ? capped(`undone: ${text}`) : text;
}

const signed = (value: number) => (value > 0 ? `+${String(value)}` : String(value));

/** "Longsword from Lai; resistance fire -5", "healed by Heal from Kyra", or "manual change". */
export function describeCause(facts: CauseFacts | null): string {
  if (facts === null) {
    return MANUAL_CAUSE;
  }
  const names = [facts.itemName, facts.actorName].filter((name): name is string => name !== null);
  const source = names.length === 0 ? null : names.join(' from ');
  const what = facts.healing
    ? source === null
      ? 'healing applied'
      : `healed by ${source}`
    : (source ?? 'damage applied');
  const iwr = facts.iwr.map((each) => `${each.category} ${each.type} ${signed(each.adjustment)}`);
  const text = iwr.length === 0 ? what : `${what}; ${iwr.join(', ')}`;
  return capped(text);
}

/**
 * What hit it, for the combat topic: "Turret Disintegrator from Changer", "healed by Heal from Kyra". Added
 * 2026-09-15, decided with Lewis. ⛔ NEVER the IWR, which only the GM may see, and null when PF2e named neither
 * the item nor who used it. Whether players may see the attacker at all is `attackerView.ts`'s call.
 */
export function describePublicCause(
  itemName: string | null,
  attackerName: string,
  healing: boolean
): string {
  const source = itemName === null ? attackerName : `${itemName} from ${attackerName}`;
  const text = healing ? `healed by ${source}` : source;
  return capped(text);
}
