import {
  readRecord,
  stageTimes,
  type LoadRecord,
  type LoadStageName,
  type Span,
} from './loadRecord.js';

/**
 * ⏱️ Times one load from the moment the page was opened, and keeps what it has so far in this browser, so a load
 * that never finishes still tells the next one how far it got. Added 2026-12-26.
 *
 * ⭐ A LOAD THAT NEVER ENDS IS THE ONE THAT MATTERS MOST. A player who gives up and refreshes would otherwise leave
 *    no trace, because a record can only be given to Foundry once the world is ready. So each stage saves a draft,
 *    and so does leaving the page; the next finished load hands the draft in with its own record.
 * ⚠️ Separate from LoadingProgress on purpose: that one feeds the loading screen's guess, gives up after ten minutes
 *    and skips what it could not time cleanly. This one must keep going exactly then.
 */
export const DRAFT_KEY = 'tongs-browser.load-draft';
/** A page left sooner than this was a misclick or a quick refresh, not a slow load. */
const DRAFT_MIN_SECONDS = 30;

export interface DraftStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** What the recorder reads from the browser. Times are milliseconds since the page was opened. */
export interface RecorderPorts {
  readonly now: () => number;
  readonly date: () => Date;
  readonly store: () => DraftStore | null | undefined;
  /** Stretches when the page was too busy to respond, or null where the browser does not say. */
  readonly busy: () => readonly Span[] | null;
  /** Stretches when a file was on its way. */
  readonly files: () => readonly Span[];
  readonly browser: () => string;
  readonly graphics: () => { readonly graphics: string; readonly software: boolean };
}

export class LoadRecorder {
  private readonly began: { stage: LoadStageName; at: number }[];
  private readonly hidden: Span[] = [];
  private hiddenSince: number | null = null;
  private endedAt: number | null = null;
  private world = '';
  private readonly unfinished: LoadRecord | null;

  public constructor(private readonly ports: RecorderPorts) {
    this.unfinished = this.takeDraft();
    this.began = [
      { stage: 'download', at: 0 },
      { stage: 'world', at: ports.now() },
    ];
    this.saveDraft();
  }

  public enter(stage: LoadStageName): void {
    if (this.endedAt !== null) return;
    this.began.push({ stage, at: this.ports.now() });
    this.saveDraft();
  }

  public worldIs(id: string | undefined): void {
    this.world = id ?? this.world;
  }

  /** The tab went to the background, or came back. */
  public visible(isVisible: boolean): void {
    const now = this.ports.now();
    if (!isVisible) {
      this.hiddenSince ??= now;
    } else if (this.hiddenSince !== null) {
      this.hidden.push({ from: this.hiddenSince, to: now });
      this.hiddenSince = null;
    }
  }

  /** The world is ready: the clock stops, and there is nothing unfinished to remember. */
  public end(): void {
    this.endedAt ??= this.ports.now();
    try {
      this.ports.store()?.removeItem(DRAFT_KEY);
    } catch {
      /* A browser that refuses storage kept no draft either. */
    }
  }

  /** The page is going away. Only a load still under way leaves a draft. */
  public leaving(): void {
    if (this.endedAt === null) this.saveDraft();
  }

  /** The records to hand in, oldest first: a load this world never finished, then this one. */
  public records(): LoadRecord[] {
    const left = this.unfinished;
    const kept =
      left !== null &&
      left.seconds >= DRAFT_MIN_SECONDS &&
      (left.world === '' || left.world === this.world);
    return [...(kept ? [left] : []), this.record()];
  }

  private record(): LoadRecord {
    const endedAt = this.endedAt ?? this.ports.now();
    const hidden =
      this.hiddenSince === null
        ? this.hidden
        : [...this.hidden, { from: this.hiddenSince, to: endedAt }];
    return {
      at: this.ports.date().toISOString(),
      world: this.world,
      seconds: Math.round(endedAt / 100) / 10,
      finished: this.endedAt !== null,
      stages: stageTimes({
        began: this.began,
        endedAt,
        busy: this.ports.busy(),
        files: this.ports.files(),
        hidden,
      }),
      browser: this.ports.browser(),
      ...this.ports.graphics(),
    };
  }

  private saveDraft(): void {
    const draft = this.record();
    /* The longest load given up is the one worth keeping: a quick refresh after it must not replace it. */
    if (draft.seconds < (this.unfinished?.seconds ?? 0)) return;
    try {
      this.ports.store()?.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* Full or refused: an unfinished load is not remembered, and nothing else is lost. */
    }
  }

  private takeDraft(): LoadRecord | null {
    try {
      return readRecord(JSON.parse(this.ports.store()?.getItem(DRAFT_KEY) ?? 'null'));
    } catch {
      return null;
    }
  }
}
