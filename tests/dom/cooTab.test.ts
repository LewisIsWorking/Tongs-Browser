import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { COO_TAB, injectCooTab } from '../../src/cootab/cooTab.js';
import { addCooTab, IMPORT_MODULE, startCooTab } from '../../src/cootab/startCooTab.js';
import type { CooTabGlobals, SheetApp } from '../../src/cootab/startCooTab.js';
import { DUAL_CLASS_EVENT } from '../../src/dualclass/startDualClassPlayer.js';

/** The Coo tab on PF2e/SF2e character sheets, 2026-12-08: see src/cootab. */
afterEach(() => {
  vi.restoreAllMocks();
});

/** PF2e's character sheet, as far as the tab touches it (pf2e sheet.hbs, read 2026-12-08). */
function sheetHtml(doc: Document): HTMLElement {
  const form = doc.createElement('form');
  form.innerHTML = `
    <nav class="sheet-navigation" data-group="primary">
      <a class="item" data-tab="character"></a>
      <a class="item" data-tab="biography"></a>
      <a class="manage-tabs" data-action="manage-tabs"></a>
    </nav>
    <section class="sheet-body"><section class="sheet-content">
      <div class="tab" data-tab="character" data-group="primary"></div>
    </section></section>`;
  doc.body.append(form);
  return form;
}

const dualItem = {
  id: 'I1',
  type: 'class',
  name: 'Fighter - Wizard',
  getFlag: (scope: string, key: string) =>
    scope === 'tongs-browser' && key === 'dualClassFor' ? 'r1' : undefined,
};

function setup(
  over: {
    system?: string;
    owner?: boolean;
    type?: string;
    importer?: object;
    items?: object[];
  } = {}
) {
  const doc = document.implementation.createHTMLDocument('foundry');
  const actor = {
    id: 'A1',
    type: over.type ?? 'character',
    isOwner: over.owner ?? true,
    items: { contents: over.items ?? [] },
  };
  const globals: CooTabGlobals = {
    game: {
      system: { id: over.system ?? 'pf2e' },
      modules: {
        get: (id: string) => (id === IMPORT_MODULE ? over.importer : undefined),
      },
    },
  };
  const activate = vi.fn();
  const app = { actor, _tabs: [{ active: 'character', activate }] } as unknown as SheetApp;
  return { doc, actor, globals, app, activate, html: sheetHtml(doc) };
}

describe('injectCooTab', () => {
  it('puts one icon before "manage tabs" and one primary panel, again on a re-render', () => {
    const doc = document.implementation.createHTMLDocument('foundry');
    const html = sheetHtml(doc);
    const content = { notes: [], actions: [] };
    expect(injectCooTab(html, doc, content)).toBe(true);
    expect(injectCooTab(html, doc, content)).toBe(true);
    const icons = html.querySelectorAll(`nav a.item[data-tab="${COO_TAB}"]`);
    expect(icons).toHaveLength(1);
    expect(icons[0]?.nextElementSibling?.classList.contains('manage-tabs')).toBe(true);
    const panels = html.querySelectorAll(
      `.sheet-content .tab[data-tab="${COO_TAB}"][data-group="primary"]`
    );
    expect(panels).toHaveLength(1);
    expect(panels[0]?.textContent).toContain('Nothing to do here');
  });

  it('leaves a sheet without PF2e-style tabs alone', () => {
    const doc = document.implementation.createHTMLDocument('foundry');
    const bare = doc.createElement('form');
    expect(injectCooTab(bare, doc, { notes: [], actions: [] })).toBe(false);
  });
});

