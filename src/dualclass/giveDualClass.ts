import type { DualClassPorts } from './dualClassResult.js';
import { dualClassResult } from './dualClassResult.js';
import type { DualClassRequest, DualClassResult } from './dualClassRequest.js';
import { landDualClass } from './landDualClass.js';
import type { LandingActor } from './landDualClass.js';

/**
 * A dual class given at once, in the browser of whoever asked. Added 2026-12-30.
 *
 * Lewis, 2026-12-30: "We should have a better way to do dual class". A player in C09 picked two classes on a
 * blank sheet and was told a GM would build it "the next time one is online". Until then the request waited
 * for a GM's browser, though the item always landed from the player's own: the GM's only checked and built it.
 */
export interface DualClassOutcome {
  readonly title: string;
  readonly text: string;
  /** False when it was refused or PF2e would not add it. */
  readonly given: boolean;
}

export type ActorOf = (actorId: string) => LandingActor | undefined;

export async function giveDualClass(
  request: DualClassRequest,
  ports: DualClassPorts,
  actorOf: ActorOf
): Promise<DualClassOutcome> {
  return settleDualClass(await dualClassResult(request, ports), actorOf);
}

/** A built dual class put on its sheet, or a refusal, in the words the asker is shown. */
export async function settleDualClass(
  result: DualClassResult,
  actorOf: ActorOf
): Promise<DualClassOutcome> {
  if (result.kind === 'refused') {
    return { title: 'No dual class this time', text: result.reason, given: false };
  }
  const landing = await landDualClass(actorOf(result.actorId), result);
  return landing.kind === 'failed'
    ? { title: 'That did not work', text: landing.reason, given: false }
    : {
        title: 'Dual class done',
        text: `${landing.actorName} is now a ${result.item.name}.`,
        given: true,
      };
}
