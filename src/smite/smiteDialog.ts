import { escapeHtml } from '../bands/settingsMenu.js';
import type { FontChoice } from './fontSlots.js';
import type { SmiteActions } from './smiteRules.js';
import type { SmiteGlobals, SmiteStrike } from './smiteTypes.js';

/** The one window Channel Smite opens: which weapon, how many actions, which font slot. Added 2026-12-27. */
export const SMITE_TITLE = 'Channel Smite (Clerics+)';

export interface SmitePlan {
  readonly weapon: SmiteStrike;
  readonly font: FontChoice;
  readonly actions: SmiteActions;
  /** Steps of multiple attack penalty: 0, 1 or 2. */
  readonly map: number;
  /** The spell's damage is spirit instead, for a smite that matches the deity. */
  readonly spirit: boolean;
}

export interface SmiteOffer {
  readonly targetName: string;
  readonly weapons: readonly SmiteStrike[];
  readonly fonts: readonly FontChoice[];
  /** Which font slot is picked to begin with: one whose spell hurts the target. */
  readonly best: number;
  /** Seconds since the last smite when that was under 10 minutes ago, else null. */
  readonly since: number | null;
}

type Option = readonly [value: number | string, label: string];

const select = (label: string, name: string, options: readonly Option[], picked = 0): string => {
  const list = options.map(
    ([value, text], index) =>
      `<option value="${String(value)}"${index === picked ? ' selected' : ''}>${escapeHtml(text)}</option>`
  );
  return `<div class="form-group"><label>${label}</label><select name="${name}">${list.join('')}</select></div>`;
};

function smiteForm(offer: SmiteOffer): string {
  const warning =
    offer.since === null
      ? ''
      : `<p><strong>⚠️ Used ${String(Math.floor(offer.since / 60))} min ago.</strong> It works once every 10 minutes.</p>`;
  return [
    warning,
    select(
      'Weapon',
      'weapon',
      offer.weapons.map((each, index) => [index, each.item.name])
    ),
    select(
      'Actions',
      'actions',
      [
        [1, "1 action: half the spell's damage"],
        [2, "2 actions: all the spell's damage"],
        [3, '3 actions: a Strike, and an area for half'],
      ],
      1
    ),
    select(
      'Font slot',
      'font',
      offer.fonts.map((each, index) => [
        index,
        `${each.spell}, rank ${String(each.rank)} (${String(each.left)} left)`,
      ]),
      offer.best
    ),
    select('Damage', 'type', [
      ['spell', 'Vitality (Heal) or void (Harm)'],
      ['spirit', 'Spirit, to match the deity'],
    ]),
    select('Attack this turn', 'map', [
      [0, 'First'],
      [1, 'Second'],
      [2, 'Third or later'],
    ]),
    '<p>The slot is spent even on a miss.</p>',
  ].join('');
}

/** The buttons hand back the form's own answers; anything else (Cancel, Escape) is null. */
function readForm(_event: unknown, button: { readonly form: HTMLFormElement }): unknown {
  return Object.fromEntries(new FormData(button.form));
}

export async function askSmite(
  globals: SmiteGlobals,
  offer: SmiteOffer
): Promise<SmitePlan | null> {
  const answer = await globals.foundry.applications.api.DialogV2.wait({
    window: { title: `${SMITE_TITLE}: ${offer.targetName}` },
    content: smiteForm(offer),
    buttons: [
      {
        action: 'smite',
        label: offer.since === null ? 'Smite!' : 'Smite anyway',
        icon: 'fa-solid fa-gavel',
        default: true,
        callback: readForm,
      },
      { action: 'cancel', label: 'Cancel', icon: 'fa-solid fa-ban' },
    ],
    rejectClose: false,
  });
  if (typeof answer !== 'object' || answer === null) {
    return null;
  }
  const form = answer as Readonly<Record<string, unknown>>;
  const weapon = offer.weapons[Number(form['weapon'])];
  const font = offer.fonts[Number(form['font'])];
  const actions = Number(form['actions']);
  if (
    weapon === undefined ||
    font === undefined ||
    (actions !== 1 && actions !== 2 && actions !== 3)
  ) {
    return null;
  }
  return { weapon, font, actions, map: Number(form['map']), spirit: form['type'] === 'spirit' };
}
