/**
 * A character's spendable resources, read off the actor and its items, and what changed between two
 * readings. Added 2026-11-29.
 *
 * ⭐ LEWIS, 2026-11-29: "I want TONGs to track when players (whether I am on the world or off the world)
 * increase/decrease their spell slots, focus points, hero points, etc."
 *
 * What is read, each as a whole number with its maximum when PF2e keeps one:
 * - every pool under the actor's `system.resources` with a numeric `value`: Hero Points (`heroPoints`),
 *   Focus Points (`focus`), Mythic Points, Resolve Points (the Stamina variant) and any the system adds;
 *   one level of nesting too, so `crafting.infusedReagents` is read as Infused Reagents;
 * - a spellcasting entry's slots for ranks 1 to 10 (cantrips cost nothing): a spontaneous or flexible
 *   entry's `system.slots.slotN.value`, and a prepared entry's spells left unexpended at that rank;
 * - an innate spell's uses (`system.location.uses`), an action's or feat's frequency
 *   (`system.frequency`), and a consumable's charges (`system.uses`).
 *
 * ⚠️ HP and Stamina Points are NOT here: `HpLogReporter` already records them, with PF2e's cause.
 *
 * Pure: hand it an actor or an item and it reads; nothing is written.
 */
export interface Reading {
  readonly label: string;
  readonly value: number;
  readonly max: number | null;
}

/** Readings by a key stable across updates: the pool's path, or the item's id and the pool on it. */
export type Readings = ReadonlyMap<string, Reading>;

export interface ResourceDelta extends Reading {
  readonly key: string;
  readonly before: number;
}

const LABELS: Readonly<Record<string, string>> = {
  heroPoints: 'Hero Points',
  focus: 'Focus Points',
  mythicPoints: 'Mythic Points',
  resolve: 'Resolve Points',
  infusedReagents: 'Infused Reagents',
};

/** "versatileVials" reads as "Versatile Vials" when PF2e adds a pool this file has no name for. */
function labelOf(key: string): string {
  return (
    LABELS[key] ??
    key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (first) => first.toUpperCase())
  );
}

type Loose = Readonly<Record<string, unknown>> | null | undefined;

const asObject = (value: unknown): Readonly<Record<string, unknown>> | null =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;

/** A `{ value, max }` pool, or null when its value is not a number. A max of 0 or none is unknown. */
function pool(value: unknown, label: string): Reading | null {
  const found = asObject(value);
  const current = num(found?.['value']);
  if (current === null) {
    return null;
  }
  const max = num(found?.['max']);
  return { label, value: current, max: max !== null && max > 0 ? max : null };
}

export function actorReadings(actor: unknown): Readings {
  const readings = new Map<string, Reading>();
  const system = asObject(asObject(actor)?.['system']);
  const resources = asObject(system?.['resources']) ?? {};
  for (const [key, value] of Object.entries(resources)) {
    const direct = pool(value, labelOf(key));
    if (direct !== null) {
      readings.set(`resources.${key}`, direct);
      continue;
    }
    for (const [inner, nested] of Object.entries(asObject(value) ?? {})) {
      const found = pool(nested, labelOf(inner));
      if (found !== null) {
        readings.set(`resources.${key}.${inner}`, found);
      }
    }
  }
  return readings;
}

const MAX_RANK = 10;

/** A spellcasting entry's slots, rank by rank. */
function slotReadings(name: string, system: Loose, into: Map<string, Reading>, id: string): void {
  const slots = asObject(system?.['slots']);
  const prepared = asObject(system?.['prepared'])?.['value'] === 'prepared';
  for (let rank = 1; rank <= MAX_RANK; rank += 1) {
    const slot = asObject(slots?.[`slot${String(rank)}`]);
    if (slot === null) {
      continue;
    }
    if (prepared) {
      const spells = Array.isArray(slot['prepared']) ? (slot['prepared'] as unknown[]) : [];
      const filled = spells.map(asObject).filter((spell) => typeof spell?.['id'] === 'string');
      if (filled.length > 0) {
        const left = filled.filter((spell) => spell?.['expended'] !== true).length;
        into.set(`item.${id}.slot${String(rank)}.prepared`, {
          label: `${name}: rank ${String(rank)} prepared spells`,
          value: left,
          max: filled.length,
        });
      }
      continue;
    }
    const found = pool(slot, `${name}: rank ${String(rank)} slots`);
    if (found !== null && found.max !== null) {
      into.set(`item.${id}.slot${String(rank)}`, found);
    }
  }
}

export function itemReadings(item: unknown): Readings {
  const readings = new Map<string, Reading>();
  const found = asObject(item);
  const id = found?.['id'];
  const name = typeof found?.['name'] === 'string' ? found['name'] : 'An unnamed item';
  if (typeof id !== 'string') {
    return readings;
  }
  const system = asObject(found?.['system']);
  if (found?.['type'] === 'spellcastingEntry') {
    slotReadings(name, system, readings, id);
    return readings;
  }
  const pools: readonly (readonly [string, unknown, string])[] = [
    ['uses', asObject(system?.['location'])?.['uses'], `${name} uses`],
    ['frequency', system?.['frequency'], `${name} uses`],
    ['charges', system?.['uses'], `${name} charges`],
  ];
  for (const [key, value, label] of pools) {
    const reading = pool(value, label);
    /* Only a pool with a maximum is a resource; a bare number with none is bookkeeping. */
    if (reading !== null && reading.max !== null) {
      readings.set(`item.${id}.${key}`, reading);
    }
  }
  return readings;
}

/** Every pool that moved, as it reads now. A pool new or gone is no change, so it is not one. */
export function changedReadings(before: Readings, after: Readings): ResourceDelta[] {
  const deltas: ResourceDelta[] = [];
  for (const [key, now] of after) {
    const was = before.get(key);
    if (was !== undefined && was.value !== now.value) {
      deltas.push({ key, ...now, before: was.value });
    }
  }
  return deltas;
}
