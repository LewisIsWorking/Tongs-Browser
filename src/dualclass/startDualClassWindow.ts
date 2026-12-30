import { logger } from '../core/Logger.js';
import { countedCharacters } from '../welcome/welcomeDocuments.js';
import type { WelcomeActor, WelcomeGame } from '../welcome/welcomeDocuments.js';
import { classChoices, variantOff } from './classChoices.js';
import type { ChoiceGame } from './classChoices.js';
import { isBag } from './classFields.js';
import { gmSheets } from './dualClassDocuments.js';
import type { DualClassRequest } from './dualClassRequest.js';
import { DualClassWindow } from './DualClassWindow.js';
import type { DualClassOutcome } from './giveDualClass.js';

/**
 * "Dual class…", for players and GMs alike: pick a sheet and two classes, and it is done. Added 2026-10-12
 * for players and 2026-12-08 for GMs; one window since 2026-12-30, when a player's stopped waiting for a GM.
 *
 * A player is offered their own sheets, a GM every character sheet in the world. The item lands from THIS
 * browser, so PF2e asks the class's choices on this screen.
 * ⚠️ Opened by `DUAL_CLASS_EVENT` on the document: the tray, the Coo tab, the macro, `api.openDualClass` and
 *    the welcome's checklist. `detail.actorId` is the sheet to start on; one not on offer is ignored.
 * ⛔ The window closes BEFORE the class is added. It covers the whole screen above everything, so PF2e's own
 *    questions about the class would otherwise open underneath it, and the class waits on their answers.
 */
export const DUAL_CLASS_EVENT = 'tongs-dual-class';

export interface DualClassWindowGlobals {
  readonly game?: Omit<WelcomeGame, 'user'> &
    ChoiceGame & {
      readonly user?: { readonly id: string | null; readonly isGM?: boolean };
      readonly actors?: { readonly contents?: readonly WelcomeActor[] };
    };
  readonly ui?: { readonly notifications?: { info?(message: string): unknown } };
  readonly crypto?: { randomUUID?(): string };
}

/** Shows what became of a dual class. */
export type ShowOutcome = (outcome: DualClassOutcome) => void;

export function startDualClassWindow(
  globals: DualClassWindowGlobals,
  doc: Document,
  give: (request: DualClassRequest) => Promise<DualClassOutcome>
): ShowOutcome {
  const game = (): DualClassWindowGlobals['game'] => globals.game;
  const isGM = (): boolean => game()?.user?.isGM === true;

  const show: ShowOutcome = ({ title, text, given }) => {
    window.show({ kind: 'message', title, text });
    if (given) globals.ui?.notifications?.info?.(text);
  };
  const window = new DualClassWindow(doc, (actorId, first, second) => {
    const id = globals.crypto?.randomUUID?.() ?? `${String(Date.now())}-${String(Math.random())}`;
    window.close();
    give({ id, actorId, first, second, at: Date.now() })
      .then(show)
      .catch((error: unknown) => {
        const text = error instanceof Error ? error.message : String(error);
        logger.warn(`Dual class failed: ${text}`);
        show({ title: 'That did not work', text, given: false });
      });
  });

  function sheetsOnOffer(): { id: string; name: string }[] {
    return isGM()
      ? gmSheets(game())
      : countedCharacters(game()).flatMap((actor) =>
          actor.id === null ? [] : [{ id: actor.id, name: actor.name ?? 'A character' }]
        );
  }

  async function open(chosen: unknown): Promise<void> {
    const sheets = sheetsOnOffer();
    if (sheets.length === 0) {
      window.show({
        kind: 'message',
        title: 'No character yet',
        text: isGM()
          ? 'This world has no character sheet to give a dual class to.'
          : 'You have no character sheet of your own in this world to give a dual class to.',
      });
      return;
    }
    const classes = await classChoices(game());
    if (classes.length < 2) {
      window.show({
        kind: 'message',
        title: 'No classes to pick from',
        text: `This world has none of the class compendiums dual classing reads. ${isGM() ? 'Switch' : 'Ask your GM to switch'} on PF2e's (or SF2e's) classes.`,
      });
      return;
    }
    const selected = sheets.find((sheet) => sheet.id === chosen)?.id;
    window.show({
      kind: 'ask',
      sheets,
      classes,
      variantOff: variantOff(game()),
      ...(selected === undefined ? {} : { selected }),
    });
  }

  doc.addEventListener(DUAL_CLASS_EVENT, (event) => {
    const detail: unknown = (event as Partial<CustomEvent>).detail;
    void open(isBag(detail) ? detail['actorId'] : undefined);
  });
  return show;
}
