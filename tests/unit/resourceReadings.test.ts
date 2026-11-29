import { describe, expect, it } from 'vitest';

import {
  actorReadings,
  changedReadings,
  itemReadings,
} from '../../src/resources/resourceReadings.js';

/** Shapes as PF2e keeps them on a character and its items. Written 2026-11-29. */
const character = (hero: number, focus: number) => ({
  system: {
    resources: {
      heroPoints: { value: hero, max: 3 },
      focus: { value: focus, max: 2 },
      crafting: { infusedReagents: { value: 4, max: 6 } },
      versatileVials: { value: 1, max: 0 },
      dying: 'not a pool',
    },
  },
});

describe('a character’s pools', () => {
  it('reads every numeric pool under system.resources, one level deep, with names', () => {
    const readings = actorReadings(character(1, 2));
    expect(readings.get('resources.heroPoints')).toEqual({
      label: 'Hero Points',
      value: 1,
      max: 3,
    });
    expect(readings.get('resources.focus')?.label).toBe('Focus Points');
    expect(readings.get('resources.crafting.infusedReagents')).toEqual({
      label: 'Infused Reagents',
      value: 4,
      max: 6,
    });
    /* A pool PF2e adds that this has no name for is spelled out, and a max of 0 is unknown. */
    expect(readings.get('resources.versatileVials')).toEqual({
      label: 'Versatile Vials',
      value: 1,
      max: null,
    });
    expect(readings.has('resources.dying')).toBe(false);
  });

  it('reads nothing from an actor with no resources', () => {
    expect(actorReadings(null).size).toBe(0);
    expect(actorReadings({ system: {} }).size).toBe(0);
  });

  it('names the pools that moved, with before and after, and only those', () => {
    const deltas = changedReadings(actorReadings(character(1, 2)), actorReadings(character(0, 2)));
    expect(deltas).toEqual([
      { key: 'resources.heroPoints', label: 'Hero Points', value: 0, max: 3, before: 1 },
    ]);
  });

  it('calls a pool that appeared no change, since there is no before', () => {
    expect(changedReadings(new Map(), actorReadings(character(1, 2)))).toEqual([]);
  });
});

describe('an item’s pools', () => {
  it('reads a spontaneous entry’s slots by rank, skipping cantrips and empty ranks', () => {
    const readings = itemReadings({
      id: 'E',
      name: 'Divine Spells',
      type: 'spellcastingEntry',
      system: {
        prepared: { value: 'spontaneous' },
        slots: {
          slot0: { value: 5, max: 5 },
          slot1: { value: 2, max: 3 },
          slot2: { value: 0, max: 0 },
        },
      },
    });
    expect([...readings.keys()]).toEqual(['item.E.slot1']);
    expect(readings.get('item.E.slot1')).toEqual({
      label: 'Divine Spells: rank 1 slots',
      value: 2,
      max: 3,
    });
  });

  it('counts a prepared entry’s unexpended spells at each rank', () => {
    const readings = itemReadings({
      id: 'P',
      name: 'Arcane Spells',
      type: 'spellcastingEntry',
      system: {
        prepared: { value: 'prepared' },
        slots: {
          slot3: {
            prepared: [{ id: 'a', expended: true }, { id: 'b' }, { id: null }],
          },
          slot4: { prepared: [] },
        },
      },
    });
    expect([...readings.entries()]).toEqual([
      [
        'item.P.slot3.prepared',
        { label: 'Arcane Spells: rank 3 prepared spells', value: 1, max: 2 },
      ],
    ]);
  });

  it('reads innate uses, a frequency and charges, but only with a maximum', () => {
    expect(
      itemReadings({
        id: 'S',
        name: 'Faerie Fire',
        type: 'spell',
        system: { location: { uses: { value: 1, max: 1 } } },
      }).get('item.S.uses')
    ).toEqual({ label: 'Faerie Fire uses', value: 1, max: 1 });
    expect(
      itemReadings({ id: 'F', name: 'Bon Mot', system: { frequency: { value: 0, max: 1 } } }).get(
        'item.F.frequency'
      )?.label
    ).toBe('Bon Mot uses');
    expect(
      itemReadings({ id: 'W', name: 'Wand', system: { uses: { value: 3, max: 3 } } }).get(
        'item.W.charges'
      )?.label
    ).toBe('Wand charges');
    expect(itemReadings({ id: 'X', name: 'Rope', system: { uses: { value: 2 } } }).size).toBe(0);
  });

  it('reads nothing from an item with no id', () => {
    expect(itemReadings({ system: { uses: { value: 1, max: 1 } } }).size).toBe(0);
  });
});
