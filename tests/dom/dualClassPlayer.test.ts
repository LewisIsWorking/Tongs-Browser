import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../src/core/Logger.js';
import { settle, table, W } from './support/dualClassWorld.js';

/** A player asking for a dual class, and getting it there and then with no GM online. 2026-10-12, 2026-12-30. */
afterEach(() => {
  vi.restoreAllMocks();
});

describe('opening the window from the tray', () => {
  it('asks which sheet and which classes', async () => {
    const world = table();
    await world.open();
    expect(world.text()).toContain('Dual class');
    const sheet = world.doc.getElementById('tongs-dual-class-sheet') as HTMLSelectElement;
    expect([...sheet.options].map((option) => option.textContent)).toEqual([
      'Kibwe',
      'A character',
    ]);
    expect(world.text()).toContain('Wizard');
  });

  it('says so when the player has no sheet of their own, or there are no classes', async () => {
    const none = table({ sheets: 0 });
    await none.open();
    expect(none.text()).toContain('You have no character sheet of your own');
    const few = table({ classes: ['Fighter'] });
    await few.open();
    expect(few.text()).toContain('Ask your GM to switch on');
  });
});

describe('asking for two classes', () => {
  it('puts both on the sheet at once, with no GM online and nothing left waiting', async () => {
    const world = table();
    await world.ask();
    expect(world.items.map((item) => item.name)).toEqual(['Fighter - Wizard']);
    const done = 'Kibwe is now a Fighter - Wizard.';
    expect(world.text()).toContain(done);
    expect(world.info).toHaveBeenCalledExactlyOnceWith(done);
    expect(world.me.setFlag).not.toHaveBeenCalled();
  });

  /** ⛔ PF2e asks the class's choices while it is added, in windows this one would cover. */
  it('has closed the window while PF2e adds the class', async () => {
    let during = 'never added';
    const world = table({
      create: async () => {
        during = world.text();
        return Promise.resolve();
      },
    });
    await world.ask();
    expect(during).toBe('');
    expect(world.text()).toContain('PF2e would not add the Fighter - Wizard class to Kibwe.');
    expect(world.info).not.toHaveBeenCalled();
  });

  it('uses the world system for the picture, and an id of its own without randomUUID', async () => {
    const world = table({ system: 'sf2e', crypto: false });
    await world.ask();
    expect(world.create).toHaveBeenCalledWith('Item', [
      expect.objectContaining({ img: 'systems/sf2e/icons/spells/guidance.webp' }),
    ]);
    expect(world.items[0]?.getFlag('tongs-browser', 'dualClassFor')).toMatch(/^\d+-/);
  });

  it('refuses a second dual class on the same sheet', async () => {
    const world = table();
    await world.ask();
    world.press('OK');
    await world.open();
    world.choose('second', W);
    /* A second ask is a new request, so it is not mistaken for the first one again. */
    world.items[0]!.getFlag = () => 'earlier';
    world.press('Give both classes');
    await settle();
    expect(world.text()).toContain('No dual class this time');
    expect(world.create).toHaveBeenCalledOnce();
  });

  it('refuses a class it cannot load, or that is not a document with a source', async () => {
    const found = [
      null,
      { name: 'Wizard' },
      { toObject: () => ({ system: {} }) },
      { name: 'W', toObject: () => ({}) },
      { name: 'W', toObject: () => ({ system: {} }) },
    ];
    for (const fromUuid of [undefined, ...found.map((each) => async () => Promise.resolve(each))]) {
      const world = table({ fromUuid });
      await world.ask();
      expect(world.text()).toContain('could not find that class');
      expect(world.create).not.toHaveBeenCalled();
    }
  });

  it('shows and logs the error when adding it throws, whatever was thrown', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    for (const thrown of [new Error('socket closed'), 'odd']) {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
      const world = table({ create: async () => Promise.reject(thrown) });
      await world.ask();
      const text = thrown instanceof Error ? thrown.message : thrown;
      expect(world.text()).toContain(text);
      expect(warn).toHaveBeenCalledWith(`Dual class failed: ${text}`);
    }
  });
});
