import { startAutoApply } from './automation/startAutoApply.js';
import { startAutoDamage } from './automation/startAutoDamage.js';
import type { AutoDamageGlobals } from './automation/startAutoDamage.js';
import { startSaveSummary } from './automation/startSaveSummary.js';
import { startSpellSaves } from './automation/startSpellSaves.js';
import { startSpellDamage } from './automation/startSpellDamage.js';
import type { AutoGlobals } from './automation/buildAutoApply.js';
import { startBands } from './bands/startBands.js';
import type { CooClient } from './bands/CooClient.js';
import { startHpCheck } from './hpcheck/startHpCheck.js';
import { startEncounterSync } from './encounter/startEncounterSync.js';
import { startWorldSwaps } from './swaps/startWorldSwaps.js';
import type { SwapGlobals } from './swaps/startWorldSwaps.js';
import { startAfkGuard } from './swaps/startAfkGuard.js';
import { markLogOuts } from './swaps/signOutNote.js';
import type { LogOutGame } from './swaps/signOutNote.js';
import { foundryCreateUser } from './swaps/LiveUsers.js';
import type { UserGlobals } from './swaps/LiveUsers.js';
import { startRestoreOwners } from './owners/startRestoreOwners.js';
import type { OwnerGlobals } from './owners/startRestoreOwners.js';
import { startWorldSize } from './world/startWorldSize.js';
import { startMaintenance } from './maintenance/startMaintenance.js';
import { startViewportFit } from './viewport/startViewportFit.js';
import { registerWelcomeSettings, startSheetRequests } from './welcome/startSheetRequests.js';
import type { WelcomeGlobals } from './welcome/startSheetRequests.js';
import { startWelcome } from './welcome/startWelcome.js';
import { startImport } from './welcome/startImport.js';
import type { ImportGlobals } from './welcome/startImport.js';
import type { SizeGlobals } from './world/startWorldSize.js';
import { MODULE_ID } from './constants.js';
import { startHelperCall } from './helper/startHelperCall.js';
import { POSTS_WORK } from './helper/waitingWork.js';
import { storePlayerCampaigns } from './welcome/playerCampaigns.js';
import { storeExtraSheets } from './welcome/extraSheets.js';
import { startCompanions } from './welcome/startCompanions.js';
import { storePartyOwners } from './owners/partyOwners.js';
import { startPartyOwners } from './owners/startPartyOwners.js';
import type { HelperCall, HelperGlobals } from './helper/startHelperCall.js';
import { PARTY_LIST_WORK, partyListBehind } from './welcome/partyListWork.js';
import type { FoundryGame } from './foundry/PartyAccess.js';
import type { HpLogQueue } from './bands/hpLogQueue.js';
import { startCooTab } from './cootab/startCooTab.js';
import type { CooTabGlobals } from './cootab/startCooTab.js';
import { dualClassApi } from './dualclass/dualClassMacro.js';
import { startDualClass } from './dualclass/startDualClass.js';
import { smiteApi, startSmite } from './smite/smiteMacro.js';
import { breatherApi, startBreatherMacro } from './breather/breatherMacro.js';
import type { MacroGlobals } from './breather/breatherMacro.js';
import { startBreatherPosts } from './breather/breatherPost.js';
import { startRollPosts } from './rollposts/startRollPosts.js';
import { facingApi, startTokenFacing } from './facing/startTokenFacing.js';
import type { FacingGlobals } from './facing/startTokenFacing.js';
import { startPartyNames } from './facing/partyNames.js';
import { pendingLevelApi, startPendingLevels } from './levels/startPendingLevels.js';
import { startAutomationsRelay } from './helper/startAutomationsRelay.js';
import type { LevelGlobals } from './levels/startPendingLevels.js';

