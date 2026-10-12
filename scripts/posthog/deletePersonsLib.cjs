/**
 * Pure rules behind scripts/posthog/delete-deleted-persons.mjs: which PostHog
 * persons belong to a Stash account that was deleted, when a run must abort,
 * and the aggregate snapshot written before anything is deleted
 * (final_design.md §D.6).
 *
 * CommonJS on purpose, like lib.cjs: jest can `require()` it directly from
 * __tests__/deletePersonsLib.test.ts and the script pulls it in with
 * createRequire. No dependencies and no I/O.
 *
 * A person is a CANDIDATE only when every rule holds:
 *   - exactly one identify target: a uuid v4 distinct id (Supabase auth ids are
 *     v4; the SDK's anonymous ids are uuid v7), and the person has
 *     `first_seen_at` (stamped by our identify call only);
 *   - that target has no auth.users row;
 *   - positive deletion evidence on one of its distinct ids:
 *     `account_deletion_result{outcome:'deleted'}` or `account_deletion_survey`;
 *   - not internal (person `is_internal`, or listed in internalIds);
 *   - its last event is at least 7 days old.
 * A person is IN SCOPE when it has positive deletion evidence or a uuid v4
 * distinct id with no auth.users row; every in-scope person that is not a
 * candidate goes to `manualReview` with the first rule it failed. Everyone
 * else (live accounts, anonymous persons) is only counted as `ignored`.
 *
 * Nothing here ever decides to delete on missing data: an unknown last event,
 * an ambiguous target or a partial auth.users read all fail safe.
 */

'use strict';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A person whose last event is newer than this is never a candidate. */
const MIN_IDLE_DAYS = 7;
/** Abort when a run finds more candidates than this. */
const MAX_CANDIDATES = 10;
/** Abort when candidates exceed this share of identified persons. */
const MAX_CANDIDATE_SHARE = 0.02;
/** Abort when auth.users shrank below this share of the previous run's count. */
const AUTH_DROP_FLOOR = 0.9;

const EVENT_DELETION_RESULT = 'account_deletion_result';
const EVENT_DELETION_SURVEY = 'account_deletion_survey';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Account-deletion survey reason ids (lib/exitSurveyReasons.ts, plus the
 * trial-cancel ids and 'skipped' for a dismissed survey). Anything else is
 * reported as 'other', so the snapshot can only ever hold one of these codes.
 */
const DELETION_REASONS = Object.freeze([
  'privacy', 'not_using', 'too_complicated', 'found_alternative', 'duplicate_account',
  'missing_feature', 'too_expensive', 'technical_issues', 'other', 'skipped',
]);

const EVIDENCE_KINDS = Object.freeze(['deletion_result', 'deletion_survey', 'both']);
const OS_NAMES = Object.freeze(['iOS', 'Android', 'unknown']);
const TENURE_BANDS = Object.freeze(['lt_1d', '1_7d', '8_30d', '31_90d', '91_365d', '365d_plus', 'unknown']);

/** Manual-review reasons, in the order the rules are checked. */
const REVIEW_REASONS = Object.freeze([
  'bad_person_id',
  'no_identify_target',
  'auth_row_exists',
  'multiple_identify_targets',
  'no_first_seen_at',
  'internal',
  'no_deletion_evidence',
  'no_last_event',
  'recent_activity',
]);

// ─── Small helpers ───────────────────────────────────────────────────────────

const normId = (v) => String(v ?? '').trim().toLowerCase();

function isUuidV4(v) {
  return typeof v === 'string' && UUID_V4_RE.test(v.trim());
}

function hasValue(v) {
  if (v === null || v === undefined) return false;
  const s = String(v).trim();
  return s !== '' && s !== 'null' && s !== 'undefined';
}

function isTrue(v) {
  return v === true || String(v ?? '').trim().toLowerCase() === 'true';
}

