import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';

import { campaignAction, campaignNote } from '../../src/cootab/cooTabCampaign.js';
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
      "No Path Wars campaign: Tongs posts none of this character's hits or HP changes. Set one with Party campaigns below."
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('campaignAction', () => {
  function dialog(answer: unknown = null) {
    const input = vi.fn<(options: { content: string }) => Promise<unknown>>(async () =>
      Promise.resolve(answer)
    );
    const globals = {
      foundry: { applications: { api: { DialogV2: { input } } } },
      ui: { notifications: { info: vi.fn(), warn: vi.fn() } },
    };
    return { input, globals };
  }

  it("is the GM's only, and opens the party dialog for this character's parties", async () => {
    expect(campaignAction(hero, game({ gm: false }), {})).toBeNull();
    const { input, globals } = dialog();
    const world = game({
      parties: [party('Actor.P1', 'C06', [hero.uuid]), party('Actor.P2', undefined, ['Actor.X'])],
    });
    const action = campaignAction(hero, world, globals);
    expect(action?.label).toBe('Party campaigns…');
    action?.run();
    await vi.waitFor(() => {
      expect(input).toHaveBeenCalledTimes(1);
    });
    const content = input.mock.calls[0]?.[0].content ?? '';
    expect(content).toContain('Actor.P1');
    expect(content).not.toContain('Actor.P2');
  });

  it('offers every party when none lists the character', async () => {
    const { input, globals } = dialog();
    const world = game({ parties: [party('Actor.P2', undefined, ['Actor.X'])] });
    campaignAction({ name: 'No uuid' }, world, globals)?.run();
    await vi.waitFor(() => {
      expect(input.mock.calls[0]?.[0].content).toContain('Actor.P2');
    });
  });

  it('logs, never throws, when the dialog fails', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const world = game({ parties: [party('Actor.P1', 'C06', [hero.uuid])] });
    const broken = (error: unknown) => ({
      foundry: {
        applications: {
          api: {
            DialogV2: {
              // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
              input: async () => Promise.reject(error),
            },
          },
        },
      },
    });
    campaignAction(hero, world, broken(new Error('closed')))?.run();
    campaignAction(hero, world, broken('odd'))?.run();
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith('Party campaigns were not saved: closed');
      expect(warn).toHaveBeenCalledWith('Party campaigns were not saved: odd');
    });
  });
});
