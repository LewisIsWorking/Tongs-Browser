import { MODULE_ID } from '../constants.js';

/** Tongs' own entry in Foundry's module list, where COO's helper GM finds `helper`. Added 2027-01-02. */
export interface OwnModule {
  helper?: object;
}

export const ownModule = (globals: object): OwnModule | undefined =>
  (
    globals as { game?: { modules?: { get(id: string): OwnModule | undefined } } }
  ).game?.modules?.get(MODULE_ID);
