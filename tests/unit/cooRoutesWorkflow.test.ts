import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const workflowPath = fileURLToPath(
  new URL('../../.github/workflows/coo-routes.yml', import.meta.url)
);
const workflow = readFileSync(workflowPath, 'utf8');

function indent(line: string): number {
  return line.length - line.trimStart().length;
}

/** Reads every line under a YAML key at the same indent, until the next line at that indent or less. */
function blockUnder(key: string): string[] {
  const lines = workflow.split('\n');
  const header = lines.findIndex((line) => line.trim() === `${key}:`);
  if (header === -1 || lines[header] === undefined) return [];
  const base = indent(lines[header]);
  const body: string[] = [];
  for (const line of lines.slice(header + 1)) {
    if (line.trim() !== '' && indent(line) <= base) break;
    body.push(line);
  }
  return body.map((line) => line.trim()).filter((line) => line !== '');
}

describe('coo-routes workflow', () => {
  it('runs check:routes on a schedule and on PRs that change src', () => {
    const triggers = blockUnder('on').join('\n');

    expect(triggers).toContain('schedule:');
    expect(triggers).toMatch(/cron: '17 6 \* \* \*'/);
    expect(triggers).toContain('workflow_dispatch:');

    const pullRequest = blockUnder('pull_request');
    expect(pullRequest).toContain('paths:');
    expect(pullRequest).toContain("- 'src/**'");

    expect(workflow).toMatch(/run: \|\n\s+set \+e\n\s+npm run check:routes/);
  });

  it('asks only for read permission', () => {
    expect(blockUnder('permissions')).toEqual(['contents: read']);
    expect(workflow).not.toMatch(/contents: write|write-all/);
  });
});
