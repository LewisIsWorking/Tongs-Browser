import { GAMEMASTER_ROLE } from '../automation/automationRole.js';
import type { ActivityLog } from '../bands/activityLog.js';
import { escapeHtml, registerGmMenu } from '../bands/settingsMenu.js';
import type { MenuGlobals, MenuSettings } from '../bands/settingsMenu.js';
import { MODULE_ID } from '../constants.js';
import { copyToClipboard } from '../debug/Clipboard.js';
import { readRecords, type LoadRecord } from './loadRecord.js';
import { machineWords, resultWords, stageWords, summaryLine } from './loadWords.js';
import { LOAD_TIMES_FLAG } from './startLoadRecorder.js';

/**
 * 👀 Where a GM reads everybody's loads: the "Player loading times" button in the module settings, and a line per
 * load in Tongs' activity log, which goes to ComeOnOverUno with the status heartbeat. Added 2026-12-26.
 *
 * ⛔ FULL GMS ONLY, failing closed: a player's browser gets an empty list and logs nothing.
 */
interface UserLike {
  readonly name?: string;
  readonly role?: number;
  readonly flags?: Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;
}

export type LoadTimesGlobals = MenuGlobals & {
  readonly Hooks?: { on(hook: string, run: (...args: never[]) => unknown): unknown };
  readonly game?: {
    readonly user?: UserLike | null;
    readonly users?: Iterable<UserLike>;
    readonly world?: { readonly title?: string };
  };
  readonly foundry?: {
    readonly applications?: {
      readonly api?: { readonly DialogV2?: { input?(options: object): Promise<unknown> } };
    };
  };
};

export interface PlayerLoads {
  readonly name: string;
  /** Newest first. */
  readonly loads: readonly LoadRecord[];
}

const loadsOf = (user: UserLike): PlayerLoads => ({
  name: user.name ?? 'Someone',
  loads: readRecords(user.flags?.[MODULE_ID]?.[LOAD_TIMES_FLAG]).reverse(),
});

/** Every player with a recorded load, whoever loaded last first. Nothing at all unless this is a full GM. */
export function playerLoads(globals: LoadTimesGlobals): PlayerLoads[] {
  if (globals.game?.user?.role !== GAMEMASTER_ROLE) return [];
  /* Newest first within a player, and an ISO time sorts as text, so the first difference decides. */
  const times = ({ loads }: PlayerLoads): string => loads.map(({ at }) => at).join();
  return [...(globals.game.users ?? [])]
    .map(loadsOf)
    .filter(({ loads }) => loads.length > 0)
    .sort((a, b) => times(b).localeCompare(times(a)));
}

const localTime = (at: string): string =>
  new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** ⛔ Escaped throughout: a player can write anything on their own user. */
export function loadTimesHtml(players: readonly PlayerLoads[]): string {
  if (players.length === 0) {
    return '<p>No loads recorded yet. Each player is timed the next time they open this world.</p>';
  }
  const load = (record: LoadRecord, open: boolean): string => {
    const stages = record.stages.map((stage) => `<li>${escapeHtml(stageWords(stage))}</li>`);
    const machine = machineWords(record);
    return (
      `<details${open ? ' open' : ''}><summary>${escapeHtml(localTime(record.at))}: ` +
      `<b>${escapeHtml(resultWords(record))}</b></summary>` +
      `${machine === '' ? '' : `<p>${escapeHtml(machine)}</p>`}<ul>${stages.join('')}</ul></details>`
    );
  };
  const rows = players.map(
    ({ name, loads }) =>
      `<h4>${escapeHtml(name)}</h4>${loads.map((record, index) => load(record, index === 0)).join('')}`
  );
  return `<div style="max-height:28em;overflow-y:auto">${rows.join('')}</div>`;
}

