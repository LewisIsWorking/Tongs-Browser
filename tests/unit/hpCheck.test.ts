import { beforeEach, describe, expect, it, vi } from 'vitest';

import { readTrail } from '../../src/hpcheck/hpTrail.js';
import { table } from './support/hpCheckWorld.js';

/** The HP check through Foundry's hooks, in the order PF2e fires them. Written 2026-12-27. */
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 19) });
  return () => vi.useRealTimers();
});

const later = () => vi.advanceTimersByTime(3_600_000);
const said = (create: ReturnType<typeof table>['create']) =>
  create.mock.calls.map(([data]) => data as { content: string; whisper: string[] });

describe('the HP check', () => {
  it('whispers to the GMs once, with who changed what and the HP that looks right', () => {
    const t = table();
    const fall = t.hit(15);
    later();
    t.setHp(63, {}, 'Marco');
    later();
    t.undo(15);
    t.mark(fall);
    t.wait();

    const [note, ...rest] = said(t.create);
    expect(rest).toEqual([]);
    expect(note?.whisper).toEqual(['gm']);
    expect(note?.content).toContain('Vladimir &#60;b&#62;');
    expect(note?.content).toContain('Marco +15 (');
    expect(note?.content).toContain('HP is 78 now; 63 looks right. Nothing was changed.');
  });

  it('says nothing of an ordinary undo, or of any other edit of a card', () => {
    const t = table();
    const fall = t.hit(15);
    t.undo(15);
    t.mark(fall);
    t.mark(fall, { content: 'edited' });
    t.mark({ ...fall, id: undefined });
    t.wait();
    expect(t.create).not.toHaveBeenCalled();
  });

  it('flags an undo whose card was already marked', () => {
    const t = table({ stamina: true });
    t.undo(15);
    t.wait();
    expect(said(t.create)[0]?.content).toContain(
      'The 15 damage was undone a second time. HP and Stamina together are 78 now; 63 looks right.'
    );
  });

  it('flags the same HP added by hand after the undo', () => {
    const t = table();
    const fall = t.hit(15);
    t.undo(15);
    t.mark(fall);
    t.setHp(78, {}, 'Marco');
    expect(said(t.create)[0]?.content).toContain('then the same amount was changed by hand');
  });

  it('says a minus for healing taken off by hand after its undo', () => {
    const t = table();
    t.undo(-5);
    t.setHp(53, {}, 'Marco');
    expect(said(t.create)[0]?.content).toContain('The 5 healing was undone');
    expect(said(t.create)[0]?.content).toContain('Marco −5');
  });

  it('stays quiet when no GM is found, since that would be a public message', () => {
    const t = table({ gms: [] });
    t.undo(15);
    t.wait();
    expect(t.create).not.toHaveBeenCalled();
  });

  it('stays quiet in a browser that is not the active GM, which still keeps the trail', () => {
    const t = table();
    t.globals.game.users.activeGM = { ...t.globals.game.users.activeGM, id: 'other' };
    t.undo(15);
    t.mark(t.hit(1));
    t.wait();
    expect(t.create).not.toHaveBeenCalled();
    expect(readTrail(t.vladimir)).toHaveLength(2);
  });

  it('stays quiet in a Foundry with no chat to whisper into', () => {
    const t = table();
    Object.assign(t.globals, { ChatMessage: undefined });
    t.undo(15);
    t.wait();
    expect(t.create).not.toHaveBeenCalled();
  });

  it('does nothing when the world is not ready or the character is gone', () => {
    const t = table();
    const fall = t.hit(15);
    t.globals.fromUuidSync = () => null as never;
    t.mark(fall);
    t.globals.game.system = undefined;
    t.mark(fall);
    t.heard.get('updateActor')?.(null, {}, {});
    expect(t.create).not.toHaveBeenCalled();
  });
});
