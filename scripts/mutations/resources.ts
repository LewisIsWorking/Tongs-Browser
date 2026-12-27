import type { RecordedMutation } from './shape.ts';

/**
 * Resource tracking's mutations. Added 2026-11-29.
 *
 * Each is a rule whose loss still records, just wrongly: every change once per browser on the world, a
 * change removed from the character before COO kept it, or a ledger that grows with no end.
 */
export const RESOURCE_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/resources/ResourceWatch.ts',
    find: 'me === null || userId !== me',
    replace: 'me === null',
    defect: 'every browser on the world records a change, not only the one that made it',
    tests: ['tests/unit/resourceLogWiring.test.ts'],
  },
  {
    file: 'src/resources/ResourceSender.ts',
    find: "        } else if (outcome !== 'sent') {",
    replace: "        } else if (outcome === 'signed-out') {",
    defect:
      'a change COO could not keep yet (a failure, or COO not updated) is removed from the character and lost',
    tests: ['tests/unit/resourceLogWiring.test.ts', 'tests/unit/resourceLogEdges.test.ts'],
  },
  {
    file: 'src/resources/resourceLedger.ts',
    find: 'return excess > 0 ?',
    replace: 'return excess > 1000000 ?',
    defect: 'a world nobody opens as GM grows each character by every change, forever',
    tests: ['tests/unit/resourceLedger.test.ts', 'tests/unit/resourceLogEdges.test.ts'],
  },
];
