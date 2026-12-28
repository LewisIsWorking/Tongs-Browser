import { describe, expect, it } from 'vitest';

import { channelSmite } from '../../src/smite/channelSmite.js';
import { ANSWER, smiteWorld } from './support/smiteWorld.js';

/** One press of Channel Smite (Clerics+), 2026-12-27: the whole run, against a made-up cleric. */
const rule = (w: ReturnType<typeof smiteWorld>) => w.effects[0]?.data.system.rules[0];

describe('Channel Smite, the Clerics+ version', () => {
  it('has all the damage waiting on the smiter before a 2-action Strike is rolled, and spends the slot', async () => {
    const w = smiteWorld();
    expect(await channelSmite(w.globals)).toBe('smitten');

    expect(w.formulas).toEqual(['7d10 + 2d6']);
    expect(w.log).toEqual(['attack with 1 waiting']);
    expect(rule(w)).toMatchObject({
      key: 'FlatModifier',
      selector: 'strike-damage',
      value: 45,
      damageType: 'vitality',
      predicate: ['item:id:axe'],
    });
    expect(w.attack).toHaveBeenCalledWith({ target: w.target, options: ['channel-smite:run1'] });
    expect(w.entry.update).toHaveBeenCalledWith({ 'system.slots.slot7.value': 0 });
    expect(w.smiter.update).toHaveBeenCalledWith({
      'flags.tongs-browser.channelSmiteAt': 10_000,
    });
    expect(w.rolled.mock.calls[0]?.[0].flavor).toContain("with the Phylactery's 2d6. All of it");
    expect(w.create).not.toHaveBeenCalled();
    expect(w.warn).not.toHaveBeenCalled();
  });

  it('adds half, rounded down, for 1 action', async () => {
    const w = smiteWorld({ answer: { ...ANSWER, actions: '1' } });
    await channelSmite(w.globals);
    expect(rule(w)?.['value']).toBe(22);
    expect(w.rolled.mock.calls[0]?.[0].flavor).toContain('Half of it');
  });

  it('leaves the Strike alone for 3 actions and posts the area with its save', async () => {
    const w = smiteWorld({ answer: { ...ANSWER, actions: '3' } });
    await channelSmite(w.globals);
    expect(w.effects).toEqual([]);
    expect(w.rolled.mock.calls[0]?.[0].flavor).toContain('fills the area');
    const card = w.create.mock.calls[0]?.[0].content;
    expect(card).toContain('@Check[reflex|dc:32|basic]');
    expect(card).toContain('@Damage[22[vitality]|options:area-damage]');
    expect(card).toContain('The &#60;Cleaver&#62;');
  });

  it('takes it all back when the roll window is closed', async () => {
    const w = smiteWorld({ closed: true });
    expect(await channelSmite(w.globals)).toBe('cancelled');
    expect(w.effects).toEqual([]);
    expect(w.entry.update).not.toHaveBeenCalled();
    expect(w.smiter.update).not.toHaveBeenCalled();
    expect(w.rolled).not.toHaveBeenCalled();
  });

  it('takes the effect off when the attack throws', async () => {
    const w = smiteWorld();
    w.attack.mockRejectedValueOnce(new Error('no'));
    await expect(channelSmite(w.globals)).rejects.toThrow('no');
    expect(w.effects).toEqual([]);
  });

  it('replaces a smite still waiting instead of adding to it', async () => {
    const w = smiteWorld({ font: 3 });
    await channelSmite(w.globals);
    await channelSmite(w.globals);
    expect(w.effects).toHaveLength(1);
  });

  it('spends one prepared slot that is not spent yet', async () => {
    const w = smiteWorld({ prepared: true });
    await channelSmite(w.globals);
    expect(w.entry.setSlotExpendedState).toHaveBeenCalledWith(7, 1, true);
    expect(w.entry.update).not.toHaveBeenCalled();
  });

  it('counts a flexible font by its number of slots', async () => {
    const w = smiteWorld({ prepared: true, flexible: true });
    await channelSmite(w.globals);
    expect(w.entry.update).toHaveBeenCalledWith({ 'system.slots.slot7.value': 1 });
    expect(w.entry.setSlotExpendedState).not.toHaveBeenCalled();
  });

  it('asks before spending Heal on the living, and stops on no', async () => {
    const w = smiteWorld({ target: { mode: 'living' } });
    expect(await channelSmite(w.globals)).toBe('cancelled');
    expect(w.confirm).toHaveBeenCalledTimes(1);
    expect(w.attack).not.toHaveBeenCalled();

    const sure = smiteWorld({ target: { mode: 'living' }, sure: true });
    expect(await channelSmite(sure.globals)).toBe('smitten');
  });

  it('starts on Harm for the living: d8s without Harming Hands, void, no Phylactery', async () => {
    const w = smiteWorld({ target: { mode: 'living' }, answer: { ...ANSWER, font: '1' } });
    await channelSmite(w.globals);
    expect(w.wait.mock.calls[0]?.[0].content).toContain('<option value="1" selected>Harm, rank 7');
    expect(w.formulas).toEqual(['7d8']);
    expect(rule(w)?.['damageType']).toBe('void');
    expect(w.confirm).not.toHaveBeenCalled();
  });

  it('hurts a living target that has void healing with Heal, without the Phylactery', async () => {
    const w = smiteWorld({ target: { mode: 'living', voidHealing: true } });
    await channelSmite(w.globals);
    expect(w.formulas).toEqual(['7d10']);
    expect(w.confirm).not.toHaveBeenCalled();
  });

  it('can deal spirit damage to anyone', async () => {
    const w = smiteWorld({ target: { mode: 'living' }, answer: { ...ANSWER, type: 'spirit' } });
    await channelSmite(w.globals);
    expect(rule(w)?.['damageType']).toBe('spirit');
    expect(w.confirm).not.toHaveBeenCalled();
  });

  it('counts the Phylactery only while it is worn', async () => {
    for (const phylactery of ['stowed', null]) {
      const w = smiteWorld({ phylactery });
      await channelSmite(w.globals);
      expect(w.formulas).toEqual(['7d10']);
    }
  });

  it('warns inside 10 minutes, and not after or when the clock went back', async () => {
    const shown = async (last: number) => {
      const w = smiteWorld({ last });
      await channelSmite(w.globals);
      return w.wait.mock.calls[0]?.[0].content;
    };
    expect(await shown(9_900)).toContain('Used 1 min ago');
    expect(await shown(9_400)).not.toContain('min ago');
    expect(await shown(20_000)).not.toContain('min ago');
  });

  it('offers melee weapons in hand only, with their names escaped', async () => {
    const w = smiteWorld();
    await channelSmite(w.globals);
    const shown = w.wait.mock.calls[0]?.[0].content;
    expect(shown).toContain('Axe &#38; &#60;Shield&#62;');
    expect(shown).not.toContain('Bow');
    expect(shown).not.toContain('Mace');
  });

  it('does nothing on Cancel or on an answer it cannot read', async () => {
    for (const answer of [null, { ...ANSWER, weapon: '9' }, { ...ANSWER, actions: '4' }]) {
      const w = smiteWorld({ answer });
      expect(await channelSmite(w.globals)).toBe('cancelled');
      expect(w.attack).not.toHaveBeenCalled();
    }
  });

  it('says why it cannot start', async () => {
    const told = async (w: ReturnType<typeof smiteWorld>, words: string) => {
      expect(await channelSmite(w.globals)).toBe('refused');
      expect(w.warn).toHaveBeenCalledWith(expect.stringContaining(words));
    };
    const nobody = smiteWorld();
    nobody.loose.canvas.tokens.controlled = [];
    await told(nobody, 'select your own token');
    const others = smiteWorld();
    others.smiter.isOwner = false;
    await told(others, 'select your own token');
    await told(smiteWorld({ feats: [] }), 'does not have Channel Smite');
    const two = smiteWorld();
    two.loose.game.user.targets.add({ ...two.target });
    await told(two, 'exactly one enemy');
    const unarmed = smiteWorld();
    unarmed.smiter.system.actions = [];
    await told(unarmed, 'not holding a melee weapon');
    const npc = smiteWorld();
    delete (npc.smiter.system as { actions?: unknown }).actions;
    await told(npc, 'not holding a melee weapon');
    await told(smiteWorld({ font: 0 }), 'no divine font slots');
    const spent = smiteWorld({ prepared: true });
    spent.entry.system.slots.slot7.prepared = [{ id: 'heal', expended: true }];
    await told(spent, 'no divine font slots');
  });
});
