/**
 * ⏱️ One load of a world, as this browser lived it: how long each stage took and what the browser was doing.
 * Added 2026-12-26 (Lewis: "Yes record loading times"), after a player on a fast computer needed nine minutes and
 * nobody could tell where they went. Pure: the readings are handed in, so what a load says is tested without one.
 *
 * ⭐ FACTS, NOT A VERDICT. A stage can be long because the page was busy, because files were still arriving, because
 *    the tab was in the background, or because the server had not answered. The first three are measured. What is
 *    left over is the waiting, and the words never claim more than that.
 */

/** The stages in order. `download` ends when Tongs first runs; the others end at Foundry's own start-up hooks. */
const LOAD_STAGES = ['download', 'world', 'prepare', 'interface', 'pictures', 'drawing'] as const;

export type LoadStageName = (typeof LOAD_STAGES)[number];

export const STAGE_WORDS: Readonly<Record<LoadStageName, string>> = {
  download: 'Opening Foundry and its modules',
  world: 'Fetching the world',
  prepare: 'Preparing characters and items',
  interface: 'Building the interface',
  pictures: "Loading the map's pictures",
  drawing: 'Drawing the map and finishing',
};

/** All in seconds. `busy` is null in a browser that does not report it (Firefox, Safari). */
export interface StageTime {
  readonly stage: LoadStageName;
  readonly seconds: number;
  readonly busy: number | null;
  readonly files: number;
  readonly hidden: number;
}

export interface LoadRecord {
  /** When it ended, or was given up, as an ISO time. */
  readonly at: string;
  readonly world: string;
  readonly seconds: number;
  /** False for a page closed or refreshed before the world was ready. */
  readonly finished: boolean;
  readonly stages: readonly StageTime[];
  readonly browser: string;
  readonly graphics: string;
  /** True when the browser draws without the graphics card. */
  readonly software: boolean;
}

/** A stretch of time, in milliseconds since the page was opened. */
export interface Span {
  readonly from: number;
  readonly to: number;
}

/** How many seconds between `from` and `to` were covered by any of the spans, counting an overlap once. */
export function coveredSeconds(spans: readonly Span[], from: number, to: number): number {
  let covered = 0;
  let reached = from;
  for (const span of [...spans].sort((a, b) => a.from - b.from)) {
    const start = Math.max(span.from, reached);
    const end = Math.min(span.to, to);
    if (end > start) {
      covered += end - start;
      reached = end;
    }
  }
  return tenths(covered / 1000);
}

/** What was seen during a load: when each stage began, and the stretches of each kind. */
export interface LoadReadings {
  readonly began: readonly { readonly stage: LoadStageName; readonly at: number }[];
  readonly endedAt: number;
  readonly busy: readonly Span[] | null;
  readonly files: readonly Span[];
  readonly hidden: readonly Span[];
}

/** Each stage that began, from its own start to the next one's. A stage Foundry skipped is simply not there. */
export function stageTimes(readings: LoadReadings): StageTime[] {
  return readings.began.map(({ stage, at }, index) => {
    const to = readings.began[index + 1]?.at ?? readings.endedAt;
    return {
      stage,
      seconds: tenths((to - at) / 1000),
      busy: readings.busy === null ? null : coveredSeconds(readings.busy, at, to),
      files: coveredSeconds(readings.files, at, to),
      hidden: coveredSeconds(readings.hidden, at, to),
    };
  });
}

function tenths(seconds: number): number {
  return Math.max(0, Math.round(seconds * 10) / 10);
}

const isSeconds = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** The records in a stored value, dropping anything of another shape: any player can write their own. */
export function readRecords(value: unknown): LoadRecord[] {
  return Array.isArray(value) ? value.map(readRecord).filter((record) => record !== null) : [];
}

export function readRecord(value: unknown): LoadRecord | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  const text = (key: string): string => {
    const found = raw[key];
    return typeof found === 'string' ? found.slice(0, 80) : '';
  };
  if (!isSeconds(raw['seconds']) || Number.isNaN(Date.parse(text('at')))) return null;
  const stages = Array.isArray(raw['stages']) ? raw['stages'] : [];
  return {
    at: text('at'),
    world: text('world'),
    seconds: raw['seconds'],
    finished: raw['finished'] === true,
    stages: stages.map(readStage).filter((stage) => stage !== null),
    browser: text('browser'),
    graphics: text('graphics'),
    software: raw['software'] === true,
  };
}

function readStage(value: unknown): StageTime | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  const stage = LOAD_STAGES.find((name) => name === raw['stage']);
  if (stage === undefined || !isSeconds(raw['seconds'])) return null;
  const seconds = (key: string): number => (isSeconds(raw[key]) ? raw[key] : 0);
  return {
    stage,
    seconds: raw['seconds'],
    busy: isSeconds(raw['busy']) ? raw['busy'] : null,
    files: seconds('files'),
    hidden: seconds('hidden'),
  };
}
