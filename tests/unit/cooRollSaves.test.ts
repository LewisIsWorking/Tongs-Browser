import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { rollForCoo } from '../../src/coorolls/rollForCoo.js';
import { being, cooRollWorld } from './support/cooRollWorld.js';

/** One save for several characters, with its damage. Lewis, 2027-01-02: "Please roll for me". */
const saves = (over: object = {}) => ({
  requestId: 'request-0000000001',
  campaign: 'C01',
  kind: 'saves',
  characters: ['Selenor', 'Cardigan', 'Vladimir'],
  save: 'will',
  dc: 30,
  damage: { dice: 4, die: 6, type: 'mental' },
  frightened: 1,
  ...over,
});

function world(outcomes: readonly (string | null)[]) {
  const w = cooRollWorld({ healing: 15 });
  ['selenor', 'cardigan', 'vladimir'].forEach((uuid, index) => {
    Object.assign(w.beings[uuid]?.dice ?? {}, { outcome: outcomes[index], total: 20 + index });
  });
  return w;
}

describe('requested saves', () => {
  it('rolls each save, then deals nothing, half, full or double', async () => {
    const w = world(['success', 'criticalSuccess', 'criticalFailure']);
    expect(await rollForCoo(saves(), w.globals, w.settings)).toEqual({
      ok: true,
      requestId: 'request-0000000001',
      summary:
        'Will saves, 4d6 mental = 15. Selenor 20, success, HP 50 → 43 of 129. ' +
        'Cardigan Green (V3) 21, critical success, HP 50 → 50 of 129. ' +
        'Vladimir 22, critical failure, HP 63 → 33 of 129, frightened 1.',
      messageIds: ['check1', 'check1', 'check1', 'heal1', 'note1'],
    });
    expect(w.formulas).toEqual(['(4d6)[mental]']);
    expect(w.beings['cardigan']?.applyDamage).not.toHaveBeenCalled();
    expect(w.beings['vladimir']?.applyDamage.mock.calls[0]?.[0]).toMatchObject({
      outcome: 'criticalFailure',
      rollOptions: new Set(['mental', 'damaging-effect', 'inflicts:frightened']),
    });
    expect(w.beings['vladimir']?.increaseCondition).toHaveBeenCalledWith('frightened', {
      value: 1,
    });
    expect(w.beings['selenor']?.increaseCondition).not.toHaveBeenCalled();
  });

  it('hides the DC from every card', async () => {
    const w = world(['success', 'success', 'success']);
    const answer = await rollForCoo(saves({ dc: 37 }), w.globals, w.settings);
    expect(w.beings['selenor']?.roll.mock.calls[0]?.[0]).toMatchObject({
      dc: { value: 37, visible: false },
      skipDialog: true,
    });
    expect(JSON.stringify([answer, w.cards])).not.toContain('37');
  });

  it('can be a save with no damage and no fear', async () => {
    const w = world(['failure']);
    const job = saves({ characters: ['Selenor'], damage: null, frightened: 0 });
    expect(await rollForCoo(job, w.globals, w.settings)).toMatchObject({
      summary: 'Will saves. Selenor 20, failure.',
    });
    expect(w.beings['selenor']?.applyDamage).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 2, 2],
    [1, 1, 2],
    [3, null, 3],
  ])('from frightened %s, asked for 2', async (fear, added, ends) => {
    const w = world([]);
    const target = being('Selenor', { token: null, ...(fear === undefined ? {} : { fear }) });
    target.dice.outcome = 'failure';
    w.beings['selenor'] = target;
    const job = saves({ characters: ['Selenor'], frightened: 2 });
    const answer = await rollForCoo(job, w.globals, w.settings);
    expect(answer).toMatchObject({
      summary: expect.stringContaining(`frightened ${String(ends)}.`) as string,
    });
    expect(target.increaseCondition.mock.calls).toEqual(
      added === null ? [] : [['frightened', { value: added }]]
    );
    expect(target.getTokenDocument).toHaveBeenCalled();
  });
});

describe('saves that stop', () => {
  it.each(['The Cleaver', 'Jorrik'])('%s is no character of this party', async (name) => {
    const w = world([]);
    const answer = await rollForCoo(
      saves({ characters: ['Selenor', name] }),
      w.globals,
      w.settings
    );
    expect(answer).toMatchObject({ ok: false, requestId: 'request-0000000001' });
    expect(w.beings['selenor']?.roll).not.toHaveBeenCalled();
  });

  it('the same character twice', async () => {
    const w = world([]);
    const job = saves({ characters: ['Cardigan', 'Cardigan Green (V3)'] });
    expect(await rollForCoo(job, w.globals, w.settings)).toMatchObject({
      reason: 'The same character is named twice.',
    });
    expect(w.settings.set).not.toHaveBeenCalled();
  });

  it('with nobody hurt when a later save does not roll, and not as "nothing was rolled"', async () => {
    const w = world(['failure', 'failure', 'failure']);
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    w.beings['vladimir']?.roll.mockResolvedValueOnce(null);
    expect(await rollForCoo(saves(), w.globals, w.settings)).toMatchObject({
      ok: false,
      requestId: null,
    });
    expect(w.beings['selenor']?.applyDamage).not.toHaveBeenCalled();
  });

  it('plainly refused when the very first save does not roll', async () => {
    const w = world([]);
    w.beings['selenor']?.roll.mockResolvedValueOnce(null);
    expect(await rollForCoo(saves(), w.globals, w.settings)).toMatchObject({
      ok: false,
      requestId: 'request-0000000001',
      reason: 'PF2e did not roll Will.',
    });
  });

  it('when PF2e gives no degree of success', async () => {
    const w = world([null]);
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    expect(await rollForCoo(saves(), w.globals, w.settings)).toMatchObject({ requestId: null });
    expect(w.beings['selenor']?.applyDamage).not.toHaveBeenCalled();
  });
});