describe('addCooTab', () => {
  it('offers Dual class, starting the window on this sheet', () => {
    const { app, html, globals, doc } = setup();
    expect(addCooTab(app, [html], globals, doc)).toBe(true);
    const heard = vi.fn();
    doc.addEventListener(DUAL_CLASS_EVENT, heard);
    html.querySelector<HTMLButtonElement>('button[data-coo-action="dual-class"]')?.click();
    expect((heard.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ actorId: 'A1' });
  });

  it('says when the sheet already has a dual class', () => {
    const { app, html, globals, doc } = setup({ items: [dualItem] });
    addCooTab(app, html, globals, doc);
    expect(html.textContent).toContain('Dual class: Fighter - Wizard.');
    const unnamed = setup({ items: [{ ...dualItem, name: null }] });
    addCooTab(unnamed.app, unnamed.html, unnamed.globals, unnamed.doc);
    expect(unnamed.html.textContent).toContain('Dual class: yes.');
  });

  it("says which Path Wars campaign the character's hits post to", () => {
    const { app, html, doc } = setup();
    const globals = {
      game: { system: { id: 'pf2e' }, world: { id: 'c05' }, user: { isGM: false } },
    } as unknown as CooTabGlobals;
    addCooTab(app, html, globals, doc);
    expect(html.textContent).toContain('Path Wars campaign: C05.');
  });

  it('shows Import from ComeOnOver only when that module is on, offers it, and allows this sheet', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const importInto = vi.fn(async () => Promise.reject(new Error('no build')));
    const on = setup({ importer: { active: true, api: { importInto, canImport: () => true } } });
    addCooTab(on.app, on.html, on.globals, on.doc);
    on.html.querySelector<HTMLButtonElement>('button[data-coo-action="import"]')?.click();
    expect(importInto).toHaveBeenCalledWith(on.actor);
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith('Import from ComeOnOver failed: no build');
    });

    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
    const down = async (): Promise<never> => Promise.reject('down');
    const odd = setup({ importer: { active: true, api: { importInto: down } } });
    addCooTab(odd.app, odd.html, odd.globals, odd.doc);
    odd.html.querySelector<HTMLButtonElement>('button[data-coo-action="import"]')?.click();
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith('Import from ComeOnOver failed: down');
    });
    for (const importer of [
      { active: false, api: { importInto } },
      { active: true, api: {} },
      { active: true, api: { importInto, canImport: () => false } },
    ]) {
      const off = setup({ importer });
      addCooTab(off.app, off.html, off.globals, off.doc);
      expect(off.html.querySelector('button[data-coo-action="import"]')).toBeNull();
    }
  });

  it('is on SF2e sheets too, and never on an NPC, a sheet the user does not own, or another system', () => {
    const sf = setup({ system: 'sf2e' });
    expect(addCooTab(sf.app, sf.html, sf.globals, sf.doc)).toBe(true);
    for (const over of [{ type: 'npc' }, { owner: false }, { system: 'dnd5e' }]) {
      const s = setup(over);
      expect(addCooTab(s.app, s.html, s.globals, s.doc)).toBe(false);
    }
    const s = setup();
    expect(addCooTab(s.app, null, s.globals, s.doc)).toBe(false);
  });

  it('shows the Coo tab again when a re-render was showing it', () => {
    const { app, html, globals, activate, doc } = setup();
    addCooTab(app, html, globals, doc);
    expect(activate).not.toHaveBeenCalled();
    addCooTab({ ...app, _tabs: [{ active: COO_TAB, activate }] }, html, globals, doc);
    expect(activate).toHaveBeenCalledWith(COO_TAB);
  });
});

describe('startCooTab', () => {
  it('adds the tab on renderActorSheet and logs, never throws, when it cannot', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const handlers: ((app: never, html: unknown) => unknown)[] = [];
    const { app, html, globals, doc } = setup();
    startCooTab({ on: (_name, fn) => handlers.push(fn) }, globals, doc);
    handlers[0]?.(app as never, html);
    expect(html.querySelector(`a.item[data-tab="${COO_TAB}"]`)).not.toBeNull();
    const broken = {
      get actor(): never {
        throw new Error('gone');
      },
    };
    handlers[0]?.(broken as never, html);
    expect(warn).toHaveBeenCalledWith('The Coo tab was not added: gone');
    const odd = {
      get actor(): never {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- the case under test
        throw 'odd';
      },
    };
    handlers[0]?.(odd as never, html);
    expect(warn).toHaveBeenCalledWith('The Coo tab was not added: odd');
  });
});
