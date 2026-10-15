#!/usr/bin/env node
/**
 * Weekly launch digest, in plain English.
 *
 *   node scripts/posthog/digest.mjs               # markdown to stdout
 *   node scripts/posthog/digest.mjs --out <file>  # markdown to a file (nothing on stdout but the path)
 *
 * READ-ONLY: only POSTs HogQL to the query endpoint, never writes to PostHog.
 * Runs the same SQL as the "Launch — what students do (start here)" dashboard
 * (launchQueries.cjs) and turns the rows into short findings with rule-based
 * suggestions (digestRules.cjs). Counts only: no user ids or emails.
 *
 * Needs POSTHOG_PERSONAL_API_KEY (env, or .env at the repo root).
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from './client.mjs';

const require = createRequire(import.meta.url);
const H = require('./lib.cjs');
const L = require('./launchQueries.cjs');
const D = require('./digestRules.cjs');

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOST = process.env.POSTHOG_HOST || 'https://eu.posthog.com';
const PROJECT_ID = process.env.POSTHOG_PROJECT_ID || '156279';
const API_KEY = H.readEnvValue('POSTHOG_PERSONAL_API_KEY', REPO_ROOT);

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = outIdx !== -1 ? args[outIdx + 1] : null;
if (outIdx !== -1 && !OUT) {
  console.error('--out needs a file path');
  process.exit(1);
}
if (!API_KEY) {
  console.error('POSTHOG_PERSONAL_API_KEY is not set (checked process.env and .env at the repo root).');
  process.exit(1);
}

const client = createClient({ host: HOST, projectId: PROJECT_ID, apiKey: API_KEY });
const registry = H.loadRegistry(REPO_ROOT);
// The dashboard tiles still filter on is_internal only; the digest also drops
// store test devices, development/emulator builds and the web Lab.
const p = { registry, notInternal: H.digestPopulationSql() };

/**
 * Feature availability ({ featureId: 'live' | 'off' | 'unavailable' }). A
 * feature that is not live for users is never judged on its reach (C17). Kept
 * by hand next to lib/analyticsFeatures.json; a registry feature missing here
 * is treated as live.
 */
const AVAILABILITY = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'posthog', 'featureAvailability.json'), 'utf8'),
);

/** key in the digest data -> SQL. Same builders as the dashboard tiles. */
const QUERIES = {
  headline: L.headlineSql(p),
  sessions: L.sessionsByWeekSql(p),
  regions: L.regionByWeekSql(p),
  testDevices: L.storeTestDevicesSql(),
  topScreens: L.topScreensSql(p),
  topEvents: L.topEventsSql(p),
  timeOnScreen: L.timeOnScreenSql(p),
  hotspots: L.tapHotspotsSql(p),
  rage: L.rageTapsSql(p),
  tapsPerView: L.tapsPerViewSql(p),
  unusedFeatures: L.unusedFeaturesSql(p),
  firstSeen: L.firstSeenByFeatureSql(p),
  onboarding: L.onboardingStepsSql(p),
  unusedRoutes: L.unusedRoutesSql(p),
  lift: L.firstWeekLiftSql({ retentionSql: H.retentionByFirstFeatureSql(registry, p.notInternal) }),
  touchpoints: L.touchpointsSql(p),
  exits: L.exitScreensSql(p),
  oneAndDone: L.oneAndDoneSql(p),
};

/** Run at most `size` queries at a time: each is heavy, PostHog rate-limits. */
async function inBatches(entries, size, fn) {
  const out = [];
  for (let i = 0; i < entries.length; i += size) {
    out.push(...(await Promise.all(entries.slice(i, i + size).map(fn))));
  }
  return out;
}

async function main() {
  const failures = [];
  const results = await inBatches(Object.entries(QUERIES), 3, async ([key, sql]) => {
    try {
      const { columns, results: rows } = await client.runHogQL(sql);
      return [key, D.toObjects(columns, rows)];
    } catch (err) {
      failures.push(`${key}: ${String(err?.message || err).split('\n')[0]}`);
      return [key, undefined];
    }
  });
  const rows = Object.fromEntries(results);

  const firstSeenDays = {};
  for (const r of rows.firstSeen || []) firstSeenDays[r.feature] = Number(r.days_since_first_seen);

  const data = {
    headline: (rows.headline || [])[0],
    sessions: rows.sessions,
    regions: rows.regions,
    testDevices: (rows.testDevices || [])[0],
    topScreens: rows.topScreens,
    topEvents: rows.topEvents,
    timeOnScreen: rows.timeOnScreen,
    hotspots: rows.hotspots,
    rage: rows.rage,
    tapsPerView: rows.tapsPerView,
    unusedFeatures: rows.unusedFeatures,
    firstSeenDays,
    onboarding: rows.onboarding,
    unusedRoutes: rows.unusedRoutes,
    lift: rows.lift,
    touchpoints: rows.touchpoints,
    exits: rows.exits,
    oneAndDone: rows.oneAndDone,
    availability: AVAILABILITY,
  };

  const markdown = D.buildDigest(data, { date: new Date().toISOString().slice(0, 10), failures });
  if (OUT) {
    fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
    fs.writeFileSync(OUT, markdown);
    console.log(`digest written to ${OUT}${failures.length ? ` (${failures.length} query failure(s), listed in the file)` : ''}`);
  } else {
    process.stdout.write(markdown);
  }
  if (failures.length) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
