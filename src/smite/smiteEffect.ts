import { MODULE_ID } from '../constants.js';
import type { SmiteActor, SmiteItem } from './smiteTypes.js';

/**
 * The smite's damage, waiting on the smiter as an effect until the Strike's damage is rolled. Added 2026-12-27.
 *
 * ⭐ WHY AN EFFECT, PUT ON BEFORE THE ATTACK: a hit's damage may be rolled by Tongs (`startAutoDamage.ts`), by
 *    Workbench, or by somebody pressing Damage on the card, maybe after a Hero Point reroll. All of them read the
 *    character as it stands, so all of them add the smite, in the one roll PF2e applies. The first version rolled
 *    the damage itself, after Tongs already had: the second roll for one hit, which `validateStrike.ts` refuses.
 *
 * ⛔ IT MUST COME OFF, or the next hit gets it too. It goes when that weapon's damage is rolled, or when the
 *    character attacks again (a reroll carries the run's own option, so it is not "again"). PF2e ends it at the
 *    start of the character's next turn whatever else happens.
 */
const SMITE_FLAG = 'channelSmite';

export const runOption = (runId: string): string => `channel-smite:${runId}`;

interface Waiting {
  readonly item: SmiteItem;
  readonly runId: string;
  readonly weapon: string;
}

function waitingOn(actor: SmiteActor): Waiting[] {
  return [...actor.items].flatMap((item) => {
    const flag = item.flags[MODULE_ID]?.[SMITE_FLAG] as Omit<Waiting, 'item'> | undefined;
    return flag === undefined ? [] : [{ item, ...flag }];
  });
}

export function waitingSmites(actor: SmiteActor): SmiteItem[] {
  return waitingOn(actor).map(({ item }) => item);
}

export interface WaitingSmite {
  readonly runId: string;
  readonly weapon: string;
  readonly label: string;
  readonly amount: number;
  readonly damageType: string;
}

export async function putSmiteOn(
  actor: SmiteActor,
  smite: WaitingSmite
): Promise<readonly SmiteItem[]> {
  return actor.createEmbeddedDocuments('Item', [
    {
      type: 'effect',
      name: smite.label,
      img: 'icons/svg/sword.svg',
      system: {
        description: { value: '<p>Added to the damage of this Strike, then gone.</p>' },
        duration: { value: 1, unit: 'rounds', expiry: 'turn-start', sustained: false },
        rules: [
          {
            key: 'FlatModifier',
            selector: 'strike-damage',
            slug: 'channel-smite',
            label: smite.label,
            value: smite.amount,
            damageType: smite.damageType,
            predicate: [`item:id:${smite.weapon}`],
          },
        ],
      },
      flags: { [MODULE_ID]: { [SMITE_FLAG]: { runId: smite.runId, weapon: smite.weapon } } },
    },
  ]);
}

/** A chat card, as far as taking the effect off needs it. `actor` is PF2e's own getter. */
export interface SmiteMessage {
  readonly author?: { readonly id?: string } | null;
  readonly actor?: SmiteActor | null;
  readonly flags?: Readonly<Record<string, unknown>>;
}

interface CardFlags {
  readonly context?: {
    readonly type?: string;
    readonly sourceType?: string;
    readonly options?: readonly unknown[];
  };
  readonly origin?: { readonly uuid?: string } | null;
}

/** The waiting smites this card uses up. */
export function smitesSpentBy(message: SmiteMessage, systemId: string): SmiteItem[] {
  const card = message.flags?.[systemId] as CardFlags | undefined;
  const context = card?.context;
  const weaponUuid = card?.origin?.uuid;
  if (!message.actor || context === undefined) {
    return [];
  }
  const spent = ({ runId, weapon }: Waiting): boolean =>
    context.type === 'attack-roll'
      ? context.options?.includes(runOption(runId)) !== true
      : context.type === 'damage-roll' &&
        context.sourceType === 'attack' &&
        weaponUuid?.endsWith(`.${weapon}`) === true;
  return waitingOn(message.actor)
    .filter(spent)
    .map(({ item }) => item);
}
