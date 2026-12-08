import { campaignOfCharacter } from '../bands/startHpLog.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';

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
    : "No Path Wars campaign: Tongs posts none of this character's hits or HP changes. Set one under Module Settings, Party campaigns.";
}
