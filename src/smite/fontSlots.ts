import type { FontSpell } from './smiteRules.js';
import type { FontEntry, SmiteActor } from './smiteTypes.js';

/**
 * The divine font slots a character has left. Added 2026-12-27.
 *
 * ⚠️ PF2e has no "this is the font" flag. The font is an ordinary spellcasting entry somebody named, so it is
 *    found by the word "font" in its name, as PF2e's own premade clerics have it.
 */
export interface FontChoice {
  readonly entry: FontEntry;
  readonly spell: FontSpell;
  readonly rank: number;
  readonly left: number;
  /** Which prepared slot to spend; null on a spontaneous font, which only counts. */
  readonly index: number | null;
}

const RANKS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] as const;
const SPELLS: readonly FontSpell[] = ['Heal', 'Harm'];

export function fontChoices(actor: SmiteActor): FontChoice[] {
  const fonts = actor.itemTypes.spellcastingEntry.filter((entry) => /\bfont\b/i.test(entry.name));
  return fonts.flatMap((entry) =>
    RANKS.flatMap((rank) => SPELLS.flatMap((spell) => choiceFor(actor, entry, rank, spell)))
  );
}

function choiceFor(
  actor: SmiteActor,
  entry: FontEntry,
  rank: number,
  spell: FontSpell
): FontChoice[] {
  const slot = entry.system.slots[`slot${String(rank)}`];
  const known = actor.itemTypes.spell.filter(
    (each) => each.slug === spell.toLowerCase() && each.system.location?.value === entry.id
  );
  if (slot === undefined || known.length === 0) {
    return [];
  }
  /* A flexible font is prepared by name but counted like a spontaneous one. */
  const prepared = entry.system.prepared;
  if (prepared.value !== 'prepared' || prepared.flexible === true) {
    return slot.value > 0 ? [{ entry, spell, rank, left: slot.value, index: null }] : [];
  }
  const ids = new Set(known.map((each) => each.id));
  const open = slot.prepared.flatMap((each, index) =>
    each.id !== null && ids.has(each.id) && each.expended !== true ? [index] : []
  );
  const [index] = open;
  return index === undefined ? [] : [{ entry, spell, rank, left: open.length, index }];
}

export async function spendFont(choice: FontChoice): Promise<void> {
  if (choice.index === null) {
    await choice.entry.update({
      [`system.slots.slot${String(choice.rank)}.value`]: choice.left - 1,
    });
    return;
  }
  await choice.entry.setSlotExpendedState(choice.rank, choice.index, true);
}
