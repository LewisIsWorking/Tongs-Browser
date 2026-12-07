import { allCombatants, combatsWithToken } from '../automation/tokenCombats.js';
import type { CombatRef } from '../automation/tokenCombats.js';
import { parseTokenUuid } from '../deck/buildApplyPorts.js';
import { bandSkipReason, readBandSubject } from './bandSubject.js';
import type { CampaignCombatant } from './combatCampaign.js';
import type { BandSkipNotice, BandSubject, NameRules, TokenView } from './bandSubject.js';

/**
 * Reading Foundry's tokens into what a band needs. Added 2026-09-14.
 *
 * ⛔ MEASURED on pf2e 8.5.0, 2026-09-14, before this was written:
 *
 * - `updateActor` fires for BOTH kinds of token. An unlinked token's change arrives as its synthetic
 *   actor, `isToken: true`, with `actor.token` the token document; a linked actor's arrives with
 *   `isToken: false`, and every token of it on the scene shows the change.
 * - `hasCondition('invisible')` answers on PF2e actors; `document.hidden` is the GM's hide toggle.
 * - The name rule and "The creature" are PF2e's own; see `bandSubject.ts`.
 *
 * ⚠️ Every Foundry method is called on its own object (`actor.getActiveTokens`, `actor.hasCondition`,
 * `combatants.contents`), the rule the automation's adapters already follow.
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

/**
 * A token's art as a full URL, or null. Added 2026-09-15 for the band album. ⚠️ Only http and https leave the
 * browser: a data: or blob: URL means nothing to the server, and a path relative to the game is resolved
 * against where the game is served, which on The Forge is a public host.
 */
export function imageUrl(src: string | null | undefined, globals: BandGlobals): string | null {
  if (typeof src !== 'string' || src === '') {
    return null;
  }
  try {
    const url = new URL(src, globals.location?.href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** PF2e's conditions that keep a creature from the players' view, whatever its token shows. */
export const UNSEEN = ['invisible', 'undetected', 'unnoticed'];
const MYSTIFIED_KEY = 'PF2E.Token.Mystified.TheCreature';

export function nameRules(globals: BandGlobals): NameRules {
  const localized = globals.game?.i18n?.localize?.(MYSTIFIED_KEY);
  return {
    nameVisibility: globals.game?.pf2e?.settings?.tokens?.nameVisibility === true,
    mystifiedName:
      localized === undefined || localized === MYSTIFIED_KEY ? 'The creature' : localized,
  };
}

export function viewOf(token: TokenDocLike, globals: BandGlobals): TokenView | null {
  const actor = token.actor;
  const hp = actor?.system?.attributes?.hp;
  if (
    actor === null ||
    actor === undefined ||
    typeof token.uuid !== 'string' ||
    typeof hp?.value !== 'number' ||
    typeof hp.max !== 'number'
  ) {
    return null;
  }
  return {
    tokenUuid: token.uuid ?? '',
    name: token.name ?? '',
    hidden: token.hidden === true,
    playersCanSeeName: token.playersCanSeeName === true,
    hp: hp.value,
    maxHp: hp.max,
    traits: actor.system?.traits?.value ?? [],
    ally: actor.hasPlayerOwner === true || actor.alliance === 'party',
    inCombat: combatOfToken(globals, token.uuid) !== undefined,
    unseen: UNSEEN.some((slug) => actor.hasCondition?.(slug) === true),
    image: imageUrl(token.texture?.src, globals),
    character: actor.type === 'character',
    ...stamina(hp.sp),
  };
}

/** Stamina Points, only when the variant gives this actor a pool; see `TokenView.sp`. */
function stamina(
  sp: { readonly value?: number; readonly max?: number } | null | undefined
): { sp: number; maxSp: number } | Record<string, never> {
  return typeof sp?.value === 'number' && typeof sp.max === 'number' && sp.max > 0
    ? { sp: sp.value, maxSp: sp.max }
    : {};
}

const subjectOf = (view: TokenView | null, globals: BandGlobals): BandSubject | null =>
  view === null ? null : readBandSubject(view, nameRules(globals));

/** The encounter a token is fighting in, a started one first; undefined when it is in none. */
export function combatOfToken(
  globals: BandGlobals,
  tokenUuid: string
): CombatRef<BandCombatant> | undefined {
  const ids = parseTokenUuid(tokenUuid);
  return ids === null ? undefined : combatsWithToken(globals, ids.sceneId, ids.tokenId)[0];
}

/**
 * The tokens an `updateActor` concerns: the synthetic actor's one token, or every token of a linked
 * actor, on the viewed scene or fighting in any encounter on another.
 */
function tokensOfActor(actor: unknown, globals: BandGlobals): TokenDocLike[] {
  const doc = actor as ActorLike | null | undefined;
  if (doc?.isToken === true) {
    return [doc.token].filter((t): t is TokenDocLike => t !== null && t !== undefined);
  }
  if (doc === null || doc === undefined) {
    return [];
  }
  const fighting = allCombatants(globals).flatMap(({ combatant }) =>
    combatant.token?.actor === doc ? [combatant.token] : []
  );
  /* One token document is one object, whether the scene or an encounter handed it over. */
  return [...new Set([...(doc.getActiveTokens?.(true, true) ?? []), ...fighting])];
}

export function viewsForActor(actor: unknown, globals: BandGlobals): (TokenView | null)[] {
  return tokensOfActor(actor, globals).map((token) => viewOf(token, globals));
}

/** What one actor's update says about bands: a subject per token, and the reason for each silence. */
export interface BandRead {
  readonly subjects: (BandSubject | null)[];
  readonly skips: BandSkipNotice[];
}

/**
 * One pass over this actor's tokens. ⚠️ Read together since 2026-12-07: the subjects and the skip reasons
 * were two functions reading the same tokens twice on every hit.
 */
export function readBandForActor(actor: unknown, globals: BandGlobals): BandRead {
  const subjects: (BandSubject | null)[] = [];
  const skips: BandSkipNotice[] = [];
  for (const token of tokensOfActor(actor, globals)) {
    const view = viewOf(token, globals);
    const subject = subjectOf(view, globals);
    subjects.push(subject);
    const reason = view === null ? 'no readable hp' : bandSkipReason(view);
    if (subject === null && reason !== null) {
      skips.push({
        tokenUuid: view?.tokenUuid ?? token.uuid ?? '',
        name: view?.name ?? token.name ?? '',
        reason,
      });
    }
  }
  return { subjects, skips };
}

/** Every token in every encounter, read as it is: the player-hit reporter's starting point. */
export function combatViews(globals: BandGlobals): (TokenView | null)[] {
  return allCombatants(globals).map(({ combatant }) =>
    combatant.token ? viewOf(combatant.token, globals) : null
  );
}

/** Every token in every encounter, to remember its band before anything changes. */
export function combatSubjects(globals: BandGlobals): (BandSubject | null)[] {
  return combatViews(globals).map((view) => subjectOf(view, globals));
}
