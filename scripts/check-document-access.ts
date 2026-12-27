#!/usr/bin/env node
/**
 * Every document listing goes through one boundary. Added 2026-09-01.
 *
 * ⚠️ COVERS: `src/` reaching into `game.actors`, `game.folders`, `game.users` and the rest anywhere
 *   except the one module allowed to, so the permission filter is written once.
 * ⚠️ MISSES: a listing obtained some other way entirely - a hook payload, a socket message, or a
 *   document handed in by Foundry. Those cannot be spotted by shape, and the boundary module's own
 *   tests are what cover them.
 * ANCHORED: audited 2026-09-01 before the sheet-creation pickers existed. `src/` enumerated NOTHING,
 *   so the rule "never show what the user may not see" held because there was no listing to get
 *   wrong. The pickers are the first listing this module has ever had.
 * PROVEN: `--self-test` feeds it a real enumeration, the allowed `activeGM` lookup, and a comment
 *   mentioning the pattern, and `npm run check:documents` RUNS it before the real check.
 *
 * Run: npm run check:documents
 */
import { readFileSync } from 'node:fs';

import { findDocumentAccess, selfTest } from './documents/rules.ts';
import { listSourceFiles } from './sizes/listing.ts';

if (process.argv.includes('--self-test')) {
  selfTest();
  process.exit(0);
}

/**
 * The modules allowed to enumerate, each of which must filter by permission immediately.
 *
 * ⚠️ `FoundryActions` was found by this guard on its first run, and a hand grep had missed it: the
 * pattern `game.actors` cannot match `game?.actors`, because the unescaped dot matches exactly one
 * character. The audit that preceded this guard therefore reported "the module enumerates nothing",
 * which was wrong.
 *
 * It is listed rather than fixed because it is already correct, and correct in the shape every future
 * listing should copy. `openCharacterSheet` reads `game.actors` and hands it straight to
 * `resolveCharacterSheet`, which keeps only `isOwner === true` and opens a sheet only when exactly
 * one survives. No name is ever displayed, and the one actor it can open is one the user owns.
 *
 * The obligation that comes with being on this list: enumerate, filter by permission in the same
 * breath, and never render an unfiltered result.
 */
