import type { HpChangePost } from './hpChange.js';

/**
 * HP changes waiting for ComeOnOverUno to accept them, oldest first. Added 2026-12-26.
 *
 * ⚠️ Only the acting GM's browser posts, so only that browser's storage holds the queue: a reload of that
 * browser is the case this survives, not a GM handover. A 500 entry cap keeps a long outage from filling
 * storage; past it the oldest change is dropped and the GM is told once per page load.
 */
export interface PendingHpChange {
  readonly campaign: string;
  readonly change: HpChangePost;
}

export interface HpLogQueuePorts {
  readonly load: () => string | null;
  readonly save: (text: string) => void;
  readonly warn: (message: string) => void;
}

export const MAX_PENDING = 500;
export const DROPPED_OLDEST =
  'Tongs Browser dropped the oldest unsent HP change because 500 were waiting.';

interface StoredChange {
  readonly changeId?: unknown;
  readonly name?: unknown;
  readonly hpAfter?: unknown;
  readonly at?: unknown;
  readonly reason?: unknown;
}

/** A stored entry is only usable if its identity and the fields a warning names are intact. */
function isPending(value: unknown): value is PendingHpChange {
  const entry = value as { campaign?: unknown; change?: unknown } | null;
  const change = entry?.change as StoredChange | null | undefined;
  return (
    typeof entry?.campaign === 'string' &&
    typeof change?.changeId === 'string' &&
    typeof change.name === 'string' &&
    typeof change.hpAfter === 'number' &&
    typeof change.at === 'string' &&
    typeof change.reason === 'string'
  );
}

export class HpLogQueue {
  private readonly ports: HpLogQueuePorts;
  private entries: PendingHpChange[];
  private readonly listeners = new Set<() => void>();
  private droppedWarned = false;

  public constructor(ports: HpLogQueuePorts) {
    this.ports = ports;
    this.entries = this.read();
  }

  private read(): PendingHpChange[] {
    let text: string | null;
    try {
      text = this.ports.load();
    } catch {
      return [];
    }
    if (text === null) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      return [];
    }
    return Array.isArray(parsed) ? (parsed as unknown[]).filter(isPending) : [];
  }

  public size(): number {
    return this.entries.length;
  }

  public first(): PendingHpChange | undefined {
    return this.entries[0];
  }

  /** The `at` of the oldest waiting change, in UTC ISO 8601; null when none waits. */
  public oldestAt(): string | null {
    return this.entries[0]?.change.at ?? null;
  }

  /** Called after each add or remove, so the open Coo tab can refresh without polling. */
  public onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  public add(entry: PendingHpChange): void {
    this.entries.push(entry);
    if (this.entries.length > MAX_PENDING) {
      this.entries.shift();
      if (!this.droppedWarned) {
        this.droppedWarned = true;
        this.ports.warn(DROPPED_OLDEST);
      }
    }
    this.persist();
    this.notify();
  }

  /** Removes only the entry with this id, if it is still waiting: a cap drop can remove it first. */
  public remove(changeId: string): void {
    const index = this.entries.findIndex((entry) => entry.change.changeId === changeId);
    if (index !== -1) {
      this.entries.splice(index, 1);
      this.persist();
      this.notify();
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private persist(): void {
    try {
      this.ports.save(JSON.stringify(this.entries));
    } catch {
      /* A browser that throws on storage, or has none, still gets an in-memory queue. */
    }
  }
}
