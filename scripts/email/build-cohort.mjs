#!/usr/bin/env node
/**
 * Build the recipient list for the `update_ios` campaign of the `adhoc-email`
 * edge function: iOS users whose native build cannot receive OTA updates and
 * therefore need a "please update from the App Store" email.
 *
 *   node scripts/email/build-cohort.mjs [--days 60] [--max-build 128] [--out path.json]
 *
 * Queries PostHog (HogQL) for distinct_ids active in the last N days whose
 * highest-seen $app_build falls in the iOS pre-OTA range, drops known
 * owner/demo/QA/apology ids, and writes the edge function's own request body
 * shape to disk so the runbook can curl it straight through (dry_run first).
 *
 * Needs POSTHOG_PERSONAL_API_KEY (env, or .env at the repo root) — same
 * lookup as scripts/posthog/setup.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// Reuse the .env/process.env reader instead of re-implementing it — see
// scripts/posthog/lib.cjs readEnvValue().
const H = require('../posthog/lib.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

// ─── Config ──────────────────────────────────────────────────────────────────

const HOST = (process.env.POSTHOG_HOST || 'https://eu.posthog.com').replace(/\/+$/, '');
const PROJECT_ID = process.env.POSTHOG_PROJECT_ID || '156279';
const API_KEY = H.readEnvValue('POSTHOG_PERSONAL_API_KEY', REPO_ROOT);

const CAMPAIGN = 'update_ios';

// $app_build < 100 is an Android build (Android versionCodes seen: 9, 76, 82,
// 88; iOS builds are 108+), so this lower bound excludes every Android row.
const MIN_IOS_BUILD = 100;

// iOS build 129 = app version 2.2.4 was the first build that could receive an
// OTA update, so the default upper bound (128) covers every build that is
// stuck without one unless the caller widens it with --max-build.
const DEFAULT_MAX_BUILD = 128;

// Default lookback window for "active" — how far back to look for events.
const DEFAULT_DAYS = 60;

// Supabase auth user ids are UUIDv4 (version nibble '4' at position 15).
// PostHog's anonymous device ids are UUIDv7 (version nibble '7'), whose leading
// hex is a timestamp — so a prefix filter is only ever a time window. The
// version nibble is stable.
const USER_ID_VERSION_NIBBLE = '4';
// HogQL silently caps a query with no LIMIT at a default (100 rows); ask for
// far more than the cohort could be and refuse to proceed if we hit it.
const QUERY_LIMIT = 10000;

// Real user ids are 36-char UUIDv4 = Supabase auth user ids.
const USER_ID_LENGTH = 36;

// Owner/test/QA accounts, and the six recipients of the separate
// `crash_apology` campaign — none of these should get the update_ios email.
const EXCLUDED_USER_IDS = [
  '73d332d3-fa1c-4d4a-a58a-245857dde35a', // owner
  '9dd6c1e2-a756-40f2-9029-095690f49cf9', // owner
  '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd', // demo
  '742ac0fd-0d94-43b5-8c7d-52c95d5515ed', // QA
  '8f74438b-8b92-4635-b293-00e6943c8225', // QA
  '93202987-fb97-492b-9f6e-98cc96ac7c2a', // crash_apology recipient
  'ebcd2fb9-1e3b-4ba8-b97e-623366568cf1', // crash_apology recipient
  '346740eb-77b2-4fdc-8819-76bcc0460ded', // crash_apology recipient
  '04ba256c-4876-4fce-853d-26afb3afe0d9', // crash_apology recipient
  'a4fc2d64-c5aa-4c9a-a55a-2ff3b967348d', // crash_apology recipient
  '48b90b66-78b1-4b38-8f8f-1cf8d110106e', // crash_apology recipient
];

// ─── CLI args ────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const out = { days: DEFAULT_DAYS, maxBuild: DEFAULT_MAX_BUILD, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--days') {
      out.days = Number(argv[++i]);
      continue;
    }
    if (a === '--max-build') {
      out.maxBuild = Number(argv[++i]);
      continue;
    }
    if (a === '--out') {
      out.out = argv[++i];
      continue;
    }
    console.error(`Unknown argument: ${a}`);
    process.exit(1);
  }
  if (!Number.isInteger(out.days) || out.days <= 0) {
    console.error(`Invalid --days: ${argv.join(' ')} (want a positive integer)`);
    process.exit(1);
  }
  if (!Number.isInteger(out.maxBuild) || out.maxBuild <= 0) {
    console.error(`Invalid --max-build: ${argv.join(' ')} (want a positive integer)`);
    process.exit(1);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

const OUT_PATH = args.out
  ? path.resolve(REPO_ROOT, args.out)
  : path.join(REPO_ROOT, 'scripts', 'email', 'out', `${CAMPAIGN}-${todayStamp()}.json`);

// ─── HTTP ────────────────────────────────────────────────────────────────────

const api = (suffix) => `${HOST}/api/projects/${PROJECT_ID}${suffix}`;

async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body — surfaced verbatim below */
  }
  if (!res.ok) {
    const detail = json?.error || json?.detail || text.slice(0, 2000);
    console.error(`PostHog query failed: ${method} ${url.replace(HOST, '')} → ${res.status} ${res.statusText}\n${detail}`);
    process.exit(1);
  }
  return json;
}

