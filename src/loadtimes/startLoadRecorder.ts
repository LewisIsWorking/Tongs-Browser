import { MODULE_ID } from '../constants.js';
import { LoadRecorder, type DraftStore } from './LoadRecorder.js';
import { readRecords, type Span } from './loadRecord.js';
import { browserName, readGraphics } from './machine.js';
import type { BrowserFacts, GraphicsContext } from './machine.js';

/**
 * ⏱️ Records this browser's load and puts it on the player's own Foundry user, where a GM's Tongs can read it.
 * Added 2026-12-26.
 *
 * ⭐ ON THE USER, NOT SENT ANYWHERE. Players are not signed in to ComeOnOverUno, and Foundry lets everybody write
 *    their own user. It needs no server change and works with no GM online.
 * ⚠️ Every client in the world receives every user, so a record holds nothing private: times, the browser's name
 *    and the graphics card's. ⛔ Never add an address, a location or the full user agent.
 */
export const LOAD_TIMES_FLAG = 'loadTimes';
/** Loads kept per player and world. */
export const KEEP_LOADS = 5;
/** The browser reports a busy stretch just after it ends, so the record is read a moment after `ready`. */
export const SETTLE_MS = 2000;
/** Foundry asks for thousands of files, and a browser lists only the first 250 unless told otherwise. */
const FILES_LISTED = 5000;

interface Entry {
  readonly startTime: number;
  readonly duration: number;
}

export interface RecorderGlobals {
  readonly Hooks: { once(hook: string, run: () => void): unknown };
  readonly document?: Document | undefined;
  readonly performance: {
    now(): number;
    getEntriesByType?(type: string): readonly Entry[];
    setResourceTimingBufferSize?(size: number): void;
  };
  readonly navigator?: (BrowserFacts & { readonly webdriver?: boolean }) | undefined;
  readonly PerformanceObserver?:
    | {
        new (seen: (list: { getEntries(): readonly Entry[] }) => void): {
          observe(options: object): void;
          disconnect(): void;
        };
        readonly supportedEntryTypes?: readonly string[];
      }
    | undefined;
  /** Read when used, never captured: Foundry replaces both while it starts. */
  readonly game?:
    | {
        readonly world?: { readonly id?: string };
        readonly user?: {
          readonly flags?: Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;
          setFlag?(scope: string, key: string, value: unknown): Promise<unknown>;
        } | null;
      }
    | undefined;
  readonly canvas?:
    { readonly app?: { readonly renderer?: { readonly gl?: GraphicsContext } } | null } | undefined;
}

const spanOf = ({ startTime, duration }: Entry): Span => ({
  from: startTime,
  to: startTime + duration,
});

interface BusyWatch {
  /** Filled in as the browser reports them; null where it never does. */
  readonly spans: readonly Span[] | null;
  /** Stops listening. ⛔ Without it the list would grow for as long as the game is open. */
  readonly stop: () => void;
}

function watchBusy(globals: RecorderGlobals): BusyWatch {
  const Observer = globals.PerformanceObserver;
  if (Observer?.supportedEntryTypes?.includes('longtask') !== true) {
    return { spans: null, stop: () => undefined };
  }
  const spans: Span[] = [];
  const observer = new Observer((list) => {
    spans.push(...list.getEntries().map(spanOf));
  });
  observer.observe({ type: 'longtask', buffered: true });
  return {
    spans,
    stop: () => {
      observer.disconnect();
    },
  };
}

function storeOf(doc: Document): DraftStore | null {
  try {
    return doc.defaultView?.localStorage ?? null;
  } catch {
    return null;
  }
}

export function startLoadRecorder(
  globals: RecorderGlobals,
  later: (run: () => void, ms: number) => unknown = (run, ms) => setTimeout(run, ms)
): LoadRecorder | null {
  const doc = globals.document;
  /* No page, or a page driven by a program (COO's helper GM, our own checks): nobody is waiting for it. */
  if (!doc || globals.navigator?.webdriver === true) return null;
  const { performance } = globals;
  performance.setResourceTimingBufferSize?.(FILES_LISTED);
  const busy = watchBusy(globals);
  const recorder = new LoadRecorder({
    now: () => performance.now(),
    date: () => new Date(),
    store: () => storeOf(doc),
    busy: () => busy.spans,
    files: () => (performance.getEntriesByType?.('resource') ?? []).map(spanOf),
    browser: () => browserName(globals.navigator),
    graphics: () => readGraphics(globals.canvas?.app?.renderer?.gl),
  });

  const seen = (): void => {
    recorder.visible(doc.visibilityState !== 'hidden');
  };
  seen();
  doc.addEventListener('visibilitychange', seen);
  doc.defaultView?.addEventListener('pagehide', () => {
    recorder.leaving();
  });

  globals.Hooks.once('init', () => {
    recorder.worldIs(globals.game?.world?.id);
    recorder.enter('prepare');
  });
  globals.Hooks.once('setup', () => {
    recorder.enter('interface');
  });
  globals.Hooks.once('canvasInit', () => {
    recorder.enter('pictures');
  });
  globals.Hooks.once('canvasDraw', () => {
    recorder.enter('drawing');
  });
  globals.Hooks.once('ready', () => {
    recorder.end();
    later(() => {
      busy.stop();
      void handIn(globals, recorder).catch(() => undefined);
    }, SETTLE_MS);
  });
  return recorder;
}

/** Adds this load to the player's own user, keeping the newest few. A refusal costs the record, nothing else. */
async function handIn(globals: RecorderGlobals, recorder: LoadRecorder): Promise<void> {
  const user = globals.game?.user;
  const past = readRecords(user?.flags?.[MODULE_ID]?.[LOAD_TIMES_FLAG]);
  const all = [...past, ...recorder.records()].slice(-KEEP_LOADS);
  await user?.setFlag?.(MODULE_ID, LOAD_TIMES_FLAG, all);
}
