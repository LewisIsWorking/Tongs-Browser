# src/welcome

New players. A player who joins a world and owns no character sheet is welcomed, asked for a name, and gets
a sheet made for them in the campaign's party. The sheet then opens with a checklist of what PF2e needs
filled in at level 1.

A player cannot create an actor in most worlds, so the sheet is made by a GM's browser. The request travels
as a flag on the player's own User document, which only they (and a GM) can write, so the server already
proves who asked. The answer travels back on the same User.

| File                       | What it is                                                                      |
| -------------------------- | ------------------------------------------------------------------------------- |
| `sheetRequest.ts`          | The request and answer flags, and reading them defensively                      |
| `campaignParty.ts`         | Which party a sheet goes in: the coded one, else the world's primary party      |
| `SheetRequests.ts`         | The GM side: serve each waiting request, once, one pass at a time               |
| `PartyHomes.ts`            | The GM side: a player's only sheet in no party joins their campaign's party     |
| `playerCampaigns.ts`       | Which campaigns each player posts in, as ComeOnOverUno said (world setting)     |
| `extraSheets.ts`           | The sheet limit, and who has a second from ComeOnOverUno (world setting)        |
| `sheetLimit.ts`            | Whether the welcome offers a second sheet, and remembering Not now on it        |
| `companionKinds.ts`        | Which feats grant a companion (by PF2e slug), and the actor type each gets      |
| `companionDocuments.ts`    | The GM's listing of characters and companions (a `check:documents` boundary)    |
| `Companions.ts`            | The GM side: a sheet for each companion, made once, in the character's party    |
| `startCompanions.ts`       | Its hooks and the Foundry calls: create, join, mark, whisper the player         |
| `partyListWork.ts`         | The shared party list as work a GM owes, so the helper GM is called to share it |
| `startSheetRequests.ts`    | The settings, the hooks that wake the GM side, and the Foundry wiring           |
| `welcomeDocuments.ts`      | Every user and actor listing the welcome makes (a `check:documents` boundary)   |
| `startWelcome.ts`          | The player side: which face to show, and the checklist for a new sheet          |
| `helperWake.ts`            | When the player's browser asks for COO's helper GM: once per page load each     |
| `WelcomeWindow.ts`         | The welcome window: ask, waiting, and turned down                               |
| `buildGuide.ts`            | The checklist, read from the sheet                                              |
| `guideView.ts`             | The sheet as the checklist reads it, its dual class and paragon feats included  |
| `variantRules.ts`          | Which variant rules are on: Workbench's Dual Class and Ancestry Paragon, and FA |
| `variantSteps.ts`          | The checklist's steps for those rules, each only while its rule is on           |
| `GuidePanel.ts`            | The checklist panel                                                             |
| `ClassPicker.ts`           | The welcome's "one class or two", with Dual Class on                            |
| `welcomeDualClass.ts`      | The two classes kept on the player's user until the sheet exists                |
| `startWelcomeDualClass.ts` | Asking for them as a dual class request, once the sheet is made                 |
| `importBuild.ts`           | Reading a ComeOnOverUno "Foundry VTT" export, as untrusted input                |
| `ImportPicker.ts`          | The welcome's optional file picker for that export                              |
| `applyImport.ts`           | Filling the sheet from PF2e's compendiums, by the names the export gives        |
| `importClass.ts`           | The class an import asks for, built from two when the export names two          |
| `startImport.ts`           | Running it once, in the owning player's browser                                 |

## Decided with Lewis, 2026-10-05

- **No GM online: the request waits** and is served the moment a GM joins. With a GM online it is immediate.
- **Welcome, then a guided build**: a window on first visit, then a checklist beside the new sheet.
- **The campaign's party**: the party with a campaign code (`bands/partyCampaign.ts`). With several, the
  player picks. With none, the world's primary party (PF2e's active party, "The Party"); with no party at
  all, the request waits and the GM is told once.

## Decided with Lewis, 2026-10-20