/**
 * Starting everything that waits for `ready`. Extracted from main.ts 2026-09-20, when adding world
 * swaps took the entry point over its size ceiling.
 *
 * ⚠️ EVERY ONE OF THESE IS OFF UNTIL A GM TURNS IT ON, per world, except world swaps: that one only
 * makes ComeOnOverUno ask before it closes the world, so off is the dangerous setting (`src/swaps`).
 * The new-player welcome is on, but puts sheets in the coded party, else the world's primary party (`src/welcome`).
 *
 * ⚠️ The COO ones start only when `init` managed to build the client, because their settings were
 * registered in the same breath and neither exists without it.
 */
export interface FeatureParts {
  readonly deck: Parameters<typeof startAutoApply>[0];
  /* Foundry's own globals, not each module's narrower view of them: every one of these reads a
     different subset, and the intersection of five subsets is not a thing main.ts can hand over. */
  readonly hooks: FoundryHooks;
  readonly settings: FoundryClientSettings;
  readonly globals: typeof globalThis;
  readonly document: Document;
  readonly client: CooClient | null;
}

/** What the module's `api` gains beyond the instance: each feature's call for a GM's macro. */
export function featureApi(globals: object): object {
  return {
    ...breatherApi(globals),
    ...facingApi(globals),
    ...pendingLevelApi(globals),
    ...dualClassApi(globals),
    ...smiteApi(globals),
  };
}

