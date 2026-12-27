import type { RecordedMutation } from './shape.ts';

/** Harm charges' mutations. Added 2026-12-27. Each still opens, casts and posts, just wrongly. */
export const HARM_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/harm/harmPool.ts',
    find: 'spells.length > 0 && spells.every(isHarm)',
    replace: 'spells.some(isHarm)',
    defect:
      'a caster who merely knows Harm has every spell slot posted to the topic as a harm charge',
    tests: ['tests/unit/harmPowers.test.ts'],
  },
  {
    file: 'src/harm/HarmWindow.ts',
    find: '        each.disabled = true;',
    replace: '        each.disabled = false;',
    defect: 'a double tap on a phone spends two charges',
    tests: ['tests/dom/harmMacro.test.ts'],
  },
  {
    file: 'src/resources/startResourceLog.ts',
    find: 'harm === true ? { ...record, announce } : record',
    replace: 'record',
    defect: 'charges are recorded and the combat topic is never told',
    tests: ['tests/unit/harmPosts.test.ts'],
  },
];
