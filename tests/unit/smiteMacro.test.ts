import { readFileSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';

import { channelSmite } from '../../src/smite/channelSmite.js';
import { SMITE_TITLE } from '../../src/smite/smiteDialog.js';
import { logger } from '../../src/core/Logger.js';
import type { SmiteMessage } from '../../src/smite/smiteEffect.js';
import { SMITE_COMMAND, smiteApi, startSmite } from '../../src/smite/smiteMacro.js';
import type { SmiteActor } from '../../src/smite/smiteTypes.js';
import { smiteWorld } from './support/smiteWorld.js';

/** The compendium's macro, and the effect coming off once the smite is used. 2026-12-27. */
async function waiting() {
  const w = smiteWorld();
  await channelSmite(w.globals);
  const heard: ((message: SmiteMessage) => void)[] = [];
  startSmite(
    { on: (_name, fn) => heard.push(fn as (message: SmiteMessage) => void) },
    { game: { user: { id: 'me' }, system: { id: 'pf2e' } } }
  );
  const post = (context: object, weapon = 'axe', author = 'me') => {
    heard[0]!({
      author: { id: author },
      actor: w.smiter,
      flags: { pf2e: { context, origin: { uuid: `Actor.a.Item.${weapon}` } } },
    } as unknown as SmiteMessage);
  };
  return { w, post, plain: heard[0]! };
}
const DAMAGE = { type: 'damage-roll', sourceType: 'attack' };

describe("Channel Smite's macro", () => {
  it('is in the Tongs Macros compendium, running the api call', () => {
    const macro = JSON.parse(
      readFileSync('packs-src/tongs-macros/channel-smite.json', 'utf8')
    ) as Record<string, unknown>;
    expect(macro).toMatchObject({
      name: SMITE_TITLE,
      type: 'script',
      command: SMITE_COMMAND,
      ownership: { default: 1 },
    });
    expect(macro['_key']).toBe(`!macros!${String(macro['_id'])}`);
    expect(String(macro['_id'])).toMatch(/^[A-Za-z0-9]{16}$/);
  });

  it('smites through the api', async () => {
    expect(await smiteApi(smiteWorld().globals).channelSmite()).toBe('smitten');
  });

  it("goes once that weapon's damage is rolled", async () => {
    const { w, post } = await waiting();
    post(DAMAGE);
    expect(w.effects).toEqual([]);
  });

  it('stays through its own attack card and a reroll of it', async () => {
    const { w, post } = await waiting();
    post({ type: 'attack-roll', options: ['channel-smite:run1', 'check:reroll'] });
    expect(w.effects).toHaveLength(1);
  });

  it('goes when the character attacks again, so a miss is never kept for later', async () => {
    const { w, post } = await waiting();
    post({ type: 'attack-roll', options: [] });
    expect(w.effects).toEqual([]);
  });

  it("stays through another weapon's damage, a spell's, any other card and other people's", async () => {
    const { w, post, plain } = await waiting();
    post(DAMAGE, 'bow');
    post({ type: 'damage-roll', sourceType: 'save' });
    post({ type: 'saving-throw' });
    plain({ author: { id: 'me' }, actor: w.smiter as unknown as SmiteActor });
    plain({ author: { id: 'me' }, actor: null, flags: { pf2e: { context: DAMAGE } } });
    post(DAMAGE, 'axe', 'somebody else');
    expect(w.effects).toHaveLength(1);
  });

  it('logs an effect it could not take off', async () => {
    const { w, post } = await waiting();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    for (const refusal of [new Error('refused'), 'refused']) {
      w.effects[0]!.delete = vi.fn<() => Promise<void>>().mockRejectedValue(refusal);
      warn.mockClear();
      post(DAMAGE);
      await vi.waitFor(() => {
        expect(warn).toHaveBeenCalledWith("Channel Smite's effect was not removed: refused");
      });
    }
    warn.mockRestore();
  });
});
