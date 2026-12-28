/**
 * 🌍 Which world Foundry is opening, asked for before Foundry itself says. Added 2026-12-28 (Lewis: "We should
 * update this to tell you what world is loading").
 *
 * Foundry gives its modules nothing about the world until `init`, and until then the page is waiting for the world
 * to arrive, a minute or more for a big one. Two files it serves to everybody already know: `api/status` has the
 * id of the running world, and that world's own `world.json` has its title.
 *
 * ⚠️ The paths are relative to the game page, so a Foundry under a route prefix still answers.
 * ⛔ Only ever a nicety: any other answer, or none, is null, and the name waits for `init` as it used to.
 */
export interface OpeningWorld {
  readonly id: string;
  /** Empty when only the id could be read. */
  readonly title: string;
}

/** The part of `fetch` this uses. */
export type FetchJson = (
  path: string
) => Promise<{ readonly ok: boolean; json(): Promise<unknown> }>;

export async function findOpeningWorld(get: FetchJson): Promise<OpeningWorld | null> {
  const id = await textIn(get, 'api/status', 'world');
  if (id === '') return null;
  return { id, title: await textIn(get, `worlds/${encodeURIComponent(id)}/world.json`, 'title') };
}

/** One text value out of a JSON file, or an empty text for anything that is not one. */
async function textIn(get: FetchJson, path: string, key: string): Promise<string> {
  try {
    const answer = await get(path);
    if (!answer.ok) return '';
    const value = ((await answer.json()) as Record<string, unknown> | null)?.[key];
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}
