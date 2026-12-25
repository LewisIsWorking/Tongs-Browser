import { MODULE_ID } from '../constants.js';
import type { AssignableUser, PartyCandidate, Viewer } from './PartyRoster.js';

/**
 * The ONE place this module lists Foundry documents. Added 2026-09-02.
 *
 * ⚠️ `npm run check:documents` allows `game.actors` and `game.users` here and nowhere else in `src/`.
 * That is not bureaucracy: listing documents is the only thing this module does that can leak a name
 * a user has no permission to see. Everything else is about a pointer, and a pointer cannot tell a
 * player that a sheet or a party exists.
 *
 * The obligation that comes with being the boundary: enumerate and filter in the same breath. Nothing
 * unfiltered leaves this file.
 *
 * ⚠️ FAIL CLOSED. A document that cannot answer "may this user see you?" is EXCLUDED, not included.
 * Foundry already declines to send a client documents it has no permission for, so in practice this
 * filter is the second line rather than the first, but "the server would not have sent it" is a claim
 * about somebody else's code that nothing here can verify. The cost of being wrong in one direction
 * is a party missing from a list; in the other it is a name a player was never meant to read.
 */

/** Foundry's ownership levels, by the names its own `CONST` uses. */
const LIMITED = 'LIMITED';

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

export interface PartyAccessOptions {
  /** Read live rather than captured: a scene change or a reconnect replaces these collections. */
  readonly getGame: () => FoundryGame | undefined;
}

/** The party actor type, which PF2e and its derivatives both use. */
const PARTY_TYPE = 'party';

/** The flag a GM sets to let players create sheets in a given party. */
export const PLAYER_CREATION_FLAG = 'allowPlayerCreation';

/** The flag a GM sets to name the Path Wars campaign a party plays in; see `bands/partyCampaign.ts`. */
export const PARTY_CAMPAIGN_FLAG = 'bandsCampaign';

/** A party, the campaign code its flag holds (raw: `bands` decides what counts as a code), and its members. */
export interface PartyCampaignEntry {
  readonly uuid: string;
  readonly name: string;
  readonly campaign: unknown;
  /** Actor uuids from the party's own `system.details.members`. */
  readonly members: readonly string[];
  /** The world's primary party (PF2e's active party). Added 2026-10-08: new players' sheets default to it. */
  readonly primary?: boolean;
}

/**
 * Every party this user is allowed to know exists.
 *
 * ⚠️ LIMITED is the bar, not OBSERVER, and the difference is deliberate. LIMITED is precisely the
 * level at which Foundry considers a name fit to show, and choosing a party to create in needs
 * nothing more than its name. Requiring OBSERVER would hide parties a player can legitimately see
 * listed elsewhere in Foundry's own interface, which would read as this module being broken.
 */
export function readParties(options: PartyAccessOptions): PartyCandidate[] {
  const game = options.getGame();
  const viewer = game?.user;
  if (game?.actors === undefined || viewer === undefined) {
    return [];
  }

  const parties: PartyCandidate[] = [];
  for (const actor of game.actors) {
    if (actor.type !== PARTY_TYPE) {
      continue;
    }
    if (actor.testUserPermission?.(viewer, LIMITED) !== true) {
      continue;
    }
    if (actor.uuid === undefined || actor.name === undefined) {
      continue;
    }
    parties.push({
      uuid: actor.uuid,
      name: actor.name,
      isOwner: actor.isOwner === true,
      playerCreationEnabled: actor.getFlag?.(MODULE_ID, PLAYER_CREATION_FLAG) === true,
    });
  }
  return parties;
}

/**
 * The users a sheet could be handed to.
 *
 * ⚠️ Unfiltered by permission ON PURPOSE, and it is worth saying why so that nobody "fixes" it. User
 * documents are not secret: Foundry shows every player's name in its own user list and on the login
 * screen, so hiding them here would protect nothing and would make a GM's picker wrong. WHO MAY BE
 * OFFERED is decided by `assignableUsers` in `PartyRoster`, which cuts a player's list to themselves.
 */
export function readUsers(options: PartyAccessOptions): AssignableUser[] {
  const game = options.getGame();
  if (game?.users === undefined) {
    return [];
  }

  const users: AssignableUser[] = [];
  for (const user of game.users) {
    if (user.id === undefined || user.name === undefined) {
      continue;
    }
    users.push({ id: user.id, name: user.name, isGm: user.isGM === true });
  }
  return users;
}

/**
 * Every party, with its campaign flag, for the GM's party campaigns menu. Added 2026-09-15.
 *
 * ⛔ GM ONLY. A campaign code is only ever set by a GM, and a player has no reason to list them. A
 * viewer who is not a GM, or cannot be identified, gets nothing.
 */
export function readPartyCampaigns(options: PartyAccessOptions): PartyCampaignEntry[] {
  const game = options.getGame();
  if (game?.user?.isGM !== true || game.actors === undefined) {
    return [];
  }
  const entries: PartyCampaignEntry[] = [];
  const primary = game.actors.party?.uuid;
  for (const actor of game.actors) {
    if (actor.type === PARTY_TYPE && actor.uuid !== undefined && actor.name !== undefined) {
      entries.push({
        uuid: actor.uuid,
        name: actor.name,
        campaign: actor.getFlag?.(MODULE_ID, PARTY_CAMPAIGN_FLAG),
        members: (actor.system?.details?.members ?? []).flatMap((member) =>
          typeof member.uuid === 'string' ? [member.uuid] : []
        ),
        primary: primary !== undefined && actor.uuid === primary,
      });
    }
  }
  return entries;
}

/** A scene's name and the world actors with a token on it. */
export interface SceneEntry {
  readonly id: string;
  readonly name: string;
  readonly actorIds: readonly string[];
}

/** Every scene, for `bands/sceneCampaign.ts`. ⛔ GM ONLY, as above: a scene's name can spoil what is coming. */
export function readScenes(game: FoundryGame | undefined): SceneEntry[] {
  return game?.user?.isGM !== true
    ? []
    : [...(game.scenes ?? [])].map((scene) => ({
        id: scene.id ?? '',
        name: scene.name ?? '',
        actorIds: [...(scene.tokens ?? [])].flatMap(({ actorId }) => actorId ?? []),
      }));
}

/** Who is asking. Absent or unidentifiable reads as a player, which is the safer of the two. */
export function readViewer(options: PartyAccessOptions): Viewer & { readonly id: string } {
  const user = options.getGame()?.user;
  return { id: user?.id ?? '', isGm: user?.isGM === true };
}
