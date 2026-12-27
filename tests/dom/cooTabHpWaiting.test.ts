import { describe, expect, it, vi } from 'vitest';

import type { HpChangePost } from '../../src/bands/hpChange.js';
import { HpLogQueue } from '../../src/bands/hpLogQueue.js';
import { logger } from '../../src/core/Logger.js';
import { COO_TAB, injectCooTab } from '../../src/cootab/cooTab.js';
import { startCooTab } from '../../src/cootab/startCooTab.js';
import type { CooTabGlobals, SheetApp } from '../../src/cootab/startCooTab.js';

/** The Coo tab's waiting HP changes line in a rendered sheet. Added 2026-12-27. */
function sheetHtml(doc: Document): HTMLElement {
  const form = doc.createElement('form');
  form.innerHTML = `
    <nav class="sheet-navigation" data-group="primary">
      <a class="item" data-tab="character"></a>
      <a class="manage-tabs" data-action="manage-tabs"></a>
    </nav>
    <section class="sheet-body"><section class="sheet-content">
      <div class="tab" data-tab="character" data-group="primary"></div>
    </section></section>`;
  doc.body.append(form);
  return form;
}

const AT = '2026-09-01T19:30:00.000Z';
const local = new Date(AT);
const HHMM = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;

const post = (changeId: string): HpChangePost => ({
  changeId,
  actorId: 'A1',
  name: 'Alitheia',
  hpAfter: 20,
  maxHp: 40,
  reason: 'manual change',
  at: AT,
});

const memoryQueue = () =>
  new HpLogQueue({ load: () => null, save: () => undefined, warn: () => undefined });

function setup() {
  const queue = memoryQueue();
  const handlers: ((app: never, html: unknown) => unknown)[] = [];
  const doc = document.implementation.createHTMLDocument('foundry');
  const html = sheetHtml(doc);
  const app = {
    actor: { id: 'A1', type: 'character', isOwner: true, items: { contents: [] } },
    _tabs: [{ active: COO_TAB, activate: () => undefined }],
  } as unknown as SheetApp;
  const globals = {
    game: {
      system: { id: 'pf2e' },
      user: { id: 'gm', role: 4 },
      users: { activeGM: { id: 'gm', role: 4 } },
    },
  } as unknown as CooTabGlobals;
  startCooTab({ on: (_name, fn) => handlers.push(fn) }, globals, doc, queue);
  return { queue, handlers, doc, html, app, globals };
}

describe('the Coo tab waiting HP line', () => {
  it('shows the waiting HP changes when CooTabContent carries hpWaiting', () => {
    const doc = document.implementation.createHTMLDocument('foundry');
    const html = sheetHtml(doc);
    injectCooTab(html, doc, { notes: [], actions: [], hpWaiting: { count: 2, oldestAt: AT } });
    expect(html.querySelector('.tongs-coo-tab')?.textContent).toContain(
      `Tongs Browser is waiting to record 2 HP changes (the oldest from ${HHMM}). They go to ComeOnOverUno as soon as it answers.`
    );

    injectCooTab(html, doc, { notes: [], actions: [], hpWaiting: { count: 0, oldestAt: AT } });
    expect(html.querySelector('.tongs-coo-tab')?.textContent).not.toContain('waiting to record');
  });

  it('refreshes the open tab on queue changes for the active GM', () => {
    const { queue, handlers, html, app } = setup();
    handlers[0]?.(app as never, html);
    expect(html.querySelector('.tongs-coo-tab')?.textContent).not.toContain('waiting to record');

    queue.add({ campaign: 'C06', change: post('id-1') });
    expect(html.querySelector('.tongs-coo-tab')?.textContent).toContain('1 HP change');
    queue.add({ campaign: 'C06', change: post('id-2') });
    expect(html.querySelector('.tongs-coo-tab')?.textContent).toContain('2 HP changes');
    queue.remove('id-1');
    queue.remove('id-2');
    expect(html.querySelector('.tongs-coo-tab')?.textContent).not.toContain('waiting to record');

    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    Object.defineProperty(app.actor, 'type', {
      get: () => {
        throw new Error('sheet gone');
      },
    });
    queue.add({ campaign: 'C06', change: post('id-3') });
    expect(warn).toHaveBeenCalledWith('The Coo tab did not refresh: sheet gone');
    warn.mockRestore();
    Object.defineProperty(app.actor, 'type', { value: 'character' });

    html.querySelector('.tongs-coo-tab')?.remove();
    queue.add({ campaign: 'C06', change: post('id-4') });
    expect(html.querySelector('.tongs-coo-tab')).toBeNull();

    /* A sheet with no root, or one the user no longer owns, leaves the refresh set. */
    handlers[0]?.(app as never, null);
    handlers[0]?.({ ...app, actor: { ...app.actor, isOwner: false } } as never, html);
    queue.add({ campaign: 'C06', change: post('id-5') });
    expect(html.querySelector('.tongs-coo-tab')).toBeNull();
  });

  it('stops refreshing a sheet whose root left the document', () => {
    const { queue, handlers, doc, html, app } = setup();
    handlers[0]?.(app as never, html);
    expect(html.querySelector('.tongs-coo-tab')?.textContent).not.toContain('waiting to record');

    /* Foundry removes a closed sheet from the document, leaving the detached root intact. */
    html.remove();
    expect(doc.contains(html)).toBe(false);
    queue.add({ campaign: 'C06', change: post('id-1') });
    expect(html.querySelector('.tongs-coo-tab')?.textContent).not.toContain('waiting to record');
  });
});
