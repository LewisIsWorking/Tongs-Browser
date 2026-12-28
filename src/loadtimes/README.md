# src/loadtimes

How long this world took to open in each player's browser, and which stage took it.

| File                    | What it is                                                              |
| ----------------------- | ----------------------------------------------------------------------- |
| `loadRecord.ts`         | The stages, one load's record, and reading a stored one back safely     |
| `LoadRecorder.ts`       | Times one load, and keeps a draft for a load that never finishes        |
| `startLoadRecorder.ts`  | Foundry's hooks and the browser's own readings, and where records go    |
| `machine.ts`            | The browser's name, and whether it draws with the graphics card         |
| `loadWords.ts`          | A load in words                                                         |
| `loadTimesMenu.ts`      | The GM's "Player loading times" list, and the lines in the activity log |
| `recordLoadOnImport.ts` | Starts all of it before Foundry's first hook                            |

## Asked for by Lewis, 2026-12-26

- **"Yes record loading times."** A player on a Ryzen 7800X3D with an RX 9070 needed nine minutes to open C01, in Opera
  and again in Edge. The server was well, and nothing recorded where the nine minutes went.

## Where to read it

- In Foundry: Game Settings, Configure Settings, Tongs Browser, "Player loading times". Full GMs only.
- Its "Copy all" button (2026-12-28, Lewis) copies every load as plain text, the folded ones too, and leaves the list
  open. Foundry closes a dialog after any of its buttons, so that is switched off here and Close closes it by hand.
- In the status report COO keeps (`GET /api/tongs/status`): events of kind `load`, sent by a full GM's browser.

## Learnings

- ⭐ **The world arrives over a websocket, which no browser lists as a file.** So a long "Fetching the world" with
  nothing beside it is the server preparing it or the connection carrying it, not a missing measurement.
- ⚠️ **Only Chromium browsers report busy stretches.** Elsewhere `busy` is null, which is not the same as zero.
- ⚠️ **A load is timed from Tongs' own release on.** Nothing here can say how long an earlier one took.
- ⛔ **Everybody in the world receives every user's flags**, so a record holds times, the browser's name and the
  graphics card's, and nothing else about the player.
