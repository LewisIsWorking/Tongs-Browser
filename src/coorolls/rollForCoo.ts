import { GAMEMASTER_ROLE } from '../automation/automationRole.js';
import { escapeHtml } from '../bands/settingsMenu.js';
import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { ownModule } from '../helper/ownModule.js';
import { partyCharacter } from './partyCharacter.js';
import type { PartyGlobals } from './partyCharacter.js';
import { readRollJob } from './rollJob.js';
import type { RollJob } from './rollJob.js';
import { RollRefused } from './rollTypes.js';
import type { RollGlobals, Rolled } from './rollTypes.js';
import { groupSaves } from './groupSaves.js';
import { idsOf, skillCheck } from './skillCheck.js';
import { treatWounds } from './treatWounds.js';

/**
 * A roll ComeOnOverUno asks its helper GM to make. Added 2026-12-28.
 *
 * Lewis, 2026-12-28: "it could help reduce the dependency on me going on Foundry for doing rolls", then "It should
 * be secure, not just a backdoor". So, in order: a full GM's browser, a world whose GM switched this on, a job from
 * the short list (`rollJob.ts`), an id never used before, and a character of that campaign's own party.
 *
 * ⛔ ONE ID, ONE ROLL. The id is written down BEFORE the dice are thrown, so a request sent again, or one whose
 *    visit died halfway, cannot fish for a better number.
 * ⚠️ Every roll leaves a card in Foundry's chat saying ComeOnOver made it and what it came to.
 * ⚠️ Never throws: the caller is a hidden browser on COO's server, and needs words it can pass on.
 */
export const COO_ROLLS_SETTING = 'cooRolls';
const COO_ROLLS_DONE_SETTING = 'cooRollsDone';
const REMEMBERED = 200;

export interface RollSettings {
  register(namespace: string, key: string, data: object): void;
  get(namespace: string, key: string): unknown;
  set(namespace: string, key: string, value: unknown): Promise<unknown>;
}

export type CooRollGlobals = RollGlobals &
  PartyGlobals & { readonly game?: { readonly user?: { readonly role?: number } } };

export type CooRollAnswer =
  | ({ readonly ok: true; readonly requestId: string } & Rolled)
  | {
      readonly ok: false;
      readonly requestId: string | null;
      readonly reason: string;
    };

export function registerCooRollSettings(settings: RollSettings): void {
  settings.register(MODULE_ID, COO_ROLLS_SETTING, {
    name: 'Rolls asked for through ComeOnOver',
    hint: 'Lets ComeOnOver make a skill check, Treat Wounds or saving throws (with their damage) for party characters when the GM asks outside Foundry. It can do nothing else, and each roll says so in chat.',
    scope: 'world',
    config: true,
    restricted: true,
    type: Boolean,
    default: false,
  });
  settings.register(MODULE_ID, COO_ROLLS_DONE_SETTING, {
    scope: 'world',
    config: false,
    type: Array,
    default: [],
  });
}

async function claim(settings: RollSettings, requestId: string): Promise<void> {
  const stored = settings.get(MODULE_ID, COO_ROLLS_DONE_SETTING);
  const done: readonly unknown[] = Array.isArray(stored) ? stored : [];
  if (done.includes(requestId)) {
    throw new RollRefused('That request has already been rolled.');
  }
  await settings.set(MODULE_ID, COO_ROLLS_DONE_SETTING, [...done, requestId].slice(-REMEMBERED));
}

async function roll(
  job: RollJob,
  globals: CooRollGlobals,
  settings: RollSettings
): Promise<Rolled> {
  if (job.kind === 'saves') {
    const found = job.characters.map((name) => partyCharacter(globals, job.campaign, name));
    if (new Set(found).size < found.length) {
      throw new RollRefused('The same character is named twice.');
    }
    await claim(settings, job.requestId);
    return groupSaves(globals, found, job);
  }
  const character = partyCharacter(globals, job.campaign, job.character);
  if (job.kind === 'check') {
    await claim(settings, job.requestId);
    return skillCheck(character, job.skill);
  }
  const patient = partyCharacter(globals, job.campaign, job.patient);
  await claim(settings, job.requestId);
  return treatWounds(globals, character, patient, job);
}

let queue: Promise<unknown> = Promise.resolve();

/** One at a time: two jobs at once could both find the same id unused, or the same patient hurt. */
export async function rollForCoo(
  value: unknown,
  globals: CooRollGlobals,
  settings: RollSettings
): Promise<CooRollAnswer> {
  const mine = queue.then(async () => answer(value, globals, settings));
  queue = mine;
  return mine;
}

async function answer(
  value: unknown,
  globals: CooRollGlobals,
  settings: RollSettings
): Promise<CooRollAnswer> {
  const asked = (value as { requestId?: unknown } | null | undefined)?.requestId;
  const requestId = typeof asked === 'string' ? asked : null;
  try {
    if (globals.game?.user?.role !== GAMEMASTER_ROLE) {
      throw new RollRefused('Only a Gamemaster can make a requested roll.');
    }
    if (settings.get(MODULE_ID, COO_ROLLS_SETTING) !== true) {
      throw new RollRefused('Rolls through ComeOnOver are switched off in this world.');
    }
    const job = readRollJob(value);
    if (typeof job === 'string') {
      throw new RollRefused(job);
    }
    const rolled = await roll(job, globals, settings);
    const note = await globals.ChatMessage.create({
      content: `<p>${escapeHtml(rolled.summary)}</p><p><em>Rolled by ComeOnOver, asked for by the GM.</em></p>`,
    });
    return {
      ok: true,
      requestId: job.requestId,
      ...rolled,
      messageIds: [...rolled.messageIds, ...idsOf([note])],
    };
  } catch (error) {
    if (error instanceof RollRefused) {
      return { ok: false, requestId, reason: error.message };
    }
    logger.warn(
      `A requested roll failed: ${error instanceof Error ? error.message : String(error)}`
    );
    /* ⛔ No id: the dice may already be on the table, and COO reads a missing id as "unknown", never "not rolled". */
    return {
      ok: false,
      requestId: null,
      reason: 'The roll failed partway. Check Foundry before asking again.',
    };
  }
}

/** Adds `helper.roll(job)` beside the calls COO's helper GM already uses (`startHelperCall`). */
export function startCooRolls(settings: RollSettings, globals: object): void {
  registerCooRollSettings(settings);
  const entry = ownModule(globals);
  if (entry !== undefined) {
    entry.helper = {
      ...entry.helper,
      roll: async (job: unknown) => rollForCoo(job, globals as CooRollGlobals, settings),
    };
  }
}
