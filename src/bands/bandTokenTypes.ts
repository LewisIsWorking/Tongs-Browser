import type { CombatRef } from '../automation/tokenCombats.js';
import type { CampaignCombatant } from './combatCampaign.js';

/**
 * Foundry's token, actor and combat shapes as the band code reads them. Extracted from `bandTokens.ts`
 * 2026-12-07 to keep that file inside src's 200-line limit. ⚠️ Shapes only: nothing here runs, so the
 * measured notes that justify each field stay in `bandTokens.ts`.
 */
export interface TokenDocLike {
  readonly id?: string;
  readonly uuid?: string;
  readonly name?: string;
  readonly hidden?: boolean;
  readonly playersCanSeeName?: boolean;
  /** The token's art: a Forge asset URL, or a path relative to the game. */
  readonly texture?: { readonly src?: string | null } | null;
  readonly actor?: ActorLike | null;
}

export interface ActorLike {
  readonly isToken?: boolean;
  readonly type?: string;
  readonly token?: TokenDocLike | null;
  readonly hasPlayerOwner?: boolean;
  readonly alliance?: string | null;
  readonly system?: {
    readonly attributes?: {
      readonly hp?: {
        readonly value?: number;
        readonly max?: number;
        /** PF2e's Stamina variant: Stamina Points, spent before HP. Absent when the variant is off. */
        readonly sp?: { readonly value?: number; readonly max?: number } | null;
      };
    };
    readonly traits?: { readonly value?: readonly string[] };
  };
  getActiveTokens?(linked: boolean, document: boolean): readonly TokenDocLike[];
  hasCondition?(slug: string): boolean;
}

export interface BandCombatant extends CampaignCombatant {
  readonly tokenId?: string;
  readonly sceneId?: string;
  readonly token?: (TokenDocLike & NonNullable<CampaignCombatant['token']>) | null;
}

/** ⛔ EVERY encounter, not the one the tracker shows: see `automation/tokenCombats.ts`. */
export interface BandGlobals {
  readonly game?: {
    readonly combats?: { readonly contents?: readonly CombatRef<BandCombatant>[] } | null;
    readonly pf2e?: {
      readonly settings?: { readonly tokens?: { readonly nameVisibility?: boolean } };
    };
    readonly i18n?: { localize?(key: string): string };
  };
  /** Where the game is served from, so a token path relative to it can be sent as a full URL. */
  readonly location?: { readonly href?: string };
}
