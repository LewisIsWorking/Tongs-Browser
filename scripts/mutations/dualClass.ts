import type { RecordedMutation } from './shape.ts';

/**
 * Dual class's mutations. Added 2026-10-12 with `src/dualclass`.
 *
 * Each still builds a class: for somebody else's sheet, twice, under the window, over one added by hand,
 * or with the community macro's own bugs back in it.
 */
export const DUAL_CLASS_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/dualclass/dualClassResult.ts',
    find: '  if (!sheet.owned) {',
    replace: '  if (false) {',
    defect:
      "somebody else's character is offered a dual class, and only Foundry's server refuses it",
    tests: ['tests/unit/dualClassResult.test.ts'],
  },
  {
    file: 'src/dualclass/startDualClassWindow.ts',
    find: '    window.close();',
    replace: '',
    defect:
      "the window stays over the whole screen, hiding PF2e's questions the class is waiting on",
    tests: ['tests/dom/dualClassPlayer.test.ts'],
  },
  {
    file: 'src/dualclass/startWaitingDualClass.ts',
    find: '    if (busy || next === null) {',
    replace: '    if (next === null) {',
    defect: 'a user change while PF2e asks its questions gives the same dual class a second time',
    tests: ['tests/dom/dualClassWaiting.test.ts'],
  },
  {
    file: 'src/dualclass/landDualClass.ts',
    find: '    if (other !== undefined) {',
    replace: '    if (false) {',
    defect: 'a dual class added by hand while an older request waited is replaced by that request',
    tests: ['tests/unit/landDualClass.test.ts'],
  },
  {
    file: 'src/welcome/importClass.ts',
    find: '  if (first === undefined || second === undefined || more.length > 0) {',
    replace: '  if (true) {',
    defect:
      "a creator character's two classes are looked up as one name, and the sheet gets no class",
    tests: ['tests/unit/importClass.test.ts'],
  },
  {
    file: 'src/dualclass/buildDualClass.ts',
    find: "['heavy', 'light', 'medium', 'unarmored']",
    replace: "['heavy', 'light', 'unarmored']",
    defect: "the macro's typo back: a Wizard - Ranger gets no medium armour",
    tests: ['tests/unit/buildDualClass.test.ts'],
  },
  {
    file: 'src/dualclass/buildDualClass.ts',
    find: "  mine['rules'] = rules.filter((rule) => !raisesMartial(rule, martial));",
    replace:
      '  rules.forEach((rule, i) => { if (raisesMartial(rule, martial)) rules.splice(i, 1); });',
    defect: "the macro's splice back: of two martial rules in a row, the second stays on the class",
    tests: ['tests/unit/buildDualClassRules.test.ts'],
  },
  {
    file: 'src/dualclass/landDualClass.ts',
    find: '.flatMap((item) => (item.id === null ? [] : [item.id]))',
    replace: ".map((item) => item.id ?? '')",
    defect: 'a class copy with no id is the one kept, and the real dual class is deleted',
    tests: ['tests/unit/landDualClass.test.ts'],
  },
  {
    file: 'src/dualclass/classFeatChoices.ts',
    find: '    return { or: slugs.map((slug) => `item:trait:${slug}`) };',
    replace: '    return { or: slugs.slice(0, 1).map((slug) => `item:trait:${slug}`) };',
    defect: "a dual class's Natural Ambition still offers only the first class's feats",
    tests: ['tests/unit/classFeatChoices.test.ts'],
  },
  {
    file: 'src/dualclass/startClassFeatChoices.ts',
    find: '    return filter === undefined ? choices : { ...choices, filter };',
    replace: "    if (filter !== undefined) { choices['filter'] = filter; } return choices;",
    defect:
      "the item's own ChoiceSet query is rewritten, so the widened filter is saved on the feat",
    tests: ['tests/unit/classFeatChoices.test.ts'],
  },
];
