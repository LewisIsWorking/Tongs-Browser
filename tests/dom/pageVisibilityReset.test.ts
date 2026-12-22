import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildModule as build, stubFoundryEnvironment } from './support/moduleUnderTest.js';

/**
 * A phone call or app switch can hide the page without ever delivering touchend. The input binder
 * owns that lifecycle event, and the gesture controller owns the release, so this suite exercises the
 * whole path rather than mocking either half.
 *
 * COVERS: a hidden page leaving Foundry holding a drag, a visible event cancelling valid work, and a
 * disabled module keeping its listener after teardown.
 * MISSES: whether a real phone fires visibilitychange before suspending. That needs hardware.
 */
beforeEach(() => {
  stubFoundryEnvironment();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('page visibility and held gestures', () => {
  it('releases an active drag when the page becomes hidden', () => {
    const module = build();
    module.enable();
    const pointer = module.getPointer();
    pointer.beginDrag();
    const cancel = vi.spyOn(pointer, 'cancelDrag');
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    try {
      document.dispatchEvent(new Event('visibilitychange'));

      expect(cancel).toHaveBeenCalledOnce();
      expect(pointer.isDragging()).toBe(false);
    } finally {
      module.disable();
    }
  });

  it('leaves an active drag alone while the page is visible', () => {
    const module = build();
    module.enable();
    const pointer = module.getPointer();
    pointer.beginDrag();
    const cancel = vi.spyOn(pointer, 'cancelDrag');
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);

    try {
      document.dispatchEvent(new Event('visibilitychange'));

      expect(cancel).not.toHaveBeenCalled();
      expect(pointer.isDragging()).toBe(true);
    } finally {
      module.disable();
    }
  });

  it('stops releasing gestures after the module is disabled', () => {
    const module = build();
    module.enable();
    module.disable();
    const pointer = module.getPointer();
    const cancel = vi.spyOn(pointer, 'cancelDrag');
    pointer.beginDrag();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    try {
      document.dispatchEvent(new Event('visibilitychange'));

      expect(cancel).not.toHaveBeenCalled();
    } finally {
      pointer.cancelDrag();
    }
  });

  it('listens again after the module is switched back on', () => {
    const module = build();
    module.enable();
    module.disable();
    module.enable();
    const pointer = module.getPointer();
    pointer.beginDrag();
    const cancel = vi.spyOn(pointer, 'cancelDrag');
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    try {
      document.dispatchEvent(new Event('visibilitychange'));

      expect(cancel).toHaveBeenCalledOnce();
      expect(pointer.isDragging()).toBe(false);
    } finally {
      module.disable();
    }
  });
});
