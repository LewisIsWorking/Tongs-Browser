import { describe, expect, it } from 'vitest';

import { campaignNote } from '../../src/cootab/cooTabCampaign.js';
import type { FoundryGame } from '../../src/foundry/PartyAccess.js';

/** The Coo tab's campaign line, 2026-12-08: see src/cootab/cooTabCampaign.ts. */
const hero = { uuid: 'Actor.H1', name: 'Alitheia' };

function party(uuid: string, campaign: string | undefined, members: string[]) {
  return {
    uuid,
    name: uuid,
    type: 'party',
    getFlag: () => campaign,
    system: { details: { members: members.map((m) => ({ uuid: m })) } },
  };
}

function game(over: { gm?: boolean; world?: string; parties?: object[] } = {}): FoundryGame {
  return {
    user: { id: 'U1', isGM: over.gm ?? true },
    actors: over.parties ?? [],
    world: { id: over.world ?? 'the-grand-explorers' },
  };
}

describe('campaignNote', () => {
  it("names the campaign of the character's party, or of a world named for one", () => {
    const listed = game({ parties: [party('Actor.P1', 'c06', [hero.uuid])] });
    expect(campaignNote(hero, listed)).toBe(
      "Path Wars campaign: C06. Tongs posts this character's hits and HP changes there."
    );
    expect(campaignNote(hero, game({ gm: false, world: 'c05' }))).toContain(
      'Path Wars campaign: C05.'
    );
  });

  it('tells the GM, and only the GM, when the character has no campaign or two', () => {
    expect(campaignNote(hero, game())).toBe(
      "No Path Wars campaign: Tongs posts none of this character's hits or HP changes. Set one under Module Settings, Party campaigns."
    );
    const two = game({
      parties: [party('Actor.P1', 'C06', [hero.uuid]), party('Actor.P2', 'C11', [hero.uuid])],
    });
    expect(campaignNote(hero, two)).toBe(
      "Parties for C06 and C11 both list this character, so Tongs posts none of its hits or HP changes. Keep it in one campaign's parties."
    );
    expect(campaignNote(hero, game({ gm: false }))).toBeNull();
    expect(campaignNote(hero, undefined)).toBeNull();
  });
});
