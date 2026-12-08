import { afterEach, describe, expect, it, vi } from 'vitest';

import { DUAL_CLASS_EVENT } from '../../src/dualclass/startDualClassPlayer.js';
import { clearWorld, findTrayAction, globals } from './support/trayWiringWorld.js';

/** The tray's "Dual class…" button, wired: it asks the window to open. 2026-10-12; the GM too since 2026-12-08. */
afterEach(() => {
  clearWorld();
});

describe('the dual class button', () => {
  it('is on a player’s tray and sends the event the player side opens its window on', () => {
    globals['game'] = { user: { id: 'p1', isGM: false }, actors: [], users: [] };
    const heard = vi.fn();
    document.addEventListener(DUAL_CLASS_EVENT, heard);
    findTrayAction('dual-class')?.activate();
    document.removeEventListener(DUAL_CLASS_EVENT, heard);
    expect(heard).toHaveBeenCalledOnce();
  });

  it('is on a GM’s tray too, since 2026-12-08, for any sheet (startDualClassGm.ts)', () => {
    globals['game'] = { user: { id: 'gm1', isGM: true }, actors: [], users: [] };
    expect(findTrayAction('dual-class')).toBeDefined();
  });
});