/** Set | array | iterable of ids → lower-cased Set. */
function idSet(ids) {
  const out = new Set();
  if (!ids || typeof ids === 'string') return out;
  for (const id of ids) {
    const n = normId(id);
    if (n) out.add(n);
  }
  return out;
}

/** Map or plain object → Map keyed by lower-cased id (later duplicates are ignored). */
function normIndex(index) {
  const out = new Map();
  if (!index || typeof index !== 'object') return out;
  const entries = index instanceof Map ? index.entries() : Object.entries(index);
  for (const [k, v] of entries) {
    const id = normId(k);
    if (id && !out.has(id)) out.set(id, v);
  }
  return out;
}

/**
 * ms epoch from a Date, a number or a timestamp string. HogQL can return a
 * DateTime without a zone ('2026-10-01 12:00:00'); that is UTC, never local.
 */
function toMs(v) {
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || !v.trim()) return null;
  let s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    s = `${s.replace(' ', 'T')}Z`;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

function osName(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'ios' || s === 'ipados') return 'iOS';
  if (s === 'android') return 'Android';
  return 'unknown';
}

function deletionReason(v) {
  const s = String(v ?? '').trim().toLowerCase();
  return DELETION_REASONS.includes(s) ? s : 'other';
}

/** Whole days between first_seen_at and the last event, as a coarse band. */
function tenureBand(firstMs, lastMs) {
  if (firstMs === null || lastMs === null || lastMs < firstMs) return 'unknown';
  const days = Math.floor((lastMs - firstMs) / DAY_MS);
  if (days < 1) return 'lt_1d';
  if (days <= 7) return '1_7d';
  if (days <= 30) return '8_30d';
  if (days <= 90) return '31_90d';
  if (days <= 365) return '91_365d';
  return '365d_plus';
}

function isPositiveInt(v) {
  return Number.isInteger(v) && v > 0;
}

// ─── Input shaping (pure; the script maps HogQL rows into these) ─────────────

/**
 * Join person rows and person→distinct-id rows into
 * `{ id, distinct_ids, properties: { first_seen_at, is_internal } }`.
 *   personRows:   [{ id, first_seen_at, is_internal }]
 *   distinctRows: [{ person_id, distinct_id }]
 * A distinct id whose person row is missing still creates a (property-less)
 * person, so it can never be silently dropped from the target check.
 */
function personsFromRows(personRows, distinctRows) {
  const byId = new Map();
  const ensure = (id) => {
    if (!byId.has(id)) byId.set(id, { id, distinct_ids: [], properties: {} });
    return byId.get(id);
  };
  for (const row of Array.isArray(personRows) ? personRows : []) {
    const id = normId(row?.id);
    if (!id) continue;
    const p = ensure(id);
    p.properties = { first_seen_at: row.first_seen_at ?? null, is_internal: row.is_internal ?? null };
  }
  for (const row of Array.isArray(distinctRows) ? distinctRows : []) {
    const id = normId(row?.person_id);
    const did = normId(row?.distinct_id);
    if (!id || !did) continue;
    const p = ensure(id);
    if (!p.distinct_ids.includes(did)) p.distinct_ids.push(did);
  }
  return [...byId.values()];
}

/**
 * Deletion evidence per distinct id from event rows
 * `[{ distinct_id, event, outcome, reason }]`. Only `account_deletion_result`
 * with outcome 'deleted' counts as a result; a failed or timed-out deletion is
 * not evidence. The first survey reason seen is kept (the script orders rows
 * newest first).
 */
function indexEvidence(rows) {
  const out = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const did = normId(row?.distinct_id);
    if (!did) continue;
    const e = out.get(did) || { deletion_result: false, deletion_survey: false, survey_reason: null };
    if (row.event === EVENT_DELETION_RESULT && String(row.outcome ?? '') === 'deleted') e.deletion_result = true;
    if (row.event === EVENT_DELETION_SURVEY) {
      e.deletion_survey = true;
      if (e.survey_reason === null) e.survey_reason = deletionReason(row.reason ?? 'skipped');
    }
    out.set(did, e);
  }
  return out;
}

