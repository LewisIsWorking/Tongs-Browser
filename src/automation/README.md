# src/automation

Phase 2: players' checked strike damage applied to enemies, enemies' saves against players' spells
rolled, and those spells' basic-save damage applied by degree of success, without waiting for the GM.
Enemies' checked strikes and basic-save spells on player characters too (2026-09-28), under settings of
their own.
Each is off per world until a GM turns it on, except rolling a Strike's damage when it hits (2026-12-25),
which is on for the Strikes a GM rolls.

| File                      | What it is                                                                   |
| ------------------------- | ---------------------------------------------------------------------------- |
| `automationRole.ts`       | Whether this browser acts, leaves it to the GM's browser, or queues          |
| `strikeFacts.ts`          | A strike's attack and damage cards read into facts, against measured cards   |
| `validateStrike.ts`       | Whether a damage roll follows a real hit (strike or spell attack) and fits   |
| `tokenCombats.ts`         | The encounters a token is in, searched across all of them, not the tracker's |
| `targetCheck.ts`          | Whether the target is still an enemy (or, for an enemy's hit, a PC) standing |
| `AutoApply.ts`            | Acting, queueing and catching up, around those decisions                     |
| `recentStrikeMessages.ts` | The recent chat log, on the document boundary: GM only, visible only         |
| `buildAutoApply.ts`       | The real Foundry behind `AutoApply`, every method called on its own object   |
| `spellFacts.ts`           | A spell's cast card read into facts, and the targets its caster recorded     |
| `SpellSaves.ts`           | Rolling enemies' saves against players' spells, queued while no full GM      |
| `startSpellSaves.ts`      | Its own world setting, recording the caster's targets, and its hooks         |
| `recasts.ts`              | Telling a re-clicked cast card from a second cast of the same spell          |
| `saveSummaryCard.ts`      | The saves card's words: degrees, damage taken and bands, never a number      |
| `SaveSummary.ts`          | Posting that card once a cast's saves are in, and completing it with damage  |
| `startSaveSummary.ts`     | Its Foundry side, and the pop-up in the caster's browser                     |
| `spellDamageFacts.ts`     | A spell's damage card and its targets' save cards read into facts            |
| `validateSpellDamage.ts`  | Whether spell damage follows a cast and fits it, grouped by each save        |
| `SpellDamage.ts`          | Applying basic-save spell damage by degree, queued while no full GM          |
| `startSpellDamage.ts`     | Its own world setting, the spell's rule at its cast rank, and its hooks      |
| `startAutoApply.ts`       | The world setting, and connecting the automation to Foundry's hooks          |
| `autoDamageRule.ts`       | Which attack cards roll their own damage at once, and with which button      |
| `startAutoDamage.ts`      | Its world setting, standing down for Workbench, and pressing PF2e's button   |

## Decided with Lewis, 2026-09-14

- **Only a full Gamemaster's browser acts.** With no full GM connected, the author's own browser marks
  their damage card pending, and the GM's browser works through the queue when it connects.
- **A hit applies only when it checks out:** the same character's attack on the same target, just
  before, hit or crit; every die on the card is one PF2e named; the total is inside the roll's own minimum
  and maximum. Anything else waits in the roll deck, with the reason written on the card.
- **Applied once.** Applying goes through `RollDeck.apply`, which refuses a card already handled or
  already under way, so the automation and the GM's own tap cannot both land one hit.
- **Spells:** the caster's browser records its targets on the cast card, the GM's browser rolls the
  enemies' saves, then applies a basic save's damage to each by its degree of success when the total
  fits: half on a success, full on a failure, double on a critical failure, none on a critical success.

## Decided with Lewis, 2026-09-28: enemies' strikes

- **Applied at once**, when the GM rolls an enemy's strike on a player character and it checks out by
  the same rules as a player's. Its own world setting, `autoApplyEnemyStrikes`, off by default.
- **A player character is `type: "character"`, never "owned by a player".** Since the move to the
  self-hosted Foundry every character is unowned until a GM reassigns it. The players' rule looked only
  at ownership, so a player's hit on an unowned party member would have been applied: fixed here too.

- **Enemies' basic-save spells** (Lewis: "The GM's browser rolls them"): the GM casts, the GM's own
  browser records the targets, rolls each player character's save, then applies the damage by degree of
  success, by the same checks as a player's spell. One setting, `autoApplyEnemySpells`, covers both
  halves, off by default. The players' spell settings are separate, and either side on records targets.

## Spell attacks, 2026-12-10

- Lewis: Báyakan's Phase Bolt crit on Battle Leader Rekarek (C04) was never applied. Spell attacks now go the
  same way as strikes, under the same two settings: the caster's spell attack on the same target, just before,
  hit or crit, and the total fits the roll. Queued while no full GM is connected, like any strike.
- **A crit is applied double.** pf2e rolls a spell's damage as "success" whatever the attack did ("we'll need
  to support other outcomes later"), so the GM would have pressed Double; the automation does the same. If pf2e
  ever rolls the crit itself, the outcomes agree and it is applied as rolled.
- Read from pf2e's source, not yet measured on a live card: the spell is the `origin` of both cards
  (`origin.type: "spell"`), and the damage card has no `strike` flag.

## Two attacks before their damage, 2026-12-13

- Lewis: Illiani's Flurry of Blows hit in C05 was declined as "the attack did not hit (failure)". The hit and the
  miss were both rolled before the damage, and the damage paired with the latest attack, the miss.
- **Each damage roll spends one hit.** Oldest first, every damage card takes the latest unspent hit before it whose
  degree fits; the card being checked gets what is left. A hit never takes two damage rolls.

## Rolling the damage, 2026-12-25

- Lewis: "TONGs didn't auto roll damage", Fangerous's rapier hit in C06. Tongs had never rolled it. PF2e
  Workbench's "Autoroll damage for strikes that hit" does, but each browser keeps its own copy of that choice.
- **`autoRollStrikeDamage` is a world setting**: off, Strikes a GM rolls (the default), or everyone's. The
  roller's own browser presses the card's Damage or Critical button, so the roll is PF2e's and is then applied,
  or not, by the settings above.
- **Left to a person:** a miss, a reroll, a player's hidden attack, and a hit that still needs a flat check
  (concealed, hidden, invisible or undetected target; blinded or dazzled attacker). Spell attacks too, for now.
- **Stands down when Workbench would roll** the same hit in the same browser, so a hit never rolls twice.
- ⚠️ Read from pf2e 8.7.2 and Workbench 7.7.6 as served by the live Foundry, not yet measured on a live card.

## Measured, not assumed (pf2e 8.5.0)

- A strike's Damage button works with no attack at all, and a MISSED attack's card still rolls damage
  recorded as `outcome: "success"`. Only the attack card says whether it hit.
- The roll exposes `minimumValue` and `maximumValue`, and `flags[systemId].dice` lists every die a rule
  element added, each with the slug and label PF2e gave it (`sneak-attack`, `aim`) and whether it applied.
- ⛔ **A RECOMPUTED FORMULA CANNOT MATCH, and two live cards proved it (2026-09-17).** Damage that depends on
  the target is worked out from the fight as it stands: `getFormula` drops the target altogether, and a real
  re-roll in the GM's browser sees the aim mark spent, the Aim effect ended and positions moved. Diabla's
  aimed crit read `(2 * (1d4 + 4)) slashing + (2 * 1d4) bludgeoning` against a recomputed
  `2 * (1d4 + 4 + 1d6) slashing`; Zels's pistol read `1d6 + 1d4 piercing` against `1d6 + 1d6 piercing`.
  Both were legitimate. The card's own attributed dice are checked instead.
- A player may set flags on a message they authored. One GM user cannot be joined from two browsers.
- A heightened spell's damage depends on its cast rank: rank 5 Vampiric Feast rolls 10d6, which
  `loadVariant({ castRank: 5 }).getDamage()` gives, while `getDamage()` on the base spell gives 6d6.
  Every spell card carries the rank on `flags.pf2e.origin.castRank`.
- PF2e's Half entry with two tokens selected halves the damage for each and posts one `damage-taken` per
  token. Applying one card to a second target afterwards is refused, because the card is handled.
- A rerolled save deletes the old save card and posts a new one marked `isReroll`.
