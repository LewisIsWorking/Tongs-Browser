/**
 * ⭐ EVERY NAME, NUMBER AND LINE OF RULES for the powers that spend a Void Ember, in this one file. Added 2026-12-27.
 *
 * Copied from the public wiki page C01-Eternal-Warden-Overview, which is where a rule changes first. Lewis is still
 * renaming and reworking these (five of them the day this was written), so nothing elsewhere in
 * `src/harm` holds a power's name or a number. ⛔ What the page does not say, this does not say either.
 */

/** What one and several of the charges are called: "harm charges" until Lewis renamed them on 2026-12-27. */
export const CHARGE_NAME = { one: 'Void Ember', many: 'Void Embers' } as const;

/** The pack's effects, by how long the target's save makes Void Nightmare last (`packs-src/tongs-effects`). */
export const NIGHTMARE_EFFECTS = {
  round: { id: 'TongsVoidNight1r', label: '1 round' },
  minute: { id: 'TongsVoidNight1m', label: '1 minute' },
  tenMinutes: { id: 'TongsVoidNight10', label: '10 minutes' },
} as const;

export const SHACKLE = {
  name: 'Blood Shackle',
  quote:
    '<em>"You can\'t escape my hunger in this life, as you cannot escape the void in your next life..."</em>',
  /** Harm dice given up for each die of bleed. */
  dicePerBleed: 2,
  bleedDie: 'd10',
  rules: [
    'Unwilling undead take only the bleed, and nothing happens to a creature that has no blood or is immune to bleed.',
    '<strong>Blood Tether</strong> While the target bleeds from this, a stream of blood joins it to the caster, up to ' +
      '1,000 ft (300 m). Using it to Track the target succeeds automatically. The target always knows where the caster ' +
      'is, and anyone who can see the tether can follow it. If the two are ever further apart than that, the tether ' +
      'snaps and the bleed ends.',
    'The caster can end the bleed as a free action on their turn.',
  ],
} as const;

const effect = ({ id, label }: { readonly id: string; readonly label: string }): string =>
  `@UUID[Compendium.tongs-browser.tongs-effects.Item.${id}]{${label}}`;

export const NIGHTMARE = {
  name: 'Void Nightmare',
  quote: '<em>"Close your eyes or keep them open. The cell is the same either way..."</em>',
  traits: 'concentrate,divine,illusion,manipulate,mental',
  rules: [
    '<strong>3 actions</strong>, 1 creature the caster can see that is not concealed or invisible. The target is ' +
      'off-guard and takes a -2 circumstance penalty to attacks, checks and saves.',
    'While the nightmare lasts, the target has an imprecise sense of the caster within 1,000 ft (300 m): the caster ' +
      'can be hidden from it, but not undetected.',
  ],
  nameLabel: "Knows the target's given or true name",
  nameKnown:
    '<strong>Name known</strong> The degree of success on the save is one worse than the roll.',
  results: [
    '<strong>Critical Success</strong> Unaffected, and temporarily immune for 1 week.',
    `<strong>Success</strong> ${effect(NIGHTMARE_EFFECTS.round)}`,
    `<strong>Failure</strong> ${effect(NIGHTMARE_EFFECTS.minute)}`,
    `<strong>Critical Failure</strong> ${effect(NIGHTMARE_EFFECTS.tenMinutes)}`,
  ],
  note: '<em>GM: drag the duration onto the target.</em>',
} as const;

export const BIND = {
  name: 'Grave Sentence',
  quote: '<em>"Death was not your release. It was only your transfer to me..."</em>',
  label: "An undead of the warden's level or lower",
  rules: [
    "An undead creature of the warden's level or lower. If someone else controls it, its result is 1 step better.",
  ],
  results: [
    '<strong>Critical Success</strong> Nothing happens.',
    '<strong>Success</strong> 1 round of control.',
    '<strong>Failure</strong> 10 minutes of control.',
    '<strong>Critical Failure</strong> 24 hours of control.',
  ],
} as const;
