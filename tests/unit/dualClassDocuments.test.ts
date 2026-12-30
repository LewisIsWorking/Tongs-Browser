import { describe, expect, it } from 'vitest';

import { dualClassSheet, gmSheets } from '../../src/dualclass/dualClassDocuments.js';

/** The sheets dual class reads: one for the checks, and the GM's list. 2026-10-12. */
describe('the sheet a request names', () => {
  it('is theirs only when they own it', () => {
    const sheet = { name: 'Kibwe', type: 'character' };
    expect(dualClassSheet({ ...sheet, isOwner: true })).toEqual({ name: 'Kibwe', owned: true });
    expect(dualClassSheet({ ...sheet, isOwner: false })?.owned).toBe(false);
    expect(dualClassSheet(sheet)?.owned).toBe(false);
  });

  it('is no sheet when it is missing or not a character', () => {
    expect(dualClassSheet(undefined)).toBeNull();
    expect(dualClassSheet({ name: 'Goblin', type: 'npc', isOwner: true })).toBeNull();
  });

  it('names an unnamed sheet', () => {
    expect(dualClassSheet({ name: null, type: 'character' })?.name).toBe('That character');
  });

  it('says which request a dual class on it came from', () => {
    const dual = { id: 'C', type: 'class', name: 'Fighter - Wizard', getFlag: () => 'r1' };
    const sheet = { name: 'Kibwe', type: 'character', isOwner: true, items: { contents: [dual] } };
    expect(dualClassSheet(sheet)).toEqual({
      name: 'Kibwe',
      owned: true,
      dualClass: 'Fighter - Wizard',
      dualFor: 'r1',
    });
  });
});

describe('gmSheets', () => {
  it('offers the GM every character sheet, and a player nothing', () => {
    const actor = (id: string, name: string | null, type: string) => ({
      id,
      uuid: `Actor.${id}`,
      name,
      type,
    });
    const actors = {
      contents: [
        actor('A1', 'Cyrus', 'character'),
        actor('N1', 'Bird', 'npc'),
        actor('A2', null, 'character'),
      ],
    };
    expect(gmSheets({ user: { isGM: true }, actors })).toEqual([
      { id: 'A1', name: 'Cyrus' },
      { id: 'A2', name: 'A character' },
    ]);
    expect(gmSheets({ user: { isGM: false }, actors })).toEqual([]);
  });
});
