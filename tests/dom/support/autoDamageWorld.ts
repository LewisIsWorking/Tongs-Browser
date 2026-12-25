import { vi } from 'vitest';

import { AUTO_DAMAGE_SETTING, startAutoDamage } from '../../../src/automation/startAutoDamage.js';

/**
 * A GM's world for rolling a Strike's damage when it hits, every button press recorded. Extracted 2026-12-25.
 * The card is PF2e 8.7.2's `chat/check/roll.hbs`, whose buttons PF2e's `ChatCards` listens to directly. A
 * setting nobody registered throws, as Foundry's does.
 */
const CARD = `<div class="message-buttons" data-identifier="abc.rapier.melee">
  <button data-action="strike-damage" data-outcome="success">Damage</button>
  <button data-action="strike-damage" data-outcome="critical-success">Critical</button></div>`;

interface Press {
  message: string;
  outcome: string | undefined;
  shift: boolean;
  ctrl: boolean;
  attached: boolean;
}

export function autoDamageWorld(
  options: { card?: string; dialogs?: boolean; settings?: object } = {}
) {
  const presses: Press[] = [];
  const values: Record<string, unknown> = { [AUTO_DAMAGE_SETTING]: 'gm', ...options.settings };
  const message = (id: string) => ({
    async renderHTML(this: unknown) {
      const card = document.createElement('li');
      card.innerHTML = options.card ?? CARD;
      for (const button of card.querySelectorAll('button')) {
        button.addEventListener('click', (event) => {
          presses.push({
            message: id,
            outcome: button.dataset['outcome'],
            shift: event.shiftKey,
            ctrl: event.ctrlKey,
            attached: button.isConnected,
          });
        });
      }
      return Promise.resolve(card);
    },
  });
  const settings = {
    register: vi.fn(),
    get: (_namespace: string, key: string) => {
      if (!(key in values)) {
        throw new Error(`${key} is not a registered game setting`);
      }
      return values[key];
    },
  };
  const globals = {
    game: {
      user: { id: 'gm', isGM: true, settings: { showDamageDialogs: options.dialogs ?? false } },
      system: { id: 'pf2e' },
      modules: {
        get: (id: string) => (id === 'xdy-pf2e-workbench' ? { active: true } : undefined),
      },
      messages: { get: message },
    },
  };
  let created: (message: object) => void = () => undefined;
  const hooks = {
    on: (_name: string, fn: (...args: never[]) => unknown) => {
      created = fn as typeof created;
      return 1;
    },
  };
  startAutoDamage(hooks, settings, globals, document);
  const roll = (id: string, outcome = 'success', more: object = {}) => {
    created({
      id,
      author: { id: 'gm' },
      flags: { pf2e: { context: { type: 'attack-roll', outcome } } },
      ...more,
    });
  };
  return { presses, roll, settings, globals };
}
