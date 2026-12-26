import { STAGE_WORDS, type LoadRecord, type StageTime } from './loadRecord.js';

/**
 * 🗣️ A load in words, for the GM's list and for the activity log COO keeps. Added 2026-12-26.
 */

/** "9 min 2 s", "42 s", "3.4 s": tenths only under ten seconds, where they mean something. */
export function lengthWords(seconds: number): string {
  if (seconds < 10) return `${String(Math.round(seconds * 10) / 10)} s`;
  const whole = Math.round(seconds);
  if (whole < 60) return `${String(whole)} s`;
  const rest = whole % 60;
  return `${String(Math.floor(whole / 60))} min${rest > 0 ? ` ${String(rest)} s` : ''}`;
}

/** Worth saying: at least two seconds, and at least a fifth of the stage. */
const matters = (part: number, whole: number): boolean => part >= 2 && part >= whole / 5;

/** "Fetching the world: 4 min 10 s (tab in the background 3 min)". */
export function stageWords(stage: StageTime): string {
  const notes: string[] = [];
  if (matters(stage.hidden, stage.seconds)) {
    notes.push(`tab in the background ${lengthWords(stage.hidden)}`);
  }
  if (stage.busy !== null && matters(stage.busy, stage.seconds)) {
    notes.push(`browser busy ${lengthWords(stage.busy)}`);
  }
  if (matters(stage.files, stage.seconds)) {
    notes.push(`files arriving ${lengthWords(stage.files)}`);
  }
  const note = notes.length > 0 ? ` (${notes.join(', ')})` : '';
  return `${STAGE_WORDS[stage.stage]}: ${lengthWords(stage.seconds)}${note}`;
}

/** "loaded in 9 min 2 s", or how far a page got that never finished. */
export function resultWords(record: LoadRecord): string {
  const length = lengthWords(record.seconds);
  if (record.finished) return `loaded in ${length}`;
  const last = record.stages.at(-1);
  const where = last === undefined ? '' : ` while: ${STAGE_WORDS[last.stage]}`;
  return `left after ${length}${where}`;
}

/** "Edge 143 on Windows, AMD Radeon RX 9070", and whether the graphics card is being used at all. */
export function machineWords(record: LoadRecord): string {
  const graphics = record.software
    ? `no graphics acceleration${record.graphics === '' ? '' : ` (${record.graphics})`}`
    : record.graphics;
  return [record.browser, graphics].filter((part) => part !== '').join(', ');
}

/** COO keeps 300 characters of a line, so the machine comes before the stages, and those longest first. */
const LINE_STAGES = 3;

export function summaryLine(name: string, record: LoadRecord): string {
  const longest = [...record.stages].sort((a, b) => b.seconds - a.seconds).slice(0, LINE_STAGES);
  const when = `${record.at.slice(0, 16).replace('T', ' ')} UTC`;
  const machine = machineWords(record);
  return [
    `${name} ${resultWords(record)} at ${when}`,
    ...(machine === '' ? [] : [machine]),
    ...longest.map(stageWords),
  ].join('. ');
}
