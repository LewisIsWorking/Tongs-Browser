import { describe, expect, it } from 'vitest';

import { NOT_DEPLOYED } from '../../src/bands/HpLogReporter.js';
import type { BandCause } from '../../src/bands/bandCause.js';
import { buildHpLogReporter, daichi, OUTAGE_WARNING } from './support/hpLogHarness.js';

/** Every HP and Stamina change on a player character, recorded in ComeOnOverUno. Added 2026-10-17. */
describe('the HP log', () => {
  it('records a manual Stamina edit with both values, the time and "manual change"', async () => {
    const { log, posts, change } = buildHpLogReporter({ actors: [daichi(40, 35)] });
    log.seed();

    await change(daichi(40, 8), { sp: { value: 8 } });

    expect(posts).toEqual([
      [
        'C06',
        {
          changeId: 'change-1',
          actorId: 'daichi',
          name: 'Daichi Kenshin',
          hpBefore: 40,
          hpAfter: 40,
          maxHp: 40,
          spBefore: 35,
          spAfter: 8,
          maxSp: 35,
          reason: 'manual change',
          at: '2026-09-01T19:30:00.000Z',
        },
      ],
    ]);
  });

  it('records rises too: Stamina restored, and healing with its source', async () => {
    const healed: BandCause = {
      gm: 'healed by Heal from Kyra',
      shown: {
        text: 'healed by Heal from Kyra',
        item: 'Heal',
        attacker: { name: 'Kyra' } as never,
      },
    };
    const { log, posts, change } = buildHpLogReporter({
      actors: [daichi(20, 8)],
      cause: healed,
    });
    log.seed();

    await change(daichi(30, 35), { value: 30, sp: { value: 35 } });

    expect(posts[0]?.[1]).toMatchObject({ hpBefore: 20, hpAfter: 30, spBefore: 8, spAfter: 35 });
    expect(posts[0]?.[1].reason).toBe('healed by Heal from Kyra');
  });

  it('records a character first seen mid-change with no "before", rather than a guess', async () => {
    const { posts, change } = buildHpLogReporter();

    await change(daichi(31, 0), { value: 31 });

    expect(posts[0]?.[1]).not.toHaveProperty('hpBefore');
    expect(posts[0]?.[1]).not.toHaveProperty('spBefore');
    expect(posts[0]?.[1]).toMatchObject({ hpAfter: 31, spAfter: 0 });
  });

  it("remembers in every browser but records only in the acting GM's", async () => {
    const { log, posts, change } = buildHpLogReporter({
      actors: [daichi(40, 35)],
      role: 'leave',
    });
    log.seed();

    await change(daichi(40, 8), { sp: { value: 8 } });

    expect(posts).toEqual([]);
  });

  it('ignores enemies, updates that touch no pool, and updates that change nothing', async () => {
    const { log, posts, change } = buildHpLogReporter({ actors: [daichi(40, 35)] });
    log.seed();

    await change({ ...daichi(10, 0), type: 'npc' }, { value: 10 });
    await log.onActorUpdated(daichi(40, 35), { name: 'Daichi' });
    await change(daichi(40, 35), { value: 40 });

    expect(posts).toEqual([]);
  });

  it('tells the GM once when a character has no campaign, and records nothing', async () => {
    const { posts, warnings, change } = buildHpLogReporter({
      choice: { kind: 'none', characters: ['Daichi Kenshin'] },
    });

    await change(daichi(30, 0), { value: 30 });
    await change(daichi(20, 0), { value: 20 });

    expect(posts).toEqual([]);
    expect(warnings).toEqual([
      "Tongs Browser did not add Daichi Kenshin's HP change to their HP history: no party with a Path Wars campaign lists them. Add them to one.",
    ]);
  });

  it('tells the GM once that the server is not updated yet, and keeps the changes', async () => {
    const { posts, warnings, pending, change } = buildHpLogReporter({ outcome: 'not-deployed' });

    await change(daichi(30, 0), { value: 30 });
    await change(daichi(20, 0), { value: 20 });

    expect(posts).toHaveLength(2);
    expect(pending.size()).toBe(2);
    expect(warnings).toEqual([NOT_DEPLOYED]);
  });

  it('sends a change made during a COO deploy once COO is back', async () => {
    const { log, posts, pending, warnings, change } = buildHpLogReporter({
      outcome: (attempt) => (attempt === 1 ? 'not-deployed' : 'sent'),
    });

    await change(daichi(30, 0), { value: 30 });
    expect(pending.size()).toBe(1);

    await log.flush();

    expect(posts).toHaveLength(2);
    expect(posts[0]?.[1]).toEqual(posts[1]?.[1]);
    expect(pending.size()).toBe(0);
    expect(warnings).toEqual([NOT_DEPLOYED]);
  });

  it('sends the same change id on every retry', async () => {
    const { log, posts, change } = buildHpLogReporter({
      outcome: (attempt) => (attempt === 1 ? 'failed' : 'sent'),
    });

    await change(daichi(30, 0), { value: 30 });
    await log.flush();

    expect(posts).toHaveLength(2);
    expect(posts[0]?.[1].changeId).toBe('change-1');
    expect(posts[1]?.[1].changeId).toBe(posts[0]?.[1].changeId);
    expect(posts[1]?.[1].at).toBe(posts[0]?.[1].at);
  });

  it('warns once per outage, not once per change', async () => {
    let failing = true;
    const { log, warnings, change } = buildHpLogReporter({
      outcome: () => (failing ? 'failed' : 'sent'),
    });

    await change(daichi(30, 0), { value: 30 });
    await change(daichi(20, 0), { value: 20 });

    expect(warnings).toEqual([OUTAGE_WARNING]);

    failing = false;
    await log.flush();
    failing = true;
    await change(daichi(10, 0), { value: 10 });

    expect(warnings).toEqual([OUTAGE_WARNING, OUTAGE_WARNING]);
  });

  it('keeps changes on a 403 and tells the GM once', async () => {
    const { posts, pending, warnings, change } = buildHpLogReporter({ outcome: 'forbidden' });

    await change(daichi(30, 0), { value: 30 });
    await change(daichi(20, 0), { value: 20 });

    expect(posts[0]?.[1].changeId).toBe('change-1');
    expect(pending.size()).toBe(2);
    expect(warnings).toEqual([
      'COO will not let this sign-in record HP changes in C06. Tongs Browser keeps them and tries again.',
    ]);
  });
});
