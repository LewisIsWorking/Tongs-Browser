import { buildDualClass, dualClassImage } from '../dualclass/buildDualClass.js';
import type { ClassSource } from '../dualclass/buildDualClass.js';
import { isBag } from '../dualclass/classFields.js';

/**
 * The class item an import asks for, one class or two. Added 2026-12-30.
 *
 * ⛔ ComeOnOverUno writes a dual class character's class as ONE item named "Oracle - Magus" (since 29 Dec
 *    2026). No compendium holds that name, so the whole class was "Not found, add by hand". Each half is
 *    PF2e's own class, found by name, and the two are built together as the Dual class window builds them.
 * ⚠️ No PF2e class has " - " in its name (`isDualClass` relies on the same). Either half missing is no class
 *    at all: half a dual class would look finished when it is not.
 */
type FindClass = (name: string) => Promise<Record<string, unknown> | null>;

export async function importClass(
  name: string,
  find: FindClass
): Promise<Record<string, unknown> | null> {
  const [first, second, ...more] = name.split(' - ');
  if (first === undefined || second === undefined || more.length > 0) {
    return find(name);
  }
  const one = classSource(await find(first));
  const two = classSource(await find(second));
  return one === null || two === null
    ? null
    : { ...buildDualClass(one, two, dualClassImage('pf2e')) };
}

function classSource(data: Record<string, unknown> | null): ClassSource | null {
  const name = data?.['name'];
  const system = data?.['system'];
  return typeof name === 'string' && isBag(system) ? { name, system } : null;
}
