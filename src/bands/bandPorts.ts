import { automationRole } from '../automation/automationRole.js';
import { readPartyCampaigns, readScenes } from '../foundry/PartyAccess.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import { readSeenAttacker } from './attackerView.js';
import { MANUAL_CAUSE } from './bandCause.js';
import type { PublicCause } from './bandCause.js';
import type { BandPorts } from './BandReporter.js';
import { combatOfToken } from './bandTokens.js';
import { causeOfCard, watchCause } from './causeWatch.js';
import type { CauseHooks, DamageTakenMessage } from './causeWatch.js';
import { combatCampaign } from './combatCampaign.js';
import { withWorldCampaign } from './partyCampaign.js';
import { withFormerCampaign } from './formerCampaign.js';
import { combatScenes, withSceneCampaign } from './sceneCampaign.js';
import type { StartGlobals } from './startBands.js';
import { activity } from './activityLog.js';

/**
 * What the band reporter and the player-hit reporter share: whose browser acts, which campaign a token's
 * fight belongs to, why an actor's HP changed, and how the GM is told. Moved out of `startBands.ts`
 * 2026-09-28, when the player-hit reporter became the second user.
 */
export type SharedBandPorts = Pick<BandPorts, 'role' | 'campaign' | 'causeFor' | 'warn'>;

export interface CardPorts {
  /** What players may know of a damage card already in the log, for its undo. */
  readonly shownFor: (message: DamageTakenMessage, actorUuid: string) => PublicCause | null;
}

/** How long to wait for PF2e's damage-taken card after an HP change before calling it manual. */
const CAUSE_WINDOW_MS = 3000;

export function sharedBandPorts(
  hooks: CauseHooks,
  globals: StartGlobals
): SharedBandPorts & CardPorts & Pick<BandPorts, 'note'> {
  const systemId = () => globals.game?.system?.id ?? '';
  const uuidOf = (actor: unknown) => {
    const uuid = (actor as { uuid?: unknown } | null)?.uuid;
    return typeof uuid === 'string' ? uuid : null;
  };
  const nameOf = (ref: string) => {
    try {
      return globals.fromUuidSync?.(ref)?.name ?? null;
    } catch {
      return null;
    }
  };
  const seen = (attacker: string) => readSeenAttacker(globals, attacker);
  return {
    role: () => automationRole(globals),
    campaign: (tokenUuid) => {
      const game = globals.game as FoundryGame | undefined;
      const combat = combatOfToken(globals, tokenUuid);
      const parties = readPartyCampaigns({ getGame: () => game });
      return withSceneCampaign(
        withWorldCampaign(
          withFormerCampaign(parties, (listed) => combatCampaign(combat, listed)),
          game?.world?.id
        ),
        combatScenes(readScenes(game), combat),
        parties
      );
    },
    shownFor: (message, actorUuid) =>
      causeOfCard(message, systemId(), actorUuid, nameOf, seen).shown,
    causeFor: async (actor, undone) => {
      const uuid = uuidOf(actor);
      return uuid === null
        ? { gm: MANUAL_CAUSE, shown: null }
        : watchCause(hooks, systemId(), uuid, CAUSE_WINDOW_MS, nameOf, seen, undone);
    },
    note: (message) => {
      activity.record('band', message);
    },
    warn: (message) => {
      activity.record('warning', message);
      globals.ui?.notifications?.warn?.(message);
    },
  };
}
