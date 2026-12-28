import { copyToClipboard } from '../debug/Clipboard.js';

/**
 * A window that lists something, with a button that copies all of it as plain text. Added 2026-12-28.
 *
 * Lewis asked for a copy button on "Player loading times", then on "Tongs activity": both are read by a GM who
 * wants to paste them into a chat, and a screenshot shows only the rows on screen.
 *
 * ⚠️ Foundry closes a dialog after ANY of its buttons, so that is switched off and Close closes it by hand: a copy
 * should leave the list where it was.
 */
export interface CopyDialogGlobals {
  readonly foundry?: {
    readonly applications?: {
      readonly api?: { readonly DialogV2?: { input?(options: object): Promise<unknown> } };
    };
  };
}

export interface CopyDialogContents {
  readonly title: string;
  /** Already escaped. */
  readonly html: string;
  /** The same list as plain text, read when the button is pressed; null when there is nothing to copy. */
  readonly text: (() => string) | null;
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

export async function openCopyDialog(
  globals: CopyDialogGlobals,
  { title, html, text }: CopyDialogContents
): Promise<unknown> {
  const buttons =
    text === null
      ? []
      : [
          {
            action: 'copy',
            label: COPY_LABEL,
            icon: 'fa-solid fa-copy',
            type: 'button',
            callback: (_event: unknown, button: HTMLElement) => {
              copyFrom(button, text());
            },
          },
        ];
  return globals.foundry?.applications?.api?.DialogV2?.input?.({
    window: { title },
    content: html,
    form: { closeOnSubmit: false },
    ok: {
      label: 'Close',
      callback: (_event: unknown, _button: unknown, dialog: { close(): unknown }) => dialog.close(),
    },
    buttons,
  });
}
