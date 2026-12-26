import { afterEach, describe, expect, it, vi } from 'vitest';

/** The recorder started the way main.ts starts it: by importing it, with Foundry's own globals in place. */
describe('importing the load recorder', () => {
  const hooks = new Map<string, (() => void)[]>();
  const fire = (hook: string): void => {
    hooks.get(hook)?.forEach((run) => {
      run();
    });
  };
  const registerMenu = vi.fn();
  const on = vi.fn();
  const start = async (): Promise<void> => {
    hooks.clear();
    vi.resetModules();
    vi.stubGlobal('Hooks', {
      once: (hook: string, run: () => void) => hooks.set(hook, [...(hooks.get(hook) ?? []), run]),
      on,
    });
    vi.stubGlobal('foundry', { applications: { api: { ApplicationV2: Object } } });
    await import('../../src/loadtimes/recordLoadOnImport.js');
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('adds the button at init, with the game Foundry has made by then, and listens at ready', async () => {
    await start();
    vi.stubGlobal('game', { settings: { registerMenu }, user: { role: 4 } });
    fire('init');
    expect(registerMenu).toHaveBeenCalledExactlyOnceWith(
      'tongs-browser',
      'loadTimes',
      expect.objectContaining({ name: 'Player loading times', restricted: true })
    );
    expect(on).not.toHaveBeenCalled();
    fire('ready');
    expect(on).toHaveBeenCalledExactlyOnceWith('updateUser', expect.any(Function));
  });

  it('adds no button where there is no game', async () => {
    await start();
    vi.stubGlobal('game', undefined);
    fire('init');
    expect(registerMenu).not.toHaveBeenCalled();
  });
});
