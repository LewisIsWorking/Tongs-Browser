import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { activity } from '../bands/activityLog.js';
import type { CooClient } from '../bands/CooClient.js';
import { campaignOfCharacter } from '../bands/startHpLog.js';
import { readGmPresence } from '../foundry/DesignatedGm.js';
import type { GmGame } from '../foundry/DesignatedGm.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import { CHARGE_NAME } from '../harm/harmRules.js';
import { LEDGER_FLAG, overflow, touchesLedger, waitingChanges } from './resourceLedger.js';
import type { ResourceChange } from './resourceLedger.js';
import { ResourceSender } from './ResourceSender.js';
import type { SendOutcome } from './ResourceSender.js';
import { ResourceWatch } from './ResourceWatch.js';

/**
 * Connecting resource tracking to Foundry and ComeOnOverUno. Added 2026-11-29; see `resourceLedger.ts` for why
 * the changes wait on the character.
 *
 * ⛔ NO SETTING, as for the HP log: a record a checkbox can silence is not one.
 * ⚠️ In `check:documents`' BOUNDARY: it lists `game.actors`, in the GM's browser only, failing closed, and
 *    shows nobody anything but a character's name in a warning to the GM.
 */
interface CharacterDoc {
  readonly type?: unknown;
  update(data: object): Promise<unknown>;
  unsetFlag(scope: string, key: string): Promise<unknown>;
}

export interface ResourceGlobals {
  readonly game?: GmGame & {
    readonly user?: {
      readonly id?: string;
      readonly name?: string | null;
      readonly isGM?: boolean;
    };
    readonly actors?: Iterable<unknown>;
  };
  readonly foundry?: { readonly utils?: { randomID?(length?: number): string } };
  readonly ui?: { readonly notifications?: { warn?(message: string): unknown } };
}

const RESOURCE_PATH = (campaign: string) =>
  `/api/pathwars/campaigns/${encodeURIComponent(campaign)}/resource-change`;

async function postResourceChange(
  client: Pick<CooClient, 'call'>,
  campaign: string,
  change: ResourceChange,
  warn: (message: string) => void
): Promise<SendOutcome> {
  const { harm, reason, ...record } = change;
  /* 🖤 A harm charge is told to the combat topic too: COO writes the line, from these words (2026-12-27). */
  const announce = { ...CHARGE_NAME, ...(reason === undefined ? {} : { reason }) };
  const response = await client.call(
    'POST',
    RESOURCE_PATH(campaign),
    harm === true ? { ...record, announce } : record
  );
  if (response === 'signed-out') {
    return response;
  }
  if (response.status === 404) {
    return 'not-deployed';
  }
  /* ⚠️ A 400 for this change will be a 400 every time, but a bad campaign code is the party's fault, not its. */
  if (response.status === 400) {
    const refusal = (await response.json().catch(() => null)) as { error?: unknown } | null;
    return typeof refusal?.error === 'string' && refusal.error.includes('CAMPAIGN')
      ? 'failed'
      : 'refused';
  }
  if (response.status !== 200) {
    return 'failed';
  }
  /* An older server answers an unknown POST with its web app's page, a 200 that is not a record. */
  const body = (await response.json().catch(() => null)) as {
    recorded?: unknown;
    posted?: unknown;
    duplicate?: unknown;
  } | null;
  if (harm === true && body?.posted === false && body.duplicate !== true) {
    warn(
      `${change.name}'s ${CHARGE_NAME.one} change was recorded, but Telegram did not take the combat topic post.`
    );
  }
  return body?.recorded === true ? 'sent' : 'not-deployed';
}

const fallbackId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 16);

/** Adds the changes to the character's ledger in one update, then makes room by dropping the oldest. */
async function keepChanges(character: unknown, changes: readonly ResourceChange[]): Promise<void> {
  const doc = character as CharacterDoc;
  const drop = overflow(waitingChanges(character), changes.length);
  await doc.update(
    Object.fromEntries(
      changes.map((change) => [`flags.${MODULE_ID}.${LEDGER_FLAG}.${change.changeId}`, change])
    )
  );
  for (const changeId of drop) {
    await doc.unsetFlag(MODULE_ID, `${LEDGER_FLAG}.${changeId}`);
  }
}

export function startResourceLog(
  hooks: Pick<FoundryHooks, 'on'>,
  globals: ResourceGlobals,
  client: Pick<CooClient, 'call'> | null,
  harmKept: () => void = () => undefined
): ResourceSender | null {
  const failed = (what: string) => (error: unknown) => {
    logger.warn(`${what} failed: ${error instanceof Error ? error.message : String(error)}`);
  };
  const watch = new ResourceWatch({
    myUserId: () => globals.game?.user?.id ?? null,
    myName: () => globals.game?.user?.name ?? 'Someone',
    now: () => Date.now(),
    newId: () => globals.foundry?.utils?.randomID?.(16) ?? fallbackId(),
    keep: keepChanges,
    harmKept,
  });
  const warn = (message: string): void => {
    activity.record('warning', message);
    globals.ui?.notifications?.warn?.(message);
  };
  const sender =
    client === null
      ? null
      : new ResourceSender({
          isDesignatedGm: () => readGmPresence({ getGame: () => globals.game }).isMe,
          /* ⛔ GM only, failing closed. */
          characters: () =>
            globals.game?.user?.isGM === true
              ? [...(globals.game.actors ?? [])].filter(
                  (actor) => (actor as CharacterDoc | null)?.type === 'character'
                )
              : [],
          campaignOf: (character) =>
            campaignOfCharacter(character, globals.game as FoundryGame | undefined),
          post: async (campaign, change) => postResourceChange(client, campaign, change, warn),
          clear: async (character, changeId) => {
            await (character as CharacterDoc).unsetFlag(MODULE_ID, `${LEDGER_FLAG}.${changeId}`);
          },
          warn,
        });
  hooks.on('preUpdateActor', (actor: unknown) => {
    watch.beforeUpdate('actor', actor);
  });
  hooks.on('preUpdateItem', (item: unknown) => {
    watch.beforeUpdate('item', item);
  });
  hooks.on(
    'updateActor',
    (actor: unknown, changes: unknown, _options: unknown, userId: unknown) => {
      watch.afterUpdate('actor', actor, userId).catch(failed('Resource tracking'));
      if (touchesLedger(changes)) {
        sender?.flush().catch(failed('Resource records'));
      }
    }
  );
  hooks.on('updateItem', (item: unknown, _changes: unknown, options: unknown, userId: unknown) => {
    watch.afterUpdate('item', item, userId, options).catch(failed('Resource tracking'));
  });
  sender?.flush().catch(failed('Resource records'));
  return sender;
}
