import { describe, expect, it, vi } from 'vitest';

import { HISTORY_LENGTH, healthHistory } from '../../src/bands/healthHistory.js';
import { AT, HP, UUID, settle, start } from './support/undoWorld.js';

/** The health history sent with a hit, and with its undo, read from Foundry's chat log. Written 2026-12-27. */
const melody = () => {
  const w = start({ character: true });
  const contents: object[] = [];
  Object.assign(w.globals.game, { messages: { contents } });
  /* A card in the log, `minutes` after the first. */
  const log = (
    minutes: number,
    value: number,
    extra: { reverted?: boolean; uuid?: string } = {}
  ) => {
    const card = w.card([{ path: HP, value }], value < 0);
    Object.assign(card.flags.pf2e.appliedDamage, {
      uuid: extra.uuid ?? UUID,
      isReverted: extra.reverted,
    });
    const listed = { ...card, timestamp: AT + minutes * 60_000, visible: true };
    contents.push(listed);
    return listed;
  };
  return { ...w, contents, log };
};

describe('the health history of a player character', () => {
  it('goes with a hit, ending with that hit, the undone one marked', async () => {
    const w = melody();
    w.log(0, 9, { reverted: true });
    w.log(1, -4);
    w.log(2, 50, { uuid: 'Scene.S.Token.Ogre.Actor.O' });

    w.setHp(11, {});
    w.fire('createChatMessage', w.log(3, 2));
    await vi.waitFor(() => {
      expect(w.posts('player-hit')).toHaveLength(1);
    });

    const from = { attacker: 'Lai', weapon: 'Longsword' };
    expect(w.posts('player-hit')[0]?.body).toMatchObject({
      damage: 2,
      history: [
        { at: '2026-12-26T19:11:00.000Z', amount: 9, healing: false, undone: true, ...from },
        { at: '2026-12-26T19:12:00.000Z', amount: 4, healing: true, undone: false, ...from },
        { at: '2026-12-26T19:14:00.000Z', amount: 2, healing: false, undone: false, ...from },
      ],
    });
  });

  it('goes with an undo, and keeps only the newest', async () => {
    const w = melody();
    for (let i = 0; i < HISTORY_LENGTH + 2; i += 1) w.log(i, i + 1);
    w.mark(w.log(20, 15, { reverted: true }));
    await settle();

    const body = w.posts('damage-undone')[0]?.body as { history: { amount: number }[] };
    expect(body.history).toHaveLength(HISTORY_LENGTH);
    expect(body.history.at(-1)).toMatchObject({ amount: 15, undone: true });
  });

  it('is left out when no card may be read', async () => {
    const w = melody();
    Object.assign(w.log(0, 9), { visible: false });
    w.mark(w.card([{ path: HP, value: 9 }]));
    await settle();
    expect(w.posts('damage-undone')).toHaveLength(1);
    expect(w.posts('damage-undone')[0]?.body).not.toHaveProperty('history');
  });

  it('is empty for a viewer who is not a GM, and in a world that names no system', () => {
    const w = melody();
    w.log(0, 9);
    const read = () => healthHistory(UUID, w.globals, () => null);
    expect(read()).toHaveLength(1);
    w.globals.game.user.isGM = false;
    expect(read()).toEqual([]);
    w.globals.game.user.isGM = true;
    Object.assign(w.globals.game, { system: undefined });
    expect(read()).toEqual([]);
  });

  it("never goes with an enemy's undo", async () => {
    const w = start();
    Object.assign(w.globals.game, {
      messages: { contents: [{ ...w.card([{ path: HP, value: 9 }]), visible: true }] },
    });
    w.mark(w.card([{ path: HP, value: 9 }]));
    await settle();
    expect(w.posts('damage-undone')).toHaveLength(1);
    expect(w.posts('damage-undone')[0]?.body).not.toHaveProperty('history');
  });
});
