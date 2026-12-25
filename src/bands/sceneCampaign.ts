import type { PartyCampaignEntry, SceneEntry } from '../foundry/PartyAccess.js';
import { normalizeCampaign } from './partyCampaign.js';
import type { CampaignChoice } from './partyCampaign.js';

/**
 * The campaign of a character no campaign's party lists, from the scene their token stands on. Added 2026-12-25.
 *
 * ⭐ Lewis, 2026-12-25, after Ji Yun and Tarsus Longstaff were moved into a "Former" party: "TONGs should probably
 * also post when an actor in the former party has their health changed or does combat stuff". That party collects
 * characters of every campaign in a shared world, so one campaign code on it would send some of them to the wrong
 * table. Lewis names scenes "C06 | 10/The Sun Temple of Kibwe", which says whose table the character is at.
 *
 * ⛔ STILL NEVER A GUESS (`partyCampaign.ts`):
 * - only when no party answered, so a party's own code always wins and a mixed combat stays mixed;
 * - only a code before a "|", because "C10. Guard Room" is an area of a map;
 * - only a code some party in this world carries, so a stray "C1 | Cellar" is nobody's campaign;
 * - scenes naming two campaigns name none.
 */
const SCENE_CODE = /^\s*(C\d{1,3})\s*\|/i;

/** What `combatScenes` needs of an encounter. */
export interface SceneCombat {
  readonly combatants?: {
    readonly contents?: readonly {
      readonly sceneId?: string;
      readonly actor?: { readonly type?: string } | null;
    }[];
  };
}

/** The names of the scenes this encounter's player characters are fighting on. */
export function combatScenes(
  scenes: readonly SceneEntry[],
  combat: SceneCombat | undefined
): string[] {
  const ids = new Set(
    (combat?.combatants?.contents ?? []).flatMap((combatant) =>
      combatant.actor?.type === 'character' ? [combatant.sceneId] : []
    )
  );
  return scenes.filter((scene) => ids.has(scene.id)).map((scene) => scene.name);
}

/** The names of the scenes holding a token of this world actor, whichever scene the GM is looking at. */
export function characterScenes(scenes: readonly SceneEntry[], actorId: string): string[] {
  return scenes.filter((scene) => scene.actorIds.includes(actorId)).map((scene) => scene.name);
}

/** Fills a choice no party answered with the one campaign these scenes are named for. */
export function withSceneCampaign(
  choice: CampaignChoice,
  sceneNames: readonly string[],
  parties: readonly PartyCampaignEntry[]
): CampaignChoice {
  if (choice.kind !== 'none') {
    return choice;
  }
  const known = new Set(parties.map((party) => normalizeCampaign(party.campaign)));
  const codes = new Set(
    sceneNames
      .map((name) => normalizeCampaign(SCENE_CODE.exec(name)?.[1]))
      .filter((code) => code !== '' && known.has(code))
  );
  const [only] = codes;
  return only !== undefined && codes.size === 1 ? { kind: 'one', code: only } : choice;
}
