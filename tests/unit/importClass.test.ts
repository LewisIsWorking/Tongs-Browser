import { describe, expect, it } from 'vitest';

import { importClass } from '../../src/welcome/importClass.js';
import { isDualClass } from '../../src/dualclass/landDualClass.js';
import { fighter, wizard } from './support/dualClasses.js';

/** The class of an imported character: one, or the two ComeOnOverUno writes as "Fighter - Wizard". 2026-12-30. */
const CLASSES: Record<string, Record<string, unknown>> = {
  Fighter: { ...fighter(), type: 'class' },
  Wizard: { ...wizard(), type: 'class' },
  Broken: { name: 'Broken', type: 'class' },
};
const find = async (name: string) => Promise.resolve(CLASSES[name] ?? null);

describe('importClass', () => {
  it('is the compendium’s own item for one class', async () => {
    expect(await importClass('Fighter', find)).toBe(CLASSES['Fighter']);
    expect(await importClass('Nobody', find)).toBeNull();
  });

  it('builds both classes of a dual class character into one', async () => {
    const item = await importClass('Fighter - Wizard', find);
    expect(item).toMatchObject({ name: 'Fighter - Wizard', type: 'class', system: { hp: 10 } });
    expect(isDualClass({ id: 'C', type: 'class', name: 'Fighter - Wizard' })).toBe(true);
  });

  it('is no class when either half cannot be found or read, or the name has three', async () => {
    for (const name of [
      'Fighter - Nobody',
      'Nobody - Wizard',
      'Fighter - Broken',
      'Fighter - Wizard - Fighter',
    ]) {
      expect(await importClass(name, find)).toBeNull();
    }
  });
});
