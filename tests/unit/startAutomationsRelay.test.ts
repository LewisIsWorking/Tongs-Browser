import { describe, expect, it } from 'vitest';

import { RELAY_FLAG } from '../../src/helper/automationsRelay.js';
import { replayRelays, startReplayRelays } from '../../src/helper/replayRelays.js';
import { startAutomationsRelay } from '../../src/helper/startAutomationsRelay.js';
import { CHANNEL, NOW, entry, user, world } from './support/relayWorld.js';

/** Starting the relay: replay at start and on a user's new kept list, and wiring the store to the socket. */
describe('starting', () => {
  it('replays at start and when a user stores more, not on other user updates', async () => {
    const ryo = user('Ryo', [entry('a')]);
    const { globals, listeners } = world([ryo]);
    const handlers: Record<string, (...args: unknown[]) => unknown> = {};
    const hooks = {
      on: (name: string, fn: (...args: never[]) => unknown) => (handlers[name] = fn as never),
    };
    startReplayRelays(hooks, globals, () => NOW);
    await replayRelays(globals, () => NOW);
    expect(listeners[0]).toHaveBeenCalledTimes(1);

    handlers['updateUser']?.({}, { flags: { 'tongs-browser': { other: 1 } } });
    handlers['updateUser']?.({}, null);
    await replayRelays(globals, () => NOW);
    expect(listeners[0]).toHaveBeenCalledTimes(1);

    ryo.value = [entry('z')];
    handlers['updateUser']?.({}, { flags: { 'tongs-browser': { [RELAY_FLAG]: [entry('z')] } } });
    await replayRelays(globals, () => NOW);
    expect(listeners[0]).toHaveBeenCalledTimes(2);
  });

  it('logs a failed clear and keeps going: the next replay still runs', async () => {
    const ryo = user('Ryo', [entry('a')]);
    ryo.unsetFlag.mockRejectedValueOnce(new Error('offline'));
    const { globals, listeners } = world([ryo]);
    startReplayRelays({ on: () => 0 }, globals, () => NOW);
    await expect(replayRelays(globals, () => NOW)).resolves.toBe(1);
    expect(listeners[0]).toHaveBeenCalledTimes(2);
    expect(ryo.value).toBeUndefined();
  });

  it('wires the store to the socket and the user, keeping only while no GM is online', async () => {
    const me = user('Ryo', undefined);
    const sent: unknown[] = [];
    const game = {
      user: me,
      users: { activeGM: null as unknown, contents: [me] },
      socket: { emit: (...args: unknown[]) => sent.push(args) },
    };
    const store = startAutomationsRelay({ on: () => 0 }, { game });
    game.socket.emit(CHANNEL, { type: 'x' });
    await store.settled();
    expect(sent).toHaveLength(1);
    expect(me.setFlag).toHaveBeenCalledTimes(1);

    game.users.activeGM = { id: 'gm' };
    game.socket.emit(CHANNEL, { type: 'y' });
    await store.settled();
    expect(me.setFlag).toHaveBeenCalledTimes(1);

    const bare = startAutomationsRelay({ on: () => 0 }, {});
    bare.offer(CHANNEL, {});
    await expect(bare.settled()).resolves.toBeUndefined();
  });
});
