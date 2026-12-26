import { activity } from '../bands/activityLog.js';
import { logLoadTimes, registerLoadTimesMenu, type LoadTimesGlobals } from './loadTimesMenu.js';
import { startLoadRecorder, type RecorderGlobals } from './startLoadRecorder.js';

/**
 * ⏱️ Imported for its side effect by the loading screen, which main.ts imports first: the recorder has to be running
 * before Foundry's first hook, and main.ts itself sits at its size limit. Added 2026-12-26.
 *
 * ⚠️ Handed `globalThis` itself, never a copy: `game` and `canvas` are replaced while Foundry starts.
 */
startLoadRecorder(globalThis as unknown as RecorderGlobals);

Hooks.once('init', () => {
  if (game !== undefined) {
    registerLoadTimesMenu(game.settings, globalThis as LoadTimesGlobals);
  }
});
Hooks.once('ready', () => {
  logLoadTimes(globalThis as LoadTimesGlobals, activity);
});
