# src/rollposts

**Every roll a player makes in Foundry, told to their campaign's combat topic.** Lewis, 2026-12-30: "I think TONGs
should just post every non-GM roll to the combat topic". A C00 player had to type a result into Telegram by hand,
because their laptop crashed before they could post a picture of it.

| File                | What it is                                                                       |
| ------------------- | -------------------------------------------------------------------------------- |
| `playerRoll.ts`     | Which chat messages are a player's open roll, and what they say                  |
| `RollReporter.ts`   | Which browser posts it, once, and the rolls waiting for a GM                     |
| `startRollPosts.ts` | Foundry's hooks and flags, the world setting, the campaign, ComeOnOverUno's POST |

## What is posted

"🎲 **Miracle Max**: Stealth Check **17** (1d20 + 6, rolled 11)", in or out of a fight, through ComeOnOverUno's
`POST api/pathwars/campaigns/{code}/rolls`, which writes the line. Rolls made within a few seconds of each other,
such as an attack and its damage, share one message.

- ⛔ **Never a secret, blind or private roll**, nor a GM's: only what everybody in Foundry could see.
- ⛔ **Never the DC or the result line** of PF2e's card, only its heading.
- **The campaign is the roller's**: the token's actor, else the speaking actor, else the player's own character, each
  read as the HP history reads it (party, note, world name, scene, then the fight they are in). None, no post.
- **On by default**, per world: "Post players' rolls to the combat topic".

## With no GM on

A player's browser cannot post, so it marks its own message (`rollWaiting`) and the helper GM is asked for
(`src/helper`). Whichever GM's browser comes first posts what is marked and takes the mark off. A roll posted late
says how long ago it was made.

- ⚠️ **The helper may be refused** (COO limits visits), so the roller's browser asks again every five minutes, six
  times at most, while its roll still waits. After that the next visit, roll or GM brings it.
- ⚠️ **`ROLLS_WORK` must match ComeOnOverUno's `FoundryHelperAnnouncer.RollsWork`**: that is how COO knows not to
  report, in the Foundry topic, a visit that only posted rolls.
