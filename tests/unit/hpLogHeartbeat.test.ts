import { describe, expect, it, vi } from 'vitest';

import type { SharedBandPorts } from '../../src/bands/bandPorts.js';
import { ActivityLog } from '../../src/bands/activityLog.js';
import { buildHpLog } from '../../src/bands/startHpLog.js';
import { FIRST_REPORT_MS, STATUS_PATH } from '../../src/bands/tongsStatus.js';

/** The heartbeat the HP log starts must keep CooClient's `this` binding. Added 2026-12-27. */
class BoundClient {
  public readonly sent: [string, object][] = [];

  public call(): Promise<'signed-out'> {
    return Promise.resolve('signed-out');
  }

  /** Like CooClient.tell, this method needs its own `this` to reach the network. */
  public tell(path: string, body: object): Promise<number> {
    this.sent.push([path, body]);
    return Promise.resolve(204);
  }
}

describe('the heartbeat the HP log starts', () => {
  it('posts the status through a client whose tell uses this', () => {
    vi.useFakeTimers();
    try {
      const client = new BoundClient();
      const shared: SharedBandPorts = {
        role: () => 'act',
        campaign: () => ({ kind: 'one', code: 'C06' }),
        causeFor: () => Promise.resolve({ gm: 'manual change', shown: null }),
        warn: () => undefined,
      };
      buildHpLog(
        {
          game: {
            world: { id: 'C06' },
            user: { id: 'gm', role: 4 },
            users: { activeGM: { id: 'gm', role: 4 } },
            modules: { get: () => ({ version: '0.77.0' }) },
          },
        },
        client,
        shared,
        undefined,
        {
          log: new ActivityLog(() => 0),
          signedIn: () => false,
          version: () => '0.77.0',
          every: (run, ms) => setInterval(run, ms),
          later: (run, ms) => setTimeout(run, ms),
        }
      );

      vi.advanceTimersByTime(FIRST_REPORT_MS);

      expect(client.sent.map(([path]) => path)).toEqual([STATUS_PATH]);
      expect(client.sent[0]?.[1]).toMatchObject({ world: 'C06', signedIn: false });
    } finally {
      vi.useRealTimers();
    }
  });
});
