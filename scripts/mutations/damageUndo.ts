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
    find: '    return card?.actorUuid === actorUuid ? [{ message, card }] : [];',
    replace: '    return card !== null ? [{ message, card }] : [];',
    defect: "an enemy's damage amounts are listed in a player character's health history",
    tests: ['tests/unit/healthHistory.test.ts'],
  },
  {
    file: 'src/bands/startDamageUndo.ts',
    find: '    return subject === null || card.amount === 0',
    replace: '    return subject === null',
    defect:
      'the topic hears a hit on an enemy undone that it was never told of, so its temporary HP shows',
    tests: ['tests/unit/playerHitTemp.test.ts'],
  },
  {
    file: 'src/hpcheck/doubleHp.ts',
    find: '  if (undo?.undo !== true || card.amount === 0) {',
    replace: '  if (undo?.undo !== true) {',
    defect: 'undoing a hit Temporary HP soaked flags the HP of an earlier, correct undo',
    tests: ['tests/unit/doubleHp.test.ts'],
  },
  {
    file: 'src/hpcheck/startHpCheck.ts',
    find: '    if (found === null || chat?.create === undefined || gms.length === 0) {',
    replace: '    if (found === null || chat?.create === undefined) {',
    defect: "a note about a character's wrong HP is shown to every player when no GM is found",
    tests: ['tests/unit/hpCheck.test.ts'],
  },
  {
    file: 'src/hpcheck/doubleHp.ts',
    find: '    return index === -1;',
    replace: '    return true;',
    defect: 'ordinary healing is called a hand edit, so every undo after a heal is flagged',
    tests: ['tests/unit/doubleHp.test.ts'],
  },
];
