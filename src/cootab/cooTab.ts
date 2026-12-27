import { hpWaitingNote } from './cooTabHpWaiting.js';

/**
 * The "Coo" tab itself: one nav icon and one panel put into a PF2e/SF2e character sheet. Added 2026-12-08.
 *
 * Lewis: "It would be great to add the dual class button or something like that, to the character sheets,
 * maybe a Coo tab on the character sheets would be good?"
 *
 * ⚠️ PF2e's sheet (pf2e static/templates/actors/character/sheet.hbs, read 2026-12-08) has
 *    `nav.sheet-navigation[data-group=primary]` of `a.item[data-tab]` icons, ending in `a.manage-tabs`, and
 *    `section.sheet-content` of `div.tab[data-tab][data-group=primary]` panels. Foundry's Tabs listens on the
 *    nav and looks the panels up at each click, so a tab added after render works like PF2e's own.
 * ⚠️ Pure DOM, no Foundry: `startCooTab.ts` decides what goes in and wires the hook.
 */
export const COO_TAB = 'coo';
const PANEL_CLASS = 'tongs-coo-tab';

export interface CooTabAction {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly run: () => void;
}

export interface CooTabContent {
  /** Lines of fact about this sheet, such as its dual class. */
  readonly notes: readonly string[];
  readonly actions: readonly CooTabAction[];
  /** Waiting HP changes, shown to the active GM only; see `cooTabHpWaiting.ts`. */
  readonly hpWaiting?: { readonly count: number; readonly oldestAt: string };
}

/** Puts the tab in once; false when the sheet has no PF2e-style navigation to put it in. */
export function injectCooTab(root: ParentNode, doc: Document, content: CooTabContent): boolean {
  const nav = root.querySelector('nav.sheet-navigation');
  const panels = root.querySelector('section.sheet-content');
  if (nav === null || panels === null) {
    return false;
  }
  root.querySelector(`.${PANEL_CLASS}`)?.remove();
  nav.querySelector(`a.item[data-tab="${COO_TAB}"]`)?.remove();

  const icon = doc.createElement('a');
  icon.className = 'item';
  icon.dataset['tab'] = COO_TAB;
  icon.dataset['tooltip'] = 'Coo';
  icon.setAttribute('role', 'tab');
  icon.setAttribute('aria-label', 'Coo');
  icon.innerHTML = '<i class="fa-solid fa-dragon"></i>';
  nav.insertBefore(icon, nav.querySelector('a.manage-tabs'));

  const panel = doc.createElement('div');
  panel.className = `tab ${COO_TAB} ${PANEL_CLASS}`;
  panel.dataset['tab'] = COO_TAB;
  panel.dataset['group'] = 'primary';
  const title = doc.createElement('h3');
  title.textContent = 'ComeOnOver';
  panel.append(title);
  for (const note of content.notes) {
    const line = doc.createElement('p');
    line.textContent = note;
    panel.append(line);
  }
  const waiting = content.hpWaiting;
  if (waiting !== undefined && waiting.count > 0) {
    const line = doc.createElement('p');
    line.dataset['cooHpWaiting'] = '';
    line.textContent = hpWaitingNote(waiting.count, waiting.oldestAt);
    panel.append(line);
  }
  for (const action of content.actions) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.dataset['cooAction'] = action.id;
    button.textContent = action.label;
    button.title = action.hint;
    button.addEventListener('click', (event) => {
      event.preventDefault();
      action.run();
    });
    const hint = doc.createElement('p');
    hint.className = 'hint';
    hint.textContent = action.hint;
    panel.append(button, hint);
  }
  if (content.actions.length === 0) {
    const none = doc.createElement('p');
    none.textContent = 'Nothing to do here for this sheet.';
    panel.append(none);
  }
  panels.append(panel);
  return true;
}
