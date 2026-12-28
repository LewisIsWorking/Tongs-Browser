import { vi } from 'vitest';

import { startHpCheck } from '../../../src/hpcheck/startHpCheck.js';
import type { HpCheckGlobals } from '../../../src/hpcheck/startHpCheck.js';

/** Vladimir at a table with one GM, for the HP check: hits, undos and hand edits as PF2e fires them. */
const UUID = 'Actor.V';
const MARK = { flags: { pf2e: { appliedDamage: { isReverted: true } } } };

export function table(options: { gms?: { id: string }[]; stamina?: boolean; type?: string } = {}) {
  const heard = new Map<string, (...args: unknown[]) => void>();
  const create = vi.fn<(data: object) => undefined>();
  const vladimir = {
    uuid: UUID,
    name: 'Vladimir <b>',
    type: options.type ?? 'character',
    flags: {} as Record<string, Record<string, unknown>>,
    system: {
      attributes: {
        hp: { value: 63, max: 129, ...(options.stamina ? { sp: { value: 0, max: 10 } } : {}) },
      },
    },
  };
  const contents: object[] = [];
  const lewis = { id: 'gm', role: 4, isGM: true, name: 'lewis' };
  const globals = {
    game: {
      user: lewis as { id: string; role: number; isGM: boolean; name?: string },
      users: { activeGM: lewis },
      system: { id: 'pf2e' } as { id: string } | undefined,
      messages: { contents },
    },
    fromUuidSync: () => vladimir as never,
    ChatMessage: { create, getWhisperRecipients: () => options.gms ?? [{ id: 'gm' }] },
  };
  startHpCheck(
    { on: (name, fn) => heard.set(name, fn as (...args: unknown[]) => void).size },
    globals as HpCheckGlobals
  );
  const setHp = (value: number, how: object = {}, by = 'lewis') => {
    globals.game.user.name = by;
    const changes = { system: { attributes: { hp: { value } } } } as {
      flags?: Record<string, Record<string, unknown>>;
    };
    heard.get('preUpdateActor')?.(vladimir, changes, how);
    vladimir.system.attributes.hp.value = value;
    Object.assign(vladimir.flags, changes.flags);
    heard.get('updateActor')?.(vladimir, changes, how);
  };
  const hit = (amount: number) => {
    setHp(vladimir.system.attributes.hp.value - amount);
    const card = {
      id: 'card',
      timestamp: Date.now(),
      visible: true,
      flags: {
        pf2e: {
          appliedDamage: {
            uuid: UUID,
            updates: [{ path: 'system.attributes.hp.value', value: amount }],
          },
        },
      },
    };
    contents.push(card);
    return card;
  };
  const undo = (amount: number) => {
    setHp(vladimir.system.attributes.hp.value + amount, { damageUndo: true });
  };
  const mark = (card: object, changes: object = MARK) =>
    heard.get('updateChatMessage')?.(card, changes);
  /* Past the moment PF2e would have marked the card. ⚠️ Needs fake timers. */
  const wait = () => vi.advanceTimersByTime(10_000);
  return { heard, vladimir, globals, create, setHp, hit, undo, mark, wait };
}