- **"We should build more of the dual class macro into the player onboarding experience"**: with PF2e
  Workbench's Dual Class rule on, the welcome asks one class or two, and the checklist gains a "Pick your
  dual class" step (opening the Dual class window on this sheet), plus an "Ancestry Paragon" step and a
  "Free Archetype" step while those rules are on. With a rule off the welcome and checklist are as before.

## Learnings

- ⛔ **Only the designated GM's browser serves** (`game.users.activeGM`). Every GM tab would otherwise
  make its own sheet for the same request.
- ⛔ **One pass at a time.** Answering a player fires `updateUser`, which wakes the GM side again while the
  first pass is still awaiting. A call made mid-pass becomes one more pass, never a second one alongside.
- ⚠️ **The sheet is marked with the request it was made for** (`madeForRequest`). A pass that made the
  sheet and then failed to answer finds it next time and answers with it, rather than making another.
- ⚠️ **The request is cleared and the answer written in ONE update**, so the player never sees both or
  neither. The new sheet becomes their assigned character unless they already have one.
- ⛔ **A sheet counts as the player's only when `isOwner === true`.** A limited view of somebody else's
  sheet must not stop a new player being welcomed.
- ⛔ **PF2e's `ancestry`, `heritage`, `background` and `class` are prototype getters.** Spreading the actor
  drops them, so the checklist's view is built field by field.
- ⭐ **An import is applied in the PLAYER's browser, not the GM's** (added 2026-10-05). The GM's browser only
  makes the sheet and carries the import onto it as a flag. Measured live: PF2e's Dwarf asks "Clan Weapon"
  and the Fighter asks for a skill on the screen of whoever adds them, so the player makes their own choices.
- ⛔ **Nothing from the file becomes item data.** COO's export gives only a name and a type per item, so each
  is PF2e's own compendium document found by that name. Lore is the exception (no compendium), made from a
  name and a rank. Unknown types are dropped, text is cut, numbers clamped, and the stored copy re-read.
- ⚠️ **Final modifiers, not boosts.** The export has no boost choices, so the sheet is set to PF2e's manual
  attributes with the export's modifiers. Spells are not added: a spell needs a spellcasting entry the
  export does not describe, so the player is told how many to add.
- ⚠️ **A reload resumes it.** Items already on the sheet are skipped (and still counted as imported), and
  `importDone` is set only at the end. Measured live: a run cut short mid-prompt finished on the next visit.
- ⚠️ **It was inert until a GM gave a party a campaign code**, so C07 made no sheet for a new player
  (2026-10-08). Now an uncoded world uses its primary party. The GM side shares the parties in a
  hidden world setting, because a player cannot see a party they are not in.
- ⚠️ **A copied-in sheet joined no party** (C07, 2026-10-10: Livy, so "The Party" read "No Members").
  `PartyHomes` now adds a player's sheet, but narrowly: one campaign party in the world (C00/C01 and C06/C11
  share worlds), the player in no party yet, exactly one loose sheet, and never the same sheet twice, so old
  worlds' retired sheets stay where they are and a GM can take one out.
- ⚠️ **A blank welcome sheet blocked the real one** (2026-10-11, Lai and Ryo in "The Party"). Anthony: "for people
  that already had a sheet it seems to import it successfully but not put it in the party sheet". The welcome
  had seated them with a blank sheet, so `PartyHomes` read them as already in a party. Now a welcome sheet with
  no ancestry, no class and no import on its way (`placeholder`) is set aside: one real loose sheet joins, and
  the blank one is taken OUT of the party, never deleted.
- ⚠️ **Two campaigns in one world picked no party** (2026-10-10). Lewis: "if you've messaged C01 CHAT then
  you should get sheet in the C01 party, likewise with C00". ComeOnOverUno reads the bot's roster and sends
  each player's campaign codes with the GM heartbeat (and to its helper GM), kept in the hidden world
  setting `playerCampaigns`. `pickParty` takes the one coded party among them; a player in both, or in
  neither, is still asked. Players can read that setting, which is fine: who posts where is public in the group.
