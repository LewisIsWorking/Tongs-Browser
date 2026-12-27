import { vi } from 'vitest';

/** Selenor's sheet as measured 2026-12-27: Harm alone in a spontaneous entry, 6 of 7 rank 7 slots left. */
export const makeWarden = (over: { value?: number; max?: number; rank?: number } = {}) => {
  const { value = 6, max = 7, rank = 7 } = over;
  const slot = { value, max };
  const items: unknown[] = [];
  const actor = {
    id: 'PC',
    uuid: 'Actor.PC',
    name: 'Selenor',
    type: 'character',
    isOwner: true,
    items,
  };
  const entry = {
    id: 'grasp',
    uuid: 'Actor.PC.Item.grasp',
    name: 'Necromatic Grasp',
    type: 'spellcastingEntry',
    parent: actor as unknown,
    statistic: { dc: { value: 31 } } as { dc: { value: number } } | null,
    system: {
      prepared: { value: 'spontaneous' },
      slots: { slot1: { value: 0, max: 0 }, [`slot${String(rank)}`]: slot },
    },
    update: vi.fn((data: Record<string, number>) => {
      slot.value = Object.values(data)[0]!;
      return Promise.resolve();
    }),
  };
  const spell = (slug: string | null, traits: string[] = [], name = 'Harm') => ({
    type: 'spell',
    slug,
    name,
    system: { location: { value: 'grasp' }, traits: { value: traits } },
  });
  items.push({ type: 'feat', slug: 'toughness' }, entry, spell('harm'));
  return { actor, entry, items, slot, spell };
};

export const chat = () => {
  const create = vi.fn<(data: { content: string }) => Promise<void>>(() => Promise.resolve());
  return { create, getSpeaker: () => ({ alias: 'Selenor' }) };
};
