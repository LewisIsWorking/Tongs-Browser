import { afterEach, describe, expect, it } from 'vitest';

import { GAP_STORAGE_KEY, checkViewport } from '../../src/viewport/startViewportFit.js';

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
});
