import type { PublicCause } from './bandCause.js';
import type { HistoryEntry } from './healthHistory.js';
import type { TokenView } from './bandSubject.js';

/**
 * Whether an HP change on a token is a hit on a player character worth telling the table. Added 2026-09-28.
 *
 * ⭐ DECIDED WITH LEWIS, 2026-09-28: when a player character takes damage in a fight, the campaign's combat
 * topic hears "Arktos takes 12 from Captain Vex's cutlass. 31/43 HP", with the character's picture.
 *
 * ⛔ THE EXACT NUMBERS ARE PUBLIC HERE, unlike an enemy's band: a player character's HP is the table's own
 * business. Who dealt it is still told only when players can see the attacker (`attackerView.ts`).
 *
 * ⚠️ "Player character" is `type: "character"`, never "owned by a player": since the move to the
 * self-hosted Foundry every character is unowned until a GM reassigns it.
 *
 * ⚠️ STAMINA COUNTS (2026-10-07): with PF2e's Stamina variant a hit spends Stamina Points first, so the
 * damage is the fall in HP and SP together, and the post carries the SP left beside the HP.
 *
 * ⚠️ TEMPORARY HP COUNTS TOO (Lewis, 2026-12-28: "TONGs should post for temp hit points"). It is spent before
 * either, so 2 fire damage on Allisee's last 2 changed only `hp.temp` and the topic heard nothing. But it also
 * goes when its effect ends, so a fall in it alone is a hit only when PF2e posted a damage card (`withCause`).
 * Any other change of it is posted with a damage of 0, which COO words as gaining or losing Temporary HP.
 *
 * Pure: the views and the health remembered before the change are handed in.
 */

/** A character's health as remembered before a change: HP, Stamina Points (0 without the variant), Temporary HP. */
export interface Health {
  readonly hp: number;
  readonly sp: number;
  readonly temp: number;
}

/** The health a view shows now. */
export function healthOf(view: TokenView): Health {
  return { hp: view.hp, sp: view.sp ?? 0, temp: Math.max(0, view.temp ?? 0) };
}

export interface PlayerHitPost {
  readonly name: string;
  /** What the hit took, Temporary HP included; 0 for a change of Temporary HP that was no hit. */
  readonly damage: number;
  readonly hp: number;
  readonly maxHp: number;
  /** Stamina Points left and their max, only when the character has a Stamina pool. */
  readonly sp?: number;
  readonly maxSp?: number;
  /** Temporary HP before and after, only when there was any. */
  readonly tempBefore?: number;
  readonly temp?: number;
  readonly attacker?: string;
  readonly weapon?: string;
  /** The Foundry chat card this came from, so COO can reply to this post if the hit is undone. */
  readonly hitId?: string;
  readonly characterImage?: string;
  /** The character's last hits and heals, this one last; see `healthHistory.ts`. */
  readonly history?: readonly HistoryEntry[];
}

/** The change, without its cause, or null: not a character, not fighting, hidden, or nothing to tell. */
export function readPlayerHit(
  view: TokenView,
  before: Health | undefined
): Omit<PlayerHitPost, 'attacker' | 'weapon'> | null {
  if (
    view.character !== true ||
    !view.inCombat ||
    view.hidden ||
    view.maxHp <= 0 ||
    before === undefined
  ) {
    return null;
  }
  const hp = Math.max(0, view.hp);
  const sp = Math.max(0, view.sp ?? 0);
  const { temp } = healthOf(view);
  const lost = before.hp + before.sp - (hp + sp);
  if (lost <= 0 && temp === before.temp) {
    return null;
  }
  /* HP that ROSE while Temporary HP fell is healing, never a hit. */
  const damage = lost < 0 ? 0 : lost + Math.max(0, before.temp - temp);
  const maxSp = view.maxSp ?? 0;
  return {
    name: view.name,
    damage,
    hp,
    maxHp: view.maxHp,
    ...(maxSp > 0 ? { sp, maxSp } : {}),
    ...(before.temp > 0 || temp > 0 ? { tempBefore: before.temp, temp } : {}),
    ...(view.image === null ? {} : { characterImage: view.image }),
  };
}

/** Only Temporary HP went, and no damage card says a hit took it: its effect ended, or a GM edited the sheet. */
const ranOut = (hit: Omit<PlayerHitPost, 'attacker' | 'weapon'>, hitId?: string) =>
  hitId === undefined && hit.damage === (hit.tempBefore ?? 0) - (hit.temp ?? 0);

/** Who hit it and with what, when players may know; nothing at all for a manual change. */
export function withCause(
  hit: Omit<PlayerHitPost, 'attacker' | 'weapon'>,
  shown: PublicCause | null,
  hitId?: string
): PlayerHitPost {
  if (hit.damage === 0 || ranOut(hit, hitId)) {
    return { ...hit, damage: 0 };
  }
  return {
    ...hit,
    ...(shown === null ? {} : { attacker: shown.attacker.name }),
    ...(shown?.item ? { weapon: shown.item } : {}),
    ...(hitId === undefined ? {} : { hitId }),
  };
}
