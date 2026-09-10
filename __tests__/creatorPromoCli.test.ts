import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const SCRIPT = join(__dirname, '..', 'scripts', 'creator-promos.mjs');
const LAUNCH = Date.parse('2026-10-01T00:00:00Z');

function issue(...extra: string[]) {
  return spawnSync(process.execPath, [
    SCRIPT, 'issue', '--name', 'Creator', '--code', 'TESTCODE',
    '--mode', 'gift', '--gift', '--activate', ...extra,
  ], { encoding: 'utf8' });
}

test('creator promo issuance defaults to no earlier than 1 October 2026', () => {
  const before = Date.now();
  const result = issue();
  const after = Date.now();
  expect(result.status).toBe(0);
  const dryRun = JSON.parse(result.stdout.slice(0, result.stdout.indexOf('\n\nCreator handoff draft:')));
  const startsAt = Date.parse(dryRun.options.starts_at);
  expect(startsAt).toBeGreaterThanOrEqual(Math.max(before, LAUNCH));
  expect(startsAt).toBeLessThanOrEqual(Math.max(after, LAUNCH));
});

test('creator promo issuance refuses a start before the all-Pro promotion ends', () => {
  const result = issue('--starts-at', '2026-09-30T23:59:59Z');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('--starts-at cannot be before 2026-10-01T00:00:00Z');
});
