import { logger } from '../core/Logger.js';
import type { WelcomeActor } from '../welcome/welcomeDocuments.js';
import { classChoices, variantOff } from './classChoices.js';
import { gmSheets } from './dualClassDocuments.js';
import { isBag } from './classFields.js';
import type { ChoiceGame } from './classChoices.js';
import type { DualClassRequests } from './DualClassRequests.js';
import { DualClassWindow } from './DualClassWindow.js';
import { landDualClass } from './landDualClass.js';
import type { LandingActor } from './landDualClass.js';
import { DUAL_CLASS_EVENT } from './startDualClassPlayer.js';

/**
 * The GM's own "Dual class…": any character sheet in the world, built and landed in the GM's browser.
 * Added 2026-12-08. Lewis, mid-fight in C05: "How do I run the TONGs dual class macro without the modifier
 * bar?" The tray button was players only, and a GM's request was never served (`pendingDualClasses` skips
 * GMs), so a GM had only the community macro, which C05 did not have.
 *
 * ⭐ The same checks as a player's request (`DualClassRequests.resultFor`), except that a GM may pick any
 *    sheet. The item lands from THIS browser, so PF2e asks the class's choices on the GM's screen.
 * ⚠️ Opened by `DUAL_CLASS_EVENT`, as the player's window is: the tray, the macro and `api.openDualClass`.
 */
export interface DualClassGmGlobals {
  readonly game?: ChoiceGame & {
    readonly user?: {
      readonly id: string | null;
      readonly name?: string | null;
      readonly isGM?: boolean;
    };
    readonly actors?: {
      readonly contents?: readonly WelcomeActor[];
      get(id: string): LandingActor | undefined;
    };
  };
  readonly ui?: { readonly notifications?: { info?(message: string): unknown } };
  readonly crypto?: { randomUUID?(): string };
}

export function startDualClassGm(
  globals: DualClassGmGlobals,
  doc: Document,
  requests: Pick<DualClassRequests, 'resultFor'>
): void {
  const game = (): DualClassGmGlobals['game'] => globals.game;
  if (game()?.user?.isGM !== true) {
    return;
  }
  const window = new DualClassWindow(doc, (actorId, first, second) => {
    build(actorId, first, second).catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      logger.warn(`Dual class failed: ${reason}`);
      window.show({ kind: 'message', title: 'That did not work', text: reason });
    });
  });

  async function build(actorId: string, first: string, second: string): Promise<void> {
    const me = game()?.user;
    const id = globals.crypto?.randomUUID?.() ?? `${String(Date.now())}-${String(Math.random())}`;
    const { result } = await requests.resultFor({
      userId: me?.id ?? '',
      userName: me?.name ?? 'GM',
      request: { id, actorId, first, second, at: Date.now() },
    });
    if (result.kind === 'refused') {
      window.show({ kind: 'message', title: 'No dual class this time', text: result.reason });
      return;
    }
    const landing = await landDualClass(game()?.actors?.get(result.actorId), result);
    const text =
      landing.kind === 'failed'
        ? landing.reason
        : `${landing.actorName} is now a ${result.item.name}. PF2e may ask you to choose class features.`;
    window.show({
      kind: 'message',
      title: landing.kind === 'failed' ? 'That did not work' : 'Dual class done',
      text,
    });
    globals.ui?.notifications?.info?.(text);
  }

  async function open(chosen: unknown): Promise<void> {
    const sheets = gmSheets(game());
    if (sheets.length === 0) {
      window.show({
        kind: 'message',
        title: 'No character yet',
        text: 'This world has no character sheet to give a dual class to.',
      });
      return;
    }
    const classes = await classChoices(game());
    if (classes.length < 2) {
      window.show({
        kind: 'message',
        title: 'No classes to pick from',
        text: "This world has none of the class compendiums dual classing reads. Switch on PF2e's (or SF2e's) classes.",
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
}
