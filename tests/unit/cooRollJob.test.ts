import { describe, expect, it } from 'vitest';

import { readRollJob } from '../../src/coorolls/rollJob.js';

/** What ComeOnOver may ask for, and nothing else. Lewis, 2026-12-28: "secure, not just a backdoor". */
const check = {
  requestId: 'request-0000000001',
  campaign: 'C01',
  kind: 'check',
  character: 'Selenor',
  skill: 'necromancy-lore',
};
const treat = {
  requestId: 'request-0000000002',
  campaign: 'C01',
  kind: 'treat-wounds',
  character: 'Cardigan',
  patient: 'Vladimir',
  dc: 30,
  magicHands: false,
};
const saves = {
  requestId: 'request-0000000003',
  campaign: 'C01',
  kind: 'saves',
  characters: ['Selenor', 'Vladimir'],
  save: 'will',
  dc: 30,
  damage: { dice: 4, die: 6, type: 'mental' },
  frightened: 1,
};

describe('reading a roll request', () => {
  it('takes each kind as it is', () => {
    expect(readRollJob(saves)).toBe(saves);
    const harmless = { ...saves, damage: null, frightened: 0 };
    expect(readRollJob(harmless)).toBe(harmless);
    expect(readRollJob(check)).toBe(check);
    expect(readRollJob(treat)).toBe(treat);
  });

  it.each([null, undefined, 'game.actors', 7])('refuses %s, which is no request', (value) => {
    expect(readRollJob(value)).toBe('That is not a roll request.');
  });

  it.each(['strike', 'macro', undefined, 'constructor'])('refuses the kind %s', (kind) => {
    expect(readRollJob({ ...check, kind })).toBe(
      'Tongs only rolls a check, Treat Wounds or saves.'
    );
  });

  it('refuses a field it does not know', () => {
    expect(readRollJob({ ...check, formula: '100d20' })).toBe(
      'Tongs does not know the field "formula".'
    );
    expect(readRollJob({ ...check, dc: 30 })).toBe('Tongs does not know the field "dc".');
  });

  it.each([
    [{ ...check, requestId: 'short' }, 'requestId'],
    [{ ...check, campaign: 'C01; C00' }, 'campaign'],
    [{ ...check, character: ' ' }, 'character'],
    [{ ...check, character: 'a'.repeat(81) }, 'character'],
    [{ ...check, skill: '__proto__' }, 'skill'],
    [{ ...treat, patient: undefined }, 'patient'],
    [{ ...treat, dc: 5 }, 'dc'],
    [{ ...treat, dc: '30' }, 'dc'],
    [{ ...treat, magicHands: 'no' }, 'magicHands'],
    [{ ...saves, characters: [] }, 'characters'],
    [{ ...saves, characters: 'Selenor' }, 'characters'],
    [{ ...saves, characters: ['Selenor', 7] }, 'characters'],
    [{ ...saves, characters: Array(11).fill('Selenor') }, 'characters'],
    [{ ...saves, save: 'perception' }, 'save'],
    [{ ...saves, dc: 61 }, 'dc'],
    [{ ...saves, dc: 0 }, 'dc'],
    [{ ...saves, dc: 30.5 }, 'dc'],
    [{ ...saves, damage: '4d6' }, 'damage'],
    [{ ...saves, damage: { dice: 21, die: 6, type: 'mental' } }, 'damage'],
    [{ ...saves, damage: { dice: 4, die: 100, type: 'mental' } }, 'damage'],
    [{ ...saves, damage: { dice: 4, die: 6, type: 'healing' } }, 'damage'],
    [{ ...saves, damage: { dice: 4, die: 6, type: 'mental', bonus: 99 } }, 'damage'],
    [{ ...saves, frightened: 5 }, 'frightened'],
  ])('refuses %o', (job, field) => {
    expect(readRollJob(job)).toBe(`The field "${field}" is missing or wrong.`);
  });
});
