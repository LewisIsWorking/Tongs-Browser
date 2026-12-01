import { vi } from 'vitest';

import { RELAY_FLAG } from '../../../src/helper/automationsRelay.js';
import type { RelayEntry } from '../../../src/helper/automationsRelay.js';
import type { ReplayGlobals } from '../../../src/helper/replayRelays.js';

/** A world for the PF2e Automations relay: players' kept messages and the GM who replays them. 2026-12-01. */
export const CHANNEL = 'module.pf2e-automations';
export const NOW = 10_000_000;

export const entry = (id: string, at = NOW - 1000): RelayEntry => ({
  id,
  channel: CHANNEL,
  data: { type: 'rollSave', payload: { id } },
  at,
});

/** A user whose relay flag lives in `value`; every write is a spy. */
export function user(name: string | null, kept: unknown) {
  const u = {
    id: name ?? 'nameless',
    name,
    value: kept,
    getFlag: (scope: string, key: string) =>
      scope === 'tongs-browser' && key === RELAY_FLAG ? u.value : undefined,
    setFlag: vi.fn(async (_s: string, _k: string, value: unknown) => {
      await Promise.resolve();
      u.value = value;
    }),
    unsetFlag: vi.fn(async () => {
      await Promise.resolve();
      u.value = undefined;
    }),
  };
  return u;
}

/** The users, who is me, who is the designated GM ('' for none), and the module's socket listeners. */
export function world(
  users: ReturnType<typeof user>[],
  {
    me = 'gm',
    active = 'gm',
    isGM = true,
    listeners = [vi.fn()] as ((d: unknown) => unknown)[],
  } = {}
) {
  const globals = {
    game: {
      user: { id: me, isGM },
      users: { activeGM: active === '' ? null : { id: active }, contents: users },
      socket: { listeners: (event: string) => (event === CHANNEL ? listeners : []) },
    },
  } as ReplayGlobals;
  return { globals, listeners };
}
