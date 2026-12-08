import { MODULE_ID } from '../constants.js';
import { PENDING_FLAG } from '../automation/AutoApply.js';
import { recentStrikeMessages } from '../automation/recentStrikeMessages.js';
import type { RecentGlobals, VisibleMessage } from '../automation/recentStrikeMessages.js';
import { TARGETS_FLAG } from '../automation/spellFacts.js';
import { pendingDualClasses } from '../dualclass/dualClassDocuments.js';
import { pendingRequests } from '../welcome/welcomeDocuments.js';
import { pendingRelays } from './replayRelays.js';
import type { ReplayGlobals } from './replayRelays.js';
import type { WelcomeGame } from '../welcome/welcomeDocuments.js';

/**
 * Everything Tongs has queued for a GM's browser, in words. Added 2026-10-10.
 *
 * Lewis, 2026-10-10: "Can we queue up the sheet creation so I don't have to be on the world at the same
 * time?" and "can the nudge bot tell me when there's queued up tongs actions, what the actions are and
 * on what world?". ComeOnOverUno's helper GM opens the world, reads this, waits while Tongs does the work,
 * reads it again, and reports the difference to the Foundry topic.
 *
 * ⚠️ Lists nothing new: it reads the GM-only listings the queues already use (`pendingRequests`,
 *    `pendingDualClasses`, `recentStrikeMessages`), so a player's browser gets an empty list and the document boundary holds.
 */
export interface WaitingMessage extends VisibleMessage {
  readonly author?: { readonly id?: string; readonly name?: string | null } | null;
}

export type WaitingGame = WelcomeGame & NonNullable<RecentGlobals['game']>;

/**
 * Posts to ComeOnOverUno still in flight (2026-12-08): the helper GM stays until the bands, hits and HP lines of the
 * damage it applied have gone out, instead of leaving the moment the damage card is done.
 */
export const POSTS_WORK = 'health bands and hits still posting to ComeOnOver';

/** ⚠️ Dual class requests (2026-10-20): the welcome asks for one with its new sheet, often with no GM here. */
const dualClasses = (game: WaitingGame | undefined): string[] =>
  pendingDualClasses(game).map((user) => `${user.userName}'s dual class`);

export function waitingWork(game: WaitingGame | undefined): string[] {
  const sheets = pendingRequests(game).map(
    (user) => `${user.userName}'s character sheet "${user.request.name}"`
  );
  const cards = recentStrikeMessages(game === undefined ? {} : { game }).flatMap(
    (message: WaitingMessage) => {
      const flags = message.flags?.[MODULE_ID] as Record<string, unknown> | undefined;
      if (flags?.[PENDING_FLAG] !== true) {
        return [];
      }
      const who = message.author?.name ?? 'A player';
      return [`${who}'s ${flags[TARGETS_FLAG] === undefined ? 'damage' : 'spell saves'}`];
    }
  );
  /* PF2e Automations' GM-only messages kept with no GM online (2026-12-01, automationsRelay.ts). */
  const relays = pendingRelays({ game } as ReplayGlobals);
  return [...sheets, ...dualClasses(game), ...cards, ...relays];
}
