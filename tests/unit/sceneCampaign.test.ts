import { describe, expect, it, vi } from 'vitest';

import { sharedBandPorts } from '../../src/bands/bandPorts.js';
import type { CooClient } from '../../src/bands/CooClient.js';
import type { CampaignChoice } from '../../src/bands/partyCampaign.js';
import { characterScenes, combatScenes, withSceneCampaign } from '../../src/bands/sceneCampaign.js';
import { campaignOfCharacter } from '../../src/bands/startHpLog.js';
import { startEncounterSync } from '../../src/encounter/startEncounterSync.js';
import { readScenes } from '../../src/foundry/PartyAccess.js';
import type { FoundryGame, PartyCampaignEntry } from '../../src/foundry/PartyAccess.js';

/**
 * Ji Yun and Tarsus Longstaff, moved into a "Former" party with no campaign, 2026-12-25. Their HP changes went
 * unrecorded in a world shared by several campaigns, though they stood on "C06 | 10/The Sun Temple of Kibwe".
 */
const TEMPLE = 'C06 | 10/The Sun Temple of Kibwe';
const entry = (campaign: string): PartyCampaignEntry => ({
  uuid: `Actor.${campaign}`,
  name: campaign,
  campaign,
  members: [],
});
const parties = [entry('C06'), entry('C11')];
const none: CampaignChoice = { kind: 'none', characters: ['Ji Yun'] };

describe('withSceneCampaign', () => {
  it('takes the campaign the scene is named for', () => {
    expect(withSceneCampaign(none, [TEMPLE, 'Tavern'], parties)).toEqual({
      kind: 'one',
      code: 'C06',
    });
    expect(withSceneCampaign(none, [' c11| Docks'], parties)).toEqual({ kind: 'one', code: 'C11' });
  });

  it('never overrides a party, and a mixed combat stays mixed', () => {
    const one: CampaignChoice = { kind: 'one', code: 'C11' };
    const mixed: CampaignChoice = { kind: 'mixed', codes: ['C06', 'C11'] };
    expect(withSceneCampaign(one, [TEMPLE], parties)).toBe(one);
    expect(withSceneCampaign(mixed, [TEMPLE], parties)).toBe(mixed);
  });

  it.each([
    ['a map area', ['C06. Guard Room']],
    ['a code later in the name', ['Temple C06 | upper floor']],
    ['a code no party in this world carries', ['C1 | Cellar']],
    ['scenes of two campaigns', [TEMPLE, 'C11 | Docks']],
    ['no scene at all', []],
  ])('does not guess from %s', (_what, names) => {
    expect(withSceneCampaign(none, names, parties)).toBe(none);
  });
});

describe('reading the scenes', () => {
  const user = { isGM: true };
  const scenes = readScenes({
    user,
    scenes: [
      { id: 's1', name: TEMPLE, tokens: [{ actorId: 'jiyun' }, { actorId: null }] },
      { id: 's2', tokens: [{ actorId: 'jiyun' }] },
      { id: 's3', name: 'Elsewhere' },
      { name: 'No id' },
    ],
  });

  it('is for a GM only', () => {
    expect(readScenes({ user: { isGM: false }, scenes: [{ id: 's1', name: TEMPLE }] })).toEqual([]);
    expect(readScenes({ user })).toEqual([]);
    expect(readScenes(undefined)).toEqual([]);
  });

  it('finds every scene with a token of the character', () => {
    expect(characterScenes(scenes, 'jiyun')).toEqual([TEMPLE, '']);
    expect(characterScenes([], 'jiyun')).toEqual([]);
  });

  it('reads the scenes the player characters fight on, not the enemies', () => {
    const contents = [
      { sceneId: 's1', actor: { type: 'character' } },
      { sceneId: 's3', actor: { type: 'npc' } },
      { sceneId: 's2', actor: { type: 'character' } },
      { actor: null },
    ];
    expect(combatScenes(scenes, { combatants: { contents } })).toEqual([TEMPLE, '']);
    expect(combatScenes(scenes, undefined)).toEqual([]);
  });
});

