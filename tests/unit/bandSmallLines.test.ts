import { describe, expect, it, vi } from 'vitest';

import { BandReporter } from '../../src/bands/BandReporter.js';
import type { BandPorts } from '../../src/bands/BandReporter.js';
import type { BandCause } from '../../src/bands/bandCause.js';
import type { BandSubject } from '../../src/bands/bandSubject.js';
import type { BandPost } from '../../src/bands/CooClient.js';

/**
 * A hit that leaves the band where it was, and the small line it becomes. Written 2026-12-07.
 *
 * ⛔ DECIDED WITH LEWIS: the combat topic hears that something happened even inside the same band, in
 * words only, and only when players can see what did it. COO renders that line, so what is locked here
 * is the CONTRACT Tongs owes it: `announce: false` WITH the public cause, and never the cause without
 * the cause being visible. The numbers the post still carries are the GM's DM alone.
 */
const subject = (hp: number): BandSubject => ({
  tokenUuid: 'Scene.S.Token.G',
  name: 'Goblin',
  segments: Math.ceil((hp * 10) / 28),
  word: 'Bloodied',
  hp,
  maxHp: 28,
  image: null,
});
const HP_CHANGE = { system: { attributes: { hp: { value: 1 } } } };

const visible = (text: string) => ({
  text,
  attacker: { name: 'Lai', image: null, player: true },
  item: null,
});

const harness = (cause: BandCause) => {
  const posts: BandPost[] = [];
  const current = { value: [subject(28)] };
  const ports: BandPorts = {
    role: () => 'act',
    fullGm: () => true,
    campaign: () => ({ kind: 'one', code: 'C06' }),
    readFor: () => ({ subjects: current.value, skips: [] }),
    combatSubjects: () => current.value,
    post: (_campaign, post) => {
      posts.push(post);
      return Promise.resolve('sent');
    },
    causeFor: () => Promise.resolve(cause),
    warn: vi.fn(),
  };
  const reporter = new BandReporter(ports);
  reporter.seed();
  return { reporter, posts, current };
};

describe('a hit inside the same band', () => {
  it('carries the visible cause without announcing, so its small line can be posted', async () => {
    const { reporter, posts, current } = harness({
      gm: 'Cutlass from Lai',
      shown: visible('Cutlass from Lai'),
    });

    current.value = [subject(26)];
    await reporter.onActorUpdated({}, HP_CHANGE);

    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      announce: false,
      publicCause: 'Cutlass from Lai',
      cause: 'Cutlass from Lai',
      hp: 26,
    });
  });

  /* ⛔ With no visible cause the band rule stays absolute: the GM's DM, and nothing public. */
  it('sends nothing public when players cannot see what did it, only the GM DM', async () => {
    const { reporter, posts, current } = harness({
      gm: 'Lower Spears from Skeleton Infantry',
      shown: null,
    });

    current.value = [subject(26)];
    await reporter.onActorUpdated({}, HP_CHANGE);

    expect(posts).toHaveLength(1);
    expect(posts[0]?.announce).toBe(false);
    expect(posts[0]?.cause).toBe('Lower Spears from Skeleton Infantry');
    expect(posts[0]).not.toHaveProperty('publicCause');
  });

  it('heals the same way, named as healing', async () => {
    const { reporter, posts, current } = harness({
      gm: 'healed by Heal from Kyra',
      shown: visible('healed by Heal from Kyra'),
    });

    current.value = [subject(27)];
    await reporter.onActorUpdated({}, HP_CHANGE);

    expect(posts[0]).toMatchObject({
      announce: false,
      publicCause: 'healed by Heal from Kyra',
    });
  });

  /* ⛔ A band that moved is a band card, never the small line, cause and all. */
  it('leaves a band change as a band card carrying the cause', async () => {
    const { reporter, posts, current } = harness({
      gm: 'Cutlass from Lai',
      shown: visible('Cutlass from Lai'),
    });

    current.value = [subject(17)];
    await reporter.onActorUpdated({}, HP_CHANGE);

    expect(posts[0]).toMatchObject({
      announce: true,
      publicCause: 'Cutlass from Lai',
      previousHp: 28,
    });
  });
});
