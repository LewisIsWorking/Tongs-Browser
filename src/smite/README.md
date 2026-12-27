# src/smite

**Channel Smite (Clerics+)**: the smite as Team+'s Clerics+ changes it, in one press. Lewis, 2026-12-27, for
Cardigan in C01: "Would it be possible to give C01 a macro for doing cleric plus's enhanced Cleric Smite?", then
"You should add it to the compendium."

| File              | What it is                                                                        |
| ----------------- | --------------------------------------------------------------------------------- |
| `channelSmite.ts` | One smite: checks, the window, the spell's roll, the Strike, the slot, the cards  |
| `smiteRules.ts`   | How the smite adds up, with no Foundry in it                                      |
| `smiteDialog.ts`  | The window: weapon, actions, font slot, damage, attack this turn                  |
| `fontSlots.ts`    | The divine font slots left, prepared or spontaneous, and spending one             |
| `smiteEffect.ts`  | The damage waiting on the smiter, and which chat card uses it up                  |
| `smiteMacro.ts`   | The macro's command, the `api` call it runs, and the hook that removes the effect |
| `smiteTypes.ts`   | What it reads and writes on Foundry and PF2e                                      |

## Using it

The **Compendium tab**, "Tongs Macros", "Channel Smite (Clerics+)": drag it to the hotbar. Select your token,
target one enemy, press it. The character needs PF2e's Channel Smite feat and a font: a spellcasting entry with
"font" in its name, holding Heal or Harm.

1. The spell is rolled and waits on the smiter as an effect.
2. The Strike is rolled. The slot is spent, hit or miss.
3. The hit's damage has the smite in it, whoever rolls it: Tongs, Workbench, or the card's Damage button.

A Hero Point reroll on the attack card just works: press Damage if it now hits.

## Learnings

- ⛔ **Never roll the Strike's damage here.** Tongs rolls a GM's hit by itself (`src/automation/startAutoDamage.ts`).
  The first version rolled it again, and the second damage roll for one hit is refused as already rolled.
- ⛔ **Clerics+ is a paid book and this repository is public.** Our own words only, never the book's.
- ⚠️ **The Phylactery of Positive Channeling is a PF1e item** with no rules in PF2e. The smite adds its 2d6 to Heal
  against undead when an item of that name is worn. When Lewis converts it to PF2e, change `smiteRules.ts`.
- ⚠️ **Not yet seen live** (2026-12-27): built against PF2e 8.7.2's source and tested on made-up characters.
