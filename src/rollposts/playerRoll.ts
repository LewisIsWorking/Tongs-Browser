/**
 * What a chat message says about the rolls a player made in it. Added 2026-12-30.
 *
 * Lewis: "I think TONGs should just post every non-GM roll to the combat topic". A C00 player had to type a result
 * into Telegram by hand, and others post photos of theirs, "so they don't get lost between the different worlds".
 *
 * ⛔ ONLY WHAT EVERYBODY IN FOUNDRY COULD SEE. A whispered, blind or private roll is not read at all: a secret check
 *    in Telegram would tell the whole table what PF2e hid from the person who rolled it.
 * ⚠️ The label is the heading of PF2e's own card ("Stealth Check"), never its result line: that one can hold a DC.
 */
export interface PlayerRoll {
  readonly name: string;
  readonly total: number;
  readonly label?: string;
  readonly detail?: string;
}

interface DieLike {
  readonly results?: readonly { readonly result?: unknown; readonly active?: boolean }[];
}

interface RollLike {
  readonly total?: unknown;
  readonly formula?: unknown;
  readonly dice?: readonly DieLike[];
}

export interface RollMessage {
  readonly id: string;
  readonly timestamp?: number;
  readonly whisper?: readonly unknown[];
  readonly blind?: boolean;
  readonly flavor?: string;
  readonly author?: {
    readonly id?: string;
    readonly name?: string;
    readonly isGM?: boolean;
    readonly character?: unknown;
  } | null;
  readonly speaker?: {
    readonly alias?: string | null;
    readonly actor?: string | null;
    readonly token?: string | null;
    readonly scene?: string | null;
  };
  readonly rolls?: readonly RollLike[];
  readonly flags?: Readonly<Record<string, unknown>>;
  setFlag?(scope: string, key: string, value: unknown): Promise<unknown>;
  unsetFlag?(scope: string, key: string): Promise<unknown>;
}

/* ComeOnOverUno refuses anything longer (PathWarsPlayerRollsText.cs). */
export const MAX_NAME = 100;
export const MAX_TEXT = 120;

const clip = (text: string, max: number): string => {
  const plain = text.replace(/\s+/g, ' ').trim();
  return plain.length <= max ? plain : `${plain.slice(0, max - 1).trimEnd()}…`;
};

/** Rolled by a player, and shown to everyone. Fails closed: an author Foundry cannot name is nobody's roll. */
export function isPlayersOpenRoll(
  message: RollMessage
): message is RollMessage & Required<Pick<RollMessage, 'rolls'>> {
  return (
    message.author?.isGM === false &&
    (message.rolls?.length ?? 0) > 0 &&
    (message.whisper?.length ?? 0) === 0 &&
    message.blind !== true
  );
}

/** "Stealth Check", "Damage Roll: Rapier (Critical Hit)", or a plain roll's own words; empty when it has none. */
function labelOf(flavor: string | undefined): string {
  const page = new DOMParser().parseFromString(flavor ?? '', 'text/html');
  const heading = page.querySelector('h4');
  /* The action cost is a letter in PF2e's own icon font: read as text it would be a stray "1". */
  heading?.querySelectorAll('.action-glyph, .pf2-icon').forEach((icon) => {
    icon.remove();
  });
  return clip((heading ?? page.body).textContent, MAX_TEXT);
}

/** "1d20 + 6, rolled 11": the dice that counted, so nobody has to take the total on trust. */
function detailOf(roll: RollLike): string {
  const formula = typeof roll.formula === 'string' ? roll.formula : '';
  const kept = (roll.dice ?? [])
    .flatMap((die) => die.results ?? [])
    .filter((result) => result.active !== false && typeof result.result === 'number')
    .map((result) => String(result.result));
  return clip(kept.length === 0 ? formula : `${formula}, rolled ${kept.join(', ')}`, MAX_TEXT);
}

export function readPlayerRolls(message: RollMessage): PlayerRoll[] {
  if (!isPlayersOpenRoll(message)) {
    return [];
  }
  /* ⚠️ `find`, because Foundry's alias is an empty string for a roll with no character, not a missing one. */
  const names = [message.speaker?.alias, message.author?.name, 'A player'];
  const name = clip(String(names.find(Boolean)), MAX_NAME);
  const label = labelOf(message.flavor);
  return message.rolls.flatMap((roll) => {
    if (typeof roll.total !== 'number' || !Number.isFinite(roll.total)) {
      return [];
    }
    const detail = detailOf(roll);
    return [
      {
        name,
        total: roll.total,
        ...(label === '' ? {} : { label }),
        ...(detail === '' ? {} : { detail }),
      },
    ];
  });
}
