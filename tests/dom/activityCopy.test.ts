import { afterEach, expect, it, vi } from 'vitest';
import { ActivityLog } from '../../src/bands/activityLog.js';
import { registerActivityMenu, type ActivityMenuGlobals } from '../../src/bands/tongsStatus.js';

/** "Also should also have a copy button" (Lewis, 2026-12-28), of the Tongs activity window. */
interface DialogOptions {
  readonly form: { readonly closeOnSubmit: boolean };
  readonly buttons: readonly { callback(event: Event, button: HTMLElement): void }[];
}

function copied(signedIn: boolean, game: object): string {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const log = new ActivityLog(() => Date.UTC(2026, 11, 28, 15, 48, 9));
  log.record('request', 'POST /api/pathwars/campaigns/C01/combat-band 200');
  log.record('band', 'The Cleaver: posted');
  const input = vi.fn<(options: DialogOptions) => Promise<void>>(() => Promise.resolve());
  registerActivityMenu(
    {
      registerMenu: (_scope: string, _key: string, menu: object) => {
        new (menu as { type: new () => { render(): unknown } }).type().render();
      },
    },
    {
      game: { user: { isGM: true }, ...game },
      foundry: { applications: { api: { DialogV2: { input }, ApplicationV2: Object } } },
    } as unknown as ActivityMenuGlobals,
    log,
    () => signedIn
  );
  const options = input.mock.calls[0]?.[0];
  expect(options?.form.closeOnSubmit).toBe(false);
  options?.buttons[0]?.callback(new Event('click'), document.createElement('button'));
  return writeText.mock.calls[0]?.[0] ?? '';
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('copies the whole activity list, newest first, with the version that wrote it', () => {
  const modules = { get: (id: string) => ({ version: id === 'tongs-browser' ? '0.81.0' : '' }) };
  expect(copied(true, { modules }).split('\n')).toEqual([
    'Tongs activity, Tongs Browser 0.81.0',
    'Signed in to ComeOnOverUno.',
    '15:48:09 band: The Cleaver: posted',
    '15:48:09 request: POST /api/pathwars/campaigns/C01/combat-band 200',
  ]);
});

it('says so when nobody is signed in, and copes without a version', () => {
  expect(copied(false, {})).toMatch(/^Tongs activity\nNot signed in to ComeOnOverUno\.\n/);
});
