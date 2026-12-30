import { describe, expect, it } from 'vitest';

import { dualClassResult } from '../../src/dualclass/dualClassResult.js';
import type { DualClassPorts, LoadedClass } from '../../src/dualclass/dualClassResult.js';
import { fighter, wizard } from './support/dualClasses.js';

/** Every check on a dual class request, and the item built. 2026-10-12; in the asker's browser since 2026-12-30. */
const FIGHTER = 'Compendium.pf2e.classes.Item.F';
const WIZARD = 'Compendium.pf2e.classes.Item.W';
const CLASSES: Record<string, LoadedClass> = {
  [FIGHTER]: { ...fighter(), type: 'class' },
  [WIZARD]: { ...wizard(), type: 'class' },
};

const resultFor = async (overrides: Partial<DualClassPorts> = {}, request = {}) =>
  dualClassResult(
    { id: 'r1', actorId: 'A1', first: FIGHTER, second: WIZARD, at: 1, ...request },
    {
      sheet: (actorId) => (actorId === 'A1' ? { name: 'Kibwe', owned: true } : null),
      packPresent: (key) => key === 'pf2e.classes',
      loadClass: async (uuid) => Promise.resolve(CLASSES[uuid] ?? null),
      img: () => 'systems/pf2e/icons/spells/guidance.webp',
      ...overrides,
    }
  );

const refusal = async (overrides: Partial<DualClassPorts> = {}, request = {}) => {
  const result = await resultFor(overrides, request);
  return result.kind === 'refused' ? result.reason : `not refused: ${JSON.stringify(result)}`;
};

describe('building a request', () => {
  it('builds both classes into one item, marked with the request', async () => {
    const result = await resultFor();
    expect(result).toMatchObject({ kind: 'built', requestId: 'r1', actorId: 'A1' });
    if (result.kind !== 'built') throw new Error('not built');
    expect(result.item).toMatchObject({
      name: 'Fighter - Wizard',
      type: 'class',
      img: 'systems/pf2e/icons/spells/guidance.webp',
      flags: { 'tongs-browser': { dualClassFor: 'r1' } },
    });
    expect(result.item.system['hp']).toBe(10);
  });

  it('is no refusal when the dual class there already is this request’s own', async () => {
    const sheet = (dualFor: string) => () => ({
      name: 'Kibwe',
      owned: true,
      dualClass: 'Fighter - Wizard',
      dualFor,
    });
    expect((await resultFor({ sheet: sheet('r1') })).kind).toBe('built');
    expect((await resultFor({ sheet: sheet('r0') })).kind).toBe('refused');
  });
});

describe('refusing a request, with the reason', () => {
  it('refuses a sheet that is not in the world', async () => {
    expect(await refusal({}, { actorId: 'GONE' })).toBe(
      'That character sheet is not in this world any more.'
    );
  });

  it('refuses a sheet the asker does not own', async () => {
    expect(await refusal({ sheet: () => ({ name: 'Kibwe', owned: false }) })).toBe(
      'You can only give a dual class to a character sheet you own.'
    );
  });

  it('refuses a sheet that already has a dual class, the community macro’s included', async () => {
    const sheet = () => ({ name: 'Kibwe', owned: true, dualClass: 'Rogue - Bard' });
    expect(await refusal({ sheet })).toBe(
      'Kibwe already has a dual class (Rogue - Bard), so Tongs did not add another.'
    );
  });

  it('refuses the same class twice, by UUID', async () => {
    expect(await refusal({}, { second: FIGHTER })).toMatch(/same class twice/);
  });

  it('refuses the same class twice from two packs, by name', async () => {
    const other = 'Compendium.pf2e-playtest-data.battlecry-playtest-classes.Item.F';
    expect(
      await refusal(
        {
          packPresent: () => true,
          loadClass: async () => Promise.resolve({ ...fighter(), type: 'class' }),
        },
        { second: other }
      )
    ).toMatch(/same class twice/);
  });

  it('refuses a class from a compendium that is not a class compendium Tongs reads', async () => {
    expect(await refusal({}, { first: 'Compendium.world.homebrew.Item.X' })).toBe(
      'That class is not from a class compendium Tongs reads.'
    );
    expect(await refusal({}, { second: 'Actor.A1' })).toBe(
      'That class is not from a class compendium Tongs reads.'
    );
  });

  it('refuses a class from a listed compendium this world does not have', async () => {
    expect(await refusal({}, { second: 'Compendium.sf2e.classes.Item.S' })).toBe(
      'This world does not have the sf2e.classes compendium any more.'
    );
  });

  it('refuses a class that cannot be found, or is not a class', async () => {
    const unknown = 'Compendium.pf2e.classes.Item.NOPE';
    const why = "Tongs could not find that class in this world's compendiums.";
    expect(await refusal({}, { first: unknown })).toBe(why);
    expect(
      await refusal({
        loadClass: async (uuid) =>
          Promise.resolve(
            uuid === WIZARD ? { ...wizard(), type: 'feat' } : (CLASSES[uuid] ?? null)
          ),
      })
    ).toBe(why);
  });
});
