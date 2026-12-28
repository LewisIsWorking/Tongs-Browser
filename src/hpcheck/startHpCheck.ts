import { automationRole } from '../automation/automationRole.js';
import { marksUndone } from '../bands/causeWatch.js';
import type { CauseHooks, DamageTakenMessage } from '../bands/causeWatch.js';
import { isUndo, readDamageCard } from '../bands/damageUndo.js';
import { damageCardsOf } from '../bands/healthHistory.js';
import { poolsOf } from '../bands/hpChange.js';
import { logFailure } from '../bands/logFailure.js';
import { escapeHtml } from '../bands/settingsMenu.js';
import type { StartGlobals } from '../bands/startBands.js';
import { repeatedByHand, undoneAgain, undoneTwice } from './doubleHp.js';
import type { DoubleHp } from './doubleHp.js';
import { addToUpdate, readTrail, trailEntry } from './hpTrail.js';

/**
 * Keeping the HP trail and whispering when it does not add up. Added 2026-12-27; the reasons are in the README.
 *
 * ⛔ TWO DIFFERENT BROWSERS: the one making a change keeps it (`preUpdateActor` runs only there), and the active full
 * GM's checks it, so there is one whisper however many are open.
 */
interface ChatClass {
  create?(data: object): unknown;
  getWhisperRecipients?(name: string): readonly { readonly id?: string }[];
}

export type HpCheckGlobals = StartGlobals & {
  readonly ChatMessage?: ChatClass & { readonly implementation?: ChatClass };
  readonly game?: { readonly user?: { readonly name?: string } };
};

/** PF2e marks the card straight after changing the HP; an undo still unmarked by now marked nothing. */
const MARK_WINDOW_MS = 5000;

const when = (at: number) =>
  new Date(at).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

const signed = (value: number) => (value > 0 ? `+${String(value)}` : `−${String(-value)}`);

function hpCheckText(name: string, found: DoubleHp, stamina: boolean): string {
  const what = `${String(found.amount)} ${found.healing ? 'healing' : 'damage'}`;
  const by = found.edits
    .map((edit) => `${edit.by} ${signed(edit.after - edit.before)} (${when(edit.at)})`)
    .join(', ');
  const why = {
    twice: `The ${what} was just undone, but HP had already been changed by hand since: ${by}.`,
    after: `The ${what} was undone, and then the same amount was changed by hand: ${by}.`,
    again: `The ${what} was undone a second time.`,
  }[found.kind];
  const pool = stamina ? 'HP and Stamina together are' : 'HP is';
  return `⚠️ Check ${name}'s HP. ${why} ${pool} ${String(found.now)} now; ${String(found.expected)} looks right. Nothing was changed.`;
}

export function startHpCheck(hooks: Pick<CauseHooks, 'on'>, globals: HpCheckGlobals): void {
  const systemId = () => globals.game?.system?.id ?? '';
  const marked = new Map<string, number>();

  const whisper = async (actor: unknown, found: DoubleHp | null): Promise<void> => {
    const chat = globals.ChatMessage?.implementation ?? globals.ChatMessage;
    const gms = (chat?.getWhisperRecipients?.('GM') ?? []).map((user) => user.id);
    /* ⛔ A whisper to nobody is a public message in Foundry, so with no GM found nothing is said. */
    if (found === null || chat?.create === undefined || gms.length === 0) {
      return;
    }
    const name = (actor as { name?: string }).name ?? 'a character';
    const text = hpCheckText(name, found, typeof poolsOf(actor)?.sp === 'number');
    await chat.create({
      content: `<p>${escapeHtml(text)}</p>`,
      whisper: gms,
    });
  };
  const failed = logFailure('HP check');

  hooks.on('preUpdateActor', (actor: unknown, changes: unknown, options: unknown) => {
    const by = globals.game?.user?.name ?? 'someone';
    const entry = trailEntry(actor, changes, options, by, Date.now());
    if (entry !== null) {
      addToUpdate(actor, changes, entry);
    }
  });

  hooks.on('updateActor', (actor: unknown, changes: unknown, options: unknown) => {
    const trail = readTrail(actor);
    const newest = trail.at(-1);
    const uuid = (actor as { uuid?: unknown } | null)?.uuid;
    if (
      automationRole(globals) !== 'act' ||
      newest === undefined ||
      typeof uuid !== 'string' ||
      readTrail(changes).length === 0
    ) {
      return;
    }
    if (!isUndo(options)) {
      whisper(actor, repeatedByHand(trail)).catch(failed);
      return;
    }
    const seen = marked.get(uuid) ?? 0;
    setTimeout(() => {
      if ((marked.get(uuid) ?? 0) === seen) {
        whisper(actor, undoneAgain(newest)).catch(failed);
      }
    }, MARK_WINDOW_MS);
  });

  hooks.on('updateChatMessage', (message: DamageTakenMessage, changes: unknown) => {
    if (automationRole(globals) !== 'act' || !marksUndone(changes, systemId())) {
      return;
    }
    const card = readDamageCard(message, systemId());
    if (card === null) {
      return;
    }
    marked.set(card.actorUuid, (marked.get(card.actorUuid) ?? 0) + 1);
    const actor: unknown = globals.fromUuidSync?.(card.actorUuid);
    const pools = poolsOf(actor);
    if (pools !== null) {
      const cards = damageCardsOf(card.actorUuid, globals).map((each) => each.card);
      const max = pools.maxHp + (pools.maxSp ?? 0);
      whisper(actor, undoneTwice(readTrail(actor), card, cards, max)).catch(failed);
    }
  });
}
