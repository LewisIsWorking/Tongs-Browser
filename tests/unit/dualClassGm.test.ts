import { describe, expect, it, vi } from 'vitest';

import {
  DUAL_CLASS_COMMAND,
  DUAL_CLASS_TITLE,
  dualClassApi,
  ensureDualClassMacro,
} from '../../src/dualclass/dualClassMacro.js';
import type { DualClassMacroGlobals } from '../../src/dualclass/dualClassMacro.js';
import { gmSheets } from '../../src/dualclass/dualClassDocuments.js';
import { DUAL_CLASS_EVENT } from '../../src/dualclass/startDualClassPlayer.js';

/**
 * The GM's own "Dual class…" and the Macro Directory entry. Written 2026-12-08, after Lewis, as GM in C05, had
 * no way into dual class: the tray button was players only and the world had no macro.
 */
const actor = (id: string, name: string, type = 'character') => ({
  id,
  uuid: `Actor.${id}`,
  name,
  type,
});

describe('gmSheets', () => {
  it('offers the GM every character sheet, and a player nothing', () => {
    const actors = {
      contents: [actor('A1', 'Cyrus'), actor('N1', 'Bird', 'npc')],
      get: () => undefined,
    };
    expect(gmSheets({ user: { isGM: true }, actors })).toEqual([{ id: 'A1', name: 'Cyrus' }]);
    expect(gmSheets({ user: { isGM: false }, actors })).toEqual([]);
  });
});

describe('the Dual class macro', () => {
  const gm = { id: 'gm', role: 4 };
  const globalsWith = (found: object | undefined, system = 'pf2e') => {
    const create = vi.fn(async () => Promise.resolve({}));
    const globals: DualClassMacroGlobals = {
      game: {
        user: gm,
        users: { activeGM: gm },
        system: { id: system },
        macros: { find: () => found },
      },
      Macro: { create },
    };
    return { globals, create };
  };

  it('is made in the Macro Directory when it is missing, runnable by every player', async () => {
    const { globals, create } = globalsWith(undefined);
    expect(await ensureDualClassMacro(globals)).toBe(true);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: DUAL_CLASS_TITLE,
        command: DUAL_CLASS_COMMAND,
        ownership: { default: 1 },
      })
    );
  });

  it('is never doubled, and never made outside PF2e and SF2e', async () => {
    const present = globalsWith({ name: DUAL_CLASS_TITLE });
    expect(await ensureDualClassMacro(present.globals)).toBe(false);
    expect(present.create).not.toHaveBeenCalled();
    const dnd = globalsWith(undefined, 'dnd5e');
    expect(await ensureDualClassMacro(dnd.globals)).toBe(false);
  });

  it("is not made beside COO's own copy, so a world has one dual class macro", async () => {
    const coo = {
      name: 'Old name',
      getFlag: (scope: string, key: string) =>
        scope === 'coo' && key === 'managed' ? 'dual-class' : undefined,
    };
    const { globals, create } = globalsWith(undefined);
    const withCoo = {
      ...globals,
      game: {
        ...globals.game,
        macros: { find: (test: (m: object) => boolean) => [coo].find(test) },
      },
    };
    expect(await ensureDualClassMacro(withCoo)).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("is only made by the active GM's browser", async () => {
    const { globals, create } = globalsWith(undefined);
    const player = { ...globals, game: { ...globals.game, user: { id: 'p', role: 1 } } };
    expect(await ensureDualClassMacro(player)).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it('makes nothing where Foundry offers no way to create a macro', async () => {
    const { globals } = globalsWith(undefined);
    expect(await ensureDualClassMacro({ ...globals, Macro: {} })).toBe(false);
    const viaImplementation = vi.fn(async () => Promise.resolve({}));
    expect(
      await ensureDualClassMacro({
        ...globals,
        Macro: { implementation: { create: viaImplementation } },
      })
    ).toBe(true);
    expect(viaImplementation).toHaveBeenCalledOnce();
  });

  it('opens the window through the module api', () => {
    const dispatchEvent = vi.fn(() => true);
    dualClassApi({ document: { dispatchEvent } }).openDualClass();
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: DUAL_CLASS_EVENT }));
  });
});
