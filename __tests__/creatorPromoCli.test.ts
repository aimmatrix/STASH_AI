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

function cli(...args: string[]) {
  // No service credentials: a dry run must never need them.
  const env = { ...process.env };
  delete env.SUPABASE_URL;
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env });
}

test('store-code dry-runs by default, upper-cases the code and prints the App Store redeem link', () => {
  const result = cli('store-code', '--creator', ' Sara ', '--code', ' sara ', '--offer-ref', 'Sara Creator Month');
  expect(result.status).toBe(0);
  const dryRun = JSON.parse(result.stdout.slice(0, result.stdout.indexOf('\n\n')));
  expect(dryRun).toEqual({
    dry_run: true, command: 'store-code', creator: 'Sara', code: 'SARA', offer_reference: 'Sara Creator Month',
    redeem_link: 'https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=SARA',
  });
  expect(result.stdout).toContain('add --apply to execute');
});

test('store-code requires a creator and a 3–64 character A–Z/0–9 code', () => {
  expect(cli('store-code', '--code', 'SARA').stderr).toContain('--creator is required');
  expect(cli('store-code', '--creator', 'Sara', '--code', 'SA').stderr).toContain('3–64 character store code');
  expect(cli('store-code', '--creator', 'Sara', '--code', 'SA-RA').status).toBe(1);
  expect(cli('store-code', '--creator', 'Sara', '--code', 'ABC').status).toBe(0);
  expect(cli('store-code', '--creator', 'Sara', '--code', 'A'.repeat(65)).status).toBe(1);
});

test('store-report is a dry run without --apply, and the in-app code rule is unchanged', () => {
  const report = cli('store-report');
  expect(report.status).toBe(0);
  expect(JSON.parse(report.stdout.slice(0, report.stdout.indexOf('\n\n')))).toMatchObject({ dry_run: true, command: 'store-report' });
  expect(cli('activate', '--code', 'ABC').stderr).toContain('Use a 4–32 character code');
});

describe('--trial-days (a renewing store trial with its own length, e.g. QUIET = 7 days)', () => {
  const quiet = ['issue', '--name', 'Quiet', '--code', 'QUIET', '--apple-code', 'QUIET', '--apple-offer', 'QUIET 7 day free trial',
    '--apple-product', 'stash_ai_pro_monthly', '--apple-trial-verified'];

  test('a 7-day trial dry-runs as a draft that says 7 days, iPhone only', () => {
    const result = cli(...quiet, '--trial-days', '7');
    expect(result.status).toBe(0);
    const dryRun = JSON.parse(result.stdout.slice(0, result.stdout.indexOf('\n\nCreator handoff draft:')));
    expect(dryRun.options).toMatchObject({ offer_mode: 'renewing_trial', status: 'draft', trial_days: 7, apple_trial_verified: true, gift_enabled: false });
    expect(result.stdout).toContain('get 7 days of Stash Pro free');
    expect(result.stdout).toContain('renews at the price shown in their store unless they cancel before the trial ends');
    expect(result.stdout).toContain('This code does not work on Android yet');
    expect(result.stdout).not.toContain('one month');
  });

  test('without --trial-days the trial is unchanged: no trial_days, still a month', () => {
    const result = cli(...quiet);
    expect(result.status).toBe(0);
    const dryRun = JSON.parse(result.stdout.slice(0, result.stdout.indexOf('\n\nCreator handoff draft:')));
    expect(dryRun.options.trial_days).toBeUndefined();
    expect(result.stdout).toContain('get one month of Stash Pro free');
  });

  test('only 3 or 7 days, and never a day count for a month', () => {
    for (const bad of ['1', '2', '5', '14', '30', '7.5', 'x']) {
      const result = cli(...quiet, '--trial-days', bad);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('--trial-days must be 3 or 7');
    }
    expect(cli(...quiet, '--trial-days', '3').status).toBe(0);
  });

  test('it is renewing-trial only, iPhone only, and needs a verified Apple offer', () => {
    expect(cli('issue', '--name', 'Q', '--code', 'QUIET', '--mode', 'gift', '--gift', '--trial-days', '7').stderr)
      .toContain('--trial-days only applies to a renewing trial');
    expect(cli(...quiet, '--trial-days', '7', '--play-product', 'stash_ai_pro_monthly', '--play-option', 'o', '--play-offer', 'f', '--play-trial-verified').stderr)
      .toContain('--trial-days is iPhone only');
    expect(cli('issue', '--name', 'Q', '--code', 'QUIET', '--trial-days', '7').stderr)
      .toContain('--trial-days needs --apple-trial-verified');
  });

  test('--gift-days still works and still refuses a renewing trial', () => {
    expect(cli('issue', '--name', 'H', '--code', 'HAMZIZI', '--mode', 'gift', '--gift', '--gift-days', '7').status).toBe(0);
    expect(cli(...quiet, '--gift-days', '7').stderr).toContain('--gift-days only applies to --mode gift');
  });
});
