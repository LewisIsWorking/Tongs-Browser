import type { RecordedMutation } from './shape.ts';

/**
 * Mutations for rolling a Strike's damage when it hits. Added 2026-12-25.
 *
 * Each is a rule whose loss hurts a target twice, or before the hit is settled, or rolls nothing silently.
 */
export const AUTO_DAMAGE_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/automation/autoDamageRule.ts',
    find: '  if (user?.id === undefined || message.author?.id !== user.id || !mayRoll(who, user)) {',
    replace: '  if (user?.id === undefined || !mayRoll(who, user)) {',
    defect: "every GM's browser rolls damage for one hit, so two GMs online means two damage rolls",
    tests: ['tests/unit/autoDamageRule.test.ts'],
  },
  {
    file: 'src/automation/startAutoDamage.ts',
    find: '    if (wanted === null || workbenchRolls(settings, globals)) {',
    replace: '    if (wanted === null) {',
    defect: "Tongs and Workbench both roll the same hit's damage, and auto-apply lands both",
    tests: ['tests/dom/startAutoDamage.test.ts'],
  },
  {
    file: 'src/automation/startAutoDamage.ts',
    find: 'export const PRESS_GAP_MS = 600;',
    replace: 'export const PRESS_GAP_MS = 400;',
    defect:
      'PF2e ignores the press, because it came within 500 ms of the click that rolled the attack',
    tests: ['tests/dom/startAutoDamage.test.ts'],
  },
];
