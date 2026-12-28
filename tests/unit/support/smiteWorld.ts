import { vi } from 'vitest';

import type { SmiteGlobals } from '../../../src/smite/smiteTypes.js';

/**
 * A cleric with a rank 7 font, an axe and an undead target, 2026-12-27. The shapes are PF2e 8.7.2's, read from its
 * source; the numbers are made up.
 */
export interface SmiteWorldOptions {
  readonly font?: number;
  readonly prepared?: boolean;
  readonly flexible?: boolean;
  readonly target?: { readonly mode?: string; readonly voidHealing?: boolean };
  readonly feats?: readonly string[];
  /** Wears PF1e's Phylactery of Positive Channeling, which must count for nothing. */
  readonly phylactery?: boolean;
  readonly last?: number;
  /** What the window hands back; null is Cancel. */
  readonly answer?: Readonly<Record<string, string>> | null;
  readonly sure?: boolean;
  /** PF2e's roll window closed. */
  readonly closed?: boolean;
}

interface WaitingEffect {
  readonly data: {
    readonly system: { readonly rules: readonly Readonly<Record<string, unknown>>[] };
  };
  readonly flags: unknown;
  delete: () => Promise<void>;
}

export const ANSWER = { weapon: '0', actions: '2', font: '0', type: 'spell', map: '0' };

export function smiteWorld(options: SmiteWorldOptions = {}) {
  const effects: WaitingEffect[] = [];
  const log: string[] = [];
  const slot = options.prepared
    ? { value: 2, prepared: [{ id: 'heal', expended: true }, { id: 'heal' }, { id: 'harm' }] }
    : { value: options.font ?? 1, prepared: [] };
  const entry = {
    id: 'font',
    name: 'Font',
    statistic: { dc: { value: 32 } },
    system: {
      prepared: {
        value: options.prepared ? 'prepared' : 'spontaneous',
        flexible: options.flexible ?? false,
      },
      slots: { slot7: slot },
    },
    update: vi.fn(async () => Promise.resolve()),
    setSlotExpendedState: vi.fn(async () => Promise.resolve()),
  };
  const attack = vi.fn<(options: object) => Promise<unknown>>(async () => {
    log.push(`attack with ${String(effects.length)} waiting`);
    return Promise.resolve(options.closed === true ? null : { total: 30 });
  });
  const feats = options.feats ?? ['channel-smite', 'healing-hands'];
  const gear = {
    flags: {},
    type: 'equipment',
    name: 'Phylactery of Positive Channeling (+2D6 To Undead!)',
    system: { equipped: { carryType: 'worn' } },
  };
  const spell = (id: string, location: string) => ({
    id,
    slug: id,
    system: { location: { value: location } },
  });
  const smiter = {
    name: 'Cleric',
    isOwner: true,
    flags: { 'tongs-browser': { channelSmiteAt: options.last } },
    get items() {
      return [
        ...feats.map((slug) => ({ type: 'feat', slug, name: slug, flags: {} })),
        ...(options.phylactery === true ? [gear] : []),
        ...effects,
      ];
    },
    itemTypes: {
      spellcastingEntry: [{ id: 'main', name: 'Divine Spells', system: { slots: {} } }, entry],
      spell: [spell('heal', 'font'), spell('harm', 'font'), spell('heal', 'main')],
    },
    system: {
      actions: [
        {
          type: 'strike',
          ready: true,
          item: { id: 'axe', name: 'Axe & <Shield>', isMelee: true },
          variants: [{ roll: attack }, { roll: attack }, { roll: attack }],
        },
        { type: 'strike', ready: true, item: { id: 'bow', name: 'Bow', isMelee: false } },
        { type: 'strike', ready: false, item: { id: 'mace', name: 'Mace', isMelee: true } },
      ],
    },
    update: vi.fn(async () => Promise.resolve()),
    createEmbeddedDocuments: vi.fn(async (_type: string, [data]: readonly object[]) => {
      const effect: WaitingEffect = {
        ...(data as { flags: unknown }),
        data: data as WaitingEffect['data'],
        delete: vi.fn(async () => {
          effects.splice(effects.indexOf(effect), 1);
          return Promise.resolve();
        }),
      };
      effects.push(effect);
      return Promise.resolve([effect]);
    }),
  };
  const target = {
    name: 'The <Cleaver>',
    actor: {
      modeOfBeing: options.target?.mode ?? 'undead',
      system: { attributes: { hp: { negativeHealing: options.target?.voidHealing ?? false } } },
    },
  };
  const formulas: string[] = [];
  const rolled = vi.fn<(data: { flavor: string }) => Promise<void>>(async () => Promise.resolve());
  class Roll {
    total = 45;
    constructor(formula: string) {
      formulas.push(formula);
    }
    async evaluate() {
      return Promise.resolve(this);
    }
    async toMessage(data: { flavor: string }) {
      return rolled(data);
    }
  }
  const warn = vi.fn();
  const create = vi.fn<(data: { content: string }) => Promise<void>>(async () => Promise.resolve());
  const wait = vi.fn<(options: { content: string }) => Promise<unknown>>(async () =>
    Promise.resolve(options.answer === undefined ? ANSWER : options.answer)
  );
  const confirm = vi.fn(async () => Promise.resolve(options.sure ?? false));
  const chat = { getSpeaker: () => ({ alias: 'Cleric' }), create };
  const globals = {
    game: { user: { id: 'me', targets: new Set([target]) }, time: { worldTime: 10_000 } },
    canvas: { tokens: { controlled: [{ actor: smiter }] } },
    ui: { notifications: { warn } },
    foundry: {
      applications: { api: { DialogV2: { wait, confirm } } },
      dice: { Roll },
      utils: { randomID: () => 'run1' },
    },
    ChatMessage: chat,
  };
  return {
    globals: globals as unknown as SmiteGlobals,
    loose: globals,
    smiter,
    target,
    entry,
    attack,
    effects,
    formulas,
    rolled,
    warn,
    create,
    wait,
    confirm,
    log,
  };
}
