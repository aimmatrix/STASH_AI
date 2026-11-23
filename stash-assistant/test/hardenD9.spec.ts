// Hardening D9 (OPS-15): the repo-root workflow runs the type-check and the tests for every change under stash-assistant/, on Node 22,
// and the tests once more in Pacific/Auckland, plus (R8-1) a third job that builds and starts the image. (No YAML parser is a dependency, so the file is read as text.)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FILE = join(__dirname, '..', '..', '.github', 'workflows', 'assistant.yml');

describe('D9 (OPS-15): CI for the assistant', () => {
  it('exists at the repo root and runs only for changes under stash-assistant/ (and to itself)', () => {
    expect(existsSync(FILE)).toBe(true);
    const y = readFileSync(FILE, 'utf8');
    expect(y).toMatch(/\non:\n  push:\n    paths:\n      - 'stash-assistant\/\*\*'/);
    expect(y).toMatch(/\n  pull_request:\n    paths:\n      - 'stash-assistant\/\*\*'/);
    expect(y).toMatch(/working-directory: stash-assistant/);
    expect(y).toMatch(/permissions:\n  contents: read/);
  });

  it('three jobs on Node 22 with npm ci: typecheck and tests in UTC, tests in Pacific/Auckland, and the build and hosting checks', () => {
    const y = readFileSync(FILE, 'utf8');
    const jobs = y.split(/\n  (?=[a-z-]+:\n    name:)/).slice(1);
    expect(jobs).toHaveLength(3);
    for (const job of jobs) {
      expect(job).toMatch(/node-version: '22'/);
      expect(job).toMatch(/- run: npm ci\n/);
    }
    for (const job of jobs.slice(0, 2)) expect(job).toMatch(/- run: npm test\n/);
    expect(jobs[0]).toMatch(/- run: npm run typecheck\n/);
    expect(jobs[0]).toMatch(/TZ: UTC/);
    expect(jobs[1]).toMatch(/TZ: Pacific\/Auckland/);
    // Production readiness (R8-1): the image path, built the way the Dockerfile builds it, then started by the hosting check.
    expect(jobs[2]).toMatch(/- run: npm run build\n/);
    expect(jobs[2]).toMatch(/- run: node scripts\/check-hosting\.mjs\b/);
  });
});
