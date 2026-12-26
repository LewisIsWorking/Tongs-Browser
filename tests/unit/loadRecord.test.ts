import { describe, expect, it } from 'vitest';
import {
  coveredSeconds,
  readRecords,
  stageTimes,
  type LoadRecord,
} from '../../src/loadtimes/loadRecord.js';
import {
  lengthWords,
  machineWords,
  resultWords,
  stageWords,
  summaryLine,
} from '../../src/loadtimes/loadWords.js';

const record: LoadRecord = {
  at: '2026-12-26T20:16:00.000Z',
  world: 'c01',
  seconds: 542,
  finished: true,
  stages: [
    { stage: 'download', seconds: 4, busy: 0, files: 3.5, hidden: 0 },
    { stage: 'world', seconds: 250, busy: 1, files: 0, hidden: 180 },
    { stage: 'prepare', seconds: 200, busy: 190, files: 0, hidden: 0 },
    { stage: 'pictures', seconds: 88, busy: null, files: 80, hidden: 0 },
  ],
  browser: 'Opera 124 on Windows',
  graphics: 'AMD Radeon RX 9070',
  software: false,
};

describe('coveredSeconds', () => {
  it('counts an overlap once and only what falls inside the stage', () => {
    const spans = [
      { from: 5000, to: 9000 },
      { from: 0, to: 3000 },
      { from: 2000, to: 4000 },
      { from: 2500, to: 2600 },
    ];
    expect(coveredSeconds(spans, 1000, 8000)).toBe(6);
    expect(coveredSeconds([], 0, 8000)).toBe(0);
  });
});

describe('stageTimes', () => {
  it('runs each stage to the start of the next, and the last to the end', () => {
    const times = stageTimes({
      began: [
        { stage: 'download', at: 0 },
        { stage: 'world', at: 2000 },
      ],
      endedAt: 12_000,
      busy: [{ from: 1000, to: 3000 }],
      files: [{ from: 0, to: 2000 }],
      hidden: [{ from: 4000, to: 9000 }],
    });
    expect(times).toEqual([
      { stage: 'download', seconds: 2, busy: 1, files: 2, hidden: 0 },
      { stage: 'world', seconds: 10, busy: 1, files: 0, hidden: 5 },
    ]);
  });

  it('says it does not know how busy a browser was that never reports it', () => {
    const [only] = stageTimes({
      began: [{ stage: 'download', at: 0 }],
      endedAt: 1000,
      busy: null,
      files: [],
      hidden: [],
    });
    expect(only?.busy).toBeNull();
  });
});

describe('readRecords', () => {
  it('reads back what was stored', () => {
    expect(readRecords(JSON.parse(JSON.stringify([record])))).toEqual([record]);
  });

  it('drops what is not a record, and what is not a stage inside one', () => {
    expect(readRecords('nonsense')).toEqual([]);
    expect(readRecords([null, 5, {}, { seconds: 4, at: 'never' }])).toEqual([]);
    const [odd] = readRecords([
      {
        at: record.at,
        seconds: 3,
        world: 7,
        stages: [
          null,
          { stage: 'lunch', seconds: 3 },
          { stage: 'world' },
          { stage: 'world', seconds: 2 },
        ],
      },
    ]);
    expect(odd).toMatchObject({ world: '', finished: false, software: false });
    expect(odd?.stages).toEqual([{ stage: 'world', seconds: 2, busy: null, files: 0, hidden: 0 }]);
    expect(readRecords([{ at: record.at, seconds: 3 }])[0]?.stages).toEqual([]);
  });
});

describe('the words', () => {
  it('gives a length the way a person would', () => {
    expect([0.4, 9.96, 42.4, 59.7, 120, 542].map(lengthWords)).toEqual([
      '0.4 s',
      '10 s',
      '42 s',
      '1 min',
      '2 min',
      '9 min 2 s',
    ]);
  });

  it('says what a stage was spent on only when it was a real part of it', () => {
    expect(record.stages.map(stageWords)).toEqual([
      'Opening Foundry and its modules: 4 s (files arriving 3.5 s)',
      'Fetching the world: 4 min 10 s (tab in the background 3 min)',
      'Preparing characters and items: 3 min 20 s (browser busy 3 min 10 s)',
      "Loading the map's pictures: 1 min 28 s (files arriving 1 min 20 s)",
    ]);
  });

  it('says where a load that never finished had got to', () => {
    expect(resultWords(record)).toBe('loaded in 9 min 2 s');
    const left = { ...record, finished: false, stages: record.stages.slice(0, 2) };
    expect(resultWords(left)).toBe('left after 9 min 2 s while: Fetching the world');
    expect(resultWords({ ...left, stages: [] })).toBe('left after 9 min 2 s');
  });

  it('calls out a browser drawing without the graphics card', () => {
    expect(machineWords(record)).toBe('Opera 124 on Windows, AMD Radeon RX 9070');
    expect(machineWords({ ...record, graphics: 'SwiftShader', software: true })).toBe(
      'Opera 124 on Windows, no graphics acceleration (SwiftShader)'
    );
    expect(machineWords({ ...record, browser: '', graphics: '', software: true })).toBe(
      'no graphics acceleration'
    );
  });

  it('fits the longest stages of a line inside what COO keeps', () => {
    const line = summaryLine('Carnon | Oscar', record);
    expect(line).toBe(
      'Carnon | Oscar loaded in 9 min 2 s at 2026-12-26 20:16 UTC. Opera 124 on Windows, AMD Radeon RX 9070. ' +
        'Fetching the world: 4 min 10 s (tab in the background 3 min). ' +
        'Preparing characters and items: 3 min 20 s (browser busy 3 min 10 s). ' +
        "Loading the map's pictures: 1 min 28 s (files arriving 1 min 20 s)"
    );
    expect(line.length).toBeLessThanOrEqual(300);
    expect(summaryLine('Bo', { ...record, browser: '', graphics: '', stages: [] })).toBe(
      'Bo loaded in 9 min 2 s at 2026-12-26 20:16 UTC'
    );
  });
});
