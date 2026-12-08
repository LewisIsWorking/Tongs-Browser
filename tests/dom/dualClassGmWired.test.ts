import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { startDualClass } from '../../src/dualclass/startDualClass.js';
import type { DualClassGlobals } from '../../src/dualclass/startDualClass.js';
import { startDualClassGm } from '../../src/dualclass/startDualClassGm.js';
import type { DualClassGmGlobals } from '../../src/dualclass/startDualClassGm.js';
import { DUAL_CLASS_EVENT } from '../../src/dualclass/startDualClassPlayer.js';
import { fighter, wizard } from '../unit/support/dualClasses.js';

/**
 * The GM's own "Dual class…" wired through `startDualClass`, end to end, and each way it can stop. 2026-12-08.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

const FIGHTER = 'Compendium.pf2e.classes.Item.F';
const WIZARD = 'Compendium.pf2e.classes.Item.W';
const INDEX = [
  { type: 'class', uuid: FIGHTER, name: 'Fighter' },
  { type: 'class', uuid: WIZARD, name: 'Wizard' },
];
const DOCS: Record<string, unknown> = {
  [FIGHTER]: { type: 'class', name: 'Fighter', toObject: () => ({ system: fighter().system }) },
  [WIZARD]: { type: 'class', name: 'Wizard', toObject: () => ({ system: wizard().system }) },
};

interface Item {
  id: string;
  type: string;
  flag: unknown;
  getFlag: () => unknown;
}

function sheet(opts: { lands?: boolean } = {}) {
  const items: Item[] = [];
  return {
    id: 'A1',
    uuid: 'Actor.A1',
    name: 'Cyrus',
    type: 'character',
    isOwner: true,
    ownership: { u1: 3 },
    items: { contents: items },
    createEmbeddedDocuments: async (_type: 'Item', data: readonly object[]) => {
      if (opts.lands !== false) {
        const flag = (data[0] as { flags: Record<string, Record<string, unknown>> }).flags[
          'tongs-browser'
        ]?.['dualClassFor'];
        items.push({ id: 'I1', type: 'class', flag, getFlag: () => flag });
      }
      return Promise.resolve([]);
    },
    deleteEmbeddedDocuments: async () => Promise.resolve([]),
  };
}

function wired(
  over: { sheet?: ReturnType<typeof sheet> | null; macroCreate?: () => Promise<unknown> } = {}
) {
  const doc = document.implementation.createHTMLDocument('foundry');
  const gm = { id: 'gm', name: 'Lewis', isGM: true, role: 4 };
  const actor = over.sheet === undefined ? sheet() : over.sheet;
  const info = vi.fn();
  const globals = {
    game: {
      user: gm,
      users: { activeGM: gm, contents: [gm] },
      system: { id: 'pf2e' },
      actors: {
        contents: actor === null ? [] : [actor],
        get: (id: string) => (actor !== null && id === 'A1' ? actor : undefined),
      },
      packs: {
        get: (key: string) =>
          key === 'pf2e.classes' ? { getIndex: async () => Promise.resolve(INDEX) } : undefined,
      },
      macros: { find: (test: (macro: object) => boolean) => [{ name: 'Other' }].find(test) },
    },
    Macro: { create: over.macroCreate ?? (async () => Promise.resolve({})) },
    ui: { notifications: { info } },
    crypto: { randomUUID: () => 'r-gm' },
    fromUuid: async (uuid: string) => Promise.resolve(DOCS[uuid] ?? null),
  } as unknown as DualClassGlobals;
  startDualClass({ on: () => undefined }, globals, doc);
  return { doc, info };
}

async function ask(doc: Document, second = WIZARD, chosen?: string): Promise<void> {
  doc.dispatchEvent(new CustomEvent(DUAL_CLASS_EVENT, { detail: { actorId: chosen } }));
  await vi.waitFor(() => {
    expect(doc.querySelectorAll('select')).toHaveLength(3);
  });
  const [, , last] = doc.querySelectorAll('select');
  if (last !== undefined) last.value = second;
  doc.querySelector<HTMLButtonElement>('button.td-primary')?.click();
}

describe("the GM's dual class, wired", () => {
  it('builds with the real checks, counting the GM as the owner of any sheet, and lands it', async () => {
    const { doc, info } = wired();
    await ask(doc, WIZARD, 'A1');
    await vi.waitFor(() => {
      expect(doc.body.textContent).toContain('Dual class done');
    });
    expect(info).toHaveBeenCalledWith(expect.stringContaining('Cyrus is now a'));
  });

  it('shows the refusal when the same class is picked twice by name', async () => {
    const { doc } = wired();
    DOCS['Compendium.pf2e.classes.Item.F2'] = DOCS[FIGHTER];
    INDEX.push({
      type: 'class',
      uuid: 'Compendium.pf2e.classes.Item.F2',
      name: 'Fighter (Playtest)',
    });
    await ask(doc, 'Compendium.pf2e.classes.Item.F2');
    INDEX.pop();
    await vi.waitFor(() => {
      expect(doc.body.textContent).toContain('No dual class this time');
    });
  });

  it('says when PF2e would not add the class to the sheet', async () => {
    const { doc } = wired({ sheet: sheet({ lands: false }) });
    await ask(doc);
    await vi.waitFor(() => {
      expect(doc.body.textContent).toContain('That did not work');
    });
  });

  it('says when the world has no character sheet', async () => {
    const { doc } = wired({ sheet: null });
    doc.dispatchEvent(new Event(DUAL_CLASS_EVENT));
    await vi.waitFor(() => {
      expect(doc.body.textContent).toContain('No character yet');
    });
  });

  it('logs a macro it could not make, never throwing into Foundry', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    wired({ macroCreate: async () => Promise.reject(new Error('locked')) });
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
    wired({ macroCreate: async () => Promise.reject('down') });
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith('The dual class macro was not made: locked');
      expect(warn).toHaveBeenCalledWith('The dual class macro was not made: down');
    });
  });
});

describe("the GM's window when a build throws", () => {
  it('shows and logs the error, whatever was thrown', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    for (const thrown of [new Error('compendium gone'), 'odd']) {
      const doc = document.implementation.createHTMLDocument('foundry');
      const globals = {
        game: {
          user: { id: null, isGM: true },
          actors: { contents: [sheet()], get: () => undefined },
          packs: {
            get: (key: string) =>
              key === 'pf2e.classes' ? { getIndex: async () => Promise.resolve(INDEX) } : undefined,
          },
        },
      } as unknown as DualClassGmGlobals;
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
      startDualClassGm(globals, doc, { resultFor: async () => Promise.reject(thrown) });
      await ask(doc);
      const text = thrown instanceof Error ? thrown.message : thrown;
      await vi.waitFor(() => {
        expect(doc.body.textContent).toContain(text);
      });
      expect(warn).toHaveBeenCalledWith(`Dual class failed: ${text}`);
    }
  });
});
