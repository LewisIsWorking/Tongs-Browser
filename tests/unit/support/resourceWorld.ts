import { vi } from 'vitest';

import { startResourceLog } from '../../../src/resources/startResourceLog.js';

/**
 * A world with one player character in a coded party, and a browser on it as any user, for driving resource
 * tracking through its real hooks. Split out of `resourceLogWiring.test.ts` 2026-11-29. Foundry's update is
 * faked as a merge of dotted flag keys, which is how it treats them.
 */
type Handler = (...args: unknown[]) => unknown;

const hooksFor = () => {
  const handlers = new Map<string, Handler[]>();
  return {
    on: (name: string, fn: (...args: never[]) => unknown) => {
      handlers.set(name, [...(handlers.get(name) ?? []), fn as Handler]);
      return 1;
    },
    fire: (name: string, ...args: unknown[]) => {
      for (const fn of handlers.get(name) ?? []) fn(...args);
    },
  };
};

export const makeWorld = (campaign: unknown = 'C06') => {
  const flags: Record<string, Record<string, unknown>> = { 'tongs-browser': {} };
  const lorn = {
    id: 'PC',
    uuid: 'Actor.PC',
    name: 'Lorn',
    type: 'character',
    flags,
    system: { resources: { heroPoints: { value: 1, max: 3 }, focus: { value: 2, max: 2 } } },
    update: vi.fn((data: Record<string, unknown>) => {
      for (const [path, value] of Object.entries(data)) {
        const [, , , id] = path.split('.');
        const log = (flags['tongs-browser']!['resourceLog'] ??= {}) as Record<string, unknown>;
        log[id!] = value;
      }
      return Promise.resolve();
    }),
    unsetFlag: vi.fn((_scope: string, key: string) => {
      const id = key.split('.')[1]!;
      const log = flags['tongs-browser']!['resourceLog'] as Record<string, unknown>;
      flags['tongs-browser']!['resourceLog'] = Object.fromEntries(
        Object.entries(log).filter(([key]) => key !== id)
      );
      return Promise.resolve();
    }),
  };
  const party = {
    type: 'party',
    uuid: 'Actor.Party',
    name: 'Party',
    getFlag: () => campaign,
    system: { details: { members: [{ uuid: 'Actor.PC' }] } },
  };
  return { lorn, actors: [party, lorn] };
};

let ids = 0;
export const browser = (
  actors: unknown[],
  user: { id: string; name: string; isGM: boolean },
  activeGM: { id: string } | null,
  call: unknown,
  harmKept?: () => void
) => {
  const hooks = hooksFor();
  const warn = vi.fn();
  const sender = startResourceLog(
    hooks,
    {
      game: { user, actors, users: { activeGM } },
      foundry: { utils: { randomID: () => `id${String((ids += 1))}` } },
      ui: { notifications: { warn } },
    },
    call === null ? null : ({ call } as never),
    harmKept
  );
  return { hooks, warn, sender };
};

export const recorded = () =>
  vi.fn(() => Promise.resolve({ status: 200, json: () => Promise.resolve({ recorded: true }) }));

export const spendHeroPoint = (
  player: ReturnType<typeof browser>,
  lorn: ReturnType<typeof makeWorld>['lorn']
) => {
  player.hooks.fire('preUpdateActor', lorn, {}, {}, 'sam');
  lorn.system.resources.heroPoints.value = 0;
  player.hooks.fire(
    'updateActor',
    lorn,
    { system: { resources: { heroPoints: { value: 0 } } } },
    {},
    'sam'
  );
};
