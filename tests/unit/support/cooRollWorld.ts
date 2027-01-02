import { vi } from 'vitest';

import type { CooRollGlobals, RollSettings } from '../../../src/coorolls/rollForCoo.js';

/** A world like C00 & C01's: two parties, an enemy, and PF2e's rolls answering what the test says. 2026-12-28. */
interface Being {
  type?: string;
  hp?: number;
  max?: number;
  rank?: number;
  feats?: string[];
  effects?: string[];
  token?: object | null;
  fear?: number | null;
}

export function being(name: string, over: Being = {}) {
  const hp = { value: over.hp ?? 50, max: over.max ?? 129 };
  const items = [
    ...(over.feats ?? []).map((slug) => ({ type: 'feat', slug })),
    ...(over.effects ?? []).map((slug) => ({ type: 'effect', slug })),
  ];
  const dice = {
    total: 31,
    outcome: 'success' as string | null,
    message: { id: 'check1' } as unknown,
  };
  const roll = vi.fn((options: { callback(...args: unknown[]): void }) => {
    options.callback({ total: dice.total }, dice.outcome, dice.message);
    return Promise.resolve({ total: dice.total } as { total: number } | null);
  });
  return {
    name,
    type: over.type ?? 'character',
    items,
    dice,
    roll,
    skills: {
      medicine: { label: 'Medicine', rank: over.rank ?? 3, roll },
      'necromancy-lore': { label: 'Necromancy Lore', rank: 3, roll },
    },
    saves: { will: { label: 'Will', roll } },
    getCondition: () => (over.fear === undefined ? null : { value: over.fear }),
    increaseCondition: vi.fn(() => Promise.resolve()),
    system: { details: { level: { value: 13 } }, attributes: { hp } },
    getActiveTokens: () => (over.token === null ? [] : [{ name }]),
    getTokenDocument: vi.fn(() => Promise.resolve({ name: `${name}'s prototype` })),
    applyDamage: vi.fn(({ damage }: { damage: number | { total: number } }) => {
      const amount = typeof damage === 'number' ? damage : damage.total;
      hp.value = Math.min(hp.max, hp.value - amount);
      return Promise.resolve();
    }),
    decreaseCondition: vi.fn(() => Promise.resolve()),
    createEmbeddedDocuments: vi.fn(() => Promise.resolve()),
  };
}

const party = (uuid: string, code: string, members: string[]) => ({
  type: 'party',
  uuid,
  name: code,
  getFlag: () => code,
  system: { details: { members: members.map((member) => ({ uuid: member })) } },
});

export function cooRollWorld(over: { role?: number; on?: boolean; healing?: number } = {}) {
  const beings: Record<string, ReturnType<typeof being>> = {
    selenor: being('Selenor'),
    cardigan: being('Cardigan Green (V3)', { feats: ['medic-dedication', 'continual-recovery'] }),
    vladimir: being('Vladimir', { hp: 63 }),
    riddle: being('Jorrik'),
    pet: being('Bones', { type: 'npc' }),
    cleaver: being('The Cleaver', { type: 'npc' }),
  };
  const formulas: string[] = [];
  const cards: Record<string, unknown>[] = [];
  class DamageRoll {
    public readonly total = over.healing ?? 49;
    public constructor(formula: string) {
      formulas.push(formula);
    }
    public alter(times: number) {
      return { total: Math.floor(this.total * times) };
    }
    public evaluate() {
      return Promise.resolve(this);
    }
    public toMessage(data: Record<string, unknown>) {
      cards.push(data);
      return Promise.resolve({ id: 'heal1' });
    }
  }
  const actors = Object.assign(
    [
      party('Actor.P0', 'C00', ['riddle']),
      party('Actor.P1', 'c01', ['selenor', 'cardigan', 'vladimir', 'pet', 'gone']),
    ],
    { party: undefined }
  );
  const stored = new Map<string, unknown>([['cooRolls', over.on ?? true]]);
  const settings: RollSettings = {
    register: vi.fn(),
    get: (_module, key) => stored.get(key),
    set: vi.fn((_module: string, key: string, value: unknown) => {
      stored.set(key, value);
      return Promise.resolve(value);
    }),
  };
  const immunity = { system: { duration: { value: 1, unit: 'hours' } } };
  const fromUuid = vi.fn(() =>
    Promise.resolve({ toObject: () => structuredClone(immunity) } as { toObject(): object } | null)
  );
  const globals = {
    game: { user: { role: over.role ?? 4, isGM: true }, actors },
    CONFIG: { Dice: { rolls: [{ name: 'Roll' }, DamageRoll] } },
    ChatMessage: {
      getSpeaker: () => ({ alias: 'speaker' }),
      create: vi.fn((data: Record<string, unknown>) => {
        cards.push(data);
        return Promise.resolve({ id: 'note1' });
      }),
    },
    fromUuid,
    fromUuidSync: (uuid: string) => beings[uuid] ?? null,
  };
  return {
    globals: globals as unknown as CooRollGlobals,
    raw: globals,
    settings,
    stored,
    beings,
    formulas,
    cards,
    fromUuid,
  };
}
