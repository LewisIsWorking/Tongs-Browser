import { MODULE_ID } from '../constants.js';
import { buildDualClass } from './buildDualClass.js';
import type { ClassSource } from './buildDualClass.js';
import { CLASS_PACKS, DUAL_FOR_FLAG, packOf } from './dualClassRequest.js';
import type { DualClassRequest, DualClassResult } from './dualClassRequest.js';

/**
 * One dual class checked and built, or refused with the reason. Added 2026-10-12 as the GM's browser's work,
 * run in the browser of whoever asks since 2026-12-30 (`giveDualClass.ts`): it reads only the asker's own
 * sheet and class compendiums a player may read, so no GM was ever needed for it.
 *
 * ⛔ Every check is made HERE, not only in the window, because the welcome's request comes from a flag: the
 *    sheet exists and is theirs to change, both classes come from a class compendium this world has, and they
 *    are two different classes. Since 2026-10-20 the sheet must not have a dual class already, Tongs' or the
 *    community macro's (`isDualClass`). Foundry's server refuses a sheet they do not own whatever this says.
 */

/** A class as this browser loaded it from its compendium. */
export interface LoadedClass extends ClassSource {
  readonly type: string;
}

/** What the checks read off a sheet. */
export interface SheetFacts {
  readonly name: string;
  /** Whether this browser's user owns it. */
  readonly owned: boolean;
  /** The dual class it has already, whoever made it. */
  readonly dualClass?: string;
  /** The request that one came from, when Tongs made it. */
  readonly dualFor?: string;
}

export interface DualClassPorts {
  /** The world's character sheet by id, or null when there is no such sheet. */
  readonly sheet: (actorId: string) => SheetFacts | null;
  readonly packPresent: (key: string) => boolean;
  readonly loadClass: (uuid: string) => Promise<LoadedClass | null>;
  /** The macro's picture, under this world's system. */
  readonly img: () => string;
}

const SAME = 'Pick two different classes: the same class twice is not a dual class.';

export async function dualClassResult(
  request: DualClassRequest,
  ports: DualClassPorts
): Promise<DualClassResult> {
  const outcome = await bothClasses(request, ports);
  if (typeof outcome === 'string') {
    return { kind: 'refused', requestId: request.id, reason: outcome };
  }
  const item = {
    ...buildDualClass(outcome.first, outcome.second, ports.img()),
    flags: { [MODULE_ID]: { [DUAL_FOR_FLAG]: request.id } },
  };
  return { kind: 'built', requestId: request.id, actorId: request.actorId, item };
}

/** Both classes, or why not, in words the player is shown. */
async function bothClasses(
  request: DualClassRequest,
  ports: DualClassPorts
): Promise<string | { first: LoadedClass; second: LoadedClass }> {
  const sheet = ports.sheet(request.actorId);
  if (sheet === null) {
    return 'That character sheet is not in this world any more.';
  }
  if (!sheet.owned) {
    return 'You can only give a dual class to a character sheet you own.';
  }
  /* ⚠️ This same request's is no refusal: a tab closed before clearing it asks again, and lands nothing twice. */
  if (sheet.dualClass !== undefined && sheet.dualFor !== request.id) {
    return `${sheet.name} already has a dual class (${sheet.dualClass}), so Tongs did not add another.`;
  }
  if (request.first === request.second) {
    return SAME;
  }
  const first = await load(request.first, ports);
  if (typeof first === 'string') {
    return first;
  }
  const second = await load(request.second, ports);
  if (typeof second === 'string') {
    return second;
  }
  if (first.name.trim().toLowerCase() === second.name.trim().toLowerCase()) {
    return SAME;
  }
  return { first, second };
}

async function load(uuid: string, ports: DualClassPorts): Promise<LoadedClass | string> {
  const pack = packOf(uuid);
  if (pack === null || !CLASS_PACKS.includes(pack)) {
    return 'That class is not from a class compendium Tongs reads.';
  }
  if (!ports.packPresent(pack)) {
    return `This world does not have the ${pack} compendium any more.`;
  }
  const loaded = await ports.loadClass(uuid);
  return loaded?.type === 'class'
    ? loaded
    : "Tongs could not find that class in this world's compendiums.";
}
