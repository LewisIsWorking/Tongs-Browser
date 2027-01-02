/**
 * What a requested roll reads and calls on Foundry and PF2e. Shapes read in PF2e 8.7.2's source, 2026-12-28.
 */
export interface RollMessage {
  readonly id?: string | null;
  readonly flags?: {
    readonly pf2e?: { readonly context?: { readonly options?: readonly string[] } };
  };
}

export interface CheckResult {
  readonly total: number;
}

/** PF2e calls back with the roll, its degree of success (null with no DC) and the chat card it made. */
export type CheckCallback = (
  roll: CheckResult,
  outcome: string | null | undefined,
  message: RollMessage | null | undefined
) => void;

export interface RollSkill {
  readonly label: string;
  readonly rank?: number | null;
  roll(options: object): Promise<CheckResult | null>;
}

export interface RollItem {
  readonly slug: string | null;
  readonly type: string;
}

export interface RollActor {
  readonly name: string;
  readonly type: string;
  readonly items: Iterable<RollItem>;
  readonly skills: Readonly<Record<string, RollSkill | undefined>>;
  readonly saves: Readonly<Record<'fortitude' | 'reflex' | 'will', RollSkill>>;
  readonly system: {
    readonly details: { readonly level: { readonly value: number } };
    readonly attributes: { readonly hp: { readonly value: number; readonly max: number } };
  };
  getActiveTokens(linked: boolean, document: boolean): readonly object[];
  getTokenDocument(): Promise<object>;
  applyDamage(options: object): Promise<unknown>;
  getCondition(slug: string): { readonly value: number | null } | null;
  increaseCondition(slug: string, options: { value: number }): Promise<unknown>;
  decreaseCondition(slug: string, options: { forceRemove: boolean }): Promise<unknown>;
  createEmbeddedDocuments(type: string, data: readonly object[]): Promise<unknown>;
}

/** PF2e's DamageRoll, healing included. `alter` keeps the damage types and rounds as PF2e's own buttons do. */
export interface AmountRoll {
  readonly total: number;
  evaluate(): Promise<AmountRoll>;
  toMessage(data: object): Promise<RollMessage>;
  alter(multiplier: number, addend: number): AmountRoll;
}

type AmountRollClass = new (formula: string) => AmountRoll;

export interface RollGlobals {
  readonly CONFIG: { readonly Dice: { readonly rolls: readonly AmountRollClass[] } };
  readonly ChatMessage: {
    getSpeaker(options: object): object;
    create(data: object): Promise<RollMessage>;
  };
  readonly fromUuid: (uuid: string) => Promise<{ toObject(): object } | null>;
}

/** Why a job was not rolled, in words for whoever asked. Anything else thrown is a fault. */
export class RollRefused extends Error {}

export function damageRoll(globals: RollGlobals, formula: string): AmountRoll {
  const DamageRoll = globals.CONFIG.Dice.rolls.find(({ name }) => name === 'DamageRoll');
  if (DamageRoll === undefined) {
    throw new Error('PF2e has no DamageRoll here.');
  }
  return new DamageRoll(formula);
}

export const DEGREES: Readonly<Record<string, string>> = {
  criticalSuccess: 'critical success',
  success: 'success',
  failure: 'failure',
  criticalFailure: 'critical failure',
};

/** What one job came to. */
export interface Rolled {
  readonly summary: string;
  readonly messageIds: readonly string[];
  readonly hp?: {
    readonly name: string;
    readonly before: number;
    readonly after: number;
    readonly max: number;
  };
}
