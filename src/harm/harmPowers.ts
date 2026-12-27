import { MODULE_ID } from '../constants.js';
import { chargesText, harmDie, harmPool } from './harmPool.js';
import type { HarmPool, WardenLike } from './harmPool.js';
import { BIND, NIGHTMARE, SHACKLE } from './harmRules.js';

/**
 * The Eternal Warden's powers that spend a Void Ember, as chat cards. Added 2026-12-27.
 *
 * The names and rules are in `harmRules.ts`; this only spends the charge and lays the card out.
 *
 * ⚠️ The buttons in a card are PF2e's own inline links (`@Check`, `@Damage`), so a target's saves, immunities and
 *    resistances, and persistent damage, are worked out by PF2e as for any spell.
 * ⚠️ The charge is spent BEFORE the card is posted, so a card never claims a charge that failed to go.
 */
export type HarmPower =
  | { readonly kind: 'spend' | 'gain'; readonly reason: string }
  | { readonly kind: 'shackle'; readonly dice: number }
  | { readonly kind: 'nightmare'; readonly nameKnown: boolean }
  | { readonly kind: 'bind' };

interface ChatClass {
  getSpeaker?(options: object): object;
  create?(data: object): Promise<unknown>;
}

export interface PowerGlobals {
  readonly ChatMessage?: ChatClass & { readonly implementation?: ChatClass };
}

/** The reason's key in an update's options, read back by `src/resources` for the combat topic. */
export const REASON_OPTION = 'reason';
const MAX_REASON = 200;

const paragraph = (text: string): string => `<p>${text}</p>`;

const save = (type: string, dc: number | null, more = ''): string =>
  `@Check[${type}${dc === null ? '' : `|dc:${String(dc)}`}${more}]`;

/** What a harm of this rank can give up: two dice, four, six..., all of them when they come out even. */
export function diceToGiveUp(rank: number): number[] {
  const { dicePerBleed } = SHACKLE;
  return Array.from(
    { length: Math.floor(rank / dicePerBleed) },
    (_, at) => (at + 1) * dicePerBleed
  );
}

/** The dice left as void and the bleed they were given up for, each as a die formula; void may be none. */
export function shackleDice(rank: number, given: number, die: string) {
  return {
    void: rank > given ? `${String(rank - given)}${die}` : null,
    bleed: `${String(given / SHACKLE.dicePerBleed)}${SHACKLE.bleedDie}`,
  };
}

function shackleCard(pool: HarmPool, given: number, die: string): string {
  const dice = shackleDice(pool.rank, given, die);
  const damage = [
    ...(dice.void === null ? [] : [`(${dice.void})[void]`]),
    `(${dice.bleed})[persistent,bleed]`,
  ].join(',');
  return [
    SHACKLE.quote,
    `A rank ${String(pool.rank)} harm with ${String(given)} of its ${String(pool.rank)} dice given up.`,
    `@Damage[${damage}]`,
    save('fortitude', pool.dc, '|basic'),
    ...SHACKLE.rules,
  ]
    .map(paragraph)
    .join('');
}

const nightmareCard = (pool: HarmPool, nameKnown: boolean): string =>
  [
    NIGHTMARE.quote,
    ...NIGHTMARE.rules,
    save('will', pool.dc, `|traits:${NIGHTMARE.traits}`),
    ...(nameKnown ? [NIGHTMARE.nameKnown] : []),
    NIGHTMARE.results.join('<br>'),
    NIGHTMARE.note,
  ]
    .map(paragraph)
    .join('');

const bindCard = (pool: HarmPool): string =>
  [BIND.quote, ...BIND.rules, save('will', pool.dc), BIND.results.join('<br>')]
    .map(paragraph)
    .join('');

/** What the combat topic says a charge went on, or came from. */
function reasonOf(power: HarmPower): string {
  switch (power.kind) {
    case 'shackle':
      return SHACKLE.name;
    case 'nightmare':
      return NIGHTMARE.name;
    case 'bind':
      return BIND.name;
    default:
      return power.reason.trim().slice(0, MAX_REASON);
  }
}

function cardOf(power: HarmPower, pool: HarmPool, actor: unknown): string | null {
  switch (power.kind) {
    case 'shackle':
      return shackleCard(pool, power.dice, harmDie(actor));
    case 'nightmare':
      return nightmareCard(pool, power.nameKnown);
    case 'bind':
      return bindCard(pool);
    default:
      return null;
  }
}

/** Spends or gains the charge, then posts the power's card. Answers why not, or null when it was done. */
export async function usePower(
  actor: WardenLike,
  power: HarmPower,
  globals: PowerGlobals
): Promise<string | null> {
  /* Read again here: the window may have been open while the sheet changed. */
  const pool = harmPool(actor);
  if (pool === null) {
    return 'This character has no Void Embers any more.';
  }
  const after = pool.value + (power.kind === 'gain' ? 1 : -1);
  if (after < 0 || after > pool.max) {
    return `${chargesText(pool.value)} of ${String(pool.max)}: there is ${after < 0 ? 'none to spend' : 'no room for more'}.`;
  }
  const reason = reasonOf(power);
  await pool.entry.update?.(
    { [`system.slots.slot${String(pool.rank)}.value`]: after },
    reason === '' ? {} : { [MODULE_ID]: { [REASON_OPTION]: reason } }
  );
  const content = cardOf(power, pool, actor);
  if (content !== null) {
    const chat = globals.ChatMessage?.implementation ?? globals.ChatMessage;
    const speaker = chat?.getSpeaker?.({ actor }) ?? { alias: actor.name };
    await chat?.create?.({ speaker, content: `<h3>${reason}</h3>${content}` });
  }
  return null;
}
