import { describe, expect, it, vi } from 'vitest';

import { sharedBandPorts } from '../../src/bands/bandPorts.js';
import type { CampaignChoice } from '../../src/bands/partyCampaign.js';
import { buildHpLog, withFightCampaign } from '../../src/bands/startHpLog.js';
import type { StartGlobals } from '../../src/bands/startBands.js';

/**
 * The HP log agrees with the hit post about whose fight it is. Added 2026-12-25, from C06: the hit on Daichi was
 * posted while a warning said no campaign's party lists them. Daichi is in no party here, on a map no campaign is
 * named for, so only the fight can answer.
 */
const character = (id: string, name: string) => ({
  id,
  uuid: `Actor.${id}`,
  name,
  type: 'character',
  isToken: false,
  system: { attributes: { hp: { value: 43, max: 43, sp: { value: 35, max: 35 } } } },
});

const scene = (inFight: boolean) => {
  const daichi = character('daichi', 'Daichi Kenshin');
  const leopard = character('leopard', 'Fierce Leopard');
  const token = (actor: typeof daichi) => ({
    id: actor.id,
    uuid: `Scene.s1.Token.${actor.id}`,
    name: actor.name,
    actor,
    baseActor: actor,
  });
  const tokens = [token(daichi), token(leopard)] as const;
  const contents = tokens
    .filter(({ id }) => inFight || id !== 'daichi')
    .map((doc) => ({ tokenId: doc.id, sceneId: 's1', actor: doc.actor, token: doc }));
  const hurt = Object.assign(daichi, { getActiveTokens: () => [tokens[0]] });
  const warnings: string[] = [];
  const globals = {
    game: {
      user: { id: 'gm', isGM: true, role: 4, active: true },
      users: { activeGM: { id: 'gm' } },
      system: { id: 'pf2e' },
      world: { id: 'the-grand-explorers' },
      actors: [
        daichi,
        leopard,
        {
          uuid: 'Actor.party',
          name: 'Kibwe',
          type: 'party',
          getFlag: () => 'C06',
          system: { details: { members: [{ uuid: leopard.uuid }] } },
        },
      ],
      scenes: [{ id: 's1', name: 'Tavern', tokens: [{ actorId: 'daichi' }] }],
      combats: { contents: [{ id: 'c1', started: true, combatants: { contents } }] },
    },
  } as unknown as StartGlobals;
  const shared = {
    ...sharedBandPorts({ on: () => 0, off: () => undefined }, globals),
    role: () => 'act' as const,
    causeFor: () => Promise.resolve({ gm: 'manual change', shown: null }),
    warn: (message: string) => warnings.push(message),
  };
  const call = vi.fn(() =>
    Promise.resolve({ status: 200, json: () => Promise.resolve({ recorded: true }) })
  );
  const log = buildHpLog(globals, { call }, shared);
  const hit = async () => {
    daichi.system.attributes.hp.sp.value = 32;
    await log.onActorUpdated(hurt, { system: { attributes: { hp: { sp: { value: 32 } } } } });
  };
  return { hit, call, warnings, shared, globals, hurt };
};

const none: CampaignChoice = { kind: 'none', characters: ['Daichi Kenshin'] };

describe('the HP change of a character no party lists', () => {
  it("is recorded in the fight's campaign, with no warning, like the hit that is posted", async () => {
    const { hit, call, warnings, shared } = scene(true);
    expect(shared.campaign('Scene.s1.Token.daichi')).toEqual({ kind: 'one', code: 'C06' });

    await hit();

    expect(warnings).toEqual([]);
    expect(call).toHaveBeenCalledWith(
      'POST',
      '/api/pathwars/campaigns/C06/hp-change',
      expect.objectContaining({ name: 'Daichi Kenshin', spBefore: 35, spAfter: 32 })
    );
  });

  it('still tells the GM out of a fight, and says it is the HP history', async () => {
    const { hit, call, warnings } = scene(false);

    await hit();

    expect(call).not.toHaveBeenCalled();
    expect(warnings).toEqual([
      "Tongs Browser did not add Daichi Kenshin's HP change to their HP history: no party with a Path Wars campaign lists them. Add them to one.",
    ]);
  });
});

describe('the campaign of the fight', () => {
  it("never overrides the character's own", () => {
    const { hurt, globals } = scene(true);
    const own: CampaignChoice = { kind: 'mixed', codes: ['C04', 'C06'] };
    expect(withFightCampaign(own, hurt, globals, () => ({ kind: 'one', code: 'C06' }))).toBe(own);
  });

  it("is nobody's when two fights disagree, or a token cannot be read", () => {
    const { hurt, globals } = scene(true);
    const [daichi] = hurt.getActiveTokens();
    const elsewhere = { ...daichi, uuid: 'Scene.s2.Token.daichi' };
    const unreadable = { ...daichi, uuid: undefined };
    const at = (tokens: unknown[]) => ({ ...hurt, getActiveTokens: () => tokens });
    const byScene = (uuid: string): CampaignChoice => ({
      kind: 'one',
      code: uuid.startsWith('Scene.s1') ? 'C06' : 'C04',
    });
    expect(withFightCampaign(none, at([daichi, elsewhere]), globals, byScene)).toBe(none);
    expect(withFightCampaign(none, at([unreadable]), globals, byScene)).toBe(none);
  });
});
