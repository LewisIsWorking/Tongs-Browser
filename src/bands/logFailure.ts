import { logger } from '../core/Logger.js';

/** A `.catch` for a hook's work: a failure is logged under what failed, never thrown into Foundry. */
export const logFailure = (what: string) => (error: unknown) => {
  logger.warn(`${what} failed: ${error instanceof Error ? error.message : String(error)}`);
};