export function startFeatures(parts: FeatureParts): void {
  const { deck, hooks, settings, globals, client } = parts;
  /* Phase 2: off per world until a GM turns it on. See automation/startAutoApply.ts. */
  startAutoApply(deck, hooks, settings, globals as AutoGlobals);
  /* A Strike that hits rolls its own damage (2026-12-25): on for GMs. See automation/autoDamageRule.ts. */
  startAutoDamage(hooks, settings, globals as AutoDamageGlobals, parts.document);
  startSpellSaves(deck, hooks, settings, globals as AutoGlobals, parts.document);
  /* The saves card and the caster's pop-up (2026-10-07), told by spell damage when its damage lands. */
  const summary = startSaveSummary(hooks, settings, globals);
  startSpellDamage(deck, hooks, settings, globals as AutoGlobals, summary.onDamageApplied);
  /* Health bands: off until a party has a campaign. See bands/startBands.ts. */
  const hpLog: { queue?: HpLogQueue } = {};
  startBands(hooks, settings, globals, client, (queue) => {
    hpLog.queue = queue;
  });
  /* HP given back twice, by hand and by undo: the GMs are whispered (2026-12-27). See src/hpcheck. */
  startHpCheck(hooks, globals);
  /* Restore owners: a GM button giving players back what their pre-move user owned. See src/owners. */
  startRestoreOwners(settings, globals as OwnerGlobals);
  /* Party owners (2026-10-12): COO's listed users own the primary party sheet, and no other. */
  startPartyOwners(hooks, settings, globals as Parameters<typeof startPartyOwners>[2]);
  /* New players: welcomed, sheet made by a GM, then a checklist. Coded party, else the primary party. */
  registerWelcomeSettings(settings);
  startSheetRequests(hooks, settings, globals as WelcomeGlobals);
  /* Companion sheets (2026-10-12): a familiar, animal companion or eidolon gets its own sheet. */
  startCompanions(hooks, settings, globals as Parameters<typeof startCompanions>[2]);
  /* The helper call starts below, once COO is signed in; a microtask later it has. */
  const helper: { call?: HelperCall } = {};
  startWelcome(hooks, settings, globals, parts.document, () => {
    queueMicrotask(() => void helper.call?.summon().catch(() => undefined));
  });
  startImport(hooks, globals as ImportGlobals);
  /* Dual class (2026-10-12): a player asks, the designated GM builds, the sheet gets it. See src/dualclass. */
  startDualClass(hooks, globals, parts.document);
  /* The Coo tab on character sheets (2026-12-08): dual class and COO import in one place. See src/cootab. */
  startCooTab(hooks, globals as CooTabGlobals, parts.document, hpLog.queue);
  /* Take a Breather (No-Limit Stamina), 2026-11-02: a GM's browser puts the macro in Stamina worlds. See src/breather. */
  startBreatherMacro(settings, globals as MacroGlobals);
  /* Channel Smite, the Clerics+ version (2026-12-27): takes its effect off once used. See src/smite. */
  startSmite(hooks, globals);
  /* Default token facing (2026-11-14): new tokens mirrored both ways and free to turn. See src/facing. */
  startTokenFacing(hooks, settings, globals as FacingGlobals);
  /* Party characters' tokens always show their name (2026-12-27). See src/facing/partyNames.ts. */
  startPartyNames(hooks, settings, globals);
  /* Pending levels (2026-11-14): a level a script left on an actor, applied by one GM. See src/levels. */
  startPendingLevels(hooks, globals as LevelGlobals);
  /* PF2e Automations' GM-only messages, kept with no GM online and replayed by one (2026-12-01, src/helper). */
  startAutomationsRelay(hooks, globals);
  /* Idle GM sign-out: frees the world whether or not COO is signed in, so it starts before that check. */
  const idleSeconds = startAfkGuard(settings, globals, {
    target: parts.document,
    now: () => Date.now(),
    every: (run, ms) => setInterval(run, ms),
  });
  /* Log Out leaves a note so the COO portal does not auto-enter again (2026-10-18, src/swaps/signOutNote.ts). */
  markLogOuts((globals as { game?: LogOutGame }).game, globals.sessionStorage);
  /* COO's nightly update: a countdown, then its progress page. Needs no COO sign-in. See src/maintenance. */
  startMaintenance(globals, parts.document);
  /* A browser that says the page is wider than its window: #interface held inside it (2026-12-13, src/viewport). */
  startViewportFit(globals, parts.document);
  if (client === null) {
    return;
  }
  /* Who plays which campaign, from COO: picks the party where campaigns share a world. */
  const storeCampaigns = async (value: unknown): Promise<void> =>
    storePlayerCampaigns(settings, value);
  /* Who may make a second sheet, from COO (src/welcome/extraSheets.ts). */
  const storeExtra = async (value: unknown): Promise<void> => storeExtraSheets(settings, value);
  const storeOwners = async (value: unknown): Promise<void> => storePartyOwners(settings, value);
  /* 🎲 Players' open rolls, told to their campaign's combat topic (2026-12-30). See src/rollposts. */
  const rolls = startRollPosts({ ...parts, client }, async () => helper.call?.summon());
  /* No GM online: ask COO's helper GM to come and do what this browser queued. See src/helper. */
  helper.call = startHelperCall(
    hooks,
    globals as HelperGlobals,
    async (path, body) => client.tell(path, body),
    (
      globals as { game?: { modules?: { get(id: string): object | undefined } } }
    ).game?.modules?.get(MODULE_ID),
    storeCampaigns,
    () => [
      ...(partyListBehind(settings, (globals as { game?: FoundryGame }).game)
        ? [PARTY_LIST_WORK]
        : []),
      ...(client.pending > 0 ? [POSTS_WORK] : []),
      ...rolls.work(),
    ],
    storeExtra,
    storeOwners,
    (key) => {
      client.useVisitKey(key);
      rolls.catchUp();
    }
  );
  /* 🫁 Each No-Limit Stamina breather, told to the character's campaign's combat topic (2026-11-02). */
  startBreatherPosts(hooks, globals, client);
  /* Encounter sync: off per world; its settings exist only if init built the client. */
  startEncounterSync(hooks, settings, globals, client);
  /* World swaps: tells COO a GM is here, and asks before another campaign takes the server. */
  startWorldSwaps(settings, globals as SwapGlobals, client, undefined, {
    ...(idleSeconds === undefined ? {} : { idleSeconds }),
    createUser: foundryCreateUser(globals as UserGlobals),
    campaigns: storeCampaigns,
    extraSheets: storeExtra,
    partyOwners: storeOwners,
  });
  /* One question at launch: is this world bigger than the GM asked to hear about? See src/world. */
  startWorldSize(hooks, settings, client, globals as SizeGlobals);
}
