import { describe, expect, it, vi } from 'vitest';

import type { DualClassResult } from '../../src/dualclass/dualClassRequest.js';
import { startDualClassGm } from '../../src/dualclass/startDualClassGm.js';
import type { DualClassGmGlobals } from '../../src/dualclass/startDualClassGm.js';
import { DUAL_CLASS_EVENT } from '../../src/dualclass/startDualClassPlayer.js';

/** The GM's own "Dual class…" window, 2026-12-08: see startDualClassGm.ts. */
const actor = (id: string, name: string) => ({ id, uuid: `Actor.${id}`, name, type: 'character' });

describe("the GM's window", () => {
  it('says so when the world has no class compendiums, asking for nothing', async () => {
    const refused: DualClassResult = {
      kind: 'refused',
      requestId: 'r',
      reason: 'Pick two different classes.',
    };
    const resultFor = vi.fn(async () =>
      Promise.resolve({
        result: refused,
        sheet: '',
      })
    );
    const globals: DualClassGmGlobals = {
      game: {
        user: { id: 'gm', name: 'Lewis', isGM: true },
        actors: { contents: [actor('A1', 'Cyrus')], get: () => undefined },
        packs: { get: () => undefined },
      },
    };
    startDualClassGm(globals, document, { resultFor });
    document.dispatchEvent(new Event(DUAL_CLASS_EVENT));
    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('No classes to pick from');
    });
    expect(resultFor).not.toHaveBeenCalled();
  });

  it('does nothing in a player browser', () => {
    const resultFor = vi.fn();
    const before = document.body.innerHTML;
    startDualClassGm({ game: { user: { id: 'p', isGM: false } } }, document, {
      resultFor,
    });
    expect(document.body.innerHTML).toBe(before);
  });

  it('builds as the GM and lands the item on the sheet from this browser', async () => {
    const doc = document.implementation.createHTMLDocument('foundry');
    const index = [
      { type: 'class', uuid: 'Compendium.pf2e.classes.Item.F', name: 'Fighter' },
      { type: 'class', uuid: 'Compendium.pf2e.classes.Item.W', name: 'Wizard' },
    ];
    const created: object[] = [];
    const items: { id: string; type: string; getFlag: () => unknown }[] = [];
    const sheet = {
      name: 'Cyrus',
      isOwner: true,
      items: { contents: items },
      createEmbeddedDocuments: async (_type: 'Item', data: readonly object[]) => {
        created.push(...data);
        items.push({ id: 'I1', type: 'class', getFlag: () => 'r' });
        return Promise.resolve([]);
      },
      deleteEmbeddedDocuments: async () => Promise.resolve([]),
    };
    const resultFor = vi.fn(async (asked: { userId: string; request: { actorId: string } }) =>
      Promise.resolve({
        result: {
          kind: 'built',
          requestId: 'r',
          actorId: asked.request.actorId,
          item: { name: 'Fighter - Wizard', type: 'class', system: {} },
        } as unknown as DualClassResult,
        sheet: 'Cyrus',
      })
    );
    const globals = {
      game: {
        user: { id: 'gm', name: 'Lewis', isGM: true },
        actors: { contents: [actor('A1', 'Cyrus')], get: () => sheet },
        packs: {
          get: (key: string) =>
            key === 'pf2e.classes' ? { getIndex: async () => Promise.resolve(index) } : undefined,
        },
      },
    } as unknown as DualClassGmGlobals;
    startDualClassGm(globals, doc, { resultFor });
    doc.dispatchEvent(new Event(DUAL_CLASS_EVENT));
    await vi.waitFor(() => {
      expect(doc.querySelectorAll('select')).toHaveLength(3);
    });
    const [, , second] = doc.querySelectorAll('select');
    if (second !== undefined) second.value = 'Compendium.pf2e.classes.Item.W';
    doc.querySelector<HTMLButtonElement>('button.td-primary')?.click();
    await vi.waitFor(() => {
      expect(doc.body.textContent).toContain('Dual class done');
    });
    expect(resultFor).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'gm', request: expect.objectContaining({ actorId: 'A1' }) })
    );
    expect(created).toEqual([expect.objectContaining({ name: 'Fighter - Wizard' })]);
  });
});
