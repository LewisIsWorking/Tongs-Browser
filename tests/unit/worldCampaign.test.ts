import { describe, expect, it } from 'vitest';

import { sharedBandPorts } from '../../src/bands/bandPorts.js';
import { withWorldCampaign } from '../../src/bands/partyCampaign.js';
import type { CampaignChoice } from '../../src/bands/partyCampaign.js';
import type { StartGlobals } from '../../src/bands/startBands.js';
import { campaignOfCharacter } from '../../src/bands/startHpLog.js';
import type { FoundryGame } from '../../src/foundry/PartyAccess.js';

/**
 * A world named for one campaign is that campaign's when no party says otherwise. Written 2026-12-08, after C05's
 * party lost its campaign and a whole fight's hits went unposted.
 */
const none: CampaignChoice = { kind: 'none', characters: ['Alitheia', 'Cyrus'] };

describe('withWorldCampaign', () => {
  it('fills a combat no party places with the campaign the world is named for', () => {
    expect(withWorldCampaign(none, 'c05')).toEqual({ kind: 'one', code: 'C05' });
  });

  it('leaves a shared world, whose name holds no code, to the party setting', () => {
    expect(withWorldCampaign(none, 'the-grand-explorers')).toBe(none);
    expect(withWorldCampaign(none, undefined)).toBe(none);
  });

  it('never overrides a party, and a mixed combat stays mixed', () => {
    const one: CampaignChoice = { kind: 'one', code: 'C06' };
    const mixed: CampaignChoice = { kind: 'mixed', codes: ['C04', 'C05'] };
    expect(withWorldCampaign(one, 'c05')).toBe(one);
    expect(withWorldCampaign(mixed, 'c05')).toBe(mixed);
  });
});

const gm = { id: 'gm', isGM: true, role: 4 };
const pc = { uuid: 'Actor.pc1', name: 'Cyrus', type: 'character' };
const party = (campaign: unknown) => ({
  uuid: 'Actor.party',
  name: 'The Party',
  type: 'party',
  getFlag: () => campaign,
  system: { details: { members: [{ uuid: pc.uuid }] } },
});
const gameOf = (worldId: string, ...actors: object[]) =>
  ({ user: gm, actors, world: { id: worldId } }) as unknown as FoundryGame;

describe('the HP record and the posts read the world campaign', () => {
  it('records a change in c05 when no party has a campaign', () => {
    expect(campaignOfCharacter(pc, gameOf('c05', pc))).toEqual({ kind: 'one', code: 'C05' });
    expect(campaignOfCharacter(pc, gameOf('c05', pc, party(undefined)))).toEqual({
      kind: 'one',
      code: 'C05',
    });
  });

  it("keeps the party's own campaign over the world's name", () => {
    expect(campaignOfCharacter(pc, gameOf('c05', pc, party('C09')))).toEqual({
      kind: 'one',
      code: 'C09',
    });
  });

  it('still names the characters in a shared world with no party campaign', () => {
    expect(campaignOfCharacter(pc, gameOf('the-grand-explorers', pc)).kind).toBe('none');
  });

  it("gives the band and player-hit reporters the world's campaign for a token in no encounter", () => {
    const globals = {
      game: { ...gameOf('c05', pc), combats: { contents: [] } },
    } as unknown as StartGlobals;
    const ports = sharedBandPorts({ on: () => 0, off: () => undefined }, globals);
    expect(ports.campaign('Scene.s.Token.t')).toEqual({ kind: 'one', code: 'C05' });
  });
});
