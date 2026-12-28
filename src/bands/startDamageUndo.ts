import type { FoundryGame } from '../foundry/PartyAccess.js';
import type { CardPorts, SharedBandPorts } from './bandPorts.js';
import { subjectsForActor, viewsForActor } from './bandTokens.js';
import type { CooClient } from './CooClient.js';
import { marksUndone } from './causeWatch.js';
import type { CauseHooks, DamageTakenMessage } from './causeWatch.js';
import { characterUndone, enemyUndone, readDamageCard } from './damageUndo.js';
import type { UndonePost } from './damageUndo.js';
import { healthHistory, withHistory } from './healthHistory.js';
import { logFailure } from './logFailure.js';
import { poolsOf } from './hpChange.js';
import type { CampaignChoice } from './partyCampaign.js';
import type { StartGlobals } from './startBands.js';
import { campaignOfCharacter } from './startHpLog.js';

/**
 * Telling the combat topic that a hit was taken back, when PF2e's damage card is marked undone. Added 2026-12-27;
 * see `damageUndo.ts`.
 *
 * ⚠️ A CHARACTER'S UNDO IS TOLD AFTER THE FIGHT TOO. The GM often notices a wrong hit once the encounter is
 * closed, and the topic still shows it, so the campaign falls back to the character's own, as the HP history does.
 * An enemy's is told only while its band would be.
 */
export const UNDO_NOT_DEPLOYED =
  'ComeOnOverUno cannot post undone damage yet (the server has not been updated), so the combat topic was not told.';

interface UndonePlan {
  readonly choice: CampaignChoice;
  readonly post: UndonePost;
}

export interface UndoPorts extends Pick<SharedBandPorts, 'role' | 'campaign' | 'warn'>, CardPorts {
  /** The player-hit setting: a table that is not told of hits is not told of them being undone. */
  readonly playerHits: () => boolean;
}

function plan(
  message: DamageTakenMessage,
  systemId: string,
  userId: unknown,
  globals: StartGlobals,
  ports: UndoPorts
): UndonePlan | null {
  const card = readDamageCard(message, systemId);
  if (card === null) {
    return null;
  }
  const actor: unknown = globals.fromUuidSync?.(card.actorUuid);
  const shown = ports.shownFor(message, card.actorUuid);
  const byGm = isGm(globals, userId);
  if ((actor as { type?: unknown } | null | undefined)?.type !== 'character') {
    const subject = subjectsForActor(actor, globals).find((each) => each !== null) ?? null;
    /* ⛔ An enemy's band never moved when Temporary HP took the whole hit, so the topic heard of no hit. */
    return subject === null || card.amount === 0
      ? null
      : {
          choice: ports.campaign(subject.tokenUuid),
          post: enemyUndone(card, subject, shown, byGm),
        };
  }
  const pools = poolsOf(actor);
  const views = viewsForActor(actor, globals).filter((view) => view !== null);
  if (!ports.playerHits() || pools === null || views.some((view) => view.hidden)) {
    return null;
  }
  const name = views[0]?.name ?? (actor as { name?: string }).name ?? 'A character';
  const fighting = views.find((view) => view.inCombat);
  return {
    choice:
      fighting === undefined
        ? campaignOfCharacter(actor, globals.game as FoundryGame | undefined)
        : ports.campaign(fighting.tokenUuid),
    post: {
      ...characterUndone(card, { name, image: views[0]?.image ?? null }, pools, shown, byGm),
      ...withHistory(healthHistory(card.actorUuid, globals, ports.shownFor)),
    },
  };
}

/** The user who pressed undo, looked up alone: `game.users` is a listing, kept behind its own boundary. */
function isGm(globals: StartGlobals, userId: unknown): boolean {
  const user = globals.fromUuidSync?.(`User.${String(userId)}`) as { isGM?: unknown } | null;
  return user?.isGM === true;
}

/** Foundry's `updateChatMessage`, on every browser; only the active full GM's posts. */
export function startDamageUndo(
  hooks: Pick<CauseHooks, 'on'>,
  globals: StartGlobals,
  client: Pick<CooClient, 'call'>,
  ports: UndoPorts
): void {
  /* ⚠️ One at a time, in order: COO's rotating refresh token must not be spent by two requests at once. */
  let queue: Promise<void> = Promise.resolve();
  const send = async (campaign: string, post: UndonePost): Promise<void> => {
    const response = await client
      .call('POST', `/api/pathwars/campaigns/${encodeURIComponent(campaign)}/damage-undone`, post)
      .catch(() => null);
    if (response === 'signed-out') {
      return;
    }
    /* An older server answers an unknown POST with a 404, or with its web app's page. */
    const body =
      response?.status === 200
        ? ((await response.json().catch(() => null)) as { posted?: unknown } | null)
        : null;
    /* ⚠️ `posted: false` is COO's own answer that Telegram refused it, not an old server. */
    if (response?.status === 404 || (response?.status === 200 && body?.posted === undefined)) {
      ports.warn(UNDO_NOT_DEPLOYED);
    } else if (body?.posted !== true) {
      ports.warn(
        `Tongs Browser could not tell the combat topic that ${post.name}'s hit was undone.`
      );
    }
  };
  const tell = async (message: DamageTakenMessage, changes: unknown, userId: unknown) => {
    const systemId = globals.game?.system?.id ?? '';
    if (ports.role() !== 'act' || !marksUndone(changes, systemId)) {
      return;
    }
    const undone = plan(message, systemId, userId, globals, ports);
    if (undone === null) {
      return;
    }
    const { choice, post } = undone;
    if (choice.kind !== 'one') {
      ports.warn(
        `Tongs Browser cannot tell which campaign ${post.name} belongs to, so the combat topic was not told of the undone hit.`
      );
      return;
    }
    queue = queue.then(async () => send(choice.code, post));
    return queue;
  };
  hooks.on(
    'updateChatMessage',
    (message: DamageTakenMessage, changes: unknown, _options: unknown, userId: unknown) => {
      tell(message, changes, userId).catch(logFailure('Undone damage'));
    }
  );
}
