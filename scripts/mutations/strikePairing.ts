import type { RecordedMutation } from './shape.ts';

/**
 * Which attack a strike's damage belongs to. Split out 2026-12-13 from C05, where Illiani's Flurry of Blows
 * rolled a hit and a miss before the damage and the damage paired with the miss. Each defect here still
 * applies some damage, so the card looks handled either way.
 */
export const STRIKE_PAIRING_MUTATIONS: readonly RecordedMutation[] = [
  {
    /* ⛔ Measured: a missed attack's card still rolls damage recorded as success. */
    file: 'src/automation/validateStrike.ts',
    find: '  const hits = attacks.filter((each) => each.outcome !== null && HITS.includes(each.outcome));',
    replace: '  const hits = attacks.filter((each) => each.outcome !== null);',
    defect: 'damage rolled after a miss is applied to the enemy automatically',
    tests: ['tests/unit/validateStrike.test.ts', 'tests/unit/autoApply.test.ts'],
  },
  {
    file: 'src/automation/validateStrike.ts',
    find: '      spent.add(used.id);',
    replace: '      void used;',
    defect: 'one hit followed by two damage rolls has both applied to the enemy',
    tests: ['tests/unit/validateStrike.test.ts', 'tests/unit/validateStrikeTwoAttacks.test.ts'],
  },
];
