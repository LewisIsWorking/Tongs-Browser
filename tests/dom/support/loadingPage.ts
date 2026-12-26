import { vi } from 'vitest';
import { readRecords, type LoadRecord } from '../../../src/loadtimes/loadRecord.js';
import {
  startLoadRecorder,
  type RecorderGlobals,
} from '../../../src/loadtimes/startLoadRecorder.js';

export interface PageEntry {
  readonly startTime: number;
  readonly duration: number;
}

/**
 * A page being loaded, with its clock, its listeners and Foundry's hooks driven by hand. Each has its own window,
 * so one load's listeners never answer for the next; storage is shared, as it is between refreshes.
 */
export function loadingPage(over: Partial<RecorderGlobals> = {}, stored?: unknown) {
  const hooks = new Map<string, () => void>();
  const clock = { now: 3000 };
  const files: PageEntry[] = [{ startTime: 500, duration: 2000 }];
  const setFlag = vi.fn<(scope: string, key: string, value: unknown) => Promise<void>>(() =>
    Promise.resolve()
  );
  const view = Object.defineProperty(new EventTarget(), 'localStorage', {
    get: () => window.localStorage,
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible', defaultView: view });
  const settled: { run?: () => void; ms?: number } = {};
  const recorder = startLoadRecorder(
    {
      Hooks: { once: (hook, run) => hooks.set(hook, run) },
      document: doc as unknown as Document,
      performance: {
        now: () => clock.now,
        getEntriesByType: () => files,
        setResourceTimingBufferSize: vi.fn(),
      },
      navigator: { userAgent: 'Firefox/146.0' },
      game: {
        world: { id: 'c01' },
        user: { flags: { 'tongs-browser': { loadTimes: stored } }, setFlag },
      },
      ...over,
    },
    (run, ms) => Object.assign(settled, { run, ms })
  );
  const page = {
    recorder,
    setFlag,
    settled,
    at: (now: number, hook?: string): void => {
      clock.now = now;
      if (hook !== undefined) hooks.get(hook)?.();
    },
    show: (visibilityState: 'visible' | 'hidden'): void => {
      doc.visibilityState = visibilityState;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    leave: (): boolean => view.dispatchEvent(new Event('pagehide')),
    settle: (): void => settled.run?.(),
    handedIn: (): LoadRecord[] => readRecords(setFlag.mock.calls[0]?.[2]),
    /** Every stage, in Foundry's order, ready after 62 seconds. */
    wholeLoad: (): void => {
      page.at(10_000, 'init');
      page.at(40_000, 'setup');
      page.at(45_000, 'canvasInit');
      page.at(60_000, 'canvasDraw');
      page.at(62_000, 'ready');
      page.at(64_000);
      page.settle();
    },
  };
  return page;
}