/** Last event per distinct id from rows `[{ distinct_id, last_at, os_name }]`. */
function indexLastEvents(rows) {
  const out = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const did = normId(row?.distinct_id);
    const at = toMs(row?.last_at);
    if (!did || at === null) continue;
    const prev = out.get(did);
    if (!prev || at > prev.at) out.set(did, { at, os_name: row.os_name ?? null });
  }
  return out;
}

/** Persons with `first_seen_at` (the denominator of the 2% rule). */
function countIdentifiedPersons(persons) {
  let n = 0;
  for (const p of Array.isArray(persons) ? persons : []) if (hasValue(p?.properties?.first_seen_at)) n += 1;
  return n;
}

function mergedEvidence(distinctIds, evidenceByDistinctId) {
  const out = { deletion_result: false, deletion_survey: false, survey_reason: null };
  for (const did of distinctIds) {
    const e = evidenceByDistinctId.get(did);
    if (!e) continue;
    if (e.deletion_result) out.deletion_result = true;
    if (e.deletion_survey) {
      out.deletion_survey = true;
      if (out.survey_reason === null && e.survey_reason) out.survey_reason = deletionReason(e.survey_reason);
    }
  }
  // A survey with no readable reason is still a survey: 'other', never 'no_survey'.
  if (out.deletion_survey && out.survey_reason === null) out.survey_reason = 'other';
  return out;
}

/** Most recent event across the person's distinct ids: `{ at, os_name }` or null. */
function lastEventOf(distinctIds, lastEventAt) {
  let best = null;
  for (const did of distinctIds) {
    const v = lastEventAt.get(did);
    if (v === undefined || v === null) continue;
    const at = toMs(typeof v === 'object' && !(v instanceof Date) ? v.at : v);
    if (at === null) continue;
    if (!best || at > best.at) best = { at, os_name: typeof v === 'object' && !(v instanceof Date) ? v.os_name ?? null : null };
  }
  return best;
}

function personView(p, auth, evidenceByDistinctId) {
  const personId = normId(p?.id ?? p?.uuid);
  const distinctIds = [...idSet(Array.isArray(p?.distinct_ids) ? p.distinct_ids : [])];
  const properties = (p && typeof p.properties === 'object' && p.properties) || {};
  const targets = distinctIds.filter(isUuidV4);
  const evidence = mergedEvidence(distinctIds, evidenceByDistinctId);
  const hasEvidence = evidence.deletion_result || evidence.deletion_survey;
  const inScope = hasEvidence || targets.some((t) => !auth.has(t));
  return { personId, distinctIds, properties, targets, evidence, hasEvidence, inScope };
}

/**
 * Distinct ids of every in-scope person: what the script needs last-event
 * timestamps for, so it never has to scan every person's events.
 */
function scopeDistinctIds({ persons, authUserIds, evidenceByDistinctId }) {
  const auth = idSet(authUserIds);
  const evidence = normIndex(evidenceByDistinctId);
  const out = new Set();
  for (const p of Array.isArray(persons) ? persons : []) {
    const v = personView(p, auth, evidence);
    if (v.inScope) v.distinctIds.forEach((d) => out.add(d));
  }
  return [...out].sort();
}

// ─── Selection ───────────────────────────────────────────────────────────────

/**
 * Split persons into deletion candidates and a manual-review list.
 * Returns `{ candidates, manualReview, ignored, identifiedPersons }`:
 *   candidates:   [{ person_id, distinct_id, evidence, deletion_reason, os_name, tenure_band, last_event_at }]
 *   manualReview: [{ person_id, reason }]   (reason ∈ REVIEW_REASONS)
 */
