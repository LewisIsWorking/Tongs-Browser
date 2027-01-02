import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import type { DualClassPorts } from './dualClassResult.js';
import {
  DUAL_REQUEST_FLAG,
  DUAL_RESULT_FLAG,
  readDualClassRequest,
  readDualClassResult,
} from './dualClassRequest.js';
import { giveDualClass, settleDualClass } from './giveDualClass.js';
import type { ActorOf } from './giveDualClass.js';
import type { ShowOutcome } from './startDualClassWindow.js';

/**
 * A dual class waiting on the player's own user, finished in that player's browser. Added 2026-12-30.
 *
 * Two kinds wait there: a request, written by the welcome once a new sheet exists (`startWelcomeDualClass`)
 * or by a Tongs before 2026-12-30 for a GM to build; and an answer such a GM's browser had already built.
 * Both are read at start and on every `updateUser`, given at once, and cleared.
 *
 * ⚠️ Cleared only AFTER it is settled: a class cut short by a closed tab or a lost connection is tried again
 *    at the next change or visit. `landDualClass` adds one request's class once, so a repeat is safe.
 */
export interface WaitingMe {
  readonly isGM?: boolean;
  getFlag?(scope: string, key: string): unknown;
  unsetFlag?(scope: string, key: string): Promise<unknown>;
}

export interface WaitingDualClass {
  readonly me: () => WaitingMe | undefined;
  readonly ports: DualClassPorts;
  readonly actorOf: ActorOf;
  readonly show: ShowOutcome;
}

export function startWaitingDualClass(
  hooks: { on(name: string, fn: () => unknown): unknown },
  { me, ports, actorOf, show }: WaitingDualClass
): void {
  let busy = false;

  async function run(): Promise<void> {
    const result = readDualClassResult(me()?.getFlag?.(MODULE_ID, DUAL_RESULT_FLAG));
    const request = readDualClassRequest(me()?.getFlag?.(MODULE_ID, DUAL_REQUEST_FLAG));
    /* An answer already built comes first; the request it answers was cleared with it. */
    const next =
      result !== null
        ? { flag: DUAL_RESULT_FLAG, give: async () => settleDualClass(result, actorOf) }
        : request !== null
          ? { flag: DUAL_REQUEST_FLAG, give: async () => giveDualClass(request, ports, actorOf) }
          : null;
    if (busy || next === null) {
      return;
    }
    busy = true;
    try {
      show(await next.give());
      await me()?.unsetFlag?.(MODULE_ID, next.flag);
    } catch (error: unknown) {
      logger.warn(
        `Dual class did not land: ${error instanceof Error ? error.message : String(error)}`
      );
    } finally {
      busy = false;
    }
  }

  hooks.on('updateUser', () => void run());
  void run();
}
