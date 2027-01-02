import { AUTOMATION_MUTATIONS } from './automation.ts';
import { AUTO_DAMAGE_MUTATIONS } from './autoDamage.ts';
import { BANDS_MUTATIONS } from './bands.ts';
import { ENCOUNTER_MUTATIONS } from './encounter.ts';
import { ENEMIES_MUTATIONS } from './enemies.ts';
import { CREATION_MUTATIONS } from './creation.ts';
import { DAMAGE_UNDO_MUTATIONS } from './damageUndo.ts';
import { DECK_MUTATIONS } from './deck.ts';
import { INTERACTION_MUTATIONS } from './interaction.ts';
import { LOADING_MUTATIONS } from './loading.ts';
import { SPELL_CAST_MUTATIONS } from './spellCasts.ts';
import { STRIKE_PAIRING_MUTATIONS } from './strikePairing.ts';
import { SWAP_MUTATIONS } from './swaps.ts';
import { WELCOME_MUTATIONS } from './welcome.ts';
import { WELCOME_IMPORT_MUTATIONS } from './welcomeImport.ts';
import { DUAL_CLASS_MUTATIONS } from './dualClass.ts';
import { FACING_MUTATIONS } from './facing.ts';
import { COO_ROLL_MUTATIONS } from './cooRolls.ts';
import { SMITE_MUTATIONS } from './smite.ts';
import { LEVEL_MUTATIONS } from './levels.ts';
import { ROLL_POST_MUTATIONS } from './rollPosts.ts';
import type { RecordedMutation } from './shape.ts';

export type { RecordedMutation } from './shape.ts';

/**
 * Every mutation that MUST still be caught, in one list. Split into two files 2026-09-08 when this
 * one crossed the 200 line limit, and split by WHERE the defect lives rather than by size: the
 * creation path fails on a GM's client where Foundry refuses nothing, and the input path fails with
 * every call count identical. Those are different kinds of invisible, and they read better apart.
 */
export const RECORDED: readonly RecordedMutation[] = [
  ...CREATION_MUTATIONS,
  ...INTERACTION_MUTATIONS,
  ...DECK_MUTATIONS,
  ...AUTOMATION_MUTATIONS,
  ...AUTO_DAMAGE_MUTATIONS,
  ...STRIKE_PAIRING_MUTATIONS,
  ...SPELL_CAST_MUTATIONS,
  ...ENEMIES_MUTATIONS,
  ...BANDS_MUTATIONS,
  ...DAMAGE_UNDO_MUTATIONS,
  ...ENCOUNTER_MUTATIONS,
  ...SWAP_MUTATIONS,
  ...WELCOME_MUTATIONS,
  ...WELCOME_IMPORT_MUTATIONS,
  ...DUAL_CLASS_MUTATIONS,
  ...FACING_MUTATIONS,
  ...COO_ROLL_MUTATIONS,
  ...SMITE_MUTATIONS,
  ...LEVEL_MUTATIONS,
  ...ROLL_POST_MUTATIONS,
  ...LOADING_MUTATIONS,
];
