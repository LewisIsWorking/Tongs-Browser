import type { BandPost, CooResponse, PostOutcome } from './cooTypes.js';

/**
 * What became of a post after ComeOnOverUno took it. Added 2026-12-28.
 *
 * ⛔ A 200 IS NOT A POST. Found live in C01: the activity window said "combat-band 200" for two hits on The Cleaver
 * while Lewis asked why no band had come. COO answers 200 once it has the hit, and says in the body whether
 * Telegram took the message: `announced` for a band, `posted` for a hit on a player character. Nobody read it, so
 * a post Telegram refused looked exactly like one that worked, and so did a hit inside the same band.
 */
export async function topicOutcome(
  response: CooResponse | 'signed-out',
  field: 'announced' | 'posted'
): Promise<PostOutcome> {
  if (response === 'signed-out') {
    return response;
  }
  if (response.status !== 200) {
    return 'failed';
  }
  /* An answer that cannot be read is no proof of a refusal, so it counts as sent, as it always did. */
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  return body?.[field] === false ? 'refused' : 'sent';
}

/** One line for the GM's activity window: which hit, and what the combat topic got. */
export function bandNote(post: BandPost): string {
  const health = `${post.name}, ${String(post.hp)}/${String(post.maxHp)} HP (${post.word})`;
  return post.announce
    ? `${health}: posted to the combat topic`
    : `${health}: same band as before, so nothing was posted to the combat topic`;
}
