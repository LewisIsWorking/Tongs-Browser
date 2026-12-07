# Resource reporting: gold, items, feats and spell slots

Status: design for review, 2026-12-07. No code written yet.

## Why

Path Wars runs as play by post in Telegram. The health bands already tell a table when an enemy
crosses a band, but nothing tells anyone what changed on a character sheet: gold left a purse, a
potion was drunk, a feat was taken, a spell slot was spent. Players only find out when they open
Foundry, and the GM has no timeline of what happened between sessions.

Every world except the two development worlds (C00 and C01) should get that visibility.

## Goals

- A short, readable line in the campaign's Telegram topic when a character's resources change.
- The GM gets the exact before and after, and who changed it, by DM.
- Nothing posts from a player's browser that the player could not already see on the table.
- The same events land in COO's database, so the wiki and any future history view can read them.

## Non-goals

- HP and health bands. Already handled by the band reporter.
- Syncing whole character sheets, or editing sheets from Telegram.
- C00 and C01, which are development worlds and stay silent.
- Retroactive history. Reporting starts when the feature starts.

## Current state

- Tongs has no resource reporter. The closest pattern is the band reporter: seed on load, compare on
  `updateActor`, post through COO, queue in order, warn the GM once per distinct problem.
- COO has a `PathWarsResourceChanges` table (CampaignCode, ChangeId, ChangedAt, ReceivedAt, ActorId,
  CharacterName, Resource, Label, Before, After, Max, ChangedBy, TongsVersion) with a unique index on
  `(CampaignCode, ChangeId)`. It has **zero rows**, and no C# code references it.
- COO has no endpoint for resource changes.

So this is new on both sides, and the table is a head start rather than a foundation to build on.

## Event model

One row, one Telegram line:

| Field          | Meaning                                                                              |
| -------------- | ------------------------------------------------------------------------------------ |
| CampaignCode   | C02 and up; C00 and C01 are refused                                                  |
| ChangeId       | UUID made in Tongs; the server's idempotency key                                     |
| ChangedAt      | When Foundry saw the change                                                          |
| ActorId        | The actor document's id                                                              |
| CharacterName  | The character's name at the time                                                     |
| Resource       | A key: `currency.gp`, `item.<itemId>`, `feat.<itemId>`, `spellslot.<entryId>.<rank>` |
| Label          | What to call it in a sentence: "gold pieces", "torches", "Battle Cry"                |
| Before / After | The numbers; for an item acquired, 0 and the quantity                                |
| Max            | Spell slot maximum, or null                                                          |
| ChangedBy      | The user who made the change, as Foundry reports it                                  |
| TongsVersion   | So a report can be traced to a module release                                        |

## What gets watched

| Event                 | Detected from                              | Public line                                                    |
| --------------------- | ------------------------------------------ | -------------------------------------------------------------- |
| Currency              | `system.currency` on the actor             | "Ignatio paid 12 gp." / "Ignatio gained 50 gp."                |
| Item quantity         | `system.quantity` on an item               | "Ignatio used a torch (6 left)."                               |
| Item added or removed | The items collection                       | "Ignatio picked up a +1 longsword." / "Ignatio lost a shield." |
| Feat                  | An item of type `feat` added or removed    | "Ignatio took the Battle Cry feat."                            |
| Spell slot            | `system.spells.<entry>.value` on the actor | "Ignatio cast a 2nd-rank spell."                               |
| Rest                  | All spell slots rising to max at once      | "Ignatio rested and regained their spell slots."               |

Hero points and focus points are deliberately out of scope for the first version. They are cheap to
add later with the same shape.

## Numbers on public lines

Two different kinds of line, two different rules:

- **Sheet changes carry the amount.** The number is the information the table wants: 50 gp, six
  torches left, a 2nd-rank slot.
- **Damage and healing carry no numbers.** The companion change in the band controller posts "Xeric
  was damaged by Fierce Leopard." or "Xeric was healed.", so a player sees that their attack landed
  and went through, without duplicating the HP the bands already narrate.

## Detection in Tongs

- A `ResourceReporter` in `src/resources/`, built like `BandReporter`: seed a snapshot per actor,
  compare on change, queue posts in order.
- Actor-level events (`updateActor`: currency, spell slots) and item-level events (`updateItem`:
  quantity, added, removed) both feed it.
- Seed on `ready` and on canvas ready, so the first change after a reload compares against the real
  previous value instead of announcing everything.
- Only the acting browser reports (`role() === 'act'`), the same rule the bands follow, so a change
  is told once however many browsers are open.
- Only actors that resolve to a campaign are reported, using the same party resolution the bands use.
  A character in no campaign, or in two, is left alone and the GM is told once.
