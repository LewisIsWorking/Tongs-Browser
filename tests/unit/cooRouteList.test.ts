import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { cooPathsIn } from '../../scripts/live/cooRoutes.ts';
import { listSourceFiles } from '../../scripts/sizes/listing.ts';

/** The GUID `cooPathsIn` fills template holes with, written as `{id}` in the fixture. */
const STAND_IN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const FIXTURE = fileURLToPath(new URL('../fixtures/coo-routes.txt', import.meta.url));
const REMINDER =
  "When you change this list, change ComeOnOverUno's " +
  'ServerFoundryCorsPipelineTests.EveryRouteTongsCalls too, and for a new endpoint its EndpointAdminSurface and ' +
  'PathWarsRoutesStayMappedTests: without them it is dropped from the merge queue.';

/** Every distinct COO path quoted in `sources`, with holes as `{id}`, sorted. */
function calledPaths(sources: string[]): string[] {
  return [
    ...new Set(
      sources.flatMap((source) => cooPathsIn(source).map((path) => path.replace(STAND_IN, '{id}')))
    ),
  ].sort();
}

function listedPaths(): string[] {
  return readFileSync(FIXTURE, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .sort();
}

/** Names each path added in `src/` or dropped from the fixture. */
function routeDifferences(calls: string[], listed: string[]): string[] {
  return [
    ...calls.filter((path) => !listed.includes(path)).map((path) => `added: ${path}`),
    ...listed.filter((path) => !calls.includes(path)).map((path) => `missing: ${path}`),
  ];
}

function differenceMessage(calls: string[], listed: string[]): string {
  return [
    'COO paths in src/ differ from tests/fixtures/coo-routes.txt.',
    REMINDER,
    ...routeDifferences(calls, listed),
  ].join('\n');
}

describe('checked-in COO path list', () => {
  it('lists every COO path the source calls, and no others', () => {
    const sources = listSourceFiles()
      .filter((file) => file.startsWith('src/'))
      .map((file) => readFileSync(file, 'utf8'));
    const calls = calledPaths(sources);
    const listed = listedPaths();

    expect(routeDifferences(calls, listed), differenceMessage(calls, listed)).toEqual([]);
  });

  it('reports an added path by name', () => {
    const calls = calledPaths([
      "get('/api/pathwars/players'); post('/api/foundry/tongs/waiting');",
    ]);
    const listed = ['/api/pathwars/players'];

    expect(routeDifferences(calls, listed)).toEqual(['added: /api/foundry/tongs/waiting']);
    expect(differenceMessage(calls, listed)).toContain('/api/foundry/tongs/waiting');
    expect(differenceMessage(calls, listed)).toContain(REMINDER);
  });
});
