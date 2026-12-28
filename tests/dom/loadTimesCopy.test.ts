import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerLoadTimesMenu, type LoadTimesGlobals } from '../../src/loadtimes/loadTimesMenu.js';

/** The "Player loading times" window and its Copy button (2026-12-28, Lewis). */
interface DialogButton {
  readonly label: string;
  callback(event: Event, button: HTMLElement, dialog: { close(): void }): void;
}
interface DialogOptions {
  readonly content: string;
  readonly form: { readonly closeOnSubmit: boolean };
  readonly ok: DialogButton;
  readonly buttons: readonly (DialogButton & { readonly type: string })[];
}

const loads = [
  { at: '2026-12-27T10:25:00Z', seconds: 76, finished: true, stages: [] },
  {
    at: '2026-12-28T15:40:00Z',
    seconds: 66,
    finished: true,
    browser: 'Brave 159 on Windows',
    stages: [
      { stage: 'world', seconds: 32, busy: 0, files: 0, hidden: 28 },
      { stage: 'pictures', seconds: 0.9, busy: 0, files: 0, hidden: 0 },
    ],
  },
];

function opened(loadTimes: object[], title: string | undefined = 'C05'): DialogOptions {
  const input = vi.fn<(options: DialogOptions) => Promise<void>>(() => Promise.resolve());
  const player = { name: 'MrNegetZ', flags: { 'tongs-browser': { loadTimes } } };
  registerLoadTimesMenu(
    {
      registerMenu: (_scope: string, _key: string, menu: object) => {
        new (menu as { type: new () => { render(): unknown } }).type().render();
      },
    },
    {
      game: { user: { role: 4 }, users: [player], world: { title } },
      foundry: { applications: { api: { DialogV2: { input }, ApplicationV2: Object } } },
    } as unknown as LoadTimesGlobals
  );
  const options = input.mock.calls[0]?.[0];
  if (options === undefined) throw new Error('the window did not open');
  return options;
}

describe('the loading times window', () => {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const button = document.createElement('button');
  const press = (options: DialogOptions): void => {
    options.buttons[0]?.callback(new Event('click'), button, { close: vi.fn() });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    button.innerHTML = '<i></i><span>Copy all</span>';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('shows the list, and closes only from its Close button', () => {
    const options = opened(loads);
    expect(options.content).toContain('loaded in 1 min 6 s');
    expect(options.form.closeOnSubmit).toBe(false);
    const close = vi.fn();
    options.ok.callback(new Event('submit'), button, { close });
    expect(close).toHaveBeenCalledOnce();
  });

  it('copies every load in full as plain text, the folded ones too', () => {
    press(opened(loads));
    const text = writeText.mock.calls[0]?.[0] ?? '';
    expect(text.split('\n')).toEqual([
      'Player loading times, C05',
      '',
      'MrNegetZ',
      '',
      expect.stringMatching(/2026.*: loaded in 1 min 6 s$/),
      'Brave 159 on Windows',
      '- Fetching the world: 32 s (tab in the background 28 s)',
      "- Loading the map's pictures: 0.9 s",
      '',
      expect.stringMatching(/2026.*: loaded in 1 min 16 s$/),
    ]);
  });

  it('leaves out a world without a title', () => {
    press(opened(loads, ''));
    expect(writeText.mock.calls[0]?.[0]).toMatch(/^Player loading times\n/);
  });

  it('says on the button that it copied, then offers to copy again', () => {
    press(opened(loads));
    expect(button.querySelector('span')?.textContent).toBe('Copied');
    expect(button.querySelector('i')).not.toBeNull();
    vi.advanceTimersByTime(2000);
    expect(button.textContent).toBe('Copy all');
  });

  it('says so when the browser will not copy', () => {
    vi.stubGlobal('navigator', {});
    button.textContent = 'Copy all';
    press(opened(loads));
    expect(button.textContent).toBe('Could not copy');
  });

  it('has nothing to copy before anybody has been timed', () => {
    expect(opened([]).buttons).toEqual([]);
  });
});
