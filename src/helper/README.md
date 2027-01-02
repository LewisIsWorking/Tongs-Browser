# src/helper

ComeOnOverUno's helper GM. Tongs queues some work for a GM's browser: a new player's sheet, and damage
or spell saves a player rolled while no full GM was online. Lewis, 2026-10-10: he should not have to be on
the world for that work to happen, and @ComeOnOverBot should say what was waiting and on which world.

So when a player's browser queues work with no GM online, it calls ComeOnOverUno with the world id. COO
signs its helper GM in from a hidden browser on the server; Tongs in that browser does the queued work as
any GM's would, and COO posts what was done in the Foundry topic.

| File                       | What it is                                                                  |
| -------------------------- | --------------------------------------------------------------------------- |
| `startHelperCall.ts`       | The player side: call COO when this browser queued work and no GM is here   |
| `ownModule.ts`             | Tongs' own entry in Foundry's module list, where the helper finds its calls |
| `waitingWork.ts`           | The queued work in words, read by the helper before and after its visit     |
| `automationsRelay.ts`      | Keeps another module's GM-only socket messages sent with no GM online       |
| `replayRelays.ts`          | The designated GM replays them to that module's own socket listener         |
| `startAutomationsRelay.ts` | Wires both: wraps `game.socket.emit`, starts the replay                     |

- **The call trusts nothing it sends.** It carries only the world id. The helper acts on the flags it finds
  in the world, so a forged call can at most start one visit, and COO limits how often.
- **One call a minute, and only for this browser's own writes**, so a busy table makes one call.
- **The helper reads `game.modules.get('tongs-browser').helper.waiting()`.** It lists nothing new: it
  reuses the GM-only listings the queues already use, so a player's browser gets an empty list.
- ⛔ **Queued work was the only call (until 2026-10-10).** A world no GM had opened since its parties got codes
  shared no party list, so the welcome closed and nothing was queued. `HelperCall.summon()` now also answers
  the welcome finding no list, and `helper.waiting()` lists "the party list new players choose from" first
  while the shared list is behind, so the visit lasts until it is shared.
- 🎲 **Players' rolls are waiting work too** (2026-12-30, `src/rollposts`): one made with no GM on is marked, and the
  helper's browser posts it to the combat topic.
- **Dual classes were waiting work from 2026-10-20 to 2026-12-30.** The player's own browser builds them now
  (`src/dualclass`), so nothing about one waits for a GM or the helper.
- 🎯 **PF2e Automations' GM-only work is waiting work too** (2026-12-01). That module applies crit effects
  (crushing rune) and rolls crit specialization saves (flail, sling) in the attacker's browser, and when a
  player hits an NPC it sends the job to the active GM over `module.pf2e-automations`. With no GM connected
  the message reached nobody and was lost: Fierce Leopard's crit on Dr. Nutty applied nothing. Now a browser
  with NO GM connected (`activeGM === null`, so an Assistant counts as a GM, as it does for that module) also
  keeps the message in its own user flag; the write calls the helper, and the designated GM's browser hands
  it to the module's listener (`game.socket.listeners(channel)`) as if it had arrived live. Six hours old is
  dropped: a "clumsy until your next turn" applied that late is wrong.
- 📣 **The helper's hits post their bands too** (2026-12-08). C05: the helper applied MrNegetZ's 12 damage on
  the Mystery Bird with no GM on, and no band reached Telegram, because this hidden browser was never signed in
  to ComeOnOverUno. COO now hands each visit a short-lived key (`helper.cooVisit(key)`); with no sign-in of its
  own, `CooClient` posts bands, hits, HP and breathers with it in the `X-Tongs-Visit` header, and nothing else.
  `helper.waiting()` lists "health bands and hits still posting" while a call is in flight, so the visit lasts
  until they are out.
