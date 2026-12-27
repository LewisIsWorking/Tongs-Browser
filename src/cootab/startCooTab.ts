import { automationRole } from '../automation/automationRole.js';
import type { RoleGlobals } from '../automation/automationRole.js';
import type { HpLogQueue } from '../bands/hpLogQueue.js';
import { logger } from '../core/Logger.js';
import type { FoundryGame } from '../foundry/PartyAccess.js';
import { dualClassOf } from '../dualclass/landDualClass.js';
import type { ClassLike } from '../dualclass/landDualClass.js';
import { DUAL_CLASS_EVENT } from '../dualclass/startDualClassPlayer.js';
import { COO_TAB, injectCooTab } from './cooTab.js';
import type { CooTabAction, CooTabContent } from './cooTab.js';
import { campaignNote } from './cooTabCampaign.js';
import { hpWaitingOf } from './cooTabHpWaiting.js';

/**
 * The "Coo" tab on every PF2e and SF2e character sheet a user may change. Added 2026-12-08.
 *
 * ⭐ What it holds: where this character's hits post (`cooTabCampaign.ts`), "Dual class…" (the same window as the tray, starting on THIS sheet), and "Import from
 *    ComeOnOver" when the separate coo-character-import module is on and offers `api.importInto(actor)`, so
 *    the sheet has one COO place rather than two. Its `api.canImport(actor)`, when offered, hides the button
 *    (agreed with that module's thread, 2026-12-08; its API is set at `ready`, before any sheet renders).
 * ⚠️ `renderActorSheet` fires for every Application V1 actor sheet, PF2e's and SF2e's included, after
 *    Foundry's Tabs are bound. A re-render that was showing the Coo tab finds no panel when Tabs restores it,
 *    so the tab is activated again here.
 * ⚠️ Only for a sheet the user owns (a GM owns all): a player looking at a sheet they only observe sees no tab.
 */
export const IMPORT_MODULE = 'coo-character-import';

interface SheetActor {
  readonly id?: string | null;
  readonly type?: string;
  readonly isOwner?: boolean;
  readonly items?: { readonly contents?: readonly ClassLike[] };
}

export interface SheetApp {
  readonly actor?: SheetActor;
  readonly _tabs?: readonly { readonly active?: string | null; activate?(name: string): unknown }[];
}

export type CooTabGlobals = RoleGlobals & {
  readonly game?: {
    readonly system?: { readonly id?: string };
    readonly modules?: {
      get?(id: string):
        | {
            readonly active?: boolean;
            readonly api?: {
              importInto?: (actor: unknown) => unknown;
              canImport?: (actor: unknown) => boolean;
            };
          }
        | undefined;
    };
  };
};

/**
 * The sheet's root element, from Foundry's jQuery or a plain element. ⚠️ A plain element first: a `<form>`
 * answers `[0]` with its first control, so reading `[0]` off one finds a button, not the sheet.
 */
function rootOf(html: unknown): ParentNode | null {
  const usable = (node: unknown): node is ParentNode =>
    typeof (node as { readonly querySelector?: unknown } | null)?.querySelector === 'function';
  if (usable(html)) {
    return html;
  }
  const first = (html as { 0?: unknown } | null)?.[0];
  return usable(first) ? first : null;
}

function cooTabActions(app: SheetApp, globals: CooTabGlobals, doc: Document): CooTabAction[] {
  const actor = app.actor;
  const actions: CooTabAction[] = [];
  if (typeof actor?.id === 'string') {
    const actorId = actor.id;
    actions.push({
      id: 'dual-class',
      label: 'Dual class…',
      hint: 'Give this character two classes, the Dual Class variant rule.',
      run: () => doc.dispatchEvent(new CustomEvent(DUAL_CLASS_EVENT, { detail: { actorId } })),
    });
  }
  const importer = globals.game?.modules?.get?.(IMPORT_MODULE);
  const importInto = importer?.api?.importInto;
  const allowed = importer?.api?.canImport?.(actor) ?? true;
  if (importer?.active === true && typeof importInto === 'function' && allowed) {
    actions.push({
      id: 'import',
      label: 'Import from ComeOnOver',
      hint: 'Fill this sheet from a character you built in the ComeOnOver app.',
      run: () => {
        Promise.resolve(importInto(actor)).catch((error: unknown) => {
          logger.warn(
            `Import from ComeOnOver failed: ${error instanceof Error ? error.message : String(error)}`
          );
        });
      },
    });
  }
  return actions;
}

/** Adds the tab to one rendered sheet; false when this sheet gets none. */
export function addCooTab(
  app: SheetApp,
  html: unknown,
  globals: CooTabGlobals,
  doc: Document,
  hpWaiting?: CooTabContent['hpWaiting']
): boolean {
  const system = globals.game?.system?.id;
  const actor = app.actor;
  const root = rootOf(html);
  if (
    (system !== 'pf2e' && system !== 'sf2e') ||
    actor?.type !== 'character' ||
    actor.isOwner !== true ||
    root === null
  ) {
    return false;
  }
  const dual = dualClassOf(actor.items?.contents);
  const campaign = campaignNote(actor, globals.game as FoundryGame | undefined);
  const notes = [
    ...(campaign === null ? [] : [campaign]),
    ...(dual === undefined ? [] : [`Dual class: ${dual.name ?? 'yes'}.`]),
  ];
  const added = injectCooTab(root, doc, {
    notes,
    actions: cooTabActions(app, globals, doc),
    ...(hpWaiting === undefined ? {} : { hpWaiting }),
  });
  const tabs = app._tabs?.[0];
  if (added && tabs?.active === COO_TAB) {
    tabs.activate?.(COO_TAB);
  }
  return added;
}

export function startCooTab(
  hooks: { on(name: string, fn: (app: SheetApp, html: unknown) => unknown): unknown },
  globals: CooTabGlobals,
  doc: Document,
  waiting?: HpLogQueue
): void {
  const open = new Map<ParentNode, { app: SheetApp; html: unknown }>();
  const render = (app: SheetApp, html: unknown): boolean => {
    const added = addCooTab(
      app,
      html,
      globals,
      doc,
      hpWaitingOf(waiting, () => automationRole(globals))
    );
    const root = rootOf(html);
    if (root === null) return false;
    if (added) {
      open.set(root, { app, html });
    } else {
      open.delete(root);
    }
    return added;
  };
  hooks.on('renderActorSheet', (app, html) => {
    try {
      render(app, html);
    } catch (error: unknown) {
      logger.warn(
        `The Coo tab was not added: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  });
  /* Only re-render sheets that still show the Coo panel; no polling. */
  waiting?.onChange(() => {
    for (const [root, { app, html }] of open) {
      if (!doc.contains(root) || root.querySelector(`div.tab[data-tab="${COO_TAB}"]`) === null) {
        open.delete(root);
        continue;
      }
      try {
        render(app, html);
      } catch (error: unknown) {
        logger.warn(
          `The Coo tab did not refresh: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }
  });
}
