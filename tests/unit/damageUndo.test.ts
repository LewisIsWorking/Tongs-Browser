import { describe, expect, it, vi } from 'vitest';

import { activity } from '../../src/bands/activityLog.js';
import { HP, MARK, SP, UUID, settle, start } from './support/undoWorld.js';

/** PF2e's undo button, through the real hooks. Written 2026-12-27; the world is `support/undoWorld.ts`. */
describe('damage undone on a player character', () => {
  it('tells the topic what was undone, when it landed and the HP now, and no new hit', async () => {
    const w = start({ character: true });
    w.setHp(28);
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();

    expect(w.posts('damage-undone')).toEqual([
      {
        path: '/api/pathwars/campaigns/C06/damage-undone',
        body: {
          hitId: 'card1',
          healing: false,
          hitAt: '2026-12-26T19:11:00.000Z',
          undoneBy: 'gm',
          attacker: 'Lai',
          weapon: 'Longsword',
          name: 'Goblin',
          amount: 15,
          hp: 28,
          maxHp: 28,
        },
      },
    ]);
    expect(w.posts('player-hit')).toEqual([]);
  });

  it('counts Stamina and what Temporary HP soaked with HP, and sends the art', async () => {
    const w = start({ character: true });
    Object.assign(w.goblin.system.attributes.hp, { sp: { value: 9, max: 10 } });
    Object.assign(w.goblin.token as object, { texture: { src: 'https://f.test/m.webp' } });
    w.mark(
      w.card([
        { path: HP, value: 4 },
        { path: SP, value: 6 },
        { path: 'system.attributes.hp.temp', value: 3 },
      ]),
      MARK,
      'player'
    );
    await settle();

    expect(w.posts('damage-undone')[0]?.body).toMatchObject({
      amount: 13,
      sp: 9,
      maxSp: 10,
      image: 'https://f.test/m.webp',
      undoneBy: 'player',
    });
  });

  it('says healing was undone, and never calls the lower HP a hit', async () => {
    const w = start({ character: true });
    w.setHp(5);
    w.mark(w.card([{ path: HP, value: -8 }], true));
    await settle();

    expect(w.posts('damage-undone')[0]?.body).toMatchObject({ healing: true, amount: 8, hp: 5 });
    expect(w.posts('player-hit')).toEqual([]);

    /* The HP after the undo is what the next hit is measured from. */
    w.setHp(3, {});
    w.fire('createChatMessage', w.card([{ path: HP, value: 2 }]));
    await vi.waitFor(() => {
      expect(w.posts('player-hit')[0]?.body).toMatchObject({ damage: 2, hitId: 'card1' });
    });
  });

  it('names the undone hit in the HP history', async () => {
    const w = start({ character: true });
    w.setHp(28);
    w.mark(w.card([{ path: HP, value: 15 }]));
    await vi.waitFor(() => {
      expect(w.posts('hp-change')[0]?.body).toMatchObject({
        reason: 'undone: Longsword from Lai',
      });
    });
  });

  it('is told after the fight has ended, to the campaign of the character', async () => {
    const w = start({ character: true });
    w.globals.game.combats.contents.length = 0;
    w.globals.game.actors[0]!.system.details.members.push({ uuid: UUID });
    Object.assign(w.goblin, { isToken: false, token: null });
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();

    expect(w.posts('damage-undone')[0]?.body).toMatchObject({ name: 'Melody', amount: 15 });
  });
});

describe('damage undone on an enemy', () => {
  it('tells its band and never a number, once, and gives the GM the cause', async () => {
    const bandNotes = () => activity.entries().filter(({ kind }) => kind === 'band').length;
    const noted = bandNotes();
    const w = start();
    w.setHp(28);
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();

    const [post] = w.posts('damage-undone');
    expect(post?.body).toEqual({
      hitId: 'card1',
      healing: false,
      hitAt: '2026-12-26T19:11:00.000Z',
      undoneBy: 'gm',
      attacker: 'Lai',
      weapon: 'Longsword',
      name: 'Goblin',
      word: 'Unhurt',
      segments: 10,
    });
    expect(w.postBand).toHaveBeenCalledTimes(1);
    expect(w.postBand).toHaveBeenCalledWith(
      'C06',
      expect.objectContaining({ announce: false, cause: 'undone: Longsword from Lai' })
    );
    /* The undo was posted, so the activity window must not say nothing was. */
    expect(bandNotes()).toBe(noted);
  });

  it("carries the card's id on the hit's own band, so its undo can be told as a reply", async () => {
    const w = start();
    w.setHp(5, {});
    w.fire('createChatMessage', w.card([{ path: HP, value: 8 }]));
    await settle();
    expect(w.postBand).toHaveBeenCalledWith(
      'C06',
      expect.objectContaining({ announce: true, hitId: 'card1' })
    );
  });

  it("sends the art, and leaves out a source players can't see", async () => {
    const w = start();
    Object.assign(w.goblin.token as object, { texture: { src: 'https://f.test/g.webp' } });
    const card = w.card([{ path: HP, value: 15 }]);
    Object.assign(card.flags.pf2e, { origin: null });
    w.mark(card);
    await settle();

    const body = w.posts('damage-undone')[0]?.body;
    expect(body).toMatchObject({ image: 'https://f.test/g.webp' });
    expect(body).not.toHaveProperty('attacker');
    expect(body).not.toHaveProperty('weapon');
  });

  it('says nothing of an enemy players cannot see', async () => {
    const w = start();
    Object.assign(w.goblin.token as object, { hidden: true });
    w.mark(w.card([{ path: HP, value: 15 }]));
    await settle();
    expect(w.posts('damage-undone')).toEqual([]);
  });
});
