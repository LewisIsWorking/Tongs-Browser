# src/hpcheck

Telling the GM when a player character's HP does not add up. Added 2026-12-27.

⭐ Lewis, 2026-12-27: "TONGs or Nudge Bot or something should flag when HP values like that don't make sense." In C01
Marco gave Vladimir the fall damage back by hand, then the same hit was undone with PF2e's button, so Vladimir showed
HP nobody could explain. Melody had the same. Nothing recorded the hand edits, so nobody saw the HP go up twice.

| File              | What it is                                                                         |
| ----------------- | ---------------------------------------------------------------------------------- |
| `hpTrail.ts`      | A character's last HP changes, kept on the character by the browser that made each |
| `doubleHp.ts`     | Whether the same HP was given back twice, and what it should be instead            |
| `startHpCheck.ts` | Foundry's hooks, and the one whisper to the GMs                                    |

- **The trail is on the character** (`flags.tongs-browser.hpTrail`), written into the very update that changes the HP.
  A player's hand edit is kept with no GM online, and costs no second update.
- **It never changes HP and never stops an undo.** It says what looks wrong and what would look right; the GM decides,
  since a hand edit can also be a real potion.
- **GMs only, and once**: a whisper in Foundry's chat. No player, and nothing in Telegram, is told.
- ⚠️ A hand edit is an HP change with no PF2e damage card for it. A card deleted from the chat log makes its change look
  like one. Level ups move HP with `allowHPOverage` and are left out.
