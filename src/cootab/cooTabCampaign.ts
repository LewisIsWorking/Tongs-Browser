import { editPartyCampaigns } from '../bands/partyCampaignsMenu.js';
import type { PartyCampaignGlobals } from '../bands/partyCampaignsMenu.js';
import { campaignOfCharacter, worldUuid } from '../bands/startHpLog.js';
import { logger } from '../core/Logger.js';
import { readPartyCampaigns } from '../foundry/PartyAccess.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import type { CooTabAction } from './cooTab.js';

/**
 * The Coo tab's campaign line: which Path Wars campaign this character's hits, HP changes and breathers go to.
 * Added 2026-12-08.
 *
 * ⭐ Why: on 2026-12-08 a whole C05 fight went unposted because no party in the world had a campaign, and the only
 *    sign was a notice the GM missed mid-fight. The sheet now says where the character posts, before any fight.
 * ⭐ The same reading the HP log and the breather post use (`campaignOfCharacter`): parties first, then a world named
 *    for one campaign ("c05").
 * ⚠️ A player sees only the campaign itself. "None" or "two" is for the GM, who is the one able to fix it, and a
 *    player in a world without Path Wars would only read it as an error.
 */
export function campaignNote(actor: unknown, game: FoundryGame | undefined): string | null {
  const choice = campaignOfCharacter(actor, game);
  if (choice.kind === 'one') {
    return `Path Wars campaign: ${choice.code}. Tongs posts this character's hits and HP changes there.`;
  }
  if (game?.user?.isGM !== true) {
    return null;
  }
  return choice.kind === 'mixed'
    ? `Parties for ${choice.codes.join(' and ')} both list this character, so Tongs posts none of its hits or HP changes. Keep it in one campaign's parties.`
    : "No Path Wars campaign: Tongs posts none of this character's hits or HP changes. Set one with Party campaigns below.";
}

/**
 * "Party campaigns…" for the GM: the module settings' own dialog, cut down to the parties listing this character, or
 * every party when none does (the character may need adding to one). Added 2026-12-08, wiki "Coo tab on character
 * sheets" Q1: the C05 fix was four clicks away, in a window listing every party, at the moment the GM was looking
 * at the character.
 * ⚠️ The campaign stays PER PARTY (decided 2026-09-15): the tab never stores one on the character.
 */
export function campaignAction(
  actor: unknown,
  game: FoundryGame | undefined,
  globals: PartyCampaignGlobals
): CooTabAction | null {
  if (game?.user?.isGM !== true) {
    return null;
  }
  const uuid = worldUuid(actor);
  const parties = () => {
    const all = readPartyCampaigns({ getGame: () => game });
    const mine = all.filter((party) => uuid !== null && party.members.includes(uuid));
    return mine.length === 0 ? all : mine;
  };
  return {
    id: 'party-campaigns',
    label: 'Party campaigns…',
    hint: "Set the Path Wars campaign of this character's parties. Its hits, HP changes and breathers post there.",
    run: () => {
      editPartyCampaigns(globals, parties).catch((error: unknown) => {
        logger.warn(
          `Party campaigns were not saved: ${error instanceof Error ? error.message : String(error)}`
        );
      });
    },
  };
}
