import { escapeHtml } from '../bands/settingsMenu.js';
import { MODULE_ID } from '../constants.js';
import { fontChoices, spendFont } from './fontSlots.js';
import { SMITE_TITLE, askSmite } from './smiteDialog.js';
import type { SmitePlan } from './smiteDialog.js';
import { putSmiteOn, runOption, waitingSmites } from './smiteEffect.js';
import { hasFeat, hurtBy, smiteDamage, spellFormula, tooSoon } from './smiteRules.js';
import type { SmiteActor, SmiteGlobals, SmiteTarget } from './smiteTypes.js';

/**
 * Channel Smite, the Clerics+ version, in one press. Added 2026-12-27.
 *
 * Lewis, 2026-12-27, for Cardigan in C01: "Would it be possible to give C01 a macro for doing cleric plus's
 * enhanced Cleric Smite?", then "You should add it to the compendium."
 *
 * The order matters: the spell is rolled and put on the smiter, THEN the Strike is rolled, so whatever rolls the
 * damage finds it there (`smiteEffect.ts`). ⛔ Nothing is spent and nothing is posted until the attack is rolled:
 * closing PF2e's roll window takes it all back.
 */
const LAST_FLAG = 'channelSmiteAt';

export type SmiteOutcome = 'refused' | 'cancelled' | 'smitten';

interface Ready {
  readonly smiter: SmiteActor;
  readonly target: SmiteTarget;
}

export async function channelSmite(globals: SmiteGlobals): Promise<SmiteOutcome> {
  const refuse = (why: string): SmiteOutcome => {
    globals.ui.notifications.warn(`${SMITE_TITLE}: ${why}`);
    return 'refused';
  };
  const controlled = globals.canvas.tokens.controlled;
  const smiter = controlled.length === 1 ? controlled[0]?.actor : globals.game.user.character;
  if (smiter?.isOwner !== true) {
    return refuse('select your own token first.');
  }
  if (!hasFeat(smiter, 'channel-smite')) {
    return refuse(`${smiter.name} does not have Channel Smite.`);
  }
  const [target, ...others] = globals.game.user.targets;
  if (target === undefined || others.length > 0) {
    return refuse('target exactly one enemy.');
  }
  const weapons = (smiter.system.actions ?? []).filter(
    (each) => each.type === 'strike' && each.ready && each.item.isMelee === true
  );
  if (weapons.length === 0) {
    return refuse(`${smiter.name} is not holding a melee weapon.`);
  }
  const fonts = fontChoices(smiter);
  if (fonts.length === 0) {
    return refuse(`${smiter.name} has no divine font slots left.`);
  }
  const plan = await askSmite(globals, {
    targetName: target.name,
    weapons,
    fonts,
    best: Math.max(
      0,
      fonts.findIndex((each) => each.spell === hurtBy(target.actor))
    ),
    since: tooSoon(smiter.flags[MODULE_ID]?.[LAST_FLAG], globals.game.time.worldTime),
  });
  if (plan === null || !(await worthIt(globals, target, plan))) {
    return 'cancelled';
  }
  return strike(globals, { smiter, target }, plan);
}

/** Heal does nothing to the living and Harm nothing to the undead, so that slot is asked about first. */
async function worthIt(
  globals: SmiteGlobals,
  target: SmiteTarget,
  plan: SmitePlan
): Promise<boolean> {
  if (plan.spirit || plan.font.spell === hurtBy(target.actor)) {
    return true;
  }
  const sure = await globals.foundry.applications.api.DialogV2.confirm({
    window: { title: SMITE_TITLE },
    content: `<p>${plan.font.spell} does not hurt ${escapeHtml(target.name)}. Smite anyway and lose the slot?</p>`,
    rejectClose: false,
  });
  return sure === true;
}

async function strike(
  globals: SmiteGlobals,
  { smiter, target }: Ready,
  plan: SmitePlan
): Promise<SmiteOutcome> {
  const { font, actions } = plan;
  const spell = spellFormula(smiter, target.actor, font.spell, font.rank);
  const runId = globals.foundry.utils.randomID();
  const roll = await new globals.foundry.dice.Roll(spell.formula).evaluate();
  const amount = smiteDamage(roll.total, actions);
  const damageType = plan.spirit ? 'spirit' : font.spell === 'Heal' ? 'vitality' : 'void';
  const label = `Channel Smite: ${font.spell} (rank ${String(font.rank)})`;

  await Promise.all(waitingSmites(smiter).map(async (old) => old.delete()));
  const weapon = plan.weapon.item.id;
  const waiting =
    actions === 3 ? [] : await putSmiteOn(smiter, { runId, weapon, label, amount, damageType });
  let attack: unknown = null;
  try {
    attack = await plan.weapon.variants[plan.map]?.roll({
      target,
      options: [runOption(runId)],
    });
  } finally {
    /* The roll window was closed, or PF2e refused the Strike: the smite never happened. */
    if (!attack) {
      await Promise.all(waiting.map(async (each) => each.delete()));
    }
  }
  if (!attack) {
    return 'cancelled';
  }
  await spendFont(font);
  await smiter.update({
    [`flags.${MODULE_ID}.${LAST_FLAG}`]: globals.game.time.worldTime,
  });

  const speaker = globals.ChatMessage.getSpeaker({ actor: smiter });
  const dealt = `<strong>${String(amount)}</strong> ${damageType}`;
  await roll.toMessage({
    speaker,
    flavor:
      `<strong>${label}</strong>${spell.phylactery ? ", with the Phylactery's 2d6" : ''}. ` +
      (actions === 3
        ? `Half of it, ${dealt}, fills the area.`
        : `${actions === 2 ? 'All' : 'Half'} of it, ${dealt}, is added to the Strike's damage if it hits, ` +
          'a Hero Point reroll included.'),
  });
  if (actions === 3) {
    await globals.ChatMessage.create({
      speaker,
      content: areaCard(target.name, amount, damageType, font.entry.statistic.dc.value),
    });
  }
  return 'smitten';
}

/** ⚠️ Names no result: a Hero Point may still change it after this card is posted. */
function areaCard(target: string, amount: number, damageType: string, dc: number): string {
  return (
    `<p><strong>Channel Smite</strong>, 3 actions: a basic Reflex save for everyone in the area.</p>` +
    `<p>@Template[cone|distance:15] @Template[line|distance:20] @Template[emanation|distance:10]</p>` +
    `<p>@Check[reflex|dc:${String(dc)}|basic] @Damage[${String(amount)}[${damageType}]|options:area-damage]</p>` +
    `<p>If the Strike hit <strong>${escapeHtml(target)}</strong>, that save is 1 degree worse.</p>`
  );
}