const BOUNDARY: readonly string[] = [
  /*
   * ⚠️ Added 2026-11-29 with resource tracking. It lists the world's characters only in a GM's browser,
   * failing closed, to send the changes players' browsers kept on them; it shows nothing but a name in a
   * warning to that GM.
   */
  'src/resources/startResourceLog.ts',
  /*
   * ⚠️ Added 2026-12-27 with harm charges. Only the acting GM's browser looks through the characters, for a yes
   * or no on whether any has harm charges, so the macro is made only where it is of use. It renders nothing.
   */
  'src/harm/harmMacro.ts',
  'src/foundry/FoundryActions.ts',
  /*
   * ⚠️ Added 2026-09-02 with the party pickers. It is the boundary this guard was written FOR, ahead
   * of it existing. It filters parties to those the viewer has at least LIMITED on, fails closed when
   * a document cannot answer, and hands the result to `PartyRoster` for the authorisation rules.
   */
  'src/foundry/PartyAccess.ts',
  /*
   * ⚠️ Added 2026-12-26. It lists USERS, for the GM's "Player loading times" button. It answers an empty list
   * unless the viewer's own role is full GM, and it reads one flag and the name, never a document of the world.
   */
  'src/loadtimes/loadTimesMenu.ts',
  /*
   * ⚠️ Added 2026-09-06, and it is the one entry that does NOT enumerate. It resolves a single user
   * by an id already in hand and reads one flag off them, to prove a create request came from the
   * user it names. It lists nothing and renders nothing: the value is compared for equality and
   * discarded, so the rule this guard protects, never show a player a document they cannot see, is
   * met by there being no output at all. If it ever grows a listing, it must grow a filter with it.
   */
  'src/relay/BuildRequestProof.ts',
  /*
   * ⚠️ Added 2026-09-13 with the GM roll deck, the first listing of chat messages. It returns nothing
   * at all to a non-GM, and keeps only messages Foundry says are `visible`, which covers whispers and
   * blind rolls. Both fail closed.
   */
  'src/deck/listDeckMessages.ts',
  /*
   * ⚠️ Added 2026-09-14 with phase 2's auto-apply. It reads the recent chat log to pair a damage roll
   * with its attack and to find queued hits. GM only and `visible === true`, both failing closed, and
   * nothing it returns is ever shown.
   */
  'src/automation/recentStrikeMessages.ts',
  /*
   * ⚠️ Added 2026-09-27 with live-add. Like `BuildRequestProof`, it does NOT enumerate: it resolves
   * one user by the id COO sent, only in a GM's browser, to set a password instead of creating them
   * twice. It lists nothing and renders nothing. If it ever grows a listing, it must grow a filter.
   */
  'src/swaps/LiveUsers.ts',
  /*
   * ⚠️ Added 2026-09-29 with "Restore owners". It DOES enumerate every user and world document, and it is
   * GM only, failing closed on `game.user.isGM !== true`, behind a restricted settings menu. A GM can
   * already see everything it lists, so nothing is shown to anyone who could not see it before.
   */
  'src/owners/startRestoreOwners.ts',
  /*
   * ⚠️ Added 2026-10-05 with the new-player welcome. It DOES enumerate users and actors. The GM listings
   * (pending requests, the sheet made for one) return nothing to a non-GM, and the player's listing
   * keeps only character sheets they OWN, `isOwner === true`, failing closed. Nothing it lists is shown
   * to anyone who could not already open it.
   */
  'src/welcome/welcomeDocuments.ts',
  /*
   * ⚠️ Added 2026-10-12 with companion sheets. It DOES enumerate users and actors, GM only, failing closed
   * on `game.user.isGM !== true`: a player's browser gets an empty listing, and a GM can already open
   * everything it lists. Nothing it lists is rendered; it only decides which companion sheets to make.
   */
  'src/welcome/companionDocuments.ts',
  /*
   * ⚠️ Added 2026-10-12 with party owners, and like `LiveUsers` it does NOT enumerate. It reads PF2e's one
   * active party (`game.actors.party`) and looks up users one at a time by the ids COO sent, only in the
   * designated GM's browser. It lists nothing; the only thing shown is a user's name, to the GM.
   */
  'src/owners/startPartyOwners.ts',
  /*
   * ⚠️ Added 2026-10-12 with dual class. It DOES enumerate users, GM only, failing closed on
   * `game.user.isGM !== true`: a player's browser gets no requests and no sheet. Its one actor is looked up
   * by the id a request names, to check the asker OWNS it; the only thing shown is that sheet's name, to a
   * GM who can already see it.
   */
  'src/dualclass/dualClassDocuments.ts',
  /*
   * ⚠️ Added 2026-11-14 with default token facing. It DOES enumerate every actor, GM only, failing closed
   * on `game.user.isGM !== true`, and only when the GM presses its settings button or calls the API. It
   * renders nothing it lists: the GM is told a count, nothing else.
   */
  'src/facing/applyTokenFacing.ts',
  /*
   * ⚠️ Added 2026-11-14 with pending levels. It DOES enumerate every actor, GM only, failing closed on
   * `game.user.isGM !== true`, and by itself only in the designated GM's browser. It keeps only actors
   * carrying its own flag, and the only thing shown is such an actor's name, to the GM.
   */
  'src/levels/startPendingLevels.ts',
  /*
   * ⚠️ Added 2026-12-01 with the PF2e Automations relay. It DOES enumerate every user, designated GM only for
   * the replay and GM only for the helper's listing, failing closed on `game.user.isGM !== true`. It renders
   * nothing it lists: the helper is told a user's name and a count, and the GM can already see both.
   */
  'src/helper/replayRelays.ts',
];

const sources = listSourceFiles().filter(
  (file) => file.startsWith('src/') && file.endsWith('.ts') && !file.endsWith('.d.ts')
);

const offenders = sources
  .filter((file) => !BOUNDARY.includes(file))
  .flatMap((file) => findDocumentAccess(readFileSync(file, 'utf8'), file));

if (offenders.length > 0) {
  console.error(`${String(offenders.length)} document listing(s) outside the boundary:\n`);
  for (const offender of offenders) {
    console.error(`  ${offender.file}:${String(offender.line)}  ${offender.what}`);
    console.error(`    ${offender.text}`);
  }
  console.error(
    '\nA player must never be shown a sheet, party or folder they cannot see. Filter once, behind\n' +
      'one boundary, rather than at each call site: a rule applied in N places is eventually a rule\n' +
      'applied in N-1. Add the boundary module to BOUNDARY in this file if that is what this is.'
  );
  process.exit(1);
}

console.log(
  `No document listings outside the boundary, across ${String(sources.length)} source file(s).`
);
