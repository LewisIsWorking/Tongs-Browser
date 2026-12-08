import { vi } from 'vitest';

import { IMPORT_MODULE } from '../../src/cootab/startCooTab.js';
import type { CooTabGlobals, SheetApp } from '../../src/cootab/startCooTab.js';

/** Fixtures shared by the Coo tab's DOM tests, 2026-12-08: see src/cootab. */
/** PF2e's character sheet, as far as the tab touches it (pf2e sheet.hbs, read 2026-12-08). */
export function sheetHtml(doc: Document): HTMLElement {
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

export const dualItem = {
  id: 'I1',
  type: 'class',
  name: 'Fighter - Wizard',
  getFlag: (scope: string, key: string) =>
    scope === 'tongs-browser' && key === 'dualClassFor' ? 'r1' : undefined,
};

export function setup(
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
