import { describe, expect, it, vi } from 'vitest';

import { NAMES_SETTING, startPartyNames } from '../../src/facing/partyNames.js';

/** Party characters' tokens always show their name, 2026-12-27 (src/facing/partyNames.ts). */
type Handler = (...args: unknown[]) => unknown;

const SHOWN = { displayName: 50, flags: { 'tongs-browser': { nameShown: true } } };
const member = { type: 'character', parties: new Set(['party']) };

const token = (
  baseActor: unknown,
  source: object = { displayName: 0 },
  id: string | null = 't'
) => ({
  id,
  baseActor,
  _source: source,
  updateSource: vi.fn(),
});

function start(
  options: { on?: boolean; me?: string; tokens?: object[]; update?: Handler; canvas?: unknown } = {}
) {
  const handlers = new Map<string, Handler>();
  const hooks = { on: (name: string, run: Handler) => handlers.set(name, run) };
  const settings = { register: vi.fn(), get: () => options.on, registerMenu: vi.fn() };
  const update = vi.fn(options.update ?? (async () => Promise.resolve([])));
  const globals = {
    game: { user: { id: options.me ?? 'gm' }, users: { activeGM: { id: 'gm' } } },
    canvas: {
      scene: { tokens: { contents: options.tokens ?? [] }, updateEmbeddedDocuments: update },
    },
  };
  if ('canvas' in options) {
    Object.assign(globals, { canvas: options.canvas });
  }
  startPartyNames(hooks as unknown as FoundryHooks, settings, globals);
  return { handlers, settings, update, place: (t: object) => handlers.get('preCreateToken')?.(t) };
}

describe('the party token names setting', () => {
  it('is a world setting, shown in the settings, and on by default', () => {
    expect(start().settings.register).toHaveBeenCalledWith(
      'tongs-browser',
      NAMES_SETTING,
      expect.objectContaining({ scope: 'world', config: true, type: Boolean, default: true })
    );
  });
});

describe('a token being placed', () => {
  it("shows its name when it is a party character's", () => {
    const placed = token(member);
    start().place(placed);
    expect(placed.updateSource).toHaveBeenCalledWith(SHOWN);
  });

  it.each([
    ['an NPC', token({ type: 'npc', parties: new Set(['party']) })],
    ['a character in no party', token({ type: 'character', parties: new Set() })],
    ['a character from a system without parties', token({ type: 'character' })],
    ['a token with no actor', token(null)],
    ['a token with no actor to look up', {}],
    ['a copy of a token whose name a GM hid', token(member, { ...SHOWN, displayName: 0 })],
  ])('is left alone when it is %s', (_what, placed) => {
    const updateSource = vi.fn();
    start().place({ ...placed, updateSource });
    expect(updateSource).not.toHaveBeenCalled();
  });

  it('is left alone when a GM has switched the setting off', () => {
    const placed = token(member);
    start({ on: false }).place(placed);
    expect(placed.updateSource).not.toHaveBeenCalled();
  });
});

describe('tokens already on the scene a GM opens', () => {
  const tokens = () => [
    token(member, { displayName: 20 }, 'new'),
    token(member, { ...SHOWN, displayName: 0 }, 'hidden by hand'),
    token({ type: 'npc' }, {}, 'foe'),
    token(member, {}, null),
  ];

  it('get their names at the start and on each new scene, in one write, once each', () => {
    const w = start({ tokens: tokens() });
    expect(w.update.mock.calls).toEqual([['Token', [{ _id: 'new', ...SHOWN }]]]);
    w.handlers.get('canvasReady')?.();
    expect(w.update).toHaveBeenCalledTimes(2);
  });

  it('are not written when none needs it, for another browser, or with the setting off', () => {
    expect(start({ tokens: tokens().slice(1) }).update).not.toHaveBeenCalled();
    expect(start({ tokens: tokens(), me: 'player' }).update).not.toHaveBeenCalled();
    expect(start({ tokens: tokens(), on: false }).update).not.toHaveBeenCalled();
  });

  it.each([new Error('no'), 'no'])('warn when the write is refused', async (reason) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const update = vi.fn().mockRejectedValue(reason);
    start({ tokens: tokens(), update });
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalled();
    });
    expect(JSON.stringify(warn.mock.calls)).toContain('Party token names were not set: no');
    warn.mockRestore();
  });

  it.each([
    ['no canvas', undefined],
    ['no scene open', { scene: null }],
    ['a scene with no tokens', { scene: {} }],
    ['a scene that cannot be written', { scene: { tokens: { contents: tokens() } } }],
  ])('are skipped quietly with %s', async (_what, canvas) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    start({ canvas });
    await Promise.resolve();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
