import { vi } from 'vitest';

import type { CooClient } from '../../../src/bands/CooClient.js';
import { startBands } from '../../../src/bands/startBands.js';
import { PLAYER_HITS_SETTING } from '../../../src/bands/startPlayerHits.js';
import { world } from './bandsWorld.js';

/**
 * PF2e's undo button through the real hooks to ComeOnOverUno. Written 2026-12-27. The order is pf2e's own: the
 * actor is updated with `damageUndo`, then the ORIGINAL card is marked reverted, and no card is created.
 */
export const UUID = 'Scene.S.Token.G.Actor.A';
export const AT = Date.UTC(2026, 11, 26, 19, 11);
export const MARK = { flags: { pf2e: { appliedDamage: { isReverted: true } } } };
export const HP = 'system.attributes.hp.value';
export const SP = 'system.attributes.hp.sp.value';

export type Answer = () => Promise<unknown>;
export const answer = (status: number, body: unknown = { posted: true }) => ({
  status,
  json: () => Promise.resolve(body),
});

export function start(
  options: {
    character?: boolean;
    playerHits?: boolean;
    reply?: Answer;
    hits?: number | 'signed-out';
  } = {}
) {
  const w = world();
  w.goblin.uuid = UUID;
  w.goblin.system.attributes.hp.value = 13;
  if (options.character === true) {
    Object.assign(w.goblin, { type: 'character', alliance: 'party', name: 'Melody' });
  }
  const call = vi.fn((...[, path]: [string, string, object]) =>
    path.endsWith('damage-undone') && options.reply !== undefined
      ? options.reply()
      : Promise.resolve(
          path.endsWith('player-hit') && options.hits === 'signed-out'
            ? 'signed-out'
            : answer(
                path.endsWith('player-hit') && typeof options.hits === 'number'
                  ? options.hits
                  : 200,
                { posted: true, recorded: true }
              )
        )
  );
  const postBand = vi.fn(() => Promise.resolve('sent' as const));
  const lai = { name: 'Lai', type: 'character', hasPlayerOwner: true };
  const globals = {
    ...w.globals,
    game: { ...w.globals.game, system: { id: 'pf2e' } },
    fromUuidSync: (uuid: string) =>
      ({
        'User.gm': { isGM: true },
        [UUID]: w.goblin,
        'Actor.V': lai,
        'Actor.V.Item.L': { name: 'Longsword' },
      })[uuid] as never,
  };
  const settings = {
    ...w.settings,
    get: (_module: string, key: string) =>
      key === PLAYER_HITS_SETTING ? options.playerHits !== false : '',
  };
  /* ⚠️ The shared world keeps one handler per event; the cause watch needs its own beside the undo's. */
  const heard = new Map<number, [string, (...args: unknown[]) => void]>();
  const hooks = {
    on: (name: string, fn: (...args: never[]) => unknown) => {
      heard.set(heard.size + 1, [name, fn as (...args: unknown[]) => void]);
      return heard.size;
    },
    off: (_name: string, id: number) => {
      heard.set(id, ['', () => undefined]);
    },
  };
  const fire = (name: string, ...args: unknown[]) => {
    for (const [event, fn] of [...heard.values()]) {
      if (event === name) fn(...args);
    }
  };
  startBands(hooks, settings, globals, { postBand, call } as unknown as CooClient);

  const card = (updates: object[], healing = false) => ({
    id: 'card1',
    timestamp: AT,
    flags: {
      pf2e: {
        context: { type: 'damage-taken' },
        appliedDamage: { uuid: UUID, isHealing: healing, updates },
        origin: { uuid: 'Actor.V.Item.L', actor: 'Actor.V' },
      },
    },
  });
  const mark = (message: unknown, changes: unknown = MARK, user: unknown = 'gm') => {
    fire('updateChatMessage', message, changes, {}, user);
  };
  const setHp = (hp: number, how: object = { damageUndo: true }) => {
    w.goblin.system.attributes.hp.value = hp;
    fire('updateActor', w.goblin, { system: { attributes: { hp: { value: hp } } } }, how);
  };
  const posts = (route: string) =>
    call.mock.calls
      .filter(([, path]) => path.endsWith(route))
      .map(([, path, body]) => ({ path, body }));
  return { ...w, fire, globals, postBand, card, mark, setHp, posts };
}

export const settle = async () => new Promise((resolve) => setTimeout(resolve, 20));
