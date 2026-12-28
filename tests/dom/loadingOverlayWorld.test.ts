import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOADING_HISTORY_KEY } from '../../src/ui/loadingHistory.js';
import type { FetchJson } from '../../src/ui/openingWorld.js';
import { startLoadingOverlay } from '../../src/ui/startLoadingOverlay.js';

/** The loading screen names the world while Foundry is still fetching it (2026-12-28, Lewis). */
const title = (): string | null | undefined =>
  document.querySelector('.tongs-loading-title')?.textContent;
const line = (): string | null | undefined =>
  document.querySelector('.tongs-loading-stage')?.textContent;

/** Foundry's server, answering with these files and "not found" for the rest. */
const serving =
  (files: Record<string, unknown>): FetchJson =>
  (path) =>
    Promise.resolve({ ok: path in files, json: () => Promise.resolve(files[path]) });

const WORLD = {
  'api/status': { active: true, world: 'c07' },
  'worlds/c07/world.json': { title: 'C07 = The Hopeful Endtimes' },
};

async function open(fetch: FetchJson): Promise<Map<string, () => void>> {
  const hooks = new Map<string, () => void>();
  const game = { world: { id: 'c07', title: 'From Foundry' } };
  startLoadingOverlay({
    Hooks: { once: (hook, run) => hooks.set(hook, run) },
    get game() {
      return hooks.has('begun') ? game : {};
    },
    document,
    fetch,
  });
  await vi.advanceTimersByTimeAsync(1000);
  return hooks;
}

describe('the world on the loading screen', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
    document.body.replaceChildren();
  });

  it('is named before Foundry has fetched it', async () => {
    await open(serving(WORLD));
    expect(title()).toBe('Opening C07 = The Hopeful Endtimes');
    expect(line()).toMatch(/^Loading the world/);
  });

  it('is measured against its own past loads, not those of the world opened last', async () => {
    const times = (start: number) => ({
      at: 1,
      stages: { start: [start], init: [10], setup: [10], textures: [10], draw: [10] },
    });
    localStorage.setItem(
      LOADING_HISTORY_KEY,
      JSON.stringify({ last: 'small', worlds: { small: times(1), c07: times(60) } })
    );
    await open(serving(WORLD));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(line()).toMatch(/^Loading the world: \d+%, about 1 min/);
    expect(line()).not.toContain('longer than usual');
  });

  it.each<[string, FetchJson]>([
    ['refuses', () => Promise.reject(new Error('offline'))],
    ['does not have the page', serving({})],
    ['has no world open', serving({ 'api/status': { active: false } })],
    ['answers with something else', serving({ 'api/status': null })],
    ['has a world without a title', serving({ 'api/status': { world: 'c07' } })],
  ])('waits for Foundry to say when the server %s', async (_why, fetch) => {
    const hooks = await open(fetch);
    expect(title()).toBe('Opening Foundry');
    hooks.set('begun', () => undefined);
    hooks.get('init')?.();
    expect(title()).toBe('Opening From Foundry');
  });

  it('asks for a world whose id needs care by a safe address', async () => {
    const get = vi.fn(serving({ 'api/status': { world: '../x y' } }));
    await open(get);
    expect(get).toHaveBeenLastCalledWith('worlds/..%2Fx%20y/world.json');
  });
});
