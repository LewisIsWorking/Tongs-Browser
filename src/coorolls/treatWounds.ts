import { hasFeat, isImmune, treatFormula } from './treatRules.js';
import type { TreatWoundsJob } from './rollJob.js';
import { RollRefused } from './rollTypes.js';
import type { RollActor, RollGlobals, Rolled } from './rollTypes.js';
import { idsOf, rollSkill, skillOf } from './skillCheck.js';
import { RANK_FOR_DC } from './treatRules.js';

/**
 * Treat Wounds, rolled and applied. Added 2026-12-28.
 *
 * ⛔ WHY NOT PF2e's OWN ACTION. `game.pf2e.actions.get('treat-wounds').use()` opens its window, always counts Magic
 *    Hands when the healer has it, and leaves the healing for somebody to click. The rules are PF2e's
 *    (`treat-wounds.ts` and its callback, 8.7.2); the healing goes through the patient's own `applyDamage`, so Godless
 *    Healing and the like still count and the HP log sees it as it sees any other.
 * ⚠️ The healing card has no apply buttons, because it has been applied: a second press would heal twice.
 */
const IMMUNITY = 'Compendium.pf2e.feat-effects.Item.Lb4q2bBAgxamtix5';
const TREAT = 'action:treat-wounds';
const DEGREES: Readonly<Record<string, string>> = {
  criticalSuccess: 'critical success',
  success: 'success',
  failure: 'failure',
  criticalFailure: 'critical failure',
};

const hpOf = (actor: RollActor) => actor.system.attributes.hp.value;

/** The healer's effect for the patient: an hour, or 10 minutes from a healer with Continual Recovery. */
async function makeImmune(globals: RollGlobals, healer: RollActor, patient: RollActor) {
  const effect = (await globals.fromUuid(IMMUNITY))?.toObject() as
    { system: Record<string, unknown> } | undefined;
  if (effect === undefined) {
    return;
  }
  if (hasFeat(healer, 'continual-recovery')) {
    effect.system['duration'] = {
      value: 10,
      unit: 'minutes',
      expiry: 'turn-start',
      sustained: false,
    };
  }
  await patient.createEmbeddedDocuments('Item', [effect]);
}

export async function treatWounds(
  globals: RollGlobals,
  healer: RollActor,
  patient: RollActor,
  job: TreatWoundsJob
): Promise<Rolled> {
  const medicine = skillOf(healer, 'medicine');
  if ((medicine.rank ?? 0) < RANK_FOR_DC[job.dc]) {
    throw new RollRefused(
      `${healer.name} is not skilled enough at Medicine for DC ${String(job.dc)}.`
    );
  }
  if (job.magicHands && !hasFeat(healer, 'magic-hands')) {
    throw new RollRefused(`${healer.name} does not have Magic Hands.`);
  }
  if (isImmune(patient)) {
    throw new RollRefused(`${patient.name} is still immune to Treat Wounds.`);
  }
  const check = await rollSkill(medicine, {
    dc: { value: job.dc, visible: true },
    action: 'treat-wounds',
    title: 'Treat Wounds',
    extraRollOptions: [TREAT],
  });
  const outcome = check.outcome ?? 'failure';
  const rolled = `${healer.name} used Treat Wounds on ${patient.name}: Medicine ${String(check.total)} against DC ${String(job.dc)}, ${DEGREES[outcome] ?? outcome}.`;
  const before = hpOf(patient);
  const formula = treatFormula(healer, job, outcome);
  const cards = [check.message];
  if (formula !== null) {
    const hurts = outcome === 'criticalFailure';
    const DamageRoll = globals.CONFIG.Dice.rolls.find(({ name }) => name === 'DamageRoll');
    if (DamageRoll === undefined) {
      throw new Error('PF2e has no DamageRoll here.');
    }
    const roll = await new DamageRoll(formula).evaluate();
    cards.push(
      await roll.toMessage({
        speaker: globals.ChatMessage.getSpeaker({ actor: healer }),
        flavor: `<strong>Treat Wounds: ${hurts ? 'damage' : 'healing'}</strong> (already applied)`,
        flags: { pf2e: { suppressDamageButtons: true } },
      })
    );
    const token = patient.getActiveTokens(true, true)[0] ?? (await patient.getTokenDocument());
    await patient.applyDamage({
      damage: hurts ? roll.total : -roll.total,
      token,
      skipIWR: true,
      outcome,
      rollOptions: new Set([TREAT, ...(check.message?.flags?.pf2e?.context?.options ?? [])]),
    });
    if (!hurts) {
      await patient.decreaseCondition('wounded', { forceRemove: true });
    }
  }
  await makeImmune(globals, healer, patient);
  const after = hpOf(patient);
  const { max } = patient.system.attributes.hp;
  return {
    summary: `${rolled} ${patient.name}'s HP: ${String(before)} → ${String(after)} of ${String(max)}.`,
    messageIds: idsOf(cards),
    hp: { name: patient.name, before, after, max },
  };
}
