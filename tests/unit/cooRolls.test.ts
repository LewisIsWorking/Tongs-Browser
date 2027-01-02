import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import {
  registerCooRollSettings,
  rollForCoo,
  startCooRolls,
} from '../../src/coorolls/rollForCoo.js';
import type { CooRollAnswer } from '../../src/coorolls/rollForCoo.js';
import { cooRollWorld } from './support/cooRollWorld.js';

/** A roll ComeOnOver asks the helper GM to make: who may ask, for whom, and only once. 2026-12-28. */
const check = (over: object = {}) => ({
  requestId: 'request-0000000001',
  campaign: 'C01',
  kind: 'check',
  character: 'Selenor',
  skill: 'necromancy-lore',
  ...over,
});
const reason = (answer: CooRollAnswer) => (answer.ok ? 'rolled' : answer.reason);

describe('a requested check', () => {
  it("rolls the sheet's own skill with no window and says so in chat", async () => {
    const w = cooRollWorld();
    expect(await rollForCoo(check(), w.globals, w.settings)).toEqual({
      ok: true,
      requestId: 'request-0000000001',
      summary: 'Selenor rolled Necromancy Lore: 31.',
      messageIds: ['check1', 'note1'],
    });
    const options = w.beings['selenor']?.roll.mock.calls[0]?.[0];
    expect(options).toMatchObject({ skipDialog: true, messageMode: 'public' });
    expect(options).not.toHaveProperty('dc');
    expect(w.cards[0]?.['content']).toContain('Rolled by ComeOnOver, asked for by the GM.');
  });

  it('finds a character by the start of the name', async () => {
    const w = cooRollWorld();
    const answer = await rollForCoo(
      check({ character: ' cardigan ', skill: 'medicine' }),
      w.globals,
      w.settings
    );
    expect(answer).toMatchObject({ summary: 'Cardigan Green (V3) rolled Medicine: 31.' });
  });

  it('answers without a card when PF2e made none', async () => {
    const w = cooRollWorld();
    Object.assign(w.beings['selenor']?.dice ?? {}, { message: undefined, outcome: undefined });
    expect(await rollForCoo(check(), w.globals, w.settings)).toMatchObject({
      messageIds: ['note1'],
    });
  });
});

describe('what is refused', () => {
  it.each([
    ['a player', { role: 1 }, 'Only a Gamemaster can make a requested roll.'],
    ['an Assistant GM', { role: 3 }, 'Only a Gamemaster can make a requested roll.'],
    [
      'a world not switched on',
      { on: false },
      'Rolls through ComeOnOver are switched off in this world.',
    ],
  ])('%s', async (_who, world, why) => {
    const w = cooRollWorld(world);
    expect(reason(await rollForCoo(check(), w.globals, w.settings))).toBe(why);
    expect(w.beings['selenor']?.roll).not.toHaveBeenCalled();
  });

  it('a job that is not on the list, without claiming its id', async () => {
    const w = cooRollWorld();
    const answer = await rollForCoo(check({ kind: 'macro' }), w.globals, w.settings);
    expect(answer).toEqual({
      ok: false,
      requestId: 'request-0000000001',
      reason: 'Tongs only rolls a check, Treat Wounds or saves.',
    });
    expect(w.settings.set).not.toHaveBeenCalled();
  });

  it.each(['The Cleaver', 'Jorrik', 'Bones', 'Sel'])(
    "%s, who is no character of C01's party",
    async (character) => {
      const w = cooRollWorld();
      expect(reason(await rollForCoo(check({ character }), w.globals, w.settings))).toBe(
        `C01's party has no character called "${character}".`
      );
    }
  );

  it('a name that fits two', async () => {
    const w = cooRollWorld();
    Object.assign(w.beings['vladimir'] ?? {}, { name: 'Cardigan Blue' });
    expect(reason(await rollForCoo(check({ character: 'Cardigan' }), w.globals, w.settings))).toBe(
      'More than one character in C01 fits "Cardigan".'
    );
  });

  it('a skill the character does not have', async () => {
    const w = cooRollWorld();
    expect(reason(await rollForCoo(check({ skill: 'constructor' }), w.globals, w.settings))).toBe(
      'Selenor has no skill called "constructor".'
    );
  });
});

describe('the id in a refusal', () => {
  it('is the one asked with, or none when there was none', async () => {
    const w = cooRollWorld({ on: false });
    expect((await rollForCoo(check(), w.globals, w.settings)).requestId).toBe('request-0000000001');
    expect((await rollForCoo(null, w.globals, w.settings)).requestId).toBeNull();
    expect((await rollForCoo({ requestId: 7 }, w.globals, w.settings)).requestId).toBeNull();
  });
});

describe('one id, one roll', () => {
  it('never rolls the same request twice, even two at once', async () => {
    const w = cooRollWorld();
    const [first, second] = await Promise.all([
      rollForCoo(check(), w.globals, w.settings),
      rollForCoo(check(), w.globals, w.settings),
    ]);
    expect(first.ok).toBe(true);
    expect(reason(second)).toBe('That request has already been rolled.');
    expect(w.beings['selenor']?.roll).toHaveBeenCalledTimes(1);
  });

  it('spends the id before the dice, so a roll that failed cannot be sent again', async () => {
    const w = cooRollWorld();
    w.stored.set('cooRollsDone', 'damaged');
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    w.beings['selenor']?.roll.mockRejectedValueOnce(new Error('gone'));
    w.beings['selenor']?.roll.mockRejectedValueOnce('odd');
    const failed = 'The roll failed partway. Check Foundry before asking again.';
    expect(await rollForCoo(check(), w.globals, w.settings)).toEqual({
      ok: false,
      requestId: null,
      reason: failed,
    });
    expect(reason(await rollForCoo(check(), w.globals, w.settings))).toBe(
      'That request has already been rolled.'
    );
    const other = check({ requestId: 'request-0000000009' });
    expect(reason(await rollForCoo(other, w.globals, w.settings))).toBe(failed);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('says so when PF2e rolled nothing', async () => {
    const w = cooRollWorld();
    w.beings['selenor']?.roll.mockResolvedValueOnce(null);
    expect(reason(await rollForCoo(check(), w.globals, w.settings))).toBe(
      'PF2e did not roll Necromancy Lore.'
    );
  });
});

describe('starting it', () => {
  it('is off until a GM turns it on', () => {
    const { settings } = cooRollWorld();
    registerCooRollSettings(settings);
    expect(settings.register).toHaveBeenCalledWith(
      'tongs-browser',
      'cooRolls',
      expect.objectContaining({ default: false, scope: 'world', config: true })
    );
  });

  it("adds roll beside the helper's other calls", async () => {
    const w = cooRollWorld();
    const waiting = () => [];
    const entry: { helper?: unknown } = { helper: { waiting } };
    const game = { ...w.raw.game, modules: { get: () => entry } };
    startCooRolls(w.settings, { ...w.raw, game });
    const helper = entry.helper as { waiting: unknown; roll(job: unknown): Promise<CooRollAnswer> };
    expect(helper.waiting).toBe(waiting);
    expect((await helper.roll(check())).ok).toBe(true);
    expect(() => {
      startCooRolls(w.settings, w.globals);
    }).not.toThrow();
  });
});
