import type { AutomationRole } from '../automation/automationRole.js';
import type { HpLogQueue } from '../bands/hpLogQueue.js';
import type { CooTabContent } from './cooTab.js';

/** The one Coo tab line about HP changes waiting for ComeOnOverUno. Added 2026-12-27. */
export function hpWaitingNote(count: number, oldestAt: string): string {
  const at = new Date(oldestAt);
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return `Tongs Browser is waiting to record ${String(count)} HP ${count === 1 ? 'change' : 'changes'} (the oldest from ${hhmm}). They go to ComeOnOverUno as soon as it answers.`;
}

/** Only the acting GM sees the line, and only while changes wait. */
export function hpWaitingOf(
  queue: HpLogQueue | undefined,
  role: () => AutomationRole
): CooTabContent['hpWaiting'] {
  if (role() !== 'act' || queue === undefined) return undefined;
  const count = queue.size();
  const oldestAt = queue.oldestAt();
  return count > 0 && oldestAt !== null ? { count, oldestAt } : undefined;
}
