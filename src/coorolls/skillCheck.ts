import { RollRefused } from './rollTypes.js';
import type { RollActor, RollMessage, RollSkill, Rolled } from './rollTypes.js';

/**
 * One skill or Lore check with the sheet's own numbers, no roll window, posted to chat. Added 2026-12-28.
 *
 * ⚠️ `skipDialog` matters: the helper GM is a hidden browser, so PF2e's roll window would wait for ever.
 * ⚠️ A plain check is never given a DC: the card is public, and PF2e would print the outcome on it.
 */
export interface CheckOutcome {
  readonly total: number;
  readonly outcome: string | null;
  readonly message: RollMessage | null;
}

export function skillOf(actor: RollActor, slug: string): RollSkill {
  const skill = Object.hasOwn(actor.skills, slug) ? actor.skills[slug] : undefined;
  if (skill === undefined) {
    throw new RollRefused(`${actor.name} has no skill called "${slug}".`);
  }
  return skill;
}

export async function rollSkill(skill: RollSkill, options: object = {}): Promise<CheckOutcome> {
  let degree: string | null = null;
  let card: RollMessage | null = null;
  const roll = await skill.roll({
    ...options,
    skipDialog: true,
    messageMode: 'public',
    callback: (_roll: unknown, outcome?: string | null, message?: RollMessage | null) => {
      degree = outcome ?? null;
      card = message ?? null;
    },
  });
  if (roll === null) {
    throw new RollRefused(`PF2e did not roll ${skill.label}.`);
  }
  return { total: roll.total, outcome: degree, message: card };
}

export const idsOf = (messages: readonly (RollMessage | null)[]): string[] =>
  messages.flatMap((message) => message?.id ?? []);

export async function skillCheck(actor: RollActor, slug: string): Promise<Rolled> {
  const skill = skillOf(actor, slug);
  const { total, message } = await rollSkill(skill);
  return {
    summary: `${actor.name} rolled ${skill.label}: ${String(total)}.`,
    messageIds: idsOf([message]),
  };
}
