/**
 * What ComeOnOverUno may ask Tongs to roll: a short list, read strictly. Added 2026-12-28.
 *
 * ⛔ THIS IS THE SECURITY BOUNDARY. Lewis, 2026-12-28: "It should be secure, not just a backdoor". A job names one of
 *    two things, for a character by name. There is no formula, no code, no document id and no amount of healing in
 *    it, so whoever holds COO's key can ask for a fair roll and nothing else. An unknown field refuses the whole
 *    job instead of being ignored: a field Tongs does not know is a request it does not understand.
 */
const TREAT_DCS = [15, 20, 30, 40] as const;
export type TreatDc = (typeof TREAT_DCS)[number];

interface JobBase {
  readonly requestId: string;
  readonly campaign: string;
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

export type RollJob = CheckJob | TreatWoundsJob;

const ID = /^[A-Za-z0-9_-]{16,64}$/;
const CAMPAIGN = /^[A-Za-z0-9]{1,10}$/;
const SLUG = /^[a-z0-9-]{1,60}$/;
const NAME_MAX = 80;

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= NAME_MAX;
const matches =
  (pattern: RegExp) =>
  (value: unknown): boolean =>
    typeof value === 'string' && pattern.test(value);

type Shape = Readonly<Record<string, (value: unknown) => boolean>>;

const BASE: Shape = {
  requestId: matches(ID),
  campaign: matches(CAMPAIGN),
  character: isName,
  kind: () => true,
};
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
]);

/** The job, or in words why it is not one. */
export function readRollJob(value: unknown): RollJob | string {
  if (typeof value !== 'object' || value === null) {
    return 'That is not a roll request.';
  }
  const fields = value as Readonly<Record<string, unknown>>;
  const shape = SHAPES.get(fields['kind']);
  if (shape === undefined) {
    return 'Tongs only rolls a check or Treat Wounds.';
  }
  const unknown = Object.keys(fields).find((key) => !Object.hasOwn(shape, key));
  if (unknown !== undefined) {
    return `Tongs does not know the field "${unknown.slice(0, NAME_MAX)}".`;
  }
  const wrong = Object.keys(shape).find((key) => shape[key]?.(fields[key]) !== true);
  return wrong === undefined
    ? (fields as unknown as RollJob)
    : `The field "${wrong}" is missing or wrong.`;
}
