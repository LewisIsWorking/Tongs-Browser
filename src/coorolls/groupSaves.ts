import type { SavesJob } from './rollJob.js';
import { DEGREES, RollRefused, damageRoll } from './rollTypes.js';
import type { AmountRoll, RollActor, RollGlobals, Rolled } from './rollTypes.js';
import { idsOf, rollSkill } from './skillCheck.js';

/**
 * One save for several characters, with a basic save's damage applied. Added 2027-01-02.
 *
 * Lewis, 2027-01-02, for a haunt's song in C01: "Please roll for me". A party's Will saves against one DC, one damage
 * roll for everybody, and frightened on a failure, so the GM need not be at Foundry for it.
 *
 * ⛔ EVERY SAVE IS ROLLED BEFORE ANYBODY IS HURT: one that will not roll stops the job with nobody's HP changed.
 * ⚠️ The damage goes through each character's own `applyDamage`, so resistances count, the HP log sees it, and PF2e's
 *    undo button works on it, for a Hero Point spent afterwards.
 * ⛔ The DC is in no card and not in the summary, which is posted to chat: players should not learn a foe's numbers.
 *    Whoever asked knows it already.
 */
const TIMES = new Map([
  ['criticalSuccess', 0],
  ['success', 0.5],
  ['criticalFailure', 2],
]);
const isFailure = (outcome: string): boolean => outcome.toLowerCase().endsWith('failure');

interface Saved {
  readonly actor: RollActor;
  readonly total: number;
  readonly outcome: string;
}

async function hurt({ actor, outcome }: Saved, roll: AmountRoll, options: readonly string[]) {
  const times = TIMES.get(outcome) ?? 1;
  const { hp } = actor.system.attributes;
  const before = hp.value;
  if (times > 0) {
    await actor.applyDamage({
      damage: times === 1 ? roll : roll.alter(times, 0),
      token: actor.getActiveTokens(true, true)[0] ?? (await actor.getTokenDocument()),
      outcome,
      rollOptions: new Set(options),
    });
  }
  const after = actor.system.attributes.hp;
  return `, HP ${String(before)} → ${String(after.value)} of ${String(after.max)}`;
}

/** Frightened is raised to the value, never added to what is there already. */
async function frighten(actor: RollActor, value: number): Promise<string> {
  const missing = value - (actor.getCondition('frightened')?.value ?? 0);
  if (missing > 0) {
    await actor.increaseCondition('frightened', { value: missing });
  }
  return `, frightened ${String(Math.max(value, value - missing))}`;
}

export async function groupSaves(
  globals: RollGlobals,
  actors: readonly RollActor[],
  job: SavesJob
): Promise<Rolled> {
  const { damage, frightened } = job;
  const options = [
    ...(damage === null ? [] : [damage.type, 'damaging-effect']),
    ...(frightened > 0 ? ['inflicts:frightened'] : []),
  ];
  const saved: Saved[] = [];
  const cards = [];
  for (const actor of actors) {
    const { total, outcome, message } = await rollSkill(actor.saves[job.save], {
      dc: { value: job.dc, visible: false },
      extraRollOptions: options,
    }).catch((error: unknown) => {
      /* ⛔ A refusal means "nothing was rolled", which is untrue once somebody's save is on the table. */
      throw saved.length > 0 && error instanceof RollRefused ? new Error(error.message) : error;
    });
    if (outcome === null) {
      throw new Error(`PF2e gave no result for ${actor.name}'s save.`);
    }
    saved.push({ actor, total, outcome });
    cards.push(message);
  }

  let roll: AmountRoll | null = null;
  let dealt = '';
  if (damage !== null) {
    const dice = `${String(damage.dice)}d${String(damage.die)}`;
    roll = await damageRoll(globals, `(${dice})[${damage.type}]`).evaluate();
    dealt = `, ${dice} ${damage.type} = ${String(roll.total)}`;
    cards.push(
      await roll.toMessage({
        flavor: '<strong>Basic save damage</strong> (already applied)',
        flags: { pf2e: { suppressDamageButtons: true } },
      })
    );
  }

  const lines: string[] = [];
  for (const each of saved) {
    const hp = roll === null ? '' : await hurt(each, roll, options);
    const fear =
      frightened > 0 && isFailure(each.outcome) ? await frighten(each.actor, frightened) : '';
    lines.push(
      `${each.actor.name} ${String(each.total)}, ${String(DEGREES[each.outcome])}${hp}${fear}`
    );
  }
  const title = `${job.save.charAt(0).toUpperCase()}${job.save.slice(1)}`;
  return {
    summary: `${title} saves${dealt}. ${lines.join('. ')}.`,
    messageIds: idsOf(cards),
  };
}