function selectCandidates({ persons, authUserIds, evidenceByDistinctId, internalIds, lastEventAt, now }) {
  const nowMs = toMs(now);
  if (nowMs === null) throw new Error('selectCandidates: `now` is required');
  const auth = idSet(authUserIds);
  const internal = idSet(internalIds);
  const evidence = normIndex(evidenceByDistinctId);
  const lastEvents = normIndex(lastEventAt);
  const candidates = [];
  const manualReview = [];
  let ignored = 0;

  for (const p of Array.isArray(persons) ? persons : []) {
    const v = personView(p, auth, evidence);
    if (!v.inScope) {
      ignored += 1;
      continue;
    }
    const review = (reason) => manualReview.push({ person_id: v.personId || null, reason });

    if (!UUID_RE.test(v.personId)) { review('bad_person_id'); continue; }
    if (v.targets.length === 0) { review('no_identify_target'); continue; }
    if (v.targets.some((t) => auth.has(t))) { review('auth_row_exists'); continue; }
    if (v.targets.length > 1) { review('multiple_identify_targets'); continue; }
    if (!hasValue(v.properties.first_seen_at)) { review('no_first_seen_at'); continue; }
    if (isTrue(v.properties.is_internal) || internal.has(v.personId) || v.distinctIds.some((d) => internal.has(d))) {
      review('internal');
      continue;
    }
    if (!v.hasEvidence) { review('no_deletion_evidence'); continue; }
    const last = lastEventOf(v.distinctIds, lastEvents);
    if (!last) { review('no_last_event'); continue; }
    if (nowMs - last.at < MIN_IDLE_DAYS * DAY_MS) { review('recent_activity'); continue; }

    candidates.push({
      person_id: v.personId,
      distinct_id: v.targets[0],
      evidence: v.evidence.deletion_result && v.evidence.deletion_survey
        ? 'both'
        : v.evidence.deletion_result ? 'deletion_result' : 'deletion_survey',
      deletion_reason: v.evidence.survey_reason ?? 'no_survey',
      os_name: osName(last.os_name ?? v.properties.$os_name),
      tenure_band: tenureBand(toMs(v.properties.first_seen_at), last.at),
      last_event_at: new Date(last.at).toISOString(),
    });
  }

  candidates.sort((a, b) => a.person_id.localeCompare(b.person_id));
  return { candidates, manualReview, ignored, identifiedPersons: countIdentifiedPersons(persons) };
}

// ─── Safety checks ───────────────────────────────────────────────────────────

/**
 * Reasons this run must NOT delete anything; empty means every check passed.
 *   auth_read_incomplete   the auth.users read did not finish cleanly (a page failed or the total did not match)
 *   auth_count_invalid     no auth.users rows read at all
 *   auth_count_dropped     auth.users count < 0.9 × the previous run's (a partial read looks exactly like this)
 *   no_previous_auth_count --apply with no stored count from an earlier run (do a dry run first)
 *   too_many_candidates    more than 10 candidates
 *   candidates_over_2pct   candidates > 2% of identified persons
 *   apply_without_max      --apply without --max=N
 *   invalid_max            --max is not a positive integer
 *   candidates_over_max    more candidates than --max
 */
function safetyChecks({
  authCount, authReadComplete = true, previousAuthCount, candidates, identifiedPersons, max, apply = false,
}) {
  const reasons = [];
  const n = Array.isArray(candidates) ? candidates.length : Number(candidates);
  const count = Number.isFinite(n) && n >= 0 ? n : Infinity;
  const prev = previousAuthCount === null || previousAuthCount === undefined ? null : Number(previousAuthCount);

  if (authReadComplete !== true) reasons.push('auth_read_incomplete');
  if (!isPositiveInt(authCount)) reasons.push('auth_count_invalid');
  else if (isPositiveInt(prev) && authCount < AUTH_DROP_FLOOR * prev) reasons.push('auth_count_dropped');
  if (apply && !isPositiveInt(prev)) reasons.push('no_previous_auth_count');

  if (count > MAX_CANDIDATES) reasons.push('too_many_candidates');
  const identified = Number(identifiedPersons);
  if (count > 0 && !(Number.isFinite(identified) && count <= MAX_CANDIDATE_SHARE * identified)) {
    reasons.push('candidates_over_2pct');
  }

  const hasMax = max !== null && max !== undefined;
  if (apply && !hasMax) reasons.push('apply_without_max');
  if (hasMax && !isPositiveInt(max)) reasons.push('invalid_max');
  else if (hasMax && count > max) reasons.push('candidates_over_max');
  return reasons;
}

