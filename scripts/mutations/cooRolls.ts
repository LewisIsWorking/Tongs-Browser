import type { RecordedMutation } from './shape.ts';

/** Rolls asked for through ComeOnOver, 2026-12-28: each of these would open the door wider than Lewis agreed. */
export const COO_ROLL_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/coorolls/rollForCoo.ts',
    find: '  if (done.includes(requestId)) {',
    replace: '  if (false) {',
    defect: 'the same request can be sent again until the dice are good',
    tests: ['tests/unit/cooRolls.test.ts'],
  },
  {
    file: 'src/coorolls/rollForCoo.ts',
    find: '    if (settings.get(MODULE_ID, COO_ROLLS_SETTING) !== true) {',
    replace: '    if (false) {',
    defect: 'the world switch does nothing',
    tests: ['tests/unit/cooRolls.test.ts'],
  },
  {
    file: 'src/coorolls/partyCharacter.ts',
    find: '      .filter((party) => normalizeCampaign(party.campaign) === normalizeCampaign(campaign))\n',
    replace: '',
    defect: "a C01 request can roll for or heal C00's characters in the shared world",
    tests: ['tests/unit/cooRolls.test.ts'],
  },
  {
    file: 'src/coorolls/rollJob.ts',
    find: '  if (unknown !== undefined) {',
    replace: '  if (false) {',
    defect: 'a field Tongs does not understand is ignored instead of refusing the job',
    tests: ['tests/unit/cooRollJob.test.ts'],
  },
  {
    file: 'src/coorolls/rollJob.ts',
    find: '  dice: wholeUpTo(20),',
    replace: '  dice: () => true,',
    defect: 'a save can ask for any number of damage dice',
    tests: ['tests/unit/cooRollJob.test.ts'],
  },
];