- Changes made by Tongs itself are ignored, so the module cannot report its own writes.
- A hidden token or an unseen source suppresses the public line; the GM still gets the DM.

## Sending to COO

```
POST api/pathwars/campaigns/{code}/resource-change
```

- Admin authorization, exactly like the band route: the GM's own COO sign-in is the only thing that
  lets a change through, and the bot token never leaves the server.
- `ChangeId` makes a retry harmless: the unique index means a second delivery writes nothing and
  posts nothing.
- Added to the existing queue in Tongs, one request at a time, so a burst arrives in order.

## Server side

- A `PathWarsResourceChangeController` beside the band controller: validate the campaign is enabled,
  write the row, then post the public line and DM the GM.
- Enablement is per campaign, stored on the campaign record, defaulting to off and turned on for
  every world except C00 and C01. This is the switch that keeps development worlds quiet.
- Every public line goes to the campaign's combat topic, bands and resources alike. No separate
  ledger topic (decided with Lewis 2026-12-07): the combat topic is where the table already watches
  the fight.

## Message formats

Public:

```
Ignatio gained 50 gp.
Ignatio paid 12 gp.
Ignatio used a torch (6 left).
Ignatio picked up a +1 longsword.
Ignatio lost a shield.
Ignatio took the Battle Cry feat.
Ignatio cast a 2nd-rank spell.
Ignatio rested and regained their spell slots.
```

DM, once per change:

```
Ignatio: gold pieces 120 -> 70 (paid 12 gp, changed by lewis)
```

No images. These are text lines; the band album stays the only illustrated post.

## Noise control

- One line per change, no batching of different resources.
- The same actor and resource changing twice within two seconds is coalesced into one line, because
  a bulk sell or a stack of purchases is one action to the table.
- A campaign is capped at 20 lines a minute, agreed with Lewis as plenty (2026-12-07). Past the cap
  the GM still gets DMs and the rows are still written, but the topic is spared.
- A failed post warns the GM, and a signed-out browser warns once, as the bands do.

## Privacy

- Only changes to characters in the campaign's party are posted.
- A player's own browser never posts, so nothing depends on a player being online.
- Hidden and unseen information is suppressed on the public line.
- Players see each other's changes (decided with Lewis 2026-12-07): every line lands in the shared
  combat topic, and the table can already see each other's sheets in Foundry.

## Data and retention

Rows are kept indefinitely; they are what the ledger and any future history view are built from. The
Telegram line is only the notification. No new retention policy is needed beyond COO's existing
database backups.

## Wiki ledger

Every change is a row, so a ledger page per campaign can be written from the table alone. COO
already has the mechanism: `PathWarsGitHubContents` and the SHA-based writers behind the boons and the
queue prove the pattern, though they write to the bot data repo and the ledger writes to the GM-only
wiki repo, which needs its own path and a token that may write it.

- One page per campaign at `Writerside/topics/<Campaign>/Resource-Ledger.md`, created once and
  registered in the Writerside tree by hand, so navigation has it.
- COO rewrites the page from the table rather than creating files, so no tree edits are needed after
  the first setup.
- At most one commit per campaign every ten minutes, and only when the rendered text changed. The
  wiki is a document, not a feed; a commit per gold coin would make its history useless.
- The page shows a rolling 30 days, newest first, grouped by character.
- The wiki is GM-only, so the ledger is a GM timeline. Players get the Telegram line, not wiki
  access.

## Rollout

1. COO: controller, row write, text and tests, exercised with a synthetic request against a preview
   deployment.
2. Tongs: the reporter for currency only, its unit tests and a changeset. One live session in C06,
   which starts filling the table.
3. Wiki ledger: one page per world, registered in the tree, then the COO writer that renders it from
   the table.
4. Items and feats, same shape.
5. Spell slots and rest detection.

Each phase ships on its own, with no phase depending on a later one.

## Testing

- Tongs: unit tests with fake actors, covering seed, unchanged values, a hidden actor, two tokens for
  one actor, and the campaign gate.
- COO: xUnit tests for authorization, the disabled-campaign refusal, idempotency, and the text.
- Live: C06 with a test character, one gold change, one item, one slot. C00 and C01 are checked to
  stay silent.

## Decisions (2026-12-07)

1. Resource lines go to the combat topic, the same as bands. No separate ledger topic.
2. The cap is 20 lines a minute per campaign.
3. Players see each other's changes, since they share the topic.
4. Wiki recording starts in phase 3, once live rows exist to render.

Remaining questions:

1. Resource lines carry amounts while damage and heal lines do not. This follows from the no-numbers
   rule for damage; confirm it when the damage line is built.
2. Rolling 30 days on the ledger page, or the whole history?
3. The ledger is GM-only because the wiki is. Is a player-facing copy wanted anywhere?
