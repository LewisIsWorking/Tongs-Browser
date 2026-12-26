/**
 * A page that is really wider than the window it sits in. Added 2026-12-13, corrected 2026-12-26.
 *
 * On 13 December Lewis's Vivaldi laid the Foundry tab out wider and taller than the part of it that could be seen, so
 * the chat, sidebar and hotbar were cut off. Every Foundry element fitted the page; the page did not fit the window.
 *
 * ⚠️ `inner > outer` IS NOT PROOF, though this file said so until 26 December. `innerWidth` is in page pixels and
 *    `outerWidth` in screen pixels, so any page zoomed below 100% reports it: 1707 inside 1536 is a healthy page at
 *    90%. Tongs then squeezed a healthy interface and left an empty strip down the right and along the bottom.
 * ⭐ So the page's width is turned into screen pixels with the measured zoom (pageZoom.ts) before it is compared.
 *    With no zoom measured yet there is no evidence, and Foundry is left alone.
 * ⭐ The room that is really there is `outer` minus the browser's own side furniture (a panel strip, a
 *    scroll bar). That gap is remembered from the last time the page fitted, since a page that does not fit
 *    cannot say it. Full screen has no furniture, so it uses the whole window.
 */

/** What the browser says about the page and its window. */
export interface WindowSize {
  /** The page's width, in page pixels. */
  readonly inner: number;
  /** The window's width, in screen pixels. */
  readonly outer: number;
  /** Screen pixels per page pixel, or null while it is not known. */
  readonly zoom: number | null;
  readonly fullscreen: boolean;
}

/** Used until a page that fits has said how wide the browser's side furniture is: a panel strip. In screen pixels. */
export const DEFAULT_GAP_PX = 48;

/** A gap bigger than this is a side panel left open, not furniture, so it is not remembered. */
const MAX_GAP_PX = 120;

/** Never squeeze the interface below this, whatever the numbers say. */
const MIN_WIDTH_PX = 640;

/** How far past its window a page must reach to count, so an error of a percent in the zoom never does. */
const OVERSHOOT = 1.03;

/** The width Foundry's interface should be, in page pixels, or null when the page fits or nobody can say. */
export function fittedWidth(size: WindowSize, gap: number): number | null {
  if (size.zoom === null || size.outer <= 0 || size.inner * size.zoom <= size.outer * OVERSHOOT) {
    return null;
  }
  const room = size.fullscreen ? size.outer : size.outer - gap;
  return Math.max(MIN_WIDTH_PX, Math.round(room / size.zoom));
}

/** The gap, in screen pixels, that a page fitting its window shows, or null when this reading cannot say. */
export function healthyGap(size: WindowSize): number | null {
  if (size.zoom === null || size.fullscreen || size.outer <= 0) {
    return null;
  }
  const gap = Math.round(size.outer - size.inner * size.zoom);
  return gap >= 0 && gap <= MAX_GAP_PX ? gap : null;
}
