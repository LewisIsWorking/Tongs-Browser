import type { RecordedMutation } from './shape.ts';

/** Channel Smite (Clerics+), 2026-12-27. */
export const SMITE_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/smite/smiteEffect.ts',
    find: '      ? context.options?.includes(runOption(runId)) !== true',
    replace: '      ? false',
    defect: "a smite that missed stays on the character and lands on the next Strike's damage",
    tests: ['tests/unit/smiteMacro.test.ts'],
  },
  {
    file: 'src/smite/channelSmite.ts',
    find: '    if (!attack) {\n      await Promise.all(waiting',
    replace: '    if (false) {\n      await Promise.all(waiting',
    defect: 'closing the roll window leaves a free smite waiting for the next hit',
    tests: ['tests/unit/channelSmite.test.ts'],
  },
];
