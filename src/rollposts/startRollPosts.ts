import { recentStrikeMessages } from '../automation/recentStrikeMessages.js';
import type { RecentGlobals } from '../automation/recentStrikeMessages.js';
import { sharedBandPorts } from '../bands/bandPorts.js';
import type { CooClient } from '../bands/CooClient.js';
import type { CauseHooks } from '../bands/causeWatch.js';
import type { StartGlobals } from '../bands/startBands.js';
import { campaignOfCharacter, withFightCampaign } from '../bands/startHpLog.js';
import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import type { RollMessage } from './playerRoll.js';
import { RollReporter, WAITING_FLAG } from './RollReporter.js';
import type { RollOutcome, RollPorts, SentRoll } from './RollReporter.js';

/**
 * Connecting players' roll posts to Foundry and ComeOnOverUno. Added 2026-12-30. See RollReporter.ts for the rules.
 *
 * ⚠️ ON BY DEFAULT, like the player-hit post: Lewis asked for it, it changes nothing in the world, and nothing is
 * posted until the roller's party has a campaign.
 */
const PLAYER_ROLLS_SETTING = 'postPlayerRolls';

/** ⚠️ ComeOnOverUno knows a visit that only posted rolls by these words (FoundryHelperAnnouncer.cs, `RollsWork`). */
export const ROLLS_WORK = 'player rolls for the combat topic';

interface Hooks {
  on(name: string, fn: (...args: never[]) => unknown): unknown;
}

export interface RollPostParts {
  readonly hooks: Hooks;
  readonly settings: {
    register(namespace: string, key: string, data: FoundrySettingRegistration): void;
    get(namespace: string, key: string): unknown;
  };
  readonly globals: object;
  readonly client: Pick<CooClient, 'call'>;
}

export interface RollPosts {
  readonly catchUp: () => void;
  /** What the helper GM is told is waiting. */
  readonly work: () => string[];
}

/** Who rolled, as Foundry knows them: the token's own actor, the actor, and last the player's character. */
function rollers(message: RollMessage, lookUp: StartGlobals['fromUuidSync']): unknown[] {
  const { scene, token, actor } = message.speaker ?? {};
  const find = (uuid: string): unknown => {
    try {
      return lookUp?.(uuid) ?? null;
    } catch {
      return null;
    }
  };
  const spoken =
    scene && token ? (find(`Scene.${scene}.Token.${token}`) as { actor?: unknown } | null) : null;
  return [spoken?.actor, actor ? find(`Actor.${actor}`) : null, message.author?.character, null];
}

const isMarked = (message: RollMessage): boolean =>
  (message.flags?.[MODULE_ID] as Record<string, unknown> | undefined)?.[WAITING_FLAG] === true;

async function outcomeOf(
  response: Awaited<ReturnType<CooClient['call']>>,
  campaign: string
): Promise<RollOutcome> {
  if (response === 'signed-out' || response.status >= 500) {
    return 'later';
  }
  const body = (await response.json().catch(() => null)) as {
    busy?: unknown;
    posted?: unknown;
  } | null;
  if (response.status === 200 && body?.busy === true) {
    return 'later';
  }
  if (response.status !== 200 || body?.posted === false) {
    logger.warn(
      `Player rolls: ${campaign}'s combat topic did not take them (${String(response.status)}).`
    );
    return 'never';
  }
  return 'sent';
}

export function startRollPosts(parts: RollPostParts, summon: RollPorts['summon']): RollPosts {
  const { hooks, settings, client } = parts;
  const globals = parts.globals as StartGlobals;
  settings.register(MODULE_ID, PLAYER_ROLLS_SETTING, {
    name: "Post players' rolls to the combat topic",
    hint:
      "Every roll a player makes where everyone can see it is told in their campaign's combat topic: who, what " +
      "for, the total and the dice. Secret, blind and private rolls, and the GM's own, are never posted. With no " +
      "GM online the roll waits for one, or for ComeOnOver's helper.",
    scope: 'world',
    config: true,
    type: Boolean,
    default: true,
  });
  const shared = sharedBandPorts(hooks as unknown as CauseHooks, globals);
  const campaignOf = (message: RollMessage): string | null => {
    for (const actor of rollers(message, globals.fromUuidSync)) {
      const choice = withFightCampaign(
        campaignOfCharacter(actor, globals.game as FoundryGame | undefined),
        actor,
        globals,
        shared.campaign
      );
      if (choice.kind === 'one') {
        return choice.code;
      }
    }
    return null;
  };
  const reporter = new RollReporter({
    enabled: () => settings.get(MODULE_ID, PLAYER_ROLLS_SETTING) !== false,
    role: shared.role,
    myId: () => globals.game?.user?.id,
    waiting: () =>
      (recentStrikeMessages(globals as RecentGlobals) as RollMessage[]).filter(isMarked),
    isMarked,
    mark: async (message, waiting) => {
      await (waiting
        ? message.setFlag?.(MODULE_ID, WAITING_FLAG, true)
        : message.unsetFlag?.(MODULE_ID, WAITING_FLAG));
    },
    campaignOf,
    post: async (campaign, rolls: readonly SentRoll[]) => {
      const path = `/api/pathwars/campaigns/${encodeURIComponent(campaign)}/rolls`;
      return outcomeOf(await client.call('POST', path, { rolls }), campaign);
    },
    summon,
    now: () => Date.now(),
    later: (run, ms) => setTimeout(run, ms),
  });
  const catchUp = (): void => {
    reporter.catchUp();
  };
  hooks.on('createChatMessage', (message: RollMessage) => {
    reporter.onCreated(message).catch((error: unknown) => {
      logger.warn(`Player rolls failed: ${error instanceof Error ? error.message : String(error)}`);
    });
  });
  /* A player's browser marked a roll just as a GM arrived. ⚠️ Never this browser's own marks: a roll that failed to
     post is marked by the GM's browser itself, and answering that would try again at once, for ever. */
  hooks.on('updateChatMessage', (message: RollMessage, _c: never, _o: never, userId: string) => {
    if (userId !== globals.game?.user?.id && isMarked(message)) {
      catchUp();
    }
  });
  hooks.on('userConnected', catchUp);
  catchUp();
  return { catchUp, work: () => (reporter.busy() ? [ROLLS_WORK] : []) };
}
