# src/harm

Harm charges, and the Eternal Warden's powers that spend them (C01's Selenor). Added 2026-12-27.

| File            | What it is                                                                        |
| --------------- | --------------------------------------------------------------------------------- |
| `harmRules.ts`  | ⭐ Every name, number and line of rules, and the charges' name, in one place      |
| `harmPool.ts`   | Which slots on a sheet are harm charges, and Harm's die                           |
| `harmPowers.ts` | Spending or gaining one, and the cards for each power, with PF2e's inline rolls   |
| `HarmWindow.ts` | The window: what is left, and a button for each power                             |
| `harmMacro.ts`  | The "Harm Charges" macro, its `api.openHarmCharges()` call, and whose sheet it is |

- **Lewis, 2026-12-27**: "We should also provide a macro for handling harm charges and the bleeding harm and void
  nightmare etc etc. Maybe build it all into TONGs? It would be nice when Selenor gains and/or loses a charge that it
  gets posted to the combat topic."
- **The count is PF2e's own**: the slots of a spontaneous entry whose only spell is Harm. Casting Harm from the sheet,
  a night's rest and a hand edit all move it, and all are posted, because `src/resources` watches the slots and not
  this window. The window only adds the reason ("on Void Nightmare").
- **The rules are the wiki's** (`C01-Eternal-Warden-Overview`). The cards add nothing to them. Change the page first.
- **Void Nightmare's three durations** are effects in the "Tongs Effects" compendium (`packs-src/tongs-effects`):
  off-guard, and -2 circumstance to attacks, Perception, skill checks and saves. The GM drags one onto the target.
- **To rename the charges**, change `CHARGE_NAME` in `harmRules.ts`, `HARM_TITLE` and the macro's JSON in `packs-src`.
