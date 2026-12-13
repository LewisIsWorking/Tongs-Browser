/**
 * A page that the browser says is wider than its own window. Added 2026-12-13.
 *
 * Lewis's Vivaldi told the Foundry tab `innerWidth` 2208 inside a 2048 `outerWidth` window, even in full
 * screen and after a reload. Foundry lays its sidebar out against that wider edge, so the chat and
 * sidebar were cut off on the right, under the browser's panel strip. Every Foundry element was sized
 * correctly for the width it was given; only the width was wrong.
 *
 * ⚠️ A page can never be wider than the window it sits in, so `inner > outer` is proof enough. Anything
 *    else (a narrower page, an equal one) leaves Foundry alone.
 * ⭐ The room that is really there is `outer` minus the browser's own side furniture (a panel strip, a
 *    scroll bar). That gap is remembered from the last time the numbers were healthy, since a broken
 *    reading cannot say it. Full screen has no furniture, so it uses the whole window.
 */

/** The browser's numbers, all in CSS pixels. */
export interface WindowSize {
  readonly inner: number;
  readonly outer: number;
  readonly fullscreen: boolean;
}

/** Used until a healthy reading has said how wide the browser's side furniture is: a panel strip. */
export const DEFAULT_GAP_PX = 48;

/** A gap bigger than this is a side panel left open, not furniture, so it is not remembered. */
const MAX_GAP_PX = 120;

/** Never squeeze the interface below this, whatever the numbers say. */
const MIN_WIDTH_PX = 640;

/** The width Foundry's interface should be, or null when the browser's numbers are believable. */
export function fittedWidth(size: WindowSize, gap: number): number | null {
  if (size.outer <= 0 || size.inner <= size.outer) {
    return null;
  }
  const room = size.fullscreen ? size.outer : size.outer - gap;
  return Math.max(MIN_WIDTH_PX, Math.round(room));
}

/** The gap a healthy, windowed reading shows, or null when this reading cannot say. */
export function healthyGap(size: WindowSize): number | null {
  if (size.fullscreen || size.outer <= 0 || size.inner > size.outer) {
    return null;
  }
  const gap = Math.round(size.outer - size.inner);
  return gap <= MAX_GAP_PX ? gap : null;
}