async function runHogQL(query) {
  const out = await request('POST', api('/query/'), {
    query: { kind: 'HogQLQuery', query },
  });
  return {
    columns: out?.columns || [],
    results: out?.results || [],
  };
}

// ─── Query ───────────────────────────────────────────────────────────────────

function buildQuery({ days, maxBuild }) {
  return `
select distinct_id,
       max(toIntOrZero(toString(properties.$app_build))) as max_build,
       max(toString(properties.$app_version)) as max_version,
       max(timestamp) as last_seen,
       any(toString(properties.$geoip_country_code)) as cc
from events
where timestamp > now() - interval ${days} day
  and substring(distinct_id, 15, 1) = '${USER_ID_VERSION_NIBBLE}'
  and length(distinct_id) = ${USER_ID_LENGTH}
group by distinct_id
having max_build >= ${MIN_IOS_BUILD} and max_build <= ${maxBuild}
order by last_seen desc
limit ${QUERY_LIMIT}
`.trim();
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  if (!API_KEY) {
    console.error(
      'Missing POSTHOG_PERSONAL_API_KEY — set it in the environment or in .env at the repo root.',
    );
    process.exit(1);
  }

  const query = buildQuery(args);
  const { columns, results } = await runHogQL(query);

  const idx = {
    distinct_id: columns.indexOf('distinct_id'),
    max_build: columns.indexOf('max_build'),
    max_version: columns.indexOf('max_version'),
    last_seen: columns.indexOf('last_seen'),
    cc: columns.indexOf('cc'),
  };
  if (Object.values(idx).some((i) => i === -1)) {
    console.error(`Unexpected PostHog query columns: ${JSON.stringify(columns)}`);
    process.exit(1);
  }

  if (results.length >= QUERY_LIMIT) {
    console.error(`PostHog returned ${results.length} rows, the query limit — the cohort is truncated. Raise QUERY_LIMIT.`);
    process.exit(1);
  }
  const excluded = new Set(EXCLUDED_USER_IDS);
  const rows = results
    .map((r) => ({
      distinct_id: r[idx.distinct_id],
      max_build: r[idx.max_build],
      max_version: r[idx.max_version],
      last_seen: r[idx.last_seen],
      cc: r[idx.cc],
    }))
    .filter((r) => !excluded.has(r.distinct_id));

  const body = {
    campaign: CAMPAIGN,
    user_ids: rows.map((r) => r.distinct_id),
    dry_run: true, // the runbook flips this once the preview has been checked
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(body, null, 2) + '\n');

  const dateOf = (ts) => String(ts ?? '').slice(0, 10);
  const header = ['user_id', 'max_build', 'max_version', 'last_seen', 'country'];
  const table = rows.map((r) => [
    String(r.distinct_id).slice(0, 8),
    String(r.max_build),
    String(r.max_version ?? ''),
    dateOf(r.last_seen),
    String(r.cc ?? ''),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...table.map((row) => row[i].length)));
  const fmt = (row) => row.map((cell, i) => cell.padEnd(widths[i])).join('  ');
  console.log(fmt(header));
  console.log(widths.map((w) => '-'.repeat(w)).join('  '));
  for (const row of table) console.log(fmt(row));

  console.log(`${rows.length} users → ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
