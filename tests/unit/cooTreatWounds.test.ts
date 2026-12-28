import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { rollForCoo } from '../../src/coorolls/rollForCoo.js';
import { cooRollWorld } from './support/cooRollWorld.js';

/** Treat Wounds asked for through ComeOnOver, rolled and applied. Numbers from PF2e 8.7.2's source. 2026-12-28. */
const treat = (over: object = {}) => ({
  requestId: 'request-0000000002',
  campaign: 'C01',
  kind: 'treat-wounds',
  character: 'Cardigan',
  patient: 'Vladimir',
  dc: 30,
  magicHands: false,
  ...over,
});
const run = async (w: ReturnType<typeof cooRollWorld>, over: object = {}) =>
  rollForCoo(treat(over), w.globals, w.settings);
const part = (w: ReturnType<typeof cooRollWorld>, name: 'cardigan' | 'vladimir') => {
  const found = w.beings[name];
  if (found === undefined) {
    throw new Error(name);
  }
  return found;
};

describe('Treat Wounds', () => {
  it('rolls Medicine, heals the patient and says what it came to', async () => {
    const w = cooRollWorld();
    expect(await run(w)).toEqual({
      ok: true,
      requestId: 'request-0000000002',
      summary:
        "Cardigan Green (V3) used Treat Wounds on Vladimir: Medicine 31 against DC 30, success. Vladimir's HP: 63 → 112 of 129.",
      messageIds: ['check1', 'heal1', 'note1'],
      hp: { name: 'Vladimir', before: 63, after: 112, max: 129 },
    });
    expect(w.formulas).toEqual(['{(2d8 + 40)[healing]}']);
    expect(w.cards[0]).toMatchObject({ flags: { pf2e: { suppressDamageButtons: true } } });
    expect(part(w, 'cardigan').roll.mock.calls[0]?.[0]).toMatchObject({
      dc: { value: 30, visible: true },
      skipDialog: true,
    });
  });

  it("goes through the patient's own applyDamage as Treat Wounds, so Godless Healing counts", async () => {
    const w = cooRollWorld();
    part(w, 'cardigan').dice.message = {
      id: 'check1',
      flags: { pf2e: { context: { options: ['self:level:13'] } } },
    };
    await run(w);
    expect(part(w, 'vladimir').applyDamage).toHaveBeenCalledWith({
      damage: -49,
      token: { name: 'Vladimir' },
      skipIWR: true,
      outcome: 'success',
      rollOptions: new Set(['action:treat-wounds', 'self:level:13']),
    });
    expect(part(w, 'vladimir').decreaseCondition).toHaveBeenCalledWith('wounded', {
      forceRemove: true,
    });
  });

  it.each([
    ['criticalSuccess', 30, false, '{(4d8 + 40)[healing]}'],
    ['success', 15, false, '{(2d8)[healing]}'],
    ['success', 20, false, '{(2d8 + 15)[healing]}'],
  ])('%s at DC %i heals %s %s', async (outcome, dc, magicHands, formula) => {
    const w = cooRollWorld();
    part(w, 'cardigan').dice.outcome = outcome;
    await run(w, { dc, magicHands });
    expect(w.formulas).toEqual([formula]);
  });

  it('uses Magic Hands only when asked, and only with the feat', async () => {
    const w = cooRollWorld();
    expect(await run(w, { magicHands: true })).toMatchObject({
      reason: 'Cardigan Green (V3) does not have Magic Hands.',
    });
    part(w, 'cardigan').items.push({ type: 'feat', slug: 'magic-hands' });
    await run(w, { magicHands: true, requestId: 'request-0000000003' });
    expect(w.formulas).toEqual(['{(2d10 + 53)[healing]}']);
  });

  it('hurts the patient on a critical failure and heals nobody', async () => {
    const w = cooRollWorld({ healing: 5 });
    part(w, 'cardigan').dice.outcome = 'criticalFailure';
    expect(await run(w)).toMatchObject({ hp: { before: 63, after: 58 } });
    expect(w.formulas).toEqual(['{1d8}']);
    expect(part(w, 'vladimir').decreaseCondition).not.toHaveBeenCalled();
  });

  it.each(['failure', null, 'odd'])('does nothing to HP on %s', async (outcome) => {
    const w = cooRollWorld();
    part(w, 'cardigan').dice.outcome = outcome;
    expect(await run(w)).toMatchObject({ hp: { before: 63, after: 63 } });
    expect(part(w, 'vladimir').applyDamage).not.toHaveBeenCalled();
  });
});

describe('the patient afterwards', () => {
  it('is immune for 10 minutes from a healer with Continual Recovery, else an hour', async () => {
    const w = cooRollWorld();
    await run(w);
    expect(part(w, 'vladimir').createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      { system: { duration: expect.objectContaining({ value: 10, unit: 'minutes' }) as unknown } },
    ]);
    await run(w, { character: 'Selenor', requestId: 'request-0000000004' });
    expect(part(w, 'vladimir').createEmbeddedDocuments).toHaveBeenLastCalledWith('Item', [
      { system: { duration: { value: 1, unit: 'hours' } } },
    ]);
  });

  it('is healed all the same when PF2e has no such effect or the patient no token', async () => {
    const w = cooRollWorld();
    w.fromUuid.mockResolvedValueOnce(null);
    part(w, 'vladimir').getActiveTokens = () => [];
    expect((await run(w)).ok).toBe(true);
    expect(part(w, 'vladimir').createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(part(w, 'vladimir').applyDamage).toHaveBeenCalledWith(
      expect.objectContaining({ token: { name: "Vladimir's prototype" } })
    );
  });
});

describe('Treat Wounds refused', () => {
  it('while the patient is immune', async () => {
    const w = cooRollWorld();
    part(w, 'vladimir').items.push({ type: 'effect', slug: 'effect-treat-wounds-immunity' });
    expect(await run(w)).toMatchObject({ reason: 'Vladimir is still immune to Treat Wounds.' });
  });

  it('at a DC above the skill of the healer', async () => {
    const w = cooRollWorld();
    expect(await run(w, { dc: 40 })).toMatchObject({
      reason: 'Cardigan Green (V3) is not skilled enough at Medicine for DC 40.',
    });
    Object.assign(part(w, 'cardigan').skills.medicine, { rank: null });
    expect(await run(w, { dc: 15, requestId: 'request-0000000005' })).toMatchObject({ ok: false });
  });

  it('as a fault when PF2e has no DamageRoll', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const w = cooRollWorld();
    w.raw.CONFIG.Dice.rolls.pop();
    expect(await run(w)).toMatchObject({
      reason: 'The roll failed partway. Check Foundry before asking again.',
    });
  });
});
