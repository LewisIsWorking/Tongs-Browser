import type { RecordedMutation } from './shape.ts';

/**
 * Player roll posts' mutations. Added 2026-12-30 with `src/rollposts`.
 *
 * Each still posts rolls: a secret one, the same one twice, or none of those made with no GM on.
 */
export const ROLL_POST_MUTATIONS: readonly RecordedMutation[] = [
  {
    file: 'src/rollposts/playerRoll.ts',
    find: '    (message.whisper?.length ?? 0) === 0 &&\n',
    replace: '',
    defect: 'a private roll to the GM is posted for the whole group to read',
    tests: ['tests/dom/playerRoll.test.ts'],
  },
  {
    file: 'src/rollposts/playerRoll.ts',
    find: ' &&\n    message.blind !== true',
    replace: '',
    defect: "a secret check's result, hidden even from its roller, is posted to the combat topic",
    tests: ['tests/dom/playerRoll.test.ts'],
  },
  {
    file: 'src/rollposts/RollReporter.ts',
    find: '    if (this.held.has(message.id)) {',
    replace: '    if (false) {',
    defect: 'a roll seen again while its post is on the way is posted twice',
    tests: ['tests/dom/rollReporter.test.ts'],
  },
  {
    file: 'src/rollposts/startRollPosts.ts',
    find: 'userId !== globals.game?.user?.id && isMarked(message)',
    replace: 'isMarked(message)',
    defect: 'a GM not signed in to ComeOnOverUno retries every failed roll without end',
    tests: ['tests/dom/startRollPosts.test.ts'],
  },
  {
    file: 'src/helper/startHelperCall.ts',
    find: '      flags[WAITING_FLAG] === true ||\n',
    replace: '',
    defect: 'a roll made with no GM on is marked, and nobody is asked to come and post it',
    tests: ['tests/unit/helperCall.test.ts'],
  },
];
