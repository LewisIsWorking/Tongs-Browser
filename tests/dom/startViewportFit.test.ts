import { afterEach, describe, expect, it, vi } from 'vitest';

import { startViewportFit } from '../../src/viewport/startViewportFit.js';
import type { PointerPlace } from '../../src/viewport/pageZoom.js';
import type { ViewportGlobals } from '../../src/viewport/startViewportFit.js';

/** When the narrowing of #interface starts and stops, with a pointer and a clock (2026-12-13). */
function iface(): HTMLElement {
  const el = document.createElement('div');
  el.id = 'interface';
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = '';
});

type Run = (event: PointerPlace) => void;

/** Runs the real start-up against a made-up window, with a pointer to cross it. */
function start(extra: Partial<ViewportGlobals>): {
  info: ReturnType<typeof vi.fn>;
  resize: () => void;
  cross: (zoom: number) => void;
  move: (screenX: number, clientX: number) => void;
  tick: () => void;
} {
  const info = vi.fn();
  const listeners = new Map<string, Run>();
  const timers: (() => void)[] = [];
  const globals = {
    innerWidth: 2208,
    outerWidth: 2048,
    addEventListener: (type: string, run: Run) => listeners.set(type, run),
    ui: { notifications: { info } },
  } satisfies ViewportGlobals;
  /* Not a spread, which would read a getter once and keep its first answer. */
  Object.defineProperties(globals, Object.getOwnPropertyDescriptors(extra));
  startViewportFit(globals, document, (run) => timers.push(run));
  return {
    info,
    resize: () => listeners.get('resize')?.({ screenX: 0, clientX: 0 }),
    cross: (zoom) => {
      for (const x of [0, 1000, 0, 1000]) {
        listeners.get('pointermove')?.({ screenX: x * zoom, clientX: x });
      }
    },
    move: (screenX, clientX) => listeners.get('pointermove')?.({ screenX, clientX }),
    tick: () => {
      timers[0]?.();
    },
  };
}

describe('startViewportFit', () => {
  it('waits for the pointer, then fits a page that overruns its window and says so only once', () => {
    const el = iface();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const page = start({});
    page.tick();
    expect(el.style.width).toBe('');
    page.cross(1);
    page.resize();
    page.tick();
    expect(el.style.width).toBe('2000px');
    expect(page.info).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('2208 px wide at 100% zoom');
    warn.mockRestore();
  });

  it('never squeezes a page that is only zoomed out (2026-12-26)', () => {
    const el = iface();
    const page = start({ innerWidth: 1707, outerWidth: 1536, devicePixelRatio: 1.125 });
    page.cross(0.9);
    page.tick();
    expect(el.style.width).toBe('');
    expect(page.info).not.toHaveBeenCalled();
  });

  it('never squeezes a healthy page that slid sideways while the pointer crossed it (2026-12-27)', () => {
    const el = iface();
    const page = start({ innerWidth: 1839, outerWidth: 1846 });
    page.cross(1);
    page.tick();
    /* A panel opens 300 px wide while the pointer goes from 1000 to 1550. */
    page.move(1850, 1550);
    page.tick();
    page.move(1300, 1000);
    page.tick();
    expect(el.style.width).toBe('');
    expect(page.info).not.toHaveBeenCalled();
  });

  it('waits for the sizes to hold still, and lets go while they change (2026-12-27)', () => {
    const el = iface();
    const sizes = { innerWidth: 1000, outerWidth: 1048 };
    const page = start({
      get innerWidth() {
        return sizes.innerWidth;
      },
      get outerWidth() {
        return sizes.outerWidth;
      },
    });
    page.cross(1);
    page.tick();
    /* Maximising: the page is told its new width before the window is. */
    sizes.innerWidth = 2208;
    page.resize();
    page.tick();
    expect(el.style.width).toBe('');
    sizes.outerWidth = 2048;
    page.tick();
    expect(el.style.width).toBe('');
    page.tick();
    expect(el.style.width).toBe('2000px');
    sizes.innerWidth = 2300;
    page.resize();
    expect(el.style.width).toBe('');
  });

  it('reads nothing from the pointer while the page is pinched', () => {
    const el = iface();
    const page = start({ visualViewport: { scale: 1.5 } });
    page.cross(1.5);
    page.tick();
    expect(el.style.width).toBe('');
  });

  it('swallows a check that throws, and runs on the real timer by default', () => {
    vi.useFakeTimers();
    let reads = 0;
    const globals = {
      get innerWidth(): number {
        reads += 1;
        throw new Error('gone');
      },
      outerWidth: 2048,
    };
    expect(() => {
      startViewportFit(globals, document);
    }).not.toThrow();
    vi.advanceTimersByTime(2000);
    expect(reads).toBe(2);
    vi.useRealTimers();
  });
});
