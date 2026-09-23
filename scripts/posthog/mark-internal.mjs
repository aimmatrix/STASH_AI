#!/usr/bin/env node
/**
 * Flag owner / QA / demo accounts as internal in PostHog.
 *
 *   node scripts/posthog/mark-internal.mjs [--ids-file <path>] [--apply]
 *
 * Sets the person property `is_internal: true` for each id, which is what every
 * HogQL query and the project test-account filter exclude on (see lib.cjs
 * notInternalSql / INTERNAL_PERSON_FILTER). The app already stamps the flag on
 * every launch from `profiles.is_internal` (lib/analyticsTraits.ts); this
 * backfills persons who have not opened an updated build since.
 *
 * DRY RUN BY DEFAULT: it prints how many ids it found and the shape of what it
 * would send, and sends nothing. Only `--apply` POSTs.
 *
 * Ids come from:
 *   --ids-file <path>   UUIDs separated by newlines, commas or spaces; `#` comments
 *   otherwise           SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (env or .env):
 *                       select id from profiles where is_internal (read-only)
 *
 * Sends to `${POSTHOG_HOST}/batch/` (default https://eu.i.posthog.com) with the
 * project token POSTHOG_PROJECT_TOKEN. No key or token is ever printed.
 *
 * It only reads rows already flagged. The migration's trigger flags new accounts
 * whose email matches the internal rule; any other internal account has to be
 * flagged by hand first (README, run order step 2).
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const H = require('./lib.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

/** PostHog accepts larger batches; small ones keep any failure easy to retry. */
const CHUNK = 100;

function parseArgs(argv) {
  const out = { apply: false, idsFile: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--apply') out.apply = true;
    else if (a === '--dry-run') out.apply = false;
    else if (a === '--ids-file') out.idsFile = argv[++i] ?? '';
    else if (a.startsWith('--ids-file=')) out.idsFile = a.slice('--ids-file='.length);
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  if (out.idsFile === '' || (out.idsFile && out.idsFile.startsWith('--'))) {
    throw new Error('--ids-file needs a path');
  }
  if (argv.includes('--apply') && argv.includes('--dry-run')) {
    throw new Error('pass either --dry-run or --apply, not both');
  }
  return out;
}

function fail(message) {
  console.error(`mark-internal: ${message}`);
  process.exit(1);
}

async function idsFromFile(file) {
  const text = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
  const { ids, rejected } = H.parseIdList(text);
  if (rejected.length) {
    fail(`${rejected.length} entr${rejected.length === 1 ? 'y is' : 'ies are'} not a UUID in ${file}; fix the file first`);
  }
  return ids;
}

async function idsFromSupabase() {
  const base = (H.readEnvValue('SUPABASE_URL', REPO_ROOT) || H.readEnvValue('EXPO_PUBLIC_SUPABASE_URL', REPO_ROOT))
    .replace(/\/+$/, '');
  const key = H.readEnvValue('SUPABASE_SERVICE_ROLE_KEY', REPO_ROOT);
  if (!base || !key) {
    fail('no --ids-file, and SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set (env or .env)');
  }
  const ids = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const res = await fetch(`${base}/rest/v1/profiles?select=id&is_internal=eq.true&order=id`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Range: `${from}-${from + pageSize - 1}`,
      },
    });
    const text = await res.text();
    if (!res.ok) {
      const hint = /is_internal/.test(text) && /does not exist/.test(text)
        ? ' (profiles.is_internal is missing: apply 20260923100200_profiles_is_internal first)'
        : '';
      fail(`profiles read failed: ${res.status} ${res.statusText}${hint}`);
    }
    const rows = JSON.parse(text || '[]');
    for (const row of rows) if (row?.id) ids.push(String(row.id));
    if (rows.length < pageSize) break;
  }
  const { ids: clean, rejected } = H.parseIdList(ids.join('\n'));
  if (rejected.length) fail(`profiles returned ${rejected.length} non-UUID id(s)`);
  return clean;
}

async function postBatch(host, token, batch) {
  const res = await fetch(`${host}/batch/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: token, batch }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`POST /batch/ → ${res.status} ${res.statusText}\n${text.slice(0, 500)}`);
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    fail(err.message);
  }
  if (args.help) {
    console.log('usage: node scripts/posthog/mark-internal.mjs [--ids-file <path>] [--dry-run | --apply]');
    return;
  }

  const host = (H.readEnvValue('POSTHOG_HOST', REPO_ROOT) || 'https://eu.i.posthog.com').replace(/\/+$/, '');
  const token = H.readEnvValue('POSTHOG_PROJECT_TOKEN', REPO_ROOT);
  const source = args.idsFile ? `file ${args.idsFile}` : 'profiles where is_internal';
  const ids = args.idsFile ? await idsFromFile(args.idsFile) : await idsFromSupabase();
  const batch = H.internalSetBatch(ids);

  console.log(`mark-internal — ${args.apply ? 'APPLY' : 'dry run (nothing is sent; pass --apply to send)'}`);
  console.log(`source: ${source}`);
  console.log(`target: ${host}/batch/`);
  console.log(`project token: ${token ? 'present' : 'MISSING (set POSTHOG_PROJECT_TOKEN)'}`);
  // The count only: ids (like keys) are never printed. Check it against the
  // migration header's read-only count query (about 17 on 2026-09-23).
  console.log(`persons to flag ${H.INTERNAL_FLAG_KEY}=true: ${batch.length}`);
  if (batch.length) {
    console.log(`event shape: ${JSON.stringify({ ...batch[0], distinct_id: '<profiles.id>' })}`);
  }

  if (!args.apply) {
    console.log('\n(no writes performed)');
    return;
  }
  if (!token) fail('POSTHOG_PROJECT_TOKEN is not set (env or .env)');
  if (!batch.length) {
    console.log('nothing to send');
    return;
  }
  for (let i = 0; i < batch.length; i += CHUNK) {
    const chunk = batch.slice(i, i + CHUNK);
    await postBatch(host, token, chunk);
    console.log(`sent ${Math.min(i + CHUNK, batch.length)}/${batch.length}`);
  }
  console.log('done. PostHog applies $set asynchronously; allow a few minutes before --verify.');
}

main().catch((err) => fail(err?.message || String(err)));
