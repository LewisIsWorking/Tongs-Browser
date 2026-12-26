import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  GAP_STORAGE_KEY,
  checkViewport,
  startViewportFit,
} from '../../src/viewport/startViewportFit.js';
import type { PointerPlace } from '../../src/viewport/pageZoom.js';
import type { ViewportGlobals } from '../../src/viewport/startViewportFit.js';

/** Narrowing #interface when the browser's page is wider than its window (2026-12-13). */
function store(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function iface(): HTMLElement {
  const el = document.createElement('div');
  el.id = 'interface';
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('checkViewport', () => {
  it('remembers a healthy gap, then uses it when the page turns too wide', () => {
    const el = iface();
    const localStorage = store();
    const globals = { innerWidth: 2012, outerWidth: 2048, localStorage };
    expect(checkViewport(globals, document, 1)).toBeNull();
    expect(localStorage.data.get(GAP_STORAGE_KEY)).toBe('36');
    expect(el.style.width).toBe('');

    expect(checkViewport({ ...globals, innerWidth: 2208 }, document, 1)).toBe(2012);
    expect(el.style.width).toBe('2012px');
    expect(el.style.getPropertyPriority('width')).toBe('important');
  });

  it('lets go of #interface once the numbers are believable again', () => {
    const el = iface();
    checkViewport({ innerWidth: 2247, outerWidth: 2048, innerHeight: 1023 }, document, 1);
    expect(el.style.width).toBe('2000px');
    expect(el.style.height).toBe('911px');
    expect(el.style.minWidth).toBe('2000px');
    expect(el.style.maxWidth).toBe('2000px');
    expect(el.style.minHeight).toBe('911px');
    checkViewport({ innerWidth: 2000, outerWidth: 2048, innerHeight: 1023 }, document, 1);
    expect(el.style.width).toBe('');
    expect(el.style.height).toBe('');
    expect(el.style.minWidth).toBe('');
    expect(el.style.minHeight).toBe('');
    expect(el.hasAttribute('data-tongs-fitted')).toBe(false);
  });

  it('never touches a width it did not set', () => {
    const el = iface();
    el.style.width = '123px';
    checkViewport({ innerWidth: 2000, outerWidth: 2048 }, document, 1);
    expect(el.style.width).toBe('123px');
  });
});

type Run = (event: PointerPlace) => void;

/** Runs the real start-up against a made-up window, with a pointer to cross it. */
function start(extra: Partial<ViewportGlobals>): {
  info: ReturnType<typeof vi.fn>;
  resize: () => void;
  cross: (zoom: number) => void;
  tick: () => void;
} {
  const info = vi.fn();
  const listeners = new Map<string, Run>();
  const timers: (() => void)[] = [];
  const globals: ViewportGlobals = {
    innerWidth: 2208,
    outerWidth: 2048,
    addEventListener: (type, run) => listeners.set(type, run),
    ui: { notifications: { info } },
    ...extra,
  };
  startViewportFit(globals, document, (run) => timers.push(run));
  return {
    info,
    resize: () => listeners.get('resize')?.({ screenX: 0, clientX: 0 }),
    cross: (zoom) => {
      listeners.get('pointermove')?.({ screenX: 0, clientX: 0 });
      listeners.get('pointermove')?.({ screenX: 1000 * zoom, clientX: 1000 });
    },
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

  it('reads nothing from the pointer while the page is pinched', () => {
    const el = iface();
    const page = start({ visualViewport: { scale: 1.5 } });
    page.cross(1.5);
    page.tick();
    expect(el.style.width).toBe('');
  });
});

describe('when the page will not cooperate', () => {
  it('falls back to the default gap when storage throws, and reports a width with no #interface', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(
      checkViewport({ innerWidth: 2000, outerWidth: 2048, localStorage: broken }, document, 1)
    ).toBeNull();
    expect(
      checkViewport({ innerWidth: 2208, outerWidth: 2048, localStorage: broken }, document, 1)
    ).toBe(2000);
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
