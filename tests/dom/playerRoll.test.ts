import { describe, expect, it } from 'vitest';

import {
  MAX_NAME,
  MAX_TEXT,
  isPlayersOpenRoll,
  readPlayerRolls,
} from '../../src/rollposts/playerRoll.js';
import type { RollMessage } from '../../src/rollposts/playerRoll.js';

/** What a player's roll says in the combat topic, 2026-12-30. Lewis: "post every non-GM roll to the combat topic". */
const stealth = (over: Partial<RollMessage> = {}): RollMessage => ({
  id: 'm1',
  whisper: [],
  blind: false,
  author: { id: 'loren', name: 'Loren', isGM: false },
  speaker: { alias: 'Miracle Max' },
  flavor:
    '<h4 class="action"><strong>Stealth Check</strong></h4><div class="target-dc-result">DC 15</div>' +
    '<div class="tags"><span>Skill</span></div>',
  rolls: [{ total: 17, formula: '1d20 + 6', dice: [{ results: [{ result: 11, active: true }] }] }],
  ...over,
});

describe("which messages are a player's open roll", () => {
  it("is a player's roll that everybody saw", () => {
    expect(isPlayersOpenRoll(stealth())).toBe(true);
    expect(isPlayersOpenRoll({ id: 'm', author: { isGM: false }, rolls: [{ total: 1 }] })).toBe(
      true
    );
  });

  it.each([
    ["a GM's roll", { author: { isGM: true } }],
    ['a roll by nobody known', { author: null }],
    ['a whispered roll', { whisper: ['gm'] }],
    ['a blind roll', { blind: true }],
    ['a message with no roll', { rolls: [] }],
  ])('is not %s', (_what, over: Partial<RollMessage>) => {
    expect(isPlayersOpenRoll(stealth(over))).toBe(false);
    expect(readPlayerRolls(stealth(over))).toEqual([]);
  });
});

describe('what is told', () => {
  it('is who, what for, the total and the dice, and never the DC on the card', () => {
    expect(readPlayerRolls(stealth())).toEqual([
      { name: 'Miracle Max', label: 'Stealth Check', total: 17, detail: '1d20 + 6, rolled 11' },
    ]);
  });

  it("reads a damage card's heading without its action icon", () => {
    const flavor =
      '<h4 class="action"><strong>Damage Roll: Rapier</strong> <span class="action-glyph">1</span>\n' +
      ' <span class="subtitle degree-of-success">(<span>Critical Hit</span>)</span></h4>';
    expect(readPlayerRolls(stealth({ flavor }))[0]?.label).toBe(
      'Damage Roll: Rapier (Critical Hit)'
    );
  });

  it('lists only the dice that counted', () => {
    const dice = [
      {
        results: [
          { result: 4, active: false },
          { result: 15, active: true },
        ],
      },
      {},
    ];
    const [roll] = readPlayerRolls(
      stealth({ rolls: [{ total: 21, formula: '2d20kh + 6', dice }] })
    );
    expect(roll?.detail).toBe('2d20kh + 6, rolled 15');
  });

  it('works for a bare roll with no card, no dice and no character', () => {
    const bare = { flavor: undefined, speaker: { alias: '' } } as unknown as Partial<RollMessage>;
    expect(readPlayerRolls(stealth({ ...bare, rolls: [{ total: 5, formula: '5' }] }))).toEqual([
      { name: 'Loren', total: 5, detail: '5' },
    ]);
    const nobody = { ...bare, author: { isGM: false }, rolls: [{ total: 5 }] };
    expect(readPlayerRolls(stealth(nobody))).toEqual([{ name: 'A player', total: 5 }]);
  });

  it("uses a plain roll's own words, cut to what ComeOnOverUno takes", () => {
    const speaker = { alias: 'n'.repeat(300) };
    const [roll] = readPlayerRolls(
      stealth({ flavor: `For <b>luck</b> ${'x'.repeat(300)}`, speaker })
    );
    expect(roll?.label).toMatch(/^For luck x+…$/);
    expect(roll?.label).toHaveLength(MAX_TEXT);
    expect(roll?.name).toHaveLength(MAX_NAME);
  });

  it('tells each roll of a message, and leaves out one that has no number', () => {
    const rolls = [{ total: 3 }, { total: Number.NaN }, {}, { total: 8 }];
    expect(readPlayerRolls(stealth({ rolls })).map((roll) => roll.total)).toEqual([3, 8]);
  });
});
