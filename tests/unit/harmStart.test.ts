import { describe, expect, it, vi } from 'vitest';

import { startFeatures } from '../../src/StartFeatures.js';
import type { FeatureParts } from '../../src/StartFeatures.js';
import { startHelperCall } from '../../src/helper/startHelperCall.js';
import { startResourceLog } from '../../src/resources/startResourceLog.js';

/** With no GM online, a harm charge still reaches the combat topic: the helper is called, and sends. 2026-12-27. */
const { summon, flush } = vi.hoisted(() => ({
  summon: vi.fn(async () => Promise.resolve()),
  flush: vi.fn(async () => Promise.resolve()),
}));
vi.mock('../../src/helper/startHelperCall.js', () => ({
  startHelperCall: vi.fn(() => ({ summon })),
}));
vi.mock('../../src/resources/startResourceLog.js', () => ({
  startResourceLog: vi.fn(() => ({ flush, harmWaiting: () => ["Selenor's harm charges"] })),
}));

describe('a harm charge with no GM online', () => {
  it('calls the helper, keeps it while charges wait, and sends them once its key arrives', async () => {
    const client = { call: vi.fn(), pending: 0, useVisitKey: vi.fn() };
    startFeatures({
      deck: { deck: true },
      hooks: { on: vi.fn(), once: vi.fn(), off: vi.fn(), callAll: vi.fn() },
      settings: { register: vi.fn(), get: vi.fn(), set: vi.fn() },
      globals: globalThis,
      document: { nodeType: 9, addEventListener: vi.fn() },
      client,
    } as unknown as FeatureParts);

    const harmKept = vi.mocked(startResourceLog).mock.calls[0]![3]!;
    harmKept();
    expect(summon).toHaveBeenCalledOnce();
    /* COO down: the call fails quietly. */
    summon.mockRejectedValueOnce(new Error('COO is down'));
    harmKept();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const args = vi.mocked(startHelperCall).mock.calls[0]!;
    expect(args[5]?.()).toEqual(["Selenor's harm charges"]);
    expect(flush).not.toHaveBeenCalled();
    args[8]?.('k3y');
    expect(client.useVisitKey).toHaveBeenCalledWith('k3y');
    expect(flush).toHaveBeenCalledOnce();
  });
});
