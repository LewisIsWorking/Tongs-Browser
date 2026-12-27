import { MODULE_ID } from '../constants.js';
import { logger } from '../core/Logger.js';
import { readGmPresence } from '../foundry/DesignatedGm.js';
import type { GmGame } from '../foundry/DesignatedGm.js';
import type { FacingSettings } from './startTokenFacing.js';

/**
 * Party characters' tokens always show their name, to everyone. Added 2026-12-27.
 *
 * Lewis: every party member's token should "always show their name but that hasn't happened for new
 * sheets". Nothing had ever set it: old sheets were set by hand, and the sheets COO makes for new players
 * carry no name setting, which Foundry reads as "never shown".
 *
 * ⚠️ ONCE PER TOKEN. Each token is marked when its name is switched on, and a marked token is never
 *    changed again, so a GM who hides one name afterwards (a disguise) keeps it hidden.
 * ⚠️ Being placed is not the only way in: COO writes tokens into a closed world, and a sheet can join
 *    the party after its token is down. So the designated GM's browser also sets the scene it opens.
 */
export const NAMES_SETTING = 'partyTokenNames';
const NAMED_FLAG = 'nameShown';

/** CONST.TOKEN_DISPLAY_MODES.ALWAYS: shown at all times, to every user. */
const ALWAYS = 50;

interface NamedToken {
  readonly id?: string | null;
  readonly _source?: {
    readonly displayName?: number;
    readonly flags?: Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;
  };
  /** The world actor. `parties` is PF2e's and SF2e's own set of the parties that list it. */
  readonly baseActor?: {
    readonly type?: string;
    readonly parties?: { readonly size: number };
  } | null;
  updateSource?(changes: object): unknown;
}

interface NamedScene {
  readonly tokens?: { readonly contents: readonly NamedToken[] };
  updateEmbeddedDocuments?(type: 'Token', updates: object[]): Promise<unknown>;
}

/** What makes this token show its name. Null when it is not a party character's, or was done before. */
function nameChange(token: NamedToken): object | null {
  const actor = token.baseActor;
  if (actor?.type !== 'character' || (actor.parties?.size ?? 0) === 0) {
    return null;
  }
  if (token._source?.flags?.[MODULE_ID]?.[NAMED_FLAG] === true) {
    return null;
  }
  return { displayName: ALWAYS, flags: { [MODULE_ID]: { [NAMED_FLAG]: true } } };
}

async function nameScene(scene: NamedScene | null | undefined): Promise<void> {
  const updates = (scene?.tokens?.contents ?? []).flatMap((token) => {
    const change = typeof token.id === 'string' ? nameChange(token) : null;
    return change === null ? [] : [{ _id: token.id, ...change }];
  });
  if (updates.length > 0) {
    await scene?.updateEmbeddedDocuments?.('Token', updates);
  }
}

export function startPartyNames(
  hooks: FoundryHooks,
  settings: FacingSettings,
  globals: object
): void {
  settings.register(MODULE_ID, NAMES_SETTING, {
    name: "Party characters' tokens always show their name",
    hint:
      "A party character's token shows its name to everyone, when it is placed and when a GM opens a " +
      'scene it is already on. Each token is set once, so a name you hide afterwards stays hidden.',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true,
  });
  const on = (): boolean => settings.get(MODULE_ID, NAMES_SETTING) !== false;
  const view = globals as {
    readonly game?: GmGame;
    readonly canvas?: { readonly scene?: NamedScene | null };
  };
  hooks.on('preCreateToken', (token: NamedToken) => {
    const change = on() ? nameChange(token) : null;
    if (change !== null) {
      token.updateSource?.(change);
    }
  });
  const sweep = (): void => {
    if (!on() || !readGmPresence({ getGame: () => view.game }).isMe) {
      return;
    }
    nameScene(view.canvas?.scene).catch((error: unknown) => {
      logger.warn(
        `Party token names were not set: ${error instanceof Error ? error.message : String(error)}`
      );
    });
  };
  hooks.on('canvasReady', sweep);
  /* The first canvas can be up before `ready` starts this. */
  sweep();
}
