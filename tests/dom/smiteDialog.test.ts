import { describe, expect, it } from 'vitest';

import { channelSmite } from '../../src/smite/channelSmite.js';
import { smiteWorld } from '../unit/support/smiteWorld.js';

/** Channel Smite's window read as a browser reads it, 2026-12-27: its own form, through its own button. */
interface Options {
  readonly content: string;
  readonly buttons: readonly { callback?(event: unknown, button: object): unknown }[];
}

const press = (w: ReturnType<typeof smiteWorld>, change: (form: HTMLFormElement) => void) => {
  w.wait.mockImplementationOnce(async (options) => {
    const { content, buttons } = options as unknown as Options;
    const form = document.createElement('form');
    form.innerHTML = content;
    change(form);
    return Promise.resolve(buttons[0]?.callback?.(null, { form }));
  });
};

const choose = (form: HTMLFormElement, name: string, value: string) => {
  form.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!.value = value;
};

describe("Channel Smite's window", () => {
  it('starts on the first weapon, 2 actions, Heal against undead and no penalty', async () => {
    const w = smiteWorld();
    press(w, () => undefined);
    expect(await channelSmite(w.globals)).toBe('smitten');
    expect(w.formulas).toEqual(['7d10 + 2d6']);
    expect(w.effects[0]?.data.system.rules[0]).toMatchObject({ value: 45, damageType: 'vitality' });
  });

  it('reads what was picked', async () => {
    const w = smiteWorld();
    press(w, (form) => {
      choose(form, 'actions', '1');
      choose(form, 'type', 'spirit');
    });
    await channelSmite(w.globals);
    expect(w.effects[0]?.data.system.rules[0]).toMatchObject({ value: 22, damageType: 'spirit' });
  });
});
