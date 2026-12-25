import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AUTO_DAMAGE_SETTING,
  PRESS_GAP_MS,
  registerAutoDamageSetting,
  startAutoDamage,
  workbenchRolls,
} from '../../src/automation/startAutoDamage.js';
import { logger } from '../../src/core/Logger.js';
import { autoDamageWorld } from './support/autoDamageWorld.js';

/**
 * Pressing the card's own damage button. Written 2026-12-25. The world and
 * its card are in `support/autoDamageWorld.ts`.
 */
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pressing the button', () => {
  it('presses Damage for a hit and Critical for a critical hit, on the card in the page', async () => {
    const { presses, roll } = autoDamageWorld();

    roll('hit');
    roll('crit', 'criticalSuccess');
    roll('miss', 'failure');
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS * 4);

    expect(presses).toEqual([
      { message: 'hit', outcome: 'success', shift: false, ctrl: false, attached: true },
      { message: 'crit', outcome: 'critical-success', shift: false, ctrl: false, attached: true },
    ]);
    expect(document.querySelector('[data-tongs-browser="ignore"]')).toBeNull();
  });

  /** ⛔ PF2e silently drops a card click within 500 ms of the last, the attack's own click included. */
  it('waits before each press, so PF2e drops none of them', async () => {
    const { presses, roll } = autoDamageWorld();

    roll('one');
    roll('two');
    await vi.advanceTimersByTimeAsync(500);
    expect(presses).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS - 500);
    expect(presses.map((p) => p.message)).toEqual(['one']);
    await vi.advanceTimersByTimeAsync(500);
    expect(presses).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS - 500);
    expect(presses.map((p) => p.message)).toEqual(['one', 'two']);
  });

  it('holds Shift only when PF2e would open a damage dialog, and Ctrl for a hidden attack', async () => {
    const { presses, roll } = autoDamageWorld({ dialogs: true });

    roll('hidden', 'success', { whisper: ['gm'] });
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS);

    expect(presses).toMatchObject([{ shift: true, ctrl: true }]);
  });

  it('does nothing with the setting off', async () => {
    const { presses, roll } = autoDamageWorld({ settings: { [AUTO_DAMAGE_SETTING]: 'off' } });

    roll('hit');
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS);

    expect(presses).toEqual([]);
  });
});

describe('when it cannot press', () => {
  it('says so, and still presses for the next hit', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { roll, globals, presses } = autoDamageWorld();
    const real = globals.game.messages.get;
    const broken = [
      () => ({ renderHTML: async () => Promise.resolve(document.createElement('li')) }),
      () => ({ renderHTML: async () => Promise.reject(new Error('render broke')) }),
      () => ({
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a non-Error rejection is the case
        renderHTML: async () => Promise.reject('socket closed'),
      }),
      () => undefined,
    ];
    globals.game.messages.get = ((id: string) => (broken.shift() ?? real)(id)) as typeof real;

    for (const id of ['a', 'b', 'c', 'd', 'last']) {
      roll(id);
    }
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS * 6);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no damage button'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('render broke'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('socket closed'));
    expect(presses.map((p) => p.message)).toEqual(['last']);
  });
});

describe('before Foundry has a game', () => {
  it('ignores a message rather than throwing', () => {
    let hear: (message: object) => void = () => undefined;
    const on = (_name: string, fn: (...args: never[]) => unknown) => {
      hear = fn as typeof hear;
      return 1;
    };
    startAutoDamage({ on }, { register: vi.fn(), get: () => 'everyone' }, {}, document);

    expect(() => {
      hear({ id: 'x', author: { id: 'gm' } });
    }).not.toThrow();
  });
});

describe("Workbench's own auto-roll", () => {
  const on = { autoRollDamageForStrike: true, autoRollDamageAllow: 'gm' };

  /** ⛔ Both rolling would be two damage cards, and with auto-apply on, two hits taken. */
  it('is left to roll the hit when it is on here', async () => {
    const { presses, roll } = autoDamageWorld({ settings: on });

    roll('hit');
    await vi.advanceTimersByTimeAsync(PRESS_GAP_MS);

    expect(presses).toEqual([]);
  });

  it('counts only when active, on in this browser, and allowed for this user', () => {
    const asks = (settings: object, game: object = {}) => {
      const made = autoDamageWorld({ settings });
      return workbenchRolls(made.settings, { game: { ...made.globals.game, ...game } });
    };
    const player = { user: { id: 'pia', isGM: false } };

    expect(asks(on)).toBe(true);
    expect(asks({ ...on, autoRollDamageAllow: 'all' })).toBe(true);
    expect(asks({ ...on, autoRollDamageAllow: 'none' })).toBe(false);
    expect(asks({ ...on, autoRollDamageForStrike: false })).toBe(false);
    expect(asks({})).toBe(false);
    expect(asks(on, player)).toBe(false);
    expect(asks({ ...on, autoRollDamageAllow: 'players' }, player)).toBe(true);
    expect(asks(on, { modules: undefined })).toBe(false);
  });
});

describe('the setting', () => {
  /** A WORLD setting: the one it replaces was per browser, and was lost on Lewis's other computer. */
  it("is the world's, and on for the Strikes a GM rolls", () => {
    const register = vi.fn();

    registerAutoDamageSetting({ register, get: () => undefined });

    expect(register).toHaveBeenCalledWith(
      'tongs-browser',
      'autoRollStrikeDamage',
      expect.objectContaining({ scope: 'world', config: true, type: String, default: 'gm' })
    );
  });
});
