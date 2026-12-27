import { chargesText } from './harmPool.js';
import type { HarmPool } from './harmPool.js';
import { diceToGiveUp, shackleDice } from './harmPowers.js';
import type { HarmPower } from './harmPowers.js';
import { BIND, NIGHTMARE, SHACKLE } from './harmRules.js';

/**
 * The harm charges window: how many are left, and a button for each thing that spends or gains one. Added
 * 2026-12-27. It only draws; `harmPowers.ts` does the work and `harmMacro.ts` shows it again afterwards.
 */
const ROOT_ID = 'tongs-harm';

const CSS = `
#${ROOT_ID} { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center;
  background: rgb(0 0 0 / .55); font-family: system-ui, sans-serif; }
#${ROOT_ID} .th-card { width: min(28rem, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto;
  box-sizing: border-box; padding: 1.2rem; border-radius: 10px; background: #1b1b20; color: #e6e6ea; }
#${ROOT_ID} h2 { margin: 0 0 .2rem; font-size: 1.3rem; border: 0; color: #b9a7f0; }
#${ROOT_ID} p { margin: 0 0 .8rem; line-height: 1.45; color: #cfcfd6; }
#${ROOT_ID} p.th-note { color: #f0d27a; }
#${ROOT_ID} .th-row { display: flex; gap: .6rem; align-items: center; flex-wrap: wrap; padding: .7rem 0;
  border-top: 1px solid #3a3a44; }
#${ROOT_ID} .th-row > label { flex: 1 1 10rem; color: #cfcfd6; }
#${ROOT_ID} input[type=text], #${ROOT_ID} select { flex: 1 1 10rem; height: 2.6rem; padding: 0 .55rem;
  border-radius: 6px; border: 1px solid #3a3a44; background: #111114; color: #e6e6ea; font-size: 1rem; }
#${ROOT_ID} button { min-height: 2.6rem; padding: 0 1rem; border-radius: 6px; border: 1px solid #3a3a44;
  background: #26262c; color: #e6e6ea; font-size: .95rem; cursor: pointer; width: auto; }
#${ROOT_ID} button:disabled { opacity: .45; cursor: default; }
`;

export interface HarmFace {
  readonly name: string;
  readonly pool: HarmPool;
  readonly die: string;
  readonly note?: string;
}

export class HarmWindow {
  private root: HTMLElement | null = null;
  private buttons: HTMLButtonElement[] = [];

  public constructor(
    private readonly doc: Document,
    private readonly use: (power: HarmPower) => void
  ) {}

  public show(face: HarmFace): void {
    this.close();
    this.buttons = [];
    const root = this.doc.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.innerHTML = `<style>${CSS}</style>`;
    const card = this.add(root, 'div', '');
    card.className = 'th-card';
    this.fill(card, face);
    this.doc.body.append(root);
    this.root = root;
  }

  public close(): void {
    this.root?.remove();
    this.root = null;
  }

  private fill(card: HTMLElement, { name, pool, die, note }: HarmFace): void {
    this.add(card, 'h2', name);
    this.add(card, 'p', `${chargesText(pool.value)} left of ${String(pool.max)}.`);
    if (note !== undefined) {
      this.add(card, 'p', note).className = 'th-note';
    }
    const none = pool.value < 1;

    const dice = diceToGiveUp(pool.rank);
    if (dice.length > 0) {
      const bleed = this.row(card);
      const given = this.add(bleed, 'select', '');
      given.setAttribute('aria-label', 'Harm dice to give up');
      for (const count of dice) {
        const left = shackleDice(pool.rank, count, die);
        const text = `${left.void === null ? '' : `${left.void} void + `}${left.bleed} bleed`;
        this.add(given, 'option', text).value = String(count);
      }
      this.button(bleed, SHACKLE.name, none, () => ({
        kind: 'shackle',
        dice: Number(given.value),
      }));
    }

    const nightmare = this.row(card);
    const known = this.add(nightmare, 'input', '');
    known.type = 'checkbox';
    known.id = `${ROOT_ID}-name`;
    this.add(nightmare, 'label', NIGHTMARE.nameLabel).htmlFor = known.id;
    this.button(nightmare, NIGHTMARE.name, none, () => ({
      kind: 'nightmare',
      nameKnown: known.checked,
    }));

    const bind = this.row(card);
    this.add(bind, 'label', BIND.label);
    this.button(bind, BIND.name, none, () => ({ kind: 'bind' }));

    const other = this.row(card);
    const reason = this.add(other, 'input', '');
    reason.type = 'text';
    reason.placeholder = 'Something else (optional)';
    reason.maxLength = 200;
    this.button(other, 'Spend 1', none, () => ({ kind: 'spend', reason: reason.value }));
    this.button(other, 'Gain 1', pool.value >= pool.max, () => ({
      kind: 'gain',
      reason: reason.value,
    }));

    const close = this.add(this.row(card), 'button', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => {
      this.close();
    });
  }

  private row(card: HTMLElement): HTMLElement {
    const row = this.add(card, 'div', '');
    row.className = 'th-row';
    return row;
  }

  /** ⚠️ Every button goes dead on the first press, so a double tap on a phone spends one charge, not two. */
  private button(row: HTMLElement, text: string, off: boolean, power: () => HarmPower): void {
    const button = this.add(row, 'button', text);
    button.type = 'button';
    button.disabled = off;
    this.buttons.push(button);
    button.addEventListener('click', () => {
      for (const each of this.buttons) {
        each.disabled = true;
      }
      this.use(power());
    });
  }

  private add<K extends keyof HTMLElementTagNameMap>(
    parent: HTMLElement,
    tag: K,
    text: string
  ): HTMLElementTagNameMap[K] {
    const element = this.doc.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  }
}