- ⛔ **A world no GM had opened offered no sheet** (C00/C01, 2026-10-10, "Day 3 of asking for char sheets").
  Players read the party list a GM's browser shares, so it stayed empty after the parties got codes, the
  welcome closed, nothing was queued, and the helper GM was never called. Now the welcome calls the helper
  once per page load, and `partyListWork.ts` keeps its visit open until its Tongs has shared the list.
- ⛔ **The sheet limit: 1 each, 2 with `/extrasheet`, 2 at most** (2026-10-12, restated 2026-10-21). Every
  player may own 1 sheet per world; the bot's `/extrasheet` raises it to 2 (COO sends `extraSheets` beside
  `playerCampaigns`, in the heartbeat and `helper.extraSheets(map)`), and 2 is the hard maximum. ⛔ Companion
  and familiar classes add NOTHING: v0.61.0 gave 2 each plus 1 per companion kind, a misunderstanding Lewis
  corrected the same day. With a grant the welcome offers a second character; Not now on that is kept on the
  user until the sheets or the limit change. ⛔ The cap is enforced in
  `SheetRequests`, not only by the welcome hiding itself: any player can write a request flag.
- ⚠️ **Companion sheets never count** toward that cap, nor as a player's "one loose sheet" in `PartyHomes`.
  A companion is a sheet Tongs flagged `companionOf`, or one built from Companion Compendia by hand.
- ⭐ **Companions are found by slug, not by name** (2026-10-12), read from PF2e's own packs: the build
  writes `system.slug = sluggify(name)`. Familiars are PF2e's `familiar` actor with `system.master`; animal,
  undead and construct companions, eidolons and drones are `character` actors, as PF2e's own Droogami is.
  Tongs assumes PF2e Companion Compendia (`pf2e-animal-companions`) is active (Lewis, 2026-10-12) and tells
  the player which of its packs to drag the ancestry from; a missing pack is a notice, never a crash.
- ⛔ **A companion is made once.** `companionsMade` on the character keeps a deleted one deleted, and only
  characters in a party get one, so an old world's retired sheets do not all sprout familiars.
- 🔔 **A waiting request calls the helper again when its player comes back** (2026-10-16). AmazingRed asked
  in C00/C01 at night and had no sheet by morning: the helper GM was called only at the moment of asking, so
  one call turned away (COO allows one visit at a time, ten an hour) left the request for a GM to find. Each
  page load with a request still waiting now calls once. Lewis chose this over retrying on a timer, which
  would cost the VPS a helper visit every few minutes for nothing.
- ⭐ **The welcome's two classes reuse the Dual class pipeline whole** (2026-10-20). They wait on the player's
  own user (`welcomeDualClass`, naming the sheet request), and once the sheet made for that request exists,
  `startWelcomeDualClass` writes a dual class request, which `dualclass/startWaitingDualClass` checks and gives
  in the same browser at once (2026-12-30; before, a GM's browser built it). `dualClassFor` stops a second
  one. It waits while an import is still filling the sheet, since the import's own class would replace the
  dual class.
- ⛔ **A creator export can name two classes in one item** (2026-12-30). Since 29 Dec ComeOnOverUno writes a
  dual class character's class as "Oracle - Magus", which no compendium has, so the import reported it "Not
  found" and the sheet came out with no class. `importClass.ts` finds each half and builds the dual class.
- **The welcome links to the Character Creator** (2026-12-30), beside the file box. A player in C09 started
  from a blank sheet without knowing the creator existed, and picks both classes there from the start.
- 🔔 **Both rules add SLOTS, not feats** (2026-10-20). Terra was sure Ancestry Paragon "added no feats". The
  steps say so: drag ancestry feats into the Ancestry Paragon section, pick a dedication for Free Archetype.
  All three steps are optional: a player may keep one class, and Free Archetype starts at level 2.
- ⚠️ **Workbench's settings may not exist.** Reading an unregistered setting throws in Foundry, so
  `variantRules` reads a world without Workbench as every rule off.
