import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  HARM_COMMAND,
  HARM_TITLE,
  NO_WARDEN,
  ensureHarmMacro,
  harmApi,
  openHarmCharges,
  startHarmMacro,
} from '../../src/harm/harmMacro.js';
import type { HarmGlobals } from '../../src/harm/harmMacro.js';
import { chat, makeWarden } from '../unit/support/harmWorld.js';

/** The Harm Charges window and macro, driven through their real buttons. Written 2026-12-27. */
afterEach(() => {
  document.body.innerHTML = '';
});

const root = (): HTMLElement | null => document.getElementById('tongs-harm');
const button = (label: string): HTMLButtonElement =>
  [...document.querySelectorAll('button')].find((each) => each.textContent === label)!;

function world(warden = makeWarden(), over: object = {}) {
  const warn = vi.fn();
  const ChatMessage = chat();
  const globals = {
    document,
    ChatMessage,
    ui: { notifications: { warn } },
    game: { user: { getActiveTokens: () => [{ actor: warden.actor }] } },
    ...over,
  } as unknown as HarmGlobals;
  return { globals, warn, ChatMessage, ...warden };
}

describe('the window', () => {
  it('shows what is left and casts Blood Shackle with the dice picked, then shows the new count', async () => {
    const { globals, ChatMessage, slot } = world();
    expect(harmApi(globals).openHarmCharges()).toBe(true);
    expect(root()?.textContent).toContain('6 harm charges left of 7.');
    const select = root()!.querySelector('select')!;
    expect([...select.options].map((option) => option.textContent)).toEqual([
      '5d8 void + 1d10 bleed',
      '3d8 void + 2d10 bleed',
      '1d8 void + 3d10 bleed',
    ]);
    select.value = '4';
    button('Blood Shackle').click();
    /* A double tap on a phone: the second press finds every button dead. */
    button('Blood Shackle').click();
    await vi.waitFor(() => {
      expect(root()?.textContent).toContain('5 harm charges left of 7.');
    });
    expect(slot.value).toBe(5);
    expect(ChatMessage.create.mock.calls[0]![0].content).toContain('(3d8)[void]');
  });

  it('casts Void Nightmare with the name box, and binds, spends and gains with the reason typed', async () => {
    const { globals, ChatMessage, entry } = world();
    openHarmCharges(globals);
    const count = async (left: number) =>
      vi.waitFor(() => {
        expect(root()?.textContent).toContain(`${String(left)} harm charges left`);
      });
    root()!.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked = true;
    button('Void Nightmare').click();
    await count(5);
    expect(ChatMessage.create.mock.calls[0]![0].content).toContain('Name known');
    button('Bind the undead').click();
    await count(4);
    root()!.querySelector<HTMLInputElement>('input[type=text]')!.value = 'a grave';
    button('Gain 1').click();
    await count(5);
    expect(entry.update).toHaveBeenLastCalledWith(expect.anything(), {
      'tongs-browser': { reason: 'a grave' },
    });
    button('Spend 1').click();
    await count(4);
    button('Close').click();
    expect(root()).toBeNull();
  });

  it('greys out what cannot be done: spending at none, gaining at full, bleeding at rank 1', () => {
    openHarmCharges(world(makeWarden({ value: 0, rank: 1, max: 1 })).globals);
    expect(button('Void Nightmare').disabled).toBe(true);
    expect(button('Gain 1').disabled).toBe(false);
    expect(button('Blood Shackle')).toBeUndefined();
    openHarmCharges(world(makeWarden({ rank: 2 })).globals);
    expect(root()!.querySelector('select')!.textContent).toBe('1d10 bleed');
    openHarmCharges(world(makeWarden({ value: 7 })).globals);
    expect(document.querySelectorAll('#tongs-harm')).toHaveLength(1);
    expect(button('Gain 1').disabled).toBe(true);
    expect(button('Spend 1').disabled).toBe(false);
  });

  it('says why when the sheet changed underneath, or Foundry refused, and closes when the charges are gone', async () => {
    const { globals, entry, slot, items } = world();
    openHarmCharges(globals);
    slot.value = 0;
    button('Spend 1').click();
    await vi.waitFor(() => {
      expect(root()?.textContent).toContain('none to spend');
    });
    for (const [thrown, text] of [
      [new Error('no permission'), 'no permission'],
      ['offline', 'offline'],
    ] as const) {
      entry.update.mockRejectedValueOnce(thrown);
      button('Gain 1').click();
      await vi.waitFor(() => {
        expect(root()?.textContent).toContain(`That did not work: ${text}`);
      });
    }
    items.length = 0;
    button('Gain 1').click();
    await vi.waitFor(() => {
      expect(root()).toBeNull();
    });
  });

  it('opens for the assigned character with nothing selected, and never for a sheet not theirs', () => {
    const mine = makeWarden();
    expect(
      openHarmCharges(world(mine, { game: { user: { character: mine.actor } } }).globals)
    ).toBe(true);
    mine.actor.name = null as never;
    openHarmCharges(world(mine).globals);
    expect(root()?.textContent).toContain('A character');
    const theirs = makeWarden();
    theirs.actor.isOwner = false;
    const { globals, warn } = world(theirs);
    expect(openHarmCharges(globals)).toBe(false);
    expect(warn).toHaveBeenCalledWith(NO_WARDEN);
    expect(openHarmCharges({})).toBe(false);
  });
});

describe('the macro', () => {
  const gm = (over: { actors?: unknown[]; macros?: object[]; create?: unknown } = {}) => {
    const create = over.create ?? vi.fn(() => Promise.resolve());
    const user = { id: 'gm', isGM: true, role: 4 };
    const globals = {
      game: {
        user,
        users: { activeGM: user },
        actors: over.actors ?? [makeWarden().actor],
        macros: { find: (test: (macro: object) => boolean) => (over.macros ?? []).find(test) },
      },
      Macro: { create },
      CONST: { USER_ROLES: { GAMEMASTER: 4 } },
    } as unknown as HarmGlobals;
    return { globals, create: create as ReturnType<typeof vi.fn> };
  };

  it('is made in a world with a warden, once, by the acting GM, and ships in the compendium', async () => {
    const { globals, create } = gm();
    expect(await ensureHarmMacro(globals)).toBe(true);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: HARM_TITLE,
        command: HARM_COMMAND,
        ownership: { default: 1 },
      })
    );
    const shipped = JSON.parse(
      readFileSync('packs-src/tongs-macros/harm-charges.json', 'utf8')
    ) as Record<string, unknown>;
    expect(shipped).toMatchObject({
      name: HARM_TITLE,
      command: HARM_COMMAND,
      _key: `!macros!${String(shipped['_id'])}`,
    });
    expect(String(shipped['_id'])).toMatch(/^[A-Za-z0-9]{16}$/);
  });

  it('is not made with no warden, with one there already, or by a player', async () => {
    for (const globals of [
      gm({ actors: [] }).globals,
      gm({ macros: [{ name: HARM_TITLE }] }).globals,
      gm({ macros: [{ getFlag: () => true }] }).globals,
      world().globals,
    ]) {
      expect(await ensureHarmMacro(globals)).toBe(false);
    }
  });

  it('logs a refusal instead of breaking the start', async () => {
    for (const thrown of [new Error('refused'), 'refused']) {
      const create = vi.fn(() => Promise.reject(thrown as Error));
      startHarmMacro(gm({ create }).globals);
      await vi.waitFor(() => {
        expect(create).toHaveBeenCalled();
      });
    }
  });
});
