import { PageZoom } from './pageZoom.js';
import type { PointerPlace } from './pageZoom.js';
import { DEFAULT_GAP_PX, fittedWidth, healthyGap } from './viewportFit.js';
import type { WindowSize } from './viewportFit.js';

/**
 * Keeping Foundry's interface inside the real window when the browser lays the page out wider than it.
 * Added 2026-12-13, corrected 2026-12-26 and 2026-12-27 (see viewportFit.ts and pageZoom.ts for why).
 *
 * ⭐ ON FOR EVERYONE, NO SETTING. It only acts on a page measured to overrun its window, and then only narrows
 *    `#interface`; the canvas behind it is left as it is, so the map simply runs under the panel strip.
 * ⚠️ Checked on every resize AND every two seconds, because the browser's mistake does not come with a
 *    resize event.
 * ⚠️ Sizes count only once two timed checks in a row have seen the same ones. While a window changes size the page's
 *    width and the window's can be from different moments, and until they settle Foundry is left alone.
 */
const CHECK_EVERY_MS = 2000;
export const GAP_STORAGE_KEY = 'tongs-browser.viewportGap';
const FITTED_ATTR = 'data-tongs-fitted';
const WIDTH_PROPERTIES = ['width', 'min-width', 'max-width'];
const HEIGHT_PROPERTIES = ['height', 'min-height', 'max-height'];

export interface ViewportGlobals {
  readonly innerWidth: number;
  readonly outerWidth: number;
  readonly innerHeight?: number;
  readonly devicePixelRatio?: number;
  /** Pinch zoom, which moves the pointer's places apart without the page being any wider. */
  readonly visualViewport?: { readonly scale: number } | null;
  readonly localStorage?: Pick<Storage, 'getItem' | 'setItem'>;
  readonly matchMedia?: (query: string) => { readonly matches: boolean };
  readonly addEventListener?: (
    type: string,
    run: (event: PointerPlace) => void,
    options?: { readonly capture: boolean; readonly passive: boolean }
  ) => void;
  readonly ui?: { readonly notifications?: { info?: (text: string) => unknown } };
}

const ratioOf = (globals: ViewportGlobals): number => globals.devicePixelRatio ?? 1;

function readSize(globals: ViewportGlobals, document: Document, zoom: number | null): WindowSize {
  return {
    inner: globals.innerWidth,
    outer: globals.outerWidth,
    zoom,
    fullscreen:
      Boolean(document.fullscreenElement as Element | null | undefined) ||
      globals.matchMedia?.('(display-mode: fullscreen)').matches === true,
  };
}

function storedGap(globals: ViewportGlobals): number {
  try {
    const raw = Number(globals.localStorage?.getItem(GAP_STORAGE_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_GAP_PX;
  } catch {
    return DEFAULT_GAP_PX;
  }
}

/** One check: remember a healthy gap, then fit or release `#interface`. Returns the width set, if any. */
export function checkViewport(
  globals: ViewportGlobals,
  document: Document,
  zoom: number | null
): number | null {
  const size = readSize(globals, document, zoom);
  const gap = healthyGap(size);
  if (gap !== null) {
    try {
      globals.localStorage?.setItem(GAP_STORAGE_KEY, String(gap));
    } catch {
      /* Private mode or a full store: the default gap will do. */
    }
  }
  const target = document.getElementById('interface');
  const width = fittedWidth(size, storedGap(globals));
  if (target === null) {
    return width;
  }
  if (width === null) {
    if (target.hasAttribute(FITTED_ATTR)) {
      target.removeAttribute(FITTED_ATTR);
      for (const property of [...WIDTH_PROPERTIES, ...HEIGHT_PROPERTIES]) {
        target.style.removeProperty(property);
      }
    }
    return null;
  }
  target.setAttribute(FITTED_ATTR, String(width));
  /* ⚠️ Foundry gives #interface a minimum width, which beats `width` alone (13 Dec: still 2247 wide with width 2048
     set), so the minimum and maximum are pinned too. */
  for (const property of WIDTH_PROPERTIES) {
    target.style.setProperty(property, `${String(width)}px`, 'important');
  }
  /* ⚠️ The overshoot is the same both ways (Lewis, 13 Dec: 2247 in 2048 wide, 1023 tall in about 930 visible), so
     the height is shrunk by the same factor, or the hotbar and player list stay below the bottom edge. */
  if (globals.innerHeight !== undefined && globals.innerHeight > 0) {
    const height = Math.round((globals.innerHeight * width) / size.inner);
    for (const property of HEIGHT_PROPERTIES) {
      target.style.setProperty(property, `${String(height)}px`, 'important');
    }
  }
  return width;
}

/** Starts the checks. The first fit of a page load says so once, so nobody thinks Foundry shrank. */
export function startViewportFit(
  globals: ViewportGlobals,
  document: Document,
  every: (run: () => void, ms: number) => unknown = (run, ms) => setInterval(run, ms)
): void {
  let told = false;
  let settled = '';
  const pageZoom = new PageZoom();
  const run = (timed: boolean): void => {
    try {
      const sizes = `${String(globals.innerWidth)} in ${String(globals.outerWidth)}`;
      const zoom = sizes === settled ? pageZoom.read(ratioOf(globals)) : null;
      if (timed) {
        settled = sizes;
      }
      const width = checkViewport(globals, document, zoom);
      if (width !== null && !told) {
        told = true;
        console.warn(
          `Tongs Browser | This page is ${String(globals.innerWidth)} px wide at ${String(Math.round(Number(zoom) * 100))}% zoom, too wide for its ${String(globals.outerWidth)} px window. Foundry's interface is held to ${String(width)} px so the sidebar stays on screen.`
        );
        globals.ui?.notifications?.info?.(
          "Tongs Browser: your browser made this page wider than its window, so Foundry's sidebar was pulled back on screen."
        );
      }
    } catch {
      /* A check that cannot run must never surface as an error in Foundry. */
    }
  };
  globals.addEventListener?.('resize', () => {
    run(false);
  });
  globals.addEventListener?.(
    'pointermove',
    (event) => {
      if ((globals.visualViewport?.scale ?? 1) === 1) {
        pageZoom.see(event, ratioOf(globals));
      }
    },
    { capture: true, passive: true }
  );
  every(() => {
    run(true);
  }, CHECK_EVERY_MS);
  run(true);
}
