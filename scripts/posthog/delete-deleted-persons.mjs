#!/usr/bin/env node
/**
 * Delete the PostHog persons (and their events) of Stash accounts that were
 * deleted. OWNER-run, weekly (final_design.md §D.6, §G step 8).
 *
 *   node scripts/posthog/delete-deleted-persons.mjs                   # dry run (default)
 *   node scripts/posthog/delete-deleted-persons.mjs --apply --max=N   # delete, at most N, or abort
 *
 * BEFORE THE FIRST --apply: confirm the persons-API parameters against the
 * current PostHog docs (https://posthog.com/docs/api/persons): the delete path
 * `DELETE /api/projects/:project_id/persons/:id/` (that :id accepts the person
 * UUID, and whether the project now lives under /api/environments/), the
 * `delete_events=true` query parameter (queues deletion of the person's
 * events), and the scope POSTHOG_DELETE_API_KEY needs (person write). Then run
 * `--apply --max=1` once and check the person is gone in the PostHog UI.
 *
 * DRY RUN BY DEFAULT: reads, prints counts and abort reasons, writes the local
 * records below, deletes nothing. `--apply` refuses to run without `--max=N`
 * and deletes only when every safety check in deletePersonsLib.cjs passes:
 * auth.users count not below 0.9 × the previous run's, at most 10 candidates,
 * candidates at most 2% of identified persons, candidates at most --max, and a
 * stored count from an earlier run (so the first run is always a dry run).
 * Who counts as a candidate is deletePersonsLib.cjs `selectCandidates`.
 *
 * Keys (env, or .env at the repo root; never printed):
 *   POSTHOG_PERSONAL_API_KEY   the existing READ key, for every HogQL read
 *   POSTHOG_DELETE_API_KEY     person-write key, read ONLY just before the first
 *                              delete call of an --apply run that passed every
 *                              check (setup.mjs / digest.mjs never load it)
 *   SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY   auth.users ids via the Auth admin
 *                              API, GET only (read-only)
 * Overrides: POSTHOG_HOST (default https://eu.posthog.com), POSTHOG_PROJECT_ID
 * (default 156279).
 *
 * Local records (default ~/Downloads/Projects/stash-data-2026-10/posthog-deletions/,
 * created if missing; `--data-dir=<path>` overrides):
 *   state.json                  previous run's auth.users count (only updated
 *                               after a complete read that did not drop)
 *   snapshot-<time>-<mode>.json aggregate counts only (by deletion evidence,
 *                               survey reason, $os_name, tenure band); written
 *                               before any delete; never an id
 *   manual-review-<time>.json   PostHog person ids + the rule each failed, for
 *                               the owner to review by hand (file mode 600)
 * Ids and keys are never printed to the terminal.
 *
 * Exit codes: 0 dry run finished (even if an --apply would abort) or --apply
 * finished; 1 bad arguments, a failed read, an --apply abort or a failed delete.
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from './client.mjs';

const require = createRequire(import.meta.url);
const H = require('./lib.cjs');
const D = require('./deletePersonsLib.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const DEFAULT_DATA_DIR = path.join(os.homedir(), 'Downloads', 'Projects', 'stash-data-2026-10', 'posthog-deletions');
const STATE_FILE = 'state.json';

/** Rows asked for in one HogQL read; a read that reaches it is treated as truncated. */
const HOGQL_LIMIT = 10000;
/** Distinct ids per last-event query, to keep each query small. */
const DISTINCT_ID_CHUNK = 200;
const AUTH_PAGE_SIZE = 1000;
const AUTH_MAX_PAGES = 500;

const USAGE = [
  'usage: node scripts/posthog/delete-deleted-persons.mjs [--dry-run | --apply --max=N] [--data-dir=<path>]',
  '',
  '  (default)      dry run: read, print counts and abort reasons, delete nothing',
  '  --apply        delete the candidates (requires --max=N; aborts unless every safety check passes)',
  '  --max=N        refuse to delete when there are more than N candidates',
  '  --data-dir=P   local records folder (default ~/Downloads/Projects/stash-data-2026-10/posthog-deletions)',
  '',
  'Confirm the PostHog persons-API parameters against the current docs before the first --apply.',
].join('\n');

