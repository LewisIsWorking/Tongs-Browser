import type { DamageCard } from '../bands/damageUndo.js';
import type { TrailEntry } from './hpTrail.js';

/**
 * Whether the same HP was given back twice. Added 2026-12-27; the reasons are in this folder's README.
 *
 * ⛔ C01, 26 AND 27 DEC 2026, WHAT THIS EXISTS FOR: Vladimir fell from 63 to 48. Marco put the 15 back by hand, then
 * the GM pressed undo on the fall, so Vladimir stood at 78 where 63 was right.
 *
 * Pure: the trail and the character's damage cards are handed in.
 */
export interface DoubleHp {
  /** `twice`: by hand, then the button. `after`: the button, then by hand. `again`: the button, pressed twice. */
  readonly kind: 'twice' | 'after' | 'again';
  readonly amount: number;
  readonly healing: boolean;
  readonly now: number;
  readonly expected: number;
  /** The hand edits that look like the same HP; none when the button was pressed twice. */
  readonly edits: readonly TrailEntry[];
}

/** PF2e creates a hit's card just after changing the HP, so the two are close but never the same moment. */
const CARD_WINDOW_MS = 10_000;

const moved = (entry: TrailEntry) => entry.after - entry.before;

/** A change with no damage card for it, and no undo: somebody typed it on the sheet. */
function handEdits(
  trail: readonly TrailEntry[],
  cards: readonly DamageCard[]
): readonly TrailEntry[] {
  const unused = [...cards];
  return trail.filter((entry) => {
    if (entry.undo) {
      return false;
    }
    const index = unused.findIndex(
      (card) =>
        Math.abs(Date.parse(card.hitAt) - entry.at) <= CARD_WINDOW_MS &&
        moved(entry) === (card.healing ? card.amount : -card.amount)
    );
    if (index !== -1) {
      unused.splice(index, 1);
    }
    return index === -1;
  });
}

/** A card was just marked undone: had its HP already been put right by hand since it landed? */
export function undoneTwice(
  trail: readonly TrailEntry[],
  card: DamageCard,
  cards: readonly DamageCard[],
  max: number
): DoubleHp | null {
  const undo = trail.at(-1);
  /* A hit Temporary HP soaked whole leaves no trail, so the last undo there belongs to another hit. */
  if (undo?.undo !== true || card.amount === 0) {
    return null;
  }
  const landed = Date.parse(card.hitAt) - CARD_WINDOW_MS;
  const edits = handEdits(trail, cards).filter((entry) => entry.at >= landed);
  const sign = card.healing ? -1 : 1;
  const byHand = sign * edits.reduce((sum, entry) => sum + moved(entry), 0);
  if (byHand <= 0) {
    return null;
  }
  const owed = sign * (card.amount - Math.min(byHand, card.amount));
  const expected = Math.max(0, Math.min(max, undo.before + owed));
  return expected === undo.after
    ? null
    : {
        kind: 'twice',
        amount: card.amount,
        healing: card.healing,
        now: undo.after,
        expected,
        edits: edits.filter((entry) => sign * moved(entry) > 0),
      };
}

/** The newest change is a hand edit that repeats the undo right before it. */
export function repeatedByHand(trail: readonly TrailEntry[]): DoubleHp | null {
  const [undo, edit] = trail.slice(-2);
  if (undo?.undo !== true || edit === undefined || edit.undo || moved(edit) !== moved(undo)) {
    return null;
  }
  return {
    kind: 'after',
    amount: Math.abs(moved(edit)),
    healing: moved(edit) < 0,
    now: edit.after,
    expected: edit.before,
    edits: [edit],
  };
}

/** An undo that marked no card: its card was already marked, so that damage had already been taken back. */
export function undoneAgain(undo: TrailEntry): DoubleHp {
  return {
    kind: 'again',
    amount: Math.abs(moved(undo)),
    healing: moved(undo) < 0,
    now: undo.after,
    expected: undo.before,
    edits: [],
  };
}
