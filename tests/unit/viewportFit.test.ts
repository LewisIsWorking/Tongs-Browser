import { describe, expect, it } from 'vitest';

import { DEFAULT_GAP_PX, fittedWidth, healthyGap } from '../../src/viewport/viewportFit.js';

/** A page wider than its window (2026-12-13): Lewis's Vivaldi said 2208 inside 2048. */
describe('fittedWidth', () => {
  it('leaves believable numbers alone', () => {
    expect(fittedWidth({ inner: 2000, outer: 2048, fullscreen: false }, 48)).toBeNull();
    expect(fittedWidth({ inner: 2048, outer: 2048, fullscreen: true }, 48)).toBeNull();
    expect(fittedWidth({ inner: 2208, outer: 0, fullscreen: false }, 48)).toBeNull();
  });

  it('holds a too-wide page to the window minus the remembered gap', () => {
    expect(fittedWidth({ inner: 2208, outer: 2048, fullscreen: false }, 40)).toBe(2008);
    expect(fittedWidth({ inner: 2208, outer: 2048, fullscreen: false }, DEFAULT_GAP_PX)).toBe(2000);
  });

  it('uses the whole window in full screen, and never goes below a usable width', () => {
    expect(fittedWidth({ inner: 2208, outer: 2048, fullscreen: true }, 40)).toBe(2048);
    expect(fittedWidth({ inner: 900, outer: 600, fullscreen: false }, 48)).toBe(640);
  });
});

describe('healthyGap', () => {
  it('remembers a windowed, believable gap such as a panel strip', () => {
    expect(healthyGap({ inner: 2012, outer: 2048, fullscreen: false })).toBe(36);
  });

  it('ignores full screen, broken readings and an open side panel', () => {
    expect(healthyGap({ inner: 2048, outer: 2048, fullscreen: true })).toBeNull();
    expect(healthyGap({ inner: 2208, outer: 2048, fullscreen: false })).toBeNull();
    expect(healthyGap({ inner: 1600, outer: 2048, fullscreen: false })).toBeNull();
    expect(healthyGap({ inner: 10, outer: 0, fullscreen: false })).toBeNull();
  });
});
