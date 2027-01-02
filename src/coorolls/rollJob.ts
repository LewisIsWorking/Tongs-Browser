/**
 * What ComeOnOverUno may ask Tongs to roll: a short list, read strictly. Added 2026-12-28.
 *
 * ⛔ THIS IS THE SECURITY BOUNDARY. Lewis, 2026-12-28: "It should be secure, not just a backdoor". A job names one of
 *    three things, for characters by name. There is no formula, no code, no document id and no amount of healing in
 *    it, so whoever holds COO's key can ask for a fair roll and nothing else. An unknown field refuses the whole
 *    job instead of being ignored: a field Tongs does not know is a request it does not understand.
 * ⚠️ 2027-01-02: a save may deal damage, so its dice are counted and capped here, never written as a formula.
 */
const TREAT_DCS = [15, 20, 30, 40] as const;
export type TreatDc = (typeof TREAT_DCS)[number];

interface AnyJob {
  readonly requestId: string;
  readonly campaign: string;
}

interface JobBase extends AnyJob {
  readonly character: string;
}

export interface CheckJob extends JobBase {
  readonly kind: 'check';
  /** PF2e's slug: "medicine", "necromancy-lore". */
  readonly skill: string;
}

export interface TreatWoundsJob extends JobBase {
  readonly kind: 'treat-wounds';
  readonly patient: string;
  readonly dc: TreatDc;
  /** The cleric feat makes the healing magical, so it is used only when asked for. */
  readonly magicHands: boolean;
}

const SAVES = ['fortitude', 'reflex', 'will'] as const;
export type SaveSlug = (typeof SAVES)[number];

const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'electricity',
  'fire',
  'force',
  'mental',
  'piercing',
  'poison',
  'slashing',
  'sonic',
  'spirit',
  'vitality',
  'void',
] as const;

/** A basic save's damage, rolled once for everybody. */
export interface SaveDamage {
  readonly dice: number;
  readonly die: number;
  readonly type: (typeof DAMAGE_TYPES)[number];
}

export interface SavesJob extends AnyJob {
  readonly kind: 'saves';
  readonly characters: readonly string[];
  readonly save: SaveSlug;
  readonly dc: number;
  /** Null for a save that deals no damage. */
  readonly damage: SaveDamage | null;
  /** Frightened this much on a failure or worse; 0 for none. */
  readonly frightened: number;
}

export type RollJob = CheckJob | TreatWoundsJob | SavesJob;

const ID = /^[A-Za-z0-9_-]{16,64}$/;
const CAMPAIGN = /^[A-Za-z0-9]{1,10}$/;
const SLUG = /^[a-z0-9-]{1,60}$/;
const NAME_MAX = 80;
const PARTY_MAX = 10;

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= NAME_MAX;
const matches =
  (pattern: RegExp) =>
  (value: unknown): boolean =>
    typeof value === 'string' && pattern.test(value);

const wholeUpTo =
  (most: number, least = 1) =>
  (value: unknown): boolean =>
    Number.isInteger(value) && Number(value) >= least && Number(value) <= most;
const oneOf =
  (list: readonly unknown[]) =>
  (value: unknown): boolean =>
    list.includes(value);

type Shape = Readonly<Record<string, (value: unknown) => boolean>>;

/** The first field that is unknown, missing or wrong, or null when the object has exactly the shape. */
function faultIn(fields: Readonly<Record<string, unknown>>, shape: Shape): string | null {
  const unknown = Object.keys(fields).find((key) => !Object.hasOwn(shape, key));
  if (unknown !== undefined) {
    return `Tongs does not know the field "${unknown.slice(0, NAME_MAX)}".`;
  }
  const wrong = Object.keys(shape).find((key) => shape[key]?.(fields[key]) !== true);
  return wrong === undefined ? null : `The field "${wrong}" is missing or wrong.`;
}

const DAMAGE: Shape = {
  dice: wholeUpTo(20),
  die: oneOf([4, 6, 8, 10, 12]),
  type: oneOf(DAMAGE_TYPES),
};
const isDamage = (value: unknown): boolean =>
  value === null ||
  (typeof value === 'object' &&
    faultIn(value as Readonly<Record<string, unknown>>, DAMAGE) === null);

const ANY: Shape = { requestId: matches(ID), campaign: matches(CAMPAIGN), kind: () => true };
const BASE: Shape = { ...ANY, character: isName };
const SHAPES: ReadonlyMap<unknown, Shape> = new Map<unknown, Shape>([
  ['check', { ...BASE, skill: matches(SLUG) }],
  [
    'treat-wounds',
    {
      ...BASE,
      patient: isName,
      dc: (value) => TREAT_DCS.some((dc) => dc === value),
      magicHands: (value) => typeof value === 'boolean',
    },
  ],
  [
    'saves',
    {
      ...ANY,
      characters: (value) =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.length <= PARTY_MAX &&
        value.every(isName),
      save: oneOf(SAVES),
      dc: wholeUpTo(60),
      damage: isDamage,
      frightened: wholeUpTo(4, 0),
    },
  ],
]);

/** The job, or in words why it is not one. */
export function readRollJob(value: unknown): RollJob | string {
  if (typeof value !== 'object' || value === null) {
    return 'That is not a roll request.';
  }
  const fields = value as Readonly<Record<string, unknown>>;
  const shape = SHAPES.get(fields['kind']);
  if (shape === undefined) {
    return 'Tongs only rolls a check, Treat Wounds or saves.';
  }
  return faultIn(fields, shape) ?? (fields as unknown as RollJob);
}
