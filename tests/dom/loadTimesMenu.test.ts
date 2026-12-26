import { describe, expect, it, vi } from 'vitest';
import {
  loadTimesHtml,
  logLoadTimes,
  playerLoads,
  registerLoadTimesMenu,
  type LoadTimesGlobals,
} from '../../src/loadtimes/loadTimesMenu.js';

const load = (at: string, seconds: number, over: object = {}): object => ({
  at,
  seconds,
  world: 'c01',
  finished: true,
  browser: 'Opera 124',
  stages: [{ stage: 'world', seconds, busy: 0, files: 0, hidden: 0 }],
  ...over,
});
const user = (name: string | undefined, ...loadTimes: object[]): object => ({
  ...(name === undefined ? {} : { name }),
  flags: { 'tongs-browser': { loadTimes } },
});

type Handler = (user: object, change: object) => void;

function world(role: number | undefined, users: object[] | undefined) {
  const handlers: Handler[] = [];
  const globals = {
    Hooks: { on: (_hook: string, run: Handler) => handlers.push(run) },
    game: { user: role === undefined ? null : { role }, ...(users ? { users } : {}) },
  } as unknown as LoadTimesGlobals;
  const record = vi.fn();
  return {
    globals,
    handlers,
    record,
    lines: () => record.mock.calls.map(([, text]) => String(text)),
  };
}

const oscar = user('Oscar', load('2026-12-26T20:00:00Z', 90), load('2026-12-26T20:16:00Z', 542));
const bella = user('Bella', load('2026-12-26T21:00:00Z', 30));
const quiet = { name: 'Quiet' };
const NOW = Date.parse('2026-12-26T22:00:00Z');

describe("everybody's loads", () => {
  it('lists whoever loaded last first, newest load first, and nobody without one', () => {
    const players = playerLoads(world(4, [oscar, quiet, bella]).globals);
    expect(players.map(({ name }) => name)).toEqual(['Bella', 'Oscar']);
    expect(players[1]?.loads.map(({ seconds }) => seconds)).toEqual([542, 90]);
  });

  it('shows nothing to anybody but a full GM', () => {
    for (const role of [undefined, 1, 2, 3]) {
      expect(playerLoads(world(role, [oscar]).globals)).toEqual([]);
    }
    expect(playerLoads(world(4, undefined).globals)).toEqual([]);
  });

  it('writes the newest load open, and never lets a name or a record become markup', () => {
    const nasty = user(
      '<img src=x>',
      load('2026-12-26T20:00:00Z', 5, { browser: '' }),
      load('2026-12-26T21:00:00Z', 5, { browser: '<script>' })
    );
    const box = document.createElement('div');
    box.innerHTML = loadTimesHtml(playerLoads(world(4, [nasty]).globals));
    expect(box.querySelector('img, script')).toBeNull();
    expect(box.querySelector('h4')?.textContent).toBe('<img src=x>');
    const loads = [...box.querySelectorAll('details')];
    expect(loads.map(({ open }) => open)).toEqual([true, false]);
    expect(loads[0]?.querySelector('p')?.textContent).toBe('<script>');
    expect(loads[1]?.querySelector('p')).toBeNull();
    expect(loads[0]?.querySelector('li')?.textContent).toBe('Fetching the world: 5 s');
  });

  it('says so when nobody has been timed yet', () => {
    expect(loadTimesHtml([])).toContain('No loads recorded yet');
  });
});

describe('the settings button', () => {
  it('opens the list', async () => {
    let Menu: (new () => { render(): unknown }) | undefined;
    const settings = {
      registerMenu: (_scope: string, _key: string, menu: { type: typeof Menu }) => {
        Menu = menu.type;
      },
    };
    const input = vi.fn<(options: object) => Promise<void>>(() => Promise.resolve());
    const { globals } = world(4, [oscar]);
    const foundry = { applications: { api: { DialogV2: { input }, ApplicationV2: Object } } };
    const all = { ...globals, foundry } as unknown as LoadTimesGlobals;
    expect(registerLoadTimesMenu(settings as never, all)).toBe(true);
    if (Menu) new Menu().render();
    await Promise.resolve();
    expect(JSON.stringify(input.mock.calls[0]?.[0])).toContain('loaded in 9 min 2 s');
  });
});

describe("the lines in Tongs' activity log", () => {
  it('writes the long loads a GM missed this week, oldest first', () => {
    const old = user('Old', load('2026-12-10T20:00:00Z', 600));
    const { globals, record, lines } = world(4, [oscar, bella, old]);
    logLoadTimes(globals, { record }, NOW);
    expect(lines().map((line) => line.split(' at ')[0])).toEqual([
      'Oscar loaded in 1 min 30 s',
      'Oscar loaded in 9 min 2 s',
    ]);
    expect(record.mock.calls[0]?.[0]).toBe('load');
  });

  it('keeps room in the log for everything else', () => {
    const many = Array.from({ length: 4 }, (_, n) =>
      user(
        `P${String(n)}`,
        ...[1, 2, 3].map((h) => load(`2026-12-26T1${String(h)}:0${String(n)}:00Z`, 99))
      )
    );
    const { globals, record } = world(4, many);
    logLoadTimes(globals, { record }, NOW);
    expect(record).toHaveBeenCalledTimes(10);
  });

  it('writes a line as each player finishes loading, however quick', () => {
    const { globals, handlers, record, lines } = world(4, []);
    logLoadTimes(globals, { record });
    const change = { flags: { 'tongs-browser': { loadTimes: [] } } };
    handlers[0]?.(bella, change);
    handlers[0]?.(bella, { flags: { 'tongs-browser': {} } });
    handlers[0]?.(bella, { name: 'Bells' });
    handlers[0]?.(quiet, change);
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toContain('Bella loaded in 30 s');
  });

  it('writes the load given up just before it too', () => {
    const { globals, handlers, record, lines } = world(4, []);
    logLoadTimes(globals, { record });
    const twice = user(
      undefined,
      load('2026-12-26T20:00:00Z', 400, { finished: false }),
      load('2026-12-26T20:10:00Z', 30)
    );
    handlers[0]?.(twice, { flags: { 'tongs-browser': { loadTimes: [] } } });
    expect(lines()[0]).toContain('Someone left after 6 min 40 s while: Fetching the world');
    expect(lines()[1]).toContain('Someone loaded in 30 s');
  });

  it("writes nothing in a player's browser", () => {
    const { globals, handlers, record } = world(1, [oscar]);
    logLoadTimes(globals, { record }, NOW);
    expect(record).not.toHaveBeenCalled();
    expect(handlers).toHaveLength(0);
  });
});
