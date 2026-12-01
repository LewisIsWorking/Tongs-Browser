import { RelayStore, wrapSocketEmit } from './automationsRelay.js';
import type { RelayUser, SocketLike } from './automationsRelay.js';
import { startReplayRelays } from './replayRelays.js';

/**
 * Wires the relay (2026-12-01): every browser keeps its own GM-only messages sent with no GM online, and
 * the designated GM's browser replays everyone's. See automationsRelay.ts and replayRelays.ts.
 */
interface RelayGlobals {
  readonly game?: {
    readonly user?: RelayUser | null;
    readonly users?: { readonly activeGM?: unknown };
    readonly socket?: SocketLike | null;
  };
}

interface HooksLike {
  on(name: string, fn: (...args: never[]) => unknown): unknown;
}

const newId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function startAutomationsRelay(hooks: HooksLike, globals: object): RelayStore {
  const view = globals as RelayGlobals;
  const store = new RelayStore({
    gmOnline: () => (view.game?.users?.activeGM ?? null) !== null,
    user: () => view.game?.user ?? undefined,
    now: () => Date.now(),
    newId,
  });
  wrapSocketEmit(view.game?.socket, store);
  startReplayRelays(hooks, globals);
  return store;
}
