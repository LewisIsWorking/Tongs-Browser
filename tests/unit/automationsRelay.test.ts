import { describe, expect, it, vi } from 'vitest';

import {
  MAX_AGE_MS,
  MAX_ENTRIES,
  RELAY_FLAG,
  RelayStore,
  readRelay,
  storable,
  storesRelay,
  wrapSocketEmit,
} from '../../src/helper/automationsRelay.js';
import type { RelayPorts, RelayUser } from '../../src/helper/automationsRelay.js';
import { queuedSomething } from '../../src/helper/startHelperCall.js';

/**
 * Keeping PF2e Automations' GM-only socket messages when no GM is online. 2026-12-01: Fierce Leopard's crit
 * on Dr. Nutty sent "apply the crushing effect" and "roll the flail save" to nobody, and both were lost.
 */
const CHANNEL = 'module.pf2e-automations';

function fakeUser(initial?: unknown): RelayUser & { value: unknown; writes: number } {
  const user = {
    value: initial,
    writes: 0,
    getFlag: (scope: string, key: string) =>
      scope === 'tongs-browser' && key === RELAY_FLAG ? user.value : undefined,
    setFlag: async (_scope: string, _key: string, value: unknown) => {
      await Promise.resolve();
      user.value = value;
      user.writes += 1;
    },
  };
  return user;
}

function setup(overrides: Partial<RelayPorts> = {}, user = fakeUser()) {
  let id = 0;
  let now = 1_000_000;
  const store = new RelayStore({
    gmOnline: () => false,
    user: () => user,
    now: () => now,
    newId: () => `id${String((id += 1))}`,
    ...overrides,
  });
  return { store, user, wait: (ms: number) => (now += ms) };
}

describe('keeping a message', () => {
  it('keeps a relayed channel with no GM online, as plain JSON with an id and time', async () => {
    const { store, user } = setup();
    store.offer(CHANNEL, {
      type: 'addItemToActor',
      payload: { actorId: 'Scene.x.Token.y.Actor.z' },
    });
    await store.settled();
    expect(user.value).toEqual([
      {
        id: 'id1',
        channel: CHANNEL,
        data: { type: 'addItemToActor', payload: { actorId: 'Scene.x.Token.y.Actor.z' } },
        at: 1_000_000,
      },
    ]);
  });

  it('keeps nothing while any GM, an Assistant included, is online to handle it live', async () => {
    const { store, user } = setup({ gmOnline: () => true });
    store.offer(CHANNEL, { type: 'x' });
    await store.settled();
    expect(user.writes).toBe(0);
  });

  it("ignores every other channel, Foundry's own and other modules'", async () => {
    const { store, user } = setup();
    store.offer('module.tongs-browser', { type: 'x' });
    store.offer('modifyDocument', {});
    store.offer(undefined, {});
    await store.settled();
    expect(user.writes).toBe(0);
  });

  it('keeps both messages a crit sends in the same tick, not just the last', async () => {
    const { store, user } = setup();
    store.offer(CHANNEL, { type: 'effect' });
    store.offer(CHANNEL, { type: 'save' });
    await store.settled();
    expect(readRelay(user.value).map((entry) => (entry.data as { type: string }).type)).toEqual([
      'effect',
      'save',
    ]);
  });

  it('drops entries older than the limit and keeps at most MAX_ENTRIES', async () => {
    const { store, user, wait } = setup();
    store.offer(CHANNEL, { n: 0 });
    await store.settled();
    wait(MAX_AGE_MS);
    for (let n = 1; n <= MAX_ENTRIES + 5; n += 1) {
      store.offer(CHANNEL, { n });
    }
    await store.settled();
    const kept = readRelay(user.value).map((entry) => (entry.data as { n: number }).n);
    expect(kept).toHaveLength(MAX_ENTRIES);
    expect(kept[0]).toBe(6);
    expect(kept).not.toContain(0);
  });

  it('skips a payload that cannot be stored, and survives a failed write', async () => {
    const cyclic: Record<string, unknown> = {};
    cyclic['self'] = cyclic;
    const broken = fakeUser();
    broken.setFlag = vi.fn(async () => Promise.reject(new Error('no')));
    const { store } = setup({}, broken);
    store.offer(CHANNEL, cyclic);
    store.offer(CHANNEL, { ok: true });
    await expect(store.settled()).resolves.toBeUndefined();
    expect(storable(cyclic)).toBeUndefined();
    expect(storable(undefined)).toBeUndefined();
    expect(storable(() => 1)).toBeUndefined();
  });

  it('keeps nothing with no user to write to', async () => {
    const { store } = setup({ user: () => undefined });
    store.offer(CHANNEL, { type: 'x' });
    await expect(store.settled()).resolves.toBeUndefined();
  });
});

describe('reading the kept list', () => {
  it('keeps only well-formed entries on a relayed channel', () => {
    const good = { id: 'a', channel: CHANNEL, data: null, at: 1 };
    expect(
      readRelay([
        good,
        { ...good, channel: 'module.other' },
        { id: 'b', channel: CHANNEL, at: 1 },
        null,
        'x',
      ])
    ).toEqual([good]);
    expect(readRelay('nope')).toEqual([]);
    expect(storesRelay({ [RELAY_FLAG]: [good] })).toBe(true);
    expect(storesRelay({ [RELAY_FLAG]: [] })).toBe(false);
    expect(storesRelay(undefined)).toBe(false);
  });

  it('counts as queued work, so the helper GM is called', () => {
    const good = { id: 'a', channel: CHANNEL, data: {}, at: 1 };
    expect(queuedSomething({ flags: { 'tongs-browser': { [RELAY_FLAG]: [good] } } })).toBe(true);
    expect(queuedSomething({ flags: { 'tongs-browser': { [`-=${RELAY_FLAG}`]: null } } })).toBe(
      false
    );
  });
});

describe('wrapping the socket', () => {
  it('still sends every message, offers each to the store, and wraps only once', async () => {
    const sent: unknown[][] = [];
    const socket = {
      emit: (...args: unknown[]) => {
        sent.push(args);
        return 'sent';
      },
    };
    const { store, user } = setup();
    expect(wrapSocketEmit(socket, store)).toBe(true);
    expect(wrapSocketEmit(socket, store)).toBe(false);
    expect(socket.emit(CHANNEL, { type: 'x' })).toBe('sent');
    socket.emit('modifyDocument', { a: 1 }, 'ack');
    await store.settled();
    expect(sent).toEqual([
      [CHANNEL, { type: 'x' }],
      ['modifyDocument', { a: 1 }, 'ack'],
    ]);
    expect(readRelay(user.value)).toHaveLength(1);
  });

  it('still sends when the relay check itself throws', () => {
    const socket = { emit: vi.fn<(...args: unknown[]) => string>(() => 'sent') };
    const { store } = setup({
      gmOnline: () => {
        throw new Error('users not ready');
      },
    });
    wrapSocketEmit(socket, store);
    expect(socket.emit(CHANNEL, {})).toBe('sent');
  });

  it('does nothing without a socket', () => {
    expect(wrapSocketEmit(null, setup().store)).toBe(false);
    expect(wrapSocketEmit(undefined, setup().store)).toBe(false);
  });
});
