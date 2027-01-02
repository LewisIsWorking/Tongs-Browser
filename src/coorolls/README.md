# src/coorolls

A skill check, Treat Wounds or the party's saves, rolled in Foundry without the GM opening it. Lewis, 2026-12-28: "it could help reduce
the dependency on me going on Foundry for doing rolls", and "It should be secure, not just a backdoor".

ComeOnOverUno (COO) takes the request, checks its key and its switch, and sends its helper GM into the world
(`src/helper`). That hidden browser calls `game.modules.get('tongs-browser').helper.roll(job)`, which answers
`{ ok: true, requestId, summary, messageIds, hp? }` or `{ ok: false, requestId, reason }`, and never throws.

| File                | What it is                                                              |
| ------------------- | ----------------------------------------------------------------------- |
| `rollJob.ts`        | The short list of what may be asked for, read strictly                  |
| `rollForCoo.ts`     | The order of the checks, one id for one roll, the chat note, the switch |
| `partyCharacter.ts` | The named character, from that campaign's own party only                |
| `skillCheck.ts`     | One skill or Lore check with the sheet's numbers                        |
| `groupSaves.ts`     | One save for several characters, its damage and frightened applied      |
| `treatWounds.ts`    | Treat Wounds: the check, the healing, the immunity                      |
| `treatRules.ts`     | Treat Wounds in numbers                                                 |
| `rollTypes.ts`      | What is read and called on Foundry and PF2e                             |

## What keeps it safe

- ⛔ **Off in every world until a GM turns it on**: "Rolls asked for through ComeOnOver". COO has its own switch too.
- ⛔ **A list, not a door.** A check, Treat Wounds, or saves. No code, no formula, no amount; a save's damage is a count of dice, 20 at most. An unknown field refuses the job.
- ⛔ **Party characters only**, from the campaign named. Never an enemy, an NPC or the other campaign in a shared world.
- ⛔ **One id, one roll**, written down before the dice are thrown, so nothing can be sent again for a better number.
- ⛔ **Nothing is read from the world.** The job is handed over by the visit, so no player can plant one in a flag. A
  player calling `helper.roll` in a console is refused: it needs a full Gamemaster's browser.
- **Every roll says so in Foundry's chat**, with what it came to.

## Worth knowing

- ⚠️ **Saves** (Lewis, 2027-01-02, "Please roll for me"): all are rolled before anybody is hurt. The DC is in no card and not
  in the summary, because chat is public. PF2e's undo button works on the damage, for a Hero Point spent afterwards.
- ⚠️ PF2e's own Treat Wounds action is not used: it always counts Magic Hands and leaves the healing to be clicked. The
  numbers match its 8.7.2 source; the healing goes through the patient's `applyDamage`, so Godless Healing counts.
- ⚠️ A plain check is given no DC, because the card is public.
- ⚠️ Hero Point rerolls of a requested Treat Wounds do not change the healing already applied.
- ⚠️ `ok: false` with the request's id means nothing was rolled. With `requestId: null` the roll broke partway and may
  have happened, so COO keeps it as "unknown" and says to look in Foundry.
