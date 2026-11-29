# src/resources

Spell slots, Focus Points, Hero Points and the rest, recorded in ComeOnOverUno whether or not a GM is on
the world. Added 2026-11-29.

| File                  | What it is                                                                   |
| --------------------- | ---------------------------------------------------------------------------- |
| `resourceReadings.ts` | Which pools are read off a character and its items, and which ones moved     |
| `resourceLedger.ts`   | The changes waiting on a character: their shape, the flag, reading them back |
| `ResourceWatch.ts`    | Noticing a change in the browser that made it, and keeping it on the actor   |
| `ResourceSender.ts`   | The designated GM's browser sending what waits, oldest first, then clearing  |
| `startResourceLog.ts` | The hooks, the `resource-change` call, and the GM-only character listing     |

## Decided, 2026-11-29

- **Lewis: "I want TONGs to track when players (whether I am on the world or off the world) increase/decrease
  their spell slots, focus points, hero points, etc."**
- **The browser that made the change keeps it.** Foundry tells every browser which user made an update, so
  exactly one browser writes each change, a player's included. It goes into
  `flags.tongs-browser.resourceLog.<changeId>` on the character, which the world's database keeps.
- **A GM's browser sends it.** Only a GM's browser holds a ComeOnOverUno sign-in (no secret in the module), so
  the designated GM's browser posts each waiting change to `resource-change` at launch and whenever a ledger
  changes, with the time it happened, and removes it once COO answers `recorded`. A 400 for the change itself
  removes it too and names it to the GM, since it would be refused forever. Anything else keeps it.
- **No setting**, as for the HP log. HP and Stamina Points stay with the HP log, which knows their cause.
- **At most 300 waiting per character**; past that the oldest goes, so a world nobody opens stays small.

## Not yet

- ⚠️ **COO's helper GM is not signed in to COO**, so its visits do not send these. Changes made while nobody is
  on wait for the next signed-in GM. Sending them sooner needs COO to read the ledger on a helper visit.
- ⚠️ **COO's `resource-change` endpoint** is ComeOnOverUno PR 4890 (2026-11-29). Until it is deployed the GM is
  told once, and the changes stay on the characters.
