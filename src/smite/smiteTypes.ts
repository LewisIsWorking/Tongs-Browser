/**
 * What Channel Smite reads and writes on Foundry and PF2e. Shapes read in PF2e 8.7.2, 2026-12-27.
 *
 * ⭐ Only what can really be missing is optional: the macro runs long after `ready`, on a character's sheet, so
 *    Foundry's globals and PF2e's prepared data are there.
 */
type Flags = Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;

export interface SmiteCreature {
  /** PF2e's own reading of the traits: "living", "undead", "construct" or "object". */
  readonly modeOfBeing?: string;
  readonly system?: {
    readonly attributes?: { readonly hp?: { readonly negativeHealing?: boolean } };
  };
}

export interface SmiteActor extends SmiteCreature {
  readonly name: string;
  readonly isOwner: boolean;
  readonly flags: Flags;
  readonly items: Iterable<SmiteItem>;
  readonly itemTypes: {
    readonly spellcastingEntry: readonly FontEntry[];
    readonly spell: readonly SmiteItem[];
  };
  readonly system: NonNullable<SmiteCreature['system']> & {
    /** A character's Strikes; other actors may have none. */
    readonly actions?: readonly SmiteStrike[];
  };
  update(data: object): Promise<unknown>;
  createEmbeddedDocuments(type: string, data: readonly object[]): Promise<readonly SmiteItem[]>;
}

export interface SmiteItem {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly type: string;
  readonly isMelee?: boolean;
  readonly flags: Flags;
  readonly system: {
    readonly location?: { readonly value?: string | null };
    readonly equipped?: { readonly carryType?: string };
  };
  delete(): Promise<unknown>;
}

export interface SmiteStrike {
  readonly type: string;
  readonly ready: boolean;
  readonly item: SmiteItem;
  /** The Strike at no, one and two steps of multiple attack penalty. */
  readonly variants: readonly { roll(options: object): Promise<unknown> }[];
}

export interface FontSlot {
  readonly value: number;
  readonly prepared: readonly { readonly id: string | null; readonly expended?: boolean }[];
}

export interface FontEntry {
  readonly id: string;
  readonly name: string;
  readonly statistic: { readonly dc: { readonly value: number } };
  readonly system: {
    readonly prepared: { readonly value: string; readonly flexible?: boolean };
    readonly slots: Readonly<Record<string, FontSlot | undefined>>;
  };
  update(data: object): Promise<unknown>;
  /** PF2e's own, marking one prepared slot spent. */
  setSlotExpendedState(rank: number, index: number, expended: boolean): Promise<unknown>;
}

export interface SmiteTarget {
  readonly name: string;
  readonly actor: SmiteCreature | null;
}

interface SmiteRoll {
  readonly total: number;
  evaluate(): Promise<SmiteRoll>;
  toMessage(data: object): Promise<unknown>;
}

export interface SmiteGlobals {
  readonly game: {
    readonly user: {
      readonly character: SmiteActor | null;
      readonly targets: Iterable<SmiteTarget>;
    };
    readonly time: { readonly worldTime: number };
  };
  readonly canvas: {
    readonly tokens: { readonly controlled: readonly { readonly actor: SmiteActor | null }[] };
  };
  readonly ui: { readonly notifications: { warn(message: string): unknown } };
  readonly foundry: {
    readonly applications: {
      readonly api: {
        readonly DialogV2: {
          wait(options: object): Promise<unknown>;
          confirm(options: object): Promise<unknown>;
        };
      };
    };
    readonly dice: { readonly Roll: new (formula: string) => SmiteRoll };
    readonly utils: { randomID(): string };
  };
  readonly ChatMessage: {
    getSpeaker(options: object): object;
    create(data: object): Promise<unknown>;
  };
}
