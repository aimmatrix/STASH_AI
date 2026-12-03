// Hardening D9 (OPS-15): the repo-root workflow runs the type-check and the tests for every change under stash-assistant/, on Node 22,
// and the tests once more in Pacific/Auckland, plus (R8-1) a job that builds and starts the image. (No YAML parser is a dependency, so the file is read as text.)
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

  // 3 Dec 2026: the whole suite in one job no longer fitted the 20 minutes (every run was cut off in `npm test`), so each test job
  // runs a quarter of the test files, four at once (vitest --shard). The type-check has its own job.
  it('four jobs on Node 22 with npm ci: the type-check, the tests in UTC and in Pacific/Auckland (each in four parts), and the build and hosting checks', () => {
    const y = readFileSync(FILE, 'utf8');
    const jobs = y.split(/\n  (?=[a-z-]+:\n    name:)/).slice(1);
    expect(jobs).toHaveLength(4);
    for (const job of jobs) {
      expect(job).toMatch(/node-version: '22'/);
      expect(job).toMatch(/- run: npm ci\n/);
    }
    expect(jobs[0]).toMatch(/- run: npm run typecheck\n/);
    for (const job of jobs.slice(1, 3)) {
      // Every part of the four, so together every test file runs exactly once; one part failing never hides the others.
      expect(job).toMatch(/matrix:\n        part: \[1, 2, 3, 4\]\n/);
      expect(job).toMatch(/fail-fast: false/);
      expect(job).toMatch(/- run: npm test -- --shard=\$\{\{ matrix\.part \}\}\/4\n/);
      expect(job).toMatch(/timeout-minutes: 20/);
    }
    expect(jobs[1]).toMatch(/TZ: UTC/);
    expect(jobs[2]).toMatch(/TZ: Pacific\/Auckland/);
    // Production readiness (R8-1): the image path, built the way the Dockerfile builds it, then started by the hosting check.
    expect(jobs[3]).toMatch(/- run: npm run build\n/);
    expect(jobs[3]).toMatch(/- run: node scripts\/check-hosting\.mjs\b/);
  });
});
