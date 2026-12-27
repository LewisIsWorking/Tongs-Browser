import type { RecordedMutation } from './shape.ts';

/** Undone damage's mutations. Added 2026-12-27: each still posts something, only untrue or too much. */
export const DAMAGE_UNDO_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/bands/startDamageUndo.ts',
    find: "    if (ports.role() !== 'act' || !marksUndone(changes, systemId)) {",
    replace: "    if (ports.role() !== 'act') {",
    defect: 'every later edit of a damage card is told to the table as the hit being undone',
    tests: ['tests/unit/damageUndoRefusals.test.ts'],
  },
  {
    file: 'src/bands/startDamageUndo.ts',
    find: "  if ((actor as { type?: unknown } | null | undefined)?.type !== 'character') {",
    replace: '  if (actor === null) {',
    defect: "an enemy's exact damage and HP reach the combat topic when a hit on it is undone",
    tests: ['tests/unit/damageUndo.test.ts'],
  },
  {
    file: 'src/bands/PlayerHitReporter.ts',
    find: '    if (isUndo(options)) {',
    replace: '    if (false) {',
    defect: 'undoing healing is told to the table as damage nobody dealt',
    tests: ['tests/unit/damageUndo.test.ts'],
  },
  {
    file: 'src/bands/healthHistory.ts',
    find: '      return card?.actorUuid === actorUuid ? [{ message, card }] : [];',
    replace: '      return card !== null ? [{ message, card }] : [];',
    defect: "an enemy's damage amounts are listed in a player character's health history",
    tests: ['tests/unit/healthHistory.test.ts'],
  },
];
