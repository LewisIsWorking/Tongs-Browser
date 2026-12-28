import { normalizeCampaign } from '../bands/partyCampaign.js';
import { readPartyCampaigns } from '../foundry/PartyAccess.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import { RollRefused } from './rollTypes.js';
import type { RollActor } from './rollTypes.js';

/**
 * The player character a request names, in the campaign it names. Added 2026-12-28.
 *
 * ⛔ ONLY THE CAMPAIGN'S OWN PARTY. An enemy, an NPC or the other campaign's character is refused, so a request can
 *    neither roll for a foe nor heal one, nor tell anyone that it exists. C00 and C01 share a world, hence the code.
 * ⚠️ The whole name, or the start of exactly one: "Cardigan" finds "Cardigan Green (V3)". Two that fit is refused
 *    instead of guessed.
 */
export interface PartyGlobals {
  readonly game?: FoundryGame;
  readonly fromUuidSync: (uuid: string) => unknown;
}

const plain = (name: string): string => name.trim().toLowerCase();

export function partyCharacter(globals: PartyGlobals, campaign: string, name: string): RollActor {
  const uuids = new Set(
    readPartyCampaigns({ getGame: () => globals.game })
      .filter((party) => normalizeCampaign(party.campaign) === normalizeCampaign(campaign))
      .flatMap((party) => party.members)
  );
  const characters = [...uuids]
    .map((uuid) => globals.fromUuidSync(uuid) as RollActor | null)
    .filter((actor): actor is RollActor => actor?.type === 'character');
  const wanted = plain(name);
  const exact = characters.filter((actor) => plain(actor.name) === wanted);
  const found =
    exact.length > 0
      ? exact
      : characters.filter((actor) => plain(actor.name).startsWith(`${wanted} `));
  const [only, ...others] = found;
  if (only === undefined) {
    throw new RollRefused(`${campaign}'s party has no character called "${name}".`);
  }
  if (others.length > 0) {
    throw new RollRefused(`More than one character in ${campaign} fits "${name}".`);
  }
  return only;
}
