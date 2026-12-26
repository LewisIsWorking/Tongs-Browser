import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_KEY } from '../../src/loadtimes/LoadRecorder.js';
import { KEEP_LOADS, SETTLE_MS } from '../../src/loadtimes/startLoadRecorder.js';
import { loadingPage, type PageEntry } from './support/loadingPage.js';

beforeEach(() => {
  localStorage.clear();
});

describe('a load from start to finish', () => {
  it("puts every stage's time on the player's own user", () => {
    const one = loadingPage();
    one.wholeLoad();
    expect(one.settled.ms).toBe(SETTLE_MS);
    expect(one.setFlag).toHaveBeenCalledExactlyOnceWith(
      'tongs-browser',
      'loadTimes',
      expect.anything()
    );
    const [load] = one.handedIn();
    expect(load).toMatchObject({
      world: 'c01',
      seconds: 62,
      finished: true,
      browser: 'Firefox 146',
    });
    expect(load?.stages.map(({ stage, seconds }) => [stage, seconds])).toEqual([
      ['download', 3],
      ['world', 7],
      ['prepare', 30],
      ['interface', 5],
      ['pictures', 15],
      ['drawing', 2],
    ]);
    expect(load?.stages[0]).toMatchObject({ files: 2, busy: null });
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('leaves out the map stages of a world opened without one', () => {
    const one = loadingPage();
    one.at(10_000, 'init');
    one.at(20_000, 'setup');
    one.at(25_000, 'ready');
    one.settle();
    expect(one.handedIn()[0]?.stages.at(-1)).toMatchObject({ stage: 'interface', seconds: 5 });
  });

  it('keeps timing nothing after ready: a map opened later is not part of the load', () => {
    const one = loadingPage();
    one.at(10_000, 'init');
    one.at(25_000, 'ready');
    one.at(90_000, 'canvasInit');
    one.settle();
    expect(one.handedIn()[0]).toMatchObject({ seconds: 25 });
    expect(one.handedIn()[0]?.stages.at(-1)?.stage).toBe('prepare');
  });

  it('counts the time the tab was in the background', () => {
    const one = loadingPage();
    one.at(5000);
    one.show('hidden');
    one.at(9000);
    one.show('hidden');
    one.show('visible');
    one.show('visible');
    one.at(10_000, 'init');
    one.at(12_000);
    one.show('hidden');
    one.at(20_000, 'ready');
    one.settle();
    const hidden = one.handedIn()[0]?.stages.map((stage) => stage.hidden);
    expect(hidden).toEqual([0, 4, 8]);
  });

  it("counts the browser's busy stretches, and stops listening once the load is over", () => {
    let seen: ((list: { getEntries(): PageEntry[] }) => void) | undefined;
    const disconnect = vi.fn();
    const observe = vi.fn();
    class Observer {
      public static readonly supportedEntryTypes = ['longtask'];
      public observe = observe;
      public disconnect = disconnect;
      public constructor(run: typeof seen) {
        seen = run;
      }
    }
    const gl = { getExtension: () => null, getParameter: () => 'llvmpipe' };
    const one = loadingPage({
      PerformanceObserver: Observer,
      canvas: { app: { renderer: { gl } } },
    });
    expect(observe).toHaveBeenCalledWith({ type: 'longtask', buffered: true });
    one.at(10_000, 'init');
    seen?.({ getEntries: () => [{ startTime: 11_000, duration: 6000 }] });
    one.at(20_000, 'ready');
    expect(disconnect).not.toHaveBeenCalled();
    one.settle();
    expect(disconnect).toHaveBeenCalledOnce();
    const [load] = one.handedIn();
    expect(load?.stages.map((stage) => stage.busy)).toEqual([0, 0, 6]);
    expect(load).toMatchObject({ graphics: 'llvmpipe', software: true });
  });

  it('keeps the newest few loads', () => {
    const past = [1, 2, 3, 4, 5].map((day) => ({
      at: `2026-12-0${String(day)}T10:00:00.000Z`,
      seconds: day,
      stages: [],
    }));
    const one = loadingPage({}, past);
    one.wholeLoad();
    expect(one.handedIn()).toHaveLength(KEEP_LOADS);
    expect(one.handedIn()[0]?.seconds).toBe(2);
    expect(one.handedIn().at(-1)?.seconds).toBe(62);
  });
});
