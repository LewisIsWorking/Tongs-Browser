import { describe, expect, it } from 'vitest';

import { addCooTab } from '../../src/cootab/startCooTab.js';
import type { CooTabGlobals } from '../../src/cootab/startCooTab.js';
import { setup } from './cooTabFixtures.js';

/** The Coo tab's campaign line and the GM's Party campaigns button, 2026-12-08: see src/cootab/cooTabCampaign.ts. */
describe('the Coo tab and Path Wars campaigns', () => {
  it("says which Path Wars campaign the character's hits post to", () => {
    const { app, html, doc } = setup();
    const globals = {
      game: { system: { id: 'pf2e' }, world: { id: 'c05' }, user: { isGM: false } },
    } as unknown as CooTabGlobals;
    addCooTab(app, html, globals, doc);
    expect(html.textContent).toContain('Path Wars campaign: C05.');
  });

  it('gives a GM the Party campaigns button, and a sheet with no actor id no Dual class', () => {
    const { app, html, doc } = setup();
    const globals = {
      game: { system: { id: 'pf2e' }, user: { isGM: true }, actors: [] },
    } as unknown as CooTabGlobals;
    addCooTab({ ...app, actor: { ...app.actor, id: null } }, html, globals, doc);
    expect(html.querySelector('button[data-coo-action="party-campaigns"]')).not.toBeNull();
    expect(html.querySelector('button[data-coo-action="dual-class"]')).toBeNull();
  });
});