/** The same list as plain text, for pasting into a chat: every load in full, folded away or not. */
function loadTimesText(players: readonly PlayerLoads[], world = ''): string {
  const load = (record: LoadRecord): string =>
    [
      `${localTime(record.at)}: ${resultWords(record)}`,
      machineWords(record),
      ...record.stages.map((stage) => `- ${stageWords(stage)}`),
    ]
      .filter((line) => line !== '')
      .join('\n');
  const title = `Player loading times${world === '' ? '' : `, ${world}`}`;
  return [title, ...players.map(({ name, loads }) => [name, ...loads.map(load)].join('\n\n'))].join(
    '\n\n'
  );
}

/** How long the button says what happened before it offers to copy again. */
const COPIED_MS = 2000;
const COPY_LABEL = 'Copy all';

/** Copies the text and says so on the button itself, where the GM is looking. */
function copyFrom(button: HTMLElement, text: string): void {
  const label = button.querySelector('span') ?? button;
  label.textContent = copyToClipboard(button.ownerDocument, text) ? 'Copied' : 'Could not copy';
  setTimeout(() => {
    label.textContent = COPY_LABEL;
  }, COPIED_MS);
}

/**
 * The window's options. ⚠️ Foundry closes a dialog after ANY of its buttons, so that is switched off and Close
 * closes it by hand: a copy should leave the list where it was.
 */
function loadTimesDialog(players: readonly PlayerLoads[], world: string | undefined): object {
  const copy = {
    action: 'copy',
    label: COPY_LABEL,
    icon: 'fa-solid fa-copy',
    type: 'button',
    callback: (_event: unknown, button: HTMLElement) => {
      copyFrom(button, loadTimesText(players, world));
    },
  };
  return {
    window: { title: 'Player loading times' },
    content: loadTimesHtml(players),
    form: { closeOnSubmit: false },
    ok: {
      label: 'Close',
      callback: (_event: unknown, _button: unknown, dialog: { close(): unknown }) => dialog.close(),
    },
    buttons: players.length > 0 ? [copy] : [],
  };
}

export function registerLoadTimesMenu(settings: MenuSettings, globals: LoadTimesGlobals): boolean {
  return registerGmMenu(
    settings,
    globals,
    {
      key: 'loadTimes',
      name: 'Player loading times',
      label: 'Show loading times',
      hint: "How long this world took to open in each player's browser, stage by stage, and what the browser was doing.",
      icon: 'fas fa-stopwatch',
    },
    async () =>
      globals.foundry?.applications?.api?.DialogV2?.input?.(
        loadTimesDialog(playerLoads(globals), globals.game?.world?.title)
      )
  );
}

/** Loads worth a line when a GM arrives later: long ones, from the last week, and no more than this many. */
const LONG_SECONDS = 60;
const RECENT_MS = 7 * 24 * 60 * 60_000;
const MOST_LINES = 10;

/** At `ready`: writes the long loads a GM missed, then a line for every load as its player finishes. */
export function logLoadTimes(
  globals: LoadTimesGlobals,
  log: Pick<ActivityLog, 'record'>,
  now: number = Date.now()
): void {
  if (globals.game?.user?.role !== GAMEMASTER_ROLE) return;
  const missed = playerLoads(globals)
    .flatMap(({ name, loads }) => loads.map((record) => ({ name, record })))
    .filter(({ record }) => record.seconds >= LONG_SECONDS)
    .filter(({ record }) => now - Date.parse(record.at) <= RECENT_MS)
    .sort((a, b) => a.record.at.localeCompare(b.record.at))
    .slice(-MOST_LINES);
  for (const { name, record } of missed) log.record('load', summaryLine(name, record));

  globals.Hooks?.on('updateUser', (user: UserLike, change: Pick<UserLike, 'flags'>) => {
    if (change.flags?.[MODULE_ID]?.[LOAD_TIMES_FLAG] === undefined) return;
    const { name, loads } = loadsOf(user);
    const [latest, before] = loads;
    /* A load given up is handed in just ahead of the one that finished, so both are news. */
    if (before?.finished === false) log.record('load', summaryLine(name, before));
    if (latest !== undefined) log.record('load', summaryLine(name, latest));
  });
}