// ─── Snapshot ────────────────────────────────────────────────────────────────

function emptyCounts(keys) {
  return Object.fromEntries(keys.map((k) => [k, 0]));
}

/**
 * Aggregate-only record of who is about to be deleted: counts by deletion
 * evidence, survey reason, `$os_name` and tenure band. Never an id, a
 * timestamp or a free-text value — every key is a fixed code.
 */
function aggregateSnapshot(candidates) {
  const list = Array.isArray(candidates) ? candidates : [];
  const snap = {
    candidates: list.length,
    by_evidence: emptyCounts([...EVIDENCE_KINDS, 'unknown']),
    by_deletion_reason: emptyCounts([...DELETION_REASONS, 'no_survey']),
    by_os_name: emptyCounts(OS_NAMES),
    by_tenure_band: emptyCounts(TENURE_BANDS),
  };
  for (const c of list) {
    snap.by_evidence[EVIDENCE_KINDS.includes(c?.evidence) ? c.evidence : 'unknown'] += 1;
    const reason = c?.deletion_reason === 'no_survey' ? 'no_survey' : deletionReason(c?.deletion_reason);
    snap.by_deletion_reason[reason] += 1;
    snap.by_os_name[OS_NAMES.includes(c?.os_name) ? c.os_name : osName(c?.os_name)] += 1;
    snap.by_tenure_band[TENURE_BANDS.includes(c?.tenure_band) ? c.tenure_band : 'unknown'] += 1;
  }
  return snap;
}

/** Manual-review counts by reason (every reason present, zeros included). */
function reviewCounts(manualReview) {
  const out = emptyCounts(REVIEW_REASONS);
  for (const r of Array.isArray(manualReview) ? manualReview : []) {
    if (Object.prototype.hasOwnProperty.call(out, r?.reason)) out[r.reason] += 1;
  }
  return out;
}

// ─── CLI arguments ───────────────────────────────────────────────────────────

/**
 * `[--dry-run | --apply --max=N] [--data-dir=<path>] [--help]`. Dry run is the
 * default. `--apply` without `--max` parses (so the script can report the
 * abort reason) and is refused by safetyChecks / the script before any read.
 */
function parseArgs(argv) {
  const out = { apply: false, dryRun: false, max: null, dataDir: null, help: false };
  for (const a of Array.isArray(argv) ? argv : []) {
    if (a === '--apply') out.apply = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--max=')) {
      const raw = a.slice('--max='.length);
      if (!/^\d+$/.test(raw) || Number(raw) < 1) throw new Error('--max must be a positive integer, e.g. --max=3');
      out.max = Number(raw);
    } else if (a === '--max') throw new Error('--max needs a value: --max=N');
    else if (a.startsWith('--data-dir=')) {
      out.dataDir = a.slice('--data-dir='.length);
      if (!out.dataDir) throw new Error('--data-dir needs a path');
    } else throw new Error(`unknown argument: ${a}`);
  }
  if (out.apply && out.dryRun) throw new Error('pass either --dry-run or --apply, not both');
  return out;
}

module.exports = {
  MIN_IDLE_DAYS,
  MAX_CANDIDATES,
  MAX_CANDIDATE_SHARE,
  AUTH_DROP_FLOOR,
  EVENT_DELETION_RESULT,
  EVENT_DELETION_SURVEY,
  DELETION_REASONS,
  REVIEW_REASONS,
  isUuidV4,
  toMs,
  tenureBand,
  personsFromRows,
  indexEvidence,
  indexLastEvents,
  countIdentifiedPersons,
  scopeDistinctIds,
  selectCandidates,
  safetyChecks,
  aggregateSnapshot,
  reviewCounts,
  parseArgs,
};
