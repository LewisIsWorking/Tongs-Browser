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

describe('reading a roll request', () => {
  it('takes a check and Treat Wounds as they are', () => {
    expect(readRollJob(check)).toBe(check);
    expect(readRollJob(treat)).toBe(treat);
  });

  it.each([null, undefined, 'game.actors', 7])('refuses %s, which is no request', (value) => {
    expect(readRollJob(value)).toBe('That is not a roll request.');
  });

  it.each(['strike', 'macro', undefined, 'constructor'])('refuses the kind %s', (kind) => {
    expect(readRollJob({ ...check, kind })).toBe('Tongs only rolls a check or Treat Wounds.');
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
  ])('refuses %o', (job, field) => {
    expect(readRollJob(job)).toBe(`The field "${field}" is missing or wrong.`);
  });
});
