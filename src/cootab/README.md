# src/cootab

A "Coo" tab on every PF2e and SF2e character sheet its user owns: ComeOnOver's own place on the sheet.
Lewis, 2026-12-08: "It would be great to add the dual class button or something like that, to the character
sheets, maybe a Coo tab on the character sheets would be good?"

| File                | What it is                                                                              |
| ------------------- | --------------------------------------------------------------------------------------- |
| `cooTab.ts`         | The tab itself, pure DOM: a nav icon before PF2e's "manage tabs" and a panel of buttons |
| `startCooTab.ts`    | What the tab holds for this sheet and user, and the `renderActorSheet` hook             |
| `cooTabCampaign.ts` | Which Path Wars campaign the character's hits post to, and the GM's warning when none   |

## Decided 2026-12-08

- **One COO place on the sheet.** It holds "Dual class…" (the tray's window, starting on this sheet) and, when the
  separate `coo-character-import` module is on and offers `api.importInto(actor)`, "Import from ComeOnOver".
- **Where hits post.** The tab names the character's Path Wars campaign (parties first, then a world named for
  one), as the HP log reads it. With none, or two, only the GM is told: they can fix it, and a player in a
  world without Path Wars would read it as an error. A player in a shared world sees no line, since party
  campaigns are read for the GM only.
- **The GM can fix the campaign from the tab** (wiki "Coo tab on character sheets", Q1): "Party campaigns…" opens
  the module settings' own dialog, cut down to the parties listing this character, or every party when none does.
  The campaign stays per party; nothing is stored on the character.
- **Owners only.** A GM sees it on every character sheet; a player only on their own.

## Learnings

- ⚠️ PF2e's character sheet is Application V1 (pf2e `CharacterSheetPF2e`, read 2026-12-08). Its primary Tabs
  (`nav.sheet-navigation`, `.sheet-content`) listen on the nav and look panels up at each click, so an icon and
  panel added in `renderActorSheet` behave like PF2e's own. A re-render restores the last tab BEFORE the hook
  adds ours, so the hook activates the Coo tab again when it was the one showing.
