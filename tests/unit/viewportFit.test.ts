import { describe, expect, it } from 'vitest';

import { PageZoom } from '../../src/viewport/pageZoom.js';
import { DEFAULT_GAP_PX, fittedWidth, healthyGap } from '../../src/viewport/viewportFit.js';

/** A page wider than its window (2026-12-13), and the zoomed-out page mistaken for one (2026-12-26). */
describe('fittedWidth', () => {
  const at = (
    inner: number,
    zoom: number | null,
    fullscreen = false
  ): Parameters<typeof fittedWidth>[0] => ({
    inner,
    outer: 2048,
    zoom,
    fullscreen,
  });

  it('leaves a page that fits alone', () => {
    expect(fittedWidth(at(2000, 1), 48)).toBeNull();
    expect(fittedWidth(at(2048, 1, true), 48)).toBeNull();
    expect(fittedWidth({ inner: 2208, outer: 0, zoom: 1, fullscreen: false }, 48)).toBeNull();
  });

  it('leaves a healthy page zoomed out below 100% alone, though its number is the bigger one', () => {
    /* Lewis's laptop, 26 December: a 1536 window at 90%, full screen and then with the panel strip. */
    expect(fittedWidth({ inner: 1707, outer: 1536, zoom: 0.9, fullscreen: true }, 48)).toBeNull();
    expect(fittedWidth({ inner: 1635, outer: 1486, zoom: 0.9, fullscreen: false }, 15)).toBeNull();
    expect(fittedWidth(at(4096, 0.5), 48)).toBeNull();
  });

  it('does nothing until the zoom is known, and forgives a small error in it', () => {
    expect(fittedWidth(at(2208, null), 48)).toBeNull();
    expect(fittedWidth(at(2048, 1.01, true), 48)).toBeNull();
  });

  it('holds a too-wide page to the window minus the remembered gap', () => {
    expect(fittedWidth(at(2208, 1), 40)).toBe(2008);
    expect(fittedWidth(at(2208, 1), DEFAULT_GAP_PX)).toBe(2000);
  });

  it('answers in page pixels when the too-wide page is zoomed as well', () => {
    expect(fittedWidth(at(2600, 0.9), 48)).toBe(2222);
  });

  it('uses the whole window in full screen, and never goes below a usable width', () => {
    expect(fittedWidth(at(2208, 1, true), 40)).toBe(2048);
    expect(fittedWidth({ inner: 900, outer: 600, zoom: 1, fullscreen: false }, 48)).toBe(640);
  });
});

describe('healthyGap', () => {
  it('remembers the gap of a page that fits, in screen pixels whatever the zoom', () => {
    expect(healthyGap({ inner: 2012, outer: 2048, zoom: 1, fullscreen: false })).toBe(36);
    expect(healthyGap({ inner: 1635, outer: 1486, zoom: 0.9, fullscreen: false })).toBe(15);
  });

  it('ignores full screen, an unknown zoom, a page that overruns and an open side panel', () => {
    expect(healthyGap({ inner: 2048, outer: 2048, zoom: 1, fullscreen: true })).toBeNull();
    expect(healthyGap({ inner: 2012, outer: 2048, zoom: null, fullscreen: false })).toBeNull();
    expect(healthyGap({ inner: 2208, outer: 2048, zoom: 1, fullscreen: false })).toBeNull();
    expect(healthyGap({ inner: 1600, outer: 2048, zoom: 1, fullscreen: false })).toBeNull();
    expect(healthyGap({ inner: 10, outer: 0, zoom: 1, fullscreen: false })).toBeNull();
  });
});

describe('PageZoom', () => {
  /** Moves the pointer through these page places, on a page at this zoom whose left edge is at `left`. */
  function travel(zoom: PageZoom, places: number[], scale: number, left = 0, ratio = scale): void {
    for (const clientX of places) {
      zoom.see({ screenX: left + clientX * scale, clientX }, ratio);
    }
  }

  it('reads the zoom from how far the pointer moved, once three crossings agree', () => {
    const zoom = new PageZoom();
    travel(zoom, [100, 200, 300, 500], 0.9);
    expect(zoom.read(0.9)).toBeNull();
    travel(zoom, [700], 0.9);
    expect(zoom.read(0.9)).toBeCloseTo(0.9);
  });

  it('works whichever way the pointer goes, back to where it began included', () => {
    const zoom = new PageZoom();
    travel(zoom, [800, 300, 550, 800], 1, 200);
    expect(zoom.read(1)).toBe(1);
  });

  it('forgives whole-pixel rounding', () => {
    const zoom = new PageZoom();
    for (const [screenX, clientX] of [
      [0, 0],
      [181, 200],
      [359, 400],
      [541, 600],
    ] as const) {
      zoom.see({ screenX, clientX }, 0.9);
    }
    expect(zoom.read(0.9)).toBeCloseTo(0.9, 2);
  });

  it('forgets the zoom when the browser is zoomed again', () => {
    const zoom = new PageZoom();
    travel(zoom, [0, 400, 0, 400], 1);
    expect(zoom.read(1)).toBe(1);
    expect(zoom.read(0.9)).toBeNull();
    travel(zoom, [400], 0.9);
    expect(zoom.read(0.9)).toBeNull();
  });

  it('never reports the crossing during which the page itself moved (2026-12-27)', () => {
    const zoom = new PageZoom();
    travel(zoom, [0, 550], 1);
    travel(zoom, [0], 1, -300);
    expect(zoom.read(1)).toBeNull();
    travel(zoom, [550, 0], 1, -300);
    expect(zoom.read(1)).toBeNull();
    travel(zoom, [550], 1, -300);
    expect(zoom.read(1)).toBe(1);
    /* And with the zoom already known, it goes back to not knowing. */
    travel(zoom, [0], 1);
    expect(zoom.read(1)).toBeNull();
  });

  it('drops a measurement that cannot be a zoom', () => {
    const zoom = new PageZoom();
    travel(zoom, [0, 400, 0, 400], 1);
    zoom.see({ screenX: 700, clientX: 0 }, 1);
    expect(zoom.read(1)).toBeNull();
  });

  it('ignores pointer events made by a script', () => {
    const zoom = new PageZoom();
    for (const clientX of [0, 400, 0, 400]) {
      zoom.see({ screenX: clientX, clientX, isTrusted: false }, 0.9);
    }
    expect(zoom.read(0.9)).toBeNull();
  });
});
