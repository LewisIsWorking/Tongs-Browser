import type { BandSkipNotice } from './bandSubject.js';

/**
 * Saying why a creature produced no health band, once per creature and reason. Extracted from
 * `BandReporter` 2026-12-07, when that file reached src's 200-line limit; the rule is unchanged.
 *
 * ⛔ Added 2026-12-07 (Kibwe): a fight lost an enemy's band and nothing anywhere said why. A fight's
 * silence is explained once, not on every hit.
 */
export class SkipNotices {
  private readonly told = new Set<string>();

  public note(skips: readonly BandSkipNotice[], warn: (message: string) => void): void {
    for (const skip of skips) {
      const key = `${skip.tokenUuid}|${skip.reason}`;
      if (this.told.has(key)) {
        continue;
      }
      this.told.add(key);
      warn(skipLine(skip));
    }
  }
}

/** ⚠️ An ally produces no band by design, so its line must not read like a fault. */
function skipLine(skip: BandSkipNotice): string {
  const name = skip.name.trim() === '' ? 'a token' : skip.name;
  return skip.reason === 'ally'
    ? `${name} is an ally, so no band.`
    : `No health band for ${name}: ${skip.reason}.`;
}
