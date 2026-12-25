/**
 * Foundry's `game`, described only as far as `PartyAccess.ts` reads it. Moved out of that file 2026-12-25, when it
 * reached its size limit. Types only: nothing here lists a document.
 */

/** An actor, described only as far as listing parties needs. */
export interface ActorLike {
  readonly uuid?: string;
  readonly name?: string;
  readonly type?: string;
  readonly isOwner?: boolean;
  testUserPermission?: (user: unknown, level: string) => boolean;
  getFlag?: (scope: string, key: string) => unknown;
  /** A party's own member list: `system.details.members`, each `{ uuid }`. */
  readonly system?: {
    readonly details?: { readonly members?: readonly { readonly uuid?: unknown }[] };
  };
  /** ⚠️ Read directly: `getFlag` throws for a scope that is no installed package, and "coo" is COO's server. */
  readonly flags?: { readonly coo?: { readonly former?: unknown } };
}

export interface UserLike {
  readonly id?: string;
  readonly name?: string;
  readonly isGM?: boolean;
  readonly active?: boolean;
}

/** Foundry's `game`, described only as far as this reads it. */
export interface FoundryGame {
  /** PF2e adds `party`: the world's active party, "The Party" unless a GM chose another. */
  readonly actors?: Iterable<ActorLike> & { readonly party?: ActorLike | null };
  readonly users?: Iterable<UserLike>;
  readonly scenes?: Iterable<{
    readonly id?: string;
    readonly name?: string;
    readonly tokens?: Iterable<{ readonly actorId?: string | null }>;
  }>;
  readonly user?: UserLike;
  /** The running world, "c05": a world named for one campaign is that campaign's (`withWorldCampaign`). */
  readonly world?: { readonly id?: string };
}