function fail(message) {
  console.error(`delete-deleted-persons: ${message}`);
  process.exit(1);
}

// ─── Reads ───────────────────────────────────────────────────────────────────

/**
 * Every auth.users id, read-only through the Auth admin API. Pages until an
 * EMPTY page (never "a short page", in case the server caps per_page), and the
 * read only counts as complete when it matches x-total-count when that header
 * is present. Any failed page throws: a partial read never reaches the checks.
 */
async function readAuthUserIds(base, serviceKey) {
  const ids = new Set();
  let total = null;
  for (let page = 1; page <= AUTH_MAX_PAGES; page += 1) {
    const res = await fetch(`${base}/auth/v1/admin/users?page=${page}&per_page=${AUTH_PAGE_SIZE}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    if (!res.ok) throw new Error(`auth.users read failed on page ${page}: ${res.status} ${res.statusText}`);
    const header = res.headers.get('x-total-count');
    if (header !== null && /^\d+$/.test(header)) total = Number(header);
    const body = await res.json();
    if (!Array.isArray(body?.users)) throw new Error(`auth.users page ${page} has no users array`);
    if (body.users.length === 0) return { ids, complete: total === null || ids.size === total };
    for (const u of body.users) if (u?.id) ids.add(String(u.id).toLowerCase());
  }
  return { ids, complete: false };
}

async function hogql(client, label, query) {
  const { results } = await client.runHogQL(query);
  if (results.length >= HOGQL_LIMIT) {
    throw new Error(`${label}: ${results.length} rows reached the ${HOGQL_LIMIT}-row read limit; refusing to work from a truncated read`);
  }
  return results;
}

/** A whole table, checked against its own count() so a short read can never pass as complete. */
async function hogqlAll(client, label, table, query) {
  const [[expectedRaw] = []] = (await client.runHogQL(`SELECT count() FROM ${table}`)).results;
  const expected = Number(expectedRaw);
  if (!Number.isFinite(expected)) throw new Error(`${label}: could not count ${table}`);
  if (expected >= HOGQL_LIMIT) {
    throw new Error(`${label}: ${expected} rows is more than one read of ${HOGQL_LIMIT}; add paging before running this again`);
  }
  const rows = await hogql(client, label, query);
  if (rows.length < expected) throw new Error(`${label}: read ${rows.length} of ${expected} rows (partial read)`);
  return rows;
}

const PERSONS_SQL = `
SELECT toString(id), toString(properties.first_seen_at), toString(properties.is_internal)
FROM persons
LIMIT ${HOGQL_LIMIT}`.trim();

const DISTINCT_IDS_SQL = `
SELECT toString(person_id), distinct_id
FROM person_distinct_ids
LIMIT ${HOGQL_LIMIT}`.trim();

const EVIDENCE_SQL = `
SELECT distinct_id, event, toString(properties.outcome), toString(properties.reason)
FROM events
WHERE event IN (${H.sqlStr(D.EVENT_DELETION_RESULT)}, ${H.sqlStr(D.EVENT_DELETION_SURVEY)})
ORDER BY timestamp DESC
LIMIT ${HOGQL_LIMIT}`.trim();

function lastEventsSql(distinctIds) {
  return `
SELECT distinct_id, max(timestamp), argMax(coalesce(nullIf(toString(properties.$os_name), ''), 'unknown'), timestamp)
FROM events
WHERE distinct_id IN (${distinctIds.map(H.sqlStr).join(', ')})
GROUP BY distinct_id
LIMIT ${HOGQL_LIMIT}`.trim();
}

// ─── Local records ───────────────────────────────────────────────────────────

function readState(dir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, STATE_FILE), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
}

// ─── Delete ──────────────────────────────────────────────────────────────────

async function deletePerson(host, projectId, deleteKey, personId) {
  const url = `${host}/api/projects/${encodeURIComponent(projectId)}/persons/${encodeURIComponent(personId)}/?delete_events=true`;
  const res = await fetch(url, { method: 'DELETE', headers: { Authorization: `Bearer ${deleteKey}` } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`DELETE person → ${res.status} ${res.statusText}\n${text.slice(0, 300)}`);
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  let args;
  try {
    args = D.parseArgs(process.argv.slice(2));
  } catch (err) {
    fail(`${err.message}\n${USAGE}`);
  }
  if (args.help) {
    console.log(USAGE);
    return;
  }
  // Refused before any read, so a mistyped --apply costs nothing.
  if (args.apply && args.max === null) {
    fail('abort: apply_without_max (--apply requires --max=N); nothing was read or deleted');
  }

  const dataDir = path.resolve(args.dataDir || DEFAULT_DATA_DIR);
  const host = (process.env.POSTHOG_HOST || 'https://eu.posthog.com').replace(/\/+$/, '');
  const projectId = process.env.POSTHOG_PROJECT_ID || '156279';
  const readKey = H.readEnvValue('POSTHOG_PERSONAL_API_KEY', REPO_ROOT);
  const supabaseUrl = (H.readEnvValue('SUPABASE_URL', REPO_ROOT) || H.readEnvValue('EXPO_PUBLIC_SUPABASE_URL', REPO_ROOT))
    .replace(/\/+$/, '');
  const serviceKey = H.readEnvValue('SUPABASE_SERVICE_ROLE_KEY', REPO_ROOT);
  if (!readKey) fail('POSTHOG_PERSONAL_API_KEY is not set (env or .env)');
  if (!supabaseUrl || !serviceKey) fail('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set (env or .env)');

  const mode = args.apply ? 'apply' : 'dry-run';
  console.log(`delete-deleted-persons — ${args.apply ? `APPLY (max ${args.max})` : 'dry run (nothing is deleted; pass --apply --max=N to delete)'}`);
  console.log(`posthog: ${host} project ${projectId}`);
  console.log(`local records: ${dataDir}`);

  // 1. auth.users (read-only).
  const auth = await readAuthUserIds(supabaseUrl, serviceKey);
  console.log(`auth.users rows: ${auth.ids.size}${auth.complete ? '' : ' (INCOMPLETE read)'}`);

  // 2. PostHog, read key only.
  const client = createClient({ host, projectId, apiKey: readKey });
  const personRows = (await hogqlAll(client, 'persons', 'persons', PERSONS_SQL))
    .map((r) => ({ id: r[0], first_seen_at: r[1], is_internal: r[2] }));
  const distinctRows = (await hogqlAll(client, 'person distinct ids', 'person_distinct_ids', DISTINCT_IDS_SQL))
    .map((r) => ({ person_id: r[0], distinct_id: r[1] }));
  const evidenceRows = (await hogql(client, 'deletion evidence', EVIDENCE_SQL))
    .map((r) => ({ distinct_id: r[0], event: r[1], outcome: r[2], reason: r[3] }));

  const persons = D.personsFromRows(personRows, distinctRows);
  const evidenceByDistinctId = D.indexEvidence(evidenceRows);
  const scopeIds = D.scopeDistinctIds({ persons, authUserIds: auth.ids, evidenceByDistinctId });
  const lastRows = [];
  for (let i = 0; i < scopeIds.length; i += DISTINCT_ID_CHUNK) {
    const rows = await hogql(client, 'last events', lastEventsSql(scopeIds.slice(i, i + DISTINCT_ID_CHUNK)));
    for (const r of rows) lastRows.push({ distinct_id: r[0], last_at: r[1], os_name: r[2] });
  }
  const internalIds = personRows.filter((r) => String(r.is_internal) === 'true').map((r) => r.id);

  const now = new Date();
  const selection = D.selectCandidates({
    persons,
    authUserIds: auth.ids,
    evidenceByDistinctId,
    internalIds,
    lastEventAt: D.indexLastEvents(lastRows),
    now,
  });

  // 3. Safety checks.
  const state = readState(dataDir);
  const previousAuthCount = Number.isInteger(state.previous_auth_count) ? state.previous_auth_count : null;
  const aborts = D.safetyChecks({
    authCount: auth.ids.size,
    authReadComplete: auth.complete,
    previousAuthCount,
    candidates: selection.candidates,
    identifiedPersons: selection.identifiedPersons,
    max: args.max,
    apply: args.apply,
  });
  const reviewByReason = D.reviewCounts(selection.manualReview);

  console.log(`previous auth.users count: ${previousAuthCount ?? 'none stored'}`);
  console.log(`identified persons: ${selection.identifiedPersons}`);
  console.log(`candidates: ${selection.candidates.length}`);
  console.log(`manual review: ${selection.manualReview.length}`);
  for (const [reason, n] of Object.entries(reviewByReason)) if (n) console.log(`  ${reason}: ${n}`);
  console.log(`out of scope (live or anonymous): ${selection.ignored}`);
  console.log(`abort reasons: ${aborts.length ? aborts.join(', ') : 'none'}`);

  // 4. Local records: aggregate snapshot (before any delete), review list, auth baseline.
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const snapshotFile = path.join(dataDir, `snapshot-${stamp}-${mode}.json`);
  writeJson(snapshotFile, {
    generated_at: now.toISOString(),
    mode,
    auth_users: auth.ids.size,
    identified_persons: selection.identifiedPersons,
    manual_review: selection.manualReview.length,
    manual_review_by_reason: reviewByReason,
    aborts,
    ...D.aggregateSnapshot(selection.candidates),
  });
  console.log(`snapshot (counts only): ${snapshotFile}`);
  if (selection.manualReview.length) {
    const reviewFile = path.join(dataDir, `manual-review-${stamp}.json`);
    writeJson(reviewFile, selection.manualReview);
    console.log(`manual-review list: ${reviewFile}`);
  }
  // Never lower the baseline from a read that may be partial.
  if (auth.complete && !aborts.includes('auth_count_dropped') && !aborts.includes('auth_count_invalid')) {
    writeJson(path.join(dataDir, STATE_FILE), { previous_auth_count: auth.ids.size, recorded_at: now.toISOString() });
  } else {
    console.log('auth.users baseline NOT updated (incomplete or dropped read). If the drop is real, delete state.json and dry-run again.');
  }

  if (aborts.length) {
    if (args.apply) fail('aborted: nothing was deleted');
    console.log('\n(dry run: an --apply run with these numbers would abort)');
    return;
  }
  if (!args.apply) {
    console.log('\n(no deletions performed)');
    return;
  }
  if (!selection.candidates.length) {
    console.log('nothing to delete');
    return;
  }

  // 5. Delete. The ONLY place the delete key is read.
  const deleteKey = H.readEnvValue('POSTHOG_DELETE_API_KEY', REPO_ROOT);
  if (!deleteKey) fail('POSTHOG_DELETE_API_KEY is not set (env or .env); nothing was deleted');
  let deleted = 0;
  try {
    for (const c of selection.candidates) {
      await deletePerson(host, projectId, deleteKey, c.person_id);
      deleted += 1;
      console.log(`deleted ${deleted}/${selection.candidates.length}`);
    }
  } catch (err) {
    fail(`${err?.message || String(err)}\nstopped after ${deleted}/${selection.candidates.length} deletions`);
  }
  console.log('done. PostHog deletes the events asynchronously; keep the weekly dry run for late-arriving events.');
}

main().catch((err) => fail(err?.message || String(err)));