describe('a character in the Former party', () => {
  const jiYun = { id: 'jiyun', uuid: 'Actor.jiyun', name: 'Ji Yun', type: 'character' };
  const party = (name: string, campaign: unknown, members: object[]) => ({
    uuid: `Actor.${name}`,
    name,
    type: 'party',
    getFlag: () => campaign,
    system: { details: { members } },
  });
  const combat = {
    id: 'c1',
    combatants: {
      contents: [{ tokenId: 't', sceneId: 's1', actor: jiYun, token: { baseActor: jiYun } }],
    },
  };
  const game = {
    user: { id: 'gm', isGM: true, role: 4, active: true },
    actors: [jiYun, party('Kibwe', 'C06', []), party('Former', undefined, [{ uuid: jiYun.uuid }])],
    world: { id: 'the-grand-explorers' },
    scenes: [{ id: 's1', name: TEMPLE, tokens: [{ actorId: 'jiyun' }] }],
    combats: { contents: [combat] },
  };
  const c06 = { kind: 'one', code: 'C06' };

  it('has their HP changes and breathers recorded, as a linked or an unlinked token', () => {
    const world = game as unknown as FoundryGame;
    expect(campaignOfCharacter(jiYun, world)).toEqual(c06);
    const token = { ...jiYun, uuid: 'Scene.s1.Token.t.Actor.jiyun', isToken: true };
    expect(campaignOfCharacter({ ...token, token: { baseActor: jiYun } }, world)).toEqual(c06);
    expect(campaignOfCharacter({ ...token, token: null }, world).kind).toBe('none');
  });

  it('has their hits and the bands of their fight posted', () => {
    const ports = sharedBandPorts(
      { on: () => 0, off: () => undefined },
      {
        game,
      }
    );
    expect(ports.campaign('Scene.s1.Token.t')).toEqual(c06);
  });

  describe('that COO made, with a note of where each came from', () => {
    /** On a map no campaign is named for, so only the note can answer. */
    const noted = (former: unknown, fighters: object[] = [jiYun]) => ({
      ...game,
      actors: [
        party('Kibwe', 'C06', [{ uuid: 'Actor.kai' }]),
        {
          ...party('C06: Former', undefined, [{ uuid: jiYun.uuid }, { uuid: 'Actor.tarsus' }]),
          flags: { coo: { former } },
        },
      ],
      scenes: [{ id: 's1', name: 'Tavern', tokens: [{ actorId: 'jiyun' }] }],
      combats: {
        contents: [
          {
            id: 'c1',
            combatants: {
              contents: fighters.map((actor) => ({ tokenId: 't', sceneId: 's1', actor })),
            },
          },
        ],
      },
    });
    const both = { jiyun: { campaign: 'C06' }, tarsus: { campaign: 'C11' } };
    const fight = (world: object) =>
      sharedBandPorts({ on: () => 0, off: () => undefined }, { game: world }).campaign(
        'Scene.s1.Token.t'
      );
    const other = (id: string) => ({ ...jiYun, id, uuid: `Actor.${id}`, name: id });

    it('is placed by the note, off any named map', () => {
      const world = noted(both);
      expect(campaignOfCharacter(jiYun, world)).toEqual(c06);
      expect(fight(world)).toEqual(c06);
    });

    it('never outweighs the party of the fight, and two campaigns stay mixed', () => {
      expect(fight(noted(both, [other('tarsus'), other('kai')]))).toEqual(c06);
      expect(fight(noted(both, [jiYun, other('tarsus')])).kind).toBe('mixed');
    });

    it('ignores a missing or unreadable note, and one for a sheet the party no longer lists', () => {
      for (const former of [undefined, {}, { jiyun: null }, { jiyun: { campaign: 'Kibwe' } }]) {
        expect(campaignOfCharacter(jiYun, noted(former)).kind).toBe('none');
      }
      expect(campaignOfCharacter(other('ryo'), noted({ ryo: { campaign: 'C06' } })).kind).toBe(
        'none'
      );
    });
  });

  it('has their encounter tracked', async () => {
    const call = vi.fn(() => Promise.resolve({ status: 500, json: () => Promise.resolve({}) }));
    const sync = startEncounterSync(
      { on: () => 0 },
      { get: () => ({}) } as unknown as Parameters<typeof startEncounterSync>[1],
      { game },
      { call } as unknown as CooClient
    );
    await sync.send({ ...combat, round: 1, turn: 0, started: true, turns: [] } as never, false);
    expect(call).toHaveBeenCalledWith(
      'POST',
      '/api/pathwars/campaigns/C06/encounter',
      expect.anything()
    );
  });
});
