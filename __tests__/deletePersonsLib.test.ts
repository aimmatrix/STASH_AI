/**
 * Guards the pure rules behind scripts/posthog/delete-deleted-persons.mjs
 * (final_design.md §D.6): who is a deletion candidate, when a run must abort,
 * and that the snapshot written before deleting holds counts only.
 *
 * Every rule fails safe: a person is deleted only when ALL of them hold, and a
 * partial auth.users read must look like an abort, never like "everyone's gone".
 */

/* eslint-disable @typescript-eslint/no-require-imports */
type Person = { id?: string; distinct_ids?: string[]; properties?: Record<string, unknown> };
type Candidate = {
  person_id: string; distinct_id: string; evidence: string; deletion_reason: string;
  os_name: string; tenure_band: string; last_event_at: string;
};
type Selection = {
  candidates: Candidate[];
  manualReview: { person_id: string | null; reason: string }[];
  ignored: number;
  identifiedPersons: number;
};
type Evidence = { deletion_result: boolean; deletion_survey: boolean; survey_reason: string | null };

const lib = require('../scripts/posthog/deletePersonsLib.cjs') as {
  MIN_IDLE_DAYS: number;
  MAX_CANDIDATES: number;
  REVIEW_REASONS: readonly string[];
  isUuidV4: (v: unknown) => boolean;
  toMs: (v: unknown) => number | null;
  tenureBand: (first: number | null, last: number | null) => string;
  personsFromRows: (p: unknown[], d: unknown[]) => Person[];
  indexEvidence: (rows: unknown[]) => Map<string, Evidence>;
  indexLastEvents: (rows: unknown[]) => Map<string, { at: number; os_name: string | null }>;
  countIdentifiedPersons: (persons: Person[]) => number;
  scopeDistinctIds: (o: { persons: Person[]; authUserIds: Iterable<string>; evidenceByDistinctId: unknown }) => string[];
  selectCandidates: (o: {
    persons: Person[]; authUserIds: Iterable<string>; evidenceByDistinctId: unknown;
    internalIds?: Iterable<string>; lastEventAt: unknown; now: Date | number | string;
  }) => Selection;
  safetyChecks: (o: {
    authCount: number; authReadComplete?: boolean; previousAuthCount: number | null;
    candidates: unknown[] | number; identifiedPersons: number; max: number | null; apply?: boolean;
  }) => string[];
  aggregateSnapshot: (candidates: unknown[]) => Record<string, unknown>;
  reviewCounts: (review: unknown[]) => Record<string, number>;
  parseArgs: (argv: string[]) => { apply: boolean; dryRun: boolean; max: number | null; dataDir: string | null; help: boolean };
};

const NOW = new Date('2026-10-11T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY).toISOString();

// Supabase auth ids are uuid v4; the PostHog SDK's anonymous ids are uuid v7.
const DELETED_USER = 'aaaaaaaa-0000-4000-8000-000000000001';
const LIVE_USER = 'aaaaaaaa-0000-4000-8000-000000000002';
const ANON_1 = '0192f0a1-7c3e-7a10-9b2c-000000000001';
const ANON_2 = '0192f0a1-7c3e-7a10-9b2c-000000000002';
const PERSON_1 = 'bbbbbbbb-0000-4000-8000-000000000001';

const deletedPerson = (over: Partial<Person> = {}): Person => ({
  id: PERSON_1,
  distinct_ids: [ANON_1, DELETED_USER],
  properties: { first_seen_at: daysAgo(120), is_internal: null },
  ...over,
});

const evidence = (o: Partial<Evidence> = {}): Evidence => ({
  deletion_result: true, deletion_survey: false, survey_reason: null, ...o,
});

function select(over: Partial<Parameters<typeof lib.selectCandidates>[0]> = {}): Selection {
  return lib.selectCandidates({
    persons: [deletedPerson()],
    authUserIds: [LIVE_USER],
    evidenceByDistinctId: { [DELETED_USER]: evidence() },
    internalIds: [],
    lastEventAt: { [DELETED_USER]: { at: daysAgo(10), os_name: 'iOS' } },
    now: NOW,
    ...over,
  });
}

const reasonsOf = (s: Selection) => s.manualReview.map((r) => r.reason);

describe('selectCandidates: a candidate needs every rule', () => {
  test('identified, no auth row, positive evidence, not internal, idle >= 7 days -> candidate', () => {
    const s = select();
    expect(s.manualReview).toEqual([]);
    expect(s.candidates).toEqual([{
      person_id: PERSON_1,
      distinct_id: DELETED_USER,
      evidence: 'deletion_result',
      deletion_reason: 'no_survey',
      os_name: 'iOS',
      tenure_band: '91_365d',
      last_event_at: daysAgo(10),
    }]);
  });

  test('the identify target must be a uuid v4: anonymous uuid v7 ids only -> manual review, never a candidate', () => {
    const anonymousOnly = deletedPerson({ distinct_ids: [ANON_1, ANON_2] });
    const withEvidence = select({ persons: [anonymousOnly], evidenceByDistinctId: { [ANON_1]: evidence() } });
    expect(withEvidence.candidates).toEqual([]);
    expect(reasonsOf(withEvidence)).toEqual(['no_identify_target']);
    // Without evidence an anonymous person is simply out of scope (not listed at all).
    const noEvidence = select({ persons: [anonymousOnly], evidenceByDistinctId: {} });
    expect(noEvidence.candidates).toEqual([]);
    expect(noEvidence.manualReview).toEqual([]);
    expect(noEvidence.ignored).toBe(1);
  });

  test('the person needs first_seen_at (stamped by our identify call)', () => {
    const s = select({ persons: [deletedPerson({ properties: { first_seen_at: null } })] });
    expect(s.candidates).toEqual([]);
    expect(reasonsOf(s)).toEqual(['no_first_seen_at']);
  });

  test('an auth.users row means the account is live: never a candidate (case-insensitive match)', () => {
    const s = select({ authUserIds: [DELETED_USER.toUpperCase()] });
    expect(s.candidates).toEqual([]);
    expect(reasonsOf(s)).toEqual(['auth_row_exists']);
  });

  test('two uuid v4 targets: a live one blocks, two orphans go to manual review', () => {
    const merged = deletedPerson({ distinct_ids: [DELETED_USER, LIVE_USER] });
    expect(reasonsOf(select({ persons: [merged] }))).toEqual(['auth_row_exists']);
    const twoOrphans = deletedPerson({ distinct_ids: [DELETED_USER, 'aaaaaaaa-0000-4000-8000-000000000009'] });
    const s = select({ persons: [twoOrphans] });
    expect(s.candidates).toEqual([]);
    expect(reasonsOf(s)).toEqual(['multiple_identify_targets']);
  });

  test('positive evidence is required: deletion_result{deleted} or account_deletion_survey', () => {
    expect(reasonsOf(select({ evidenceByDistinctId: {} }))).toEqual(['no_deletion_evidence']);
    const survey = select({ evidenceByDistinctId: { [DELETED_USER]: evidence({ deletion_result: false, deletion_survey: true, survey_reason: 'privacy' }) } });
    expect(survey.candidates).toHaveLength(1);
    expect(survey.candidates[0]).toMatchObject({ evidence: 'deletion_survey', deletion_reason: 'privacy' });
    const both = select({ evidenceByDistinctId: { [DELETED_USER]: evidence({ deletion_survey: true, survey_reason: 'not_using' }) } });
    expect(both.candidates[0].evidence).toBe('both');
    // Evidence on another distinct id of the same person counts (PostHog merged them).
    expect(select({ evidenceByDistinctId: { [ANON_1]: evidence() } }).candidates).toHaveLength(1);
  });

  test('only outcome "deleted" is evidence: a failed or timed-out deletion is not', () => {
    const idx = lib.indexEvidence([
      { distinct_id: DELETED_USER, event: 'account_deletion_result', outcome: 'failed' },
      { distinct_id: DELETED_USER, event: 'account_deletion_result', outcome: 'unconfirmed_timeout' },
    ]);
    expect(reasonsOf(select({ evidenceByDistinctId: idx }))).toEqual(['no_deletion_evidence']);
    const ok = lib.indexEvidence([{ distinct_id: DELETED_USER.toUpperCase(), event: 'account_deletion_result', outcome: 'deleted' }]);
    expect(select({ evidenceByDistinctId: ok }).candidates).toHaveLength(1);
  });

  test('internal persons are never candidates (person flag or internalIds)', () => {
    expect(reasonsOf(select({ persons: [deletedPerson({ properties: { first_seen_at: daysAgo(120), is_internal: 'true' } })] })))
      .toEqual(['internal']);
    expect(reasonsOf(select({ persons: [deletedPerson({ properties: { first_seen_at: daysAgo(120), is_internal: true } })] })))
      .toEqual(['internal']);
    expect(reasonsOf(select({ internalIds: [PERSON_1] }))).toEqual(['internal']);
    expect(reasonsOf(select({ internalIds: [DELETED_USER] }))).toEqual(['internal']);
  });

  test('the last event must be at least 7 days old; unknown is never treated as old', () => {
    expect(reasonsOf(select({ lastEventAt: { [DELETED_USER]: daysAgo(6.9) } }))).toEqual(['recent_activity']);
    expect(select({ lastEventAt: { [DELETED_USER]: daysAgo(lib.MIN_IDLE_DAYS) } }).candidates).toHaveLength(1);
    expect(reasonsOf(select({ lastEventAt: {} }))).toEqual(['no_last_event']);
    expect(reasonsOf(select({ lastEventAt: { [DELETED_USER]: 'not a date' } }))).toEqual(['no_last_event']);
    // The newest event across ALL the person's distinct ids decides.
    expect(reasonsOf(select({ lastEventAt: { [DELETED_USER]: daysAgo(30), [ANON_1]: daysAgo(1) } }))).toEqual(['recent_activity']);
    // A clock-skewed future event is recent, not old.
    expect(reasonsOf(select({ lastEventAt: { [DELETED_USER]: daysAgo(-2) } }))).toEqual(['recent_activity']);
  });

  test('a person row without a usable id cannot be deleted', () => {
    expect(reasonsOf(select({ persons: [deletedPerson({ id: undefined })] }))).toEqual(['bad_person_id']);
    expect(reasonsOf(select({ persons: [deletedPerson({ id: '42' })] }))).toEqual(['bad_person_id']);
  });

  test('live accounts without evidence are out of scope; identified persons are counted', () => {
    const live: Person = { id: 'bbbbbbbb-0000-4000-8000-000000000002', distinct_ids: [LIVE_USER], properties: { first_seen_at: daysAgo(30) } };
    const s = select({ persons: [deletedPerson(), live] });
    expect(s.candidates).toHaveLength(1);
    expect(s.ignored).toBe(1);
    expect(s.identifiedPersons).toBe(2);
  });

  test('now is required (no implicit clock)', () => {
    expect(() => select({ now: 'garbage' })).toThrow('now');
  });
});

describe('safetyChecks: every abort condition', () => {
  const ok = { authCount: 270, previousAuthCount: 268, candidates: 2, identifiedPersons: 270, max: 3, apply: true };

  test('a healthy run has no abort reasons', () => {
    expect(lib.safetyChecks(ok)).toEqual([]);
    expect(lib.safetyChecks({ ...ok, candidates: [], max: null, apply: false })).toEqual([]);
  });

  test('a partial auth.users read: count < 0.9 x previous aborts', () => {
    expect(lib.safetyChecks({ ...ok, authCount: 240, previousAuthCount: 268 })).toEqual(['auth_count_dropped']);
    expect(lib.safetyChecks({ ...ok, authCount: 242, previousAuthCount: 268 })).toEqual([]); // 0.9 x 268 = 241.2
    // An auth read that failed part-way, or read nothing.
    expect(lib.safetyChecks({ ...ok, authReadComplete: false })).toEqual(['auth_read_incomplete']);
    expect(lib.safetyChecks({ ...ok, authCount: 0 })).toEqual(['auth_count_invalid']);
  });

  test('--apply needs a stored count from an earlier run (first run is a dry run)', () => {
    expect(lib.safetyChecks({ ...ok, previousAuthCount: null })).toEqual(['no_previous_auth_count']);
    expect(lib.safetyChecks({ ...ok, previousAuthCount: null, apply: false, max: null })).toEqual([]);
  });

  test('more than 10 candidates aborts', () => {
    const r = lib.safetyChecks({ ...ok, candidates: lib.MAX_CANDIDATES + 1, identifiedPersons: 10000, max: 50 });
    expect(r).toEqual(['too_many_candidates']);
    expect(lib.safetyChecks({ ...ok, candidates: lib.MAX_CANDIDATES, identifiedPersons: 10000, max: 50 })).toEqual([]);
  });

  test('more than 2% of identified persons aborts', () => {
    // 2% of 270 = 5.4
    expect(lib.safetyChecks({ ...ok, candidates: 5, max: 10 })).toEqual([]);
    expect(lib.safetyChecks({ ...ok, candidates: 6, max: 10 })).toEqual(['candidates_over_2pct']);
    expect(lib.safetyChecks({ ...ok, candidates: 1, identifiedPersons: 0 })).toEqual(['candidates_over_2pct']);
  });

  test('--apply without --max aborts, and more candidates than --max aborts', () => {
    expect(lib.safetyChecks({ ...ok, max: null })).toEqual(['apply_without_max']);
    expect(lib.safetyChecks({ ...ok, candidates: 3, max: 2 })).toEqual(['candidates_over_max']);
    expect(lib.safetyChecks({ ...ok, max: 0 })).toEqual(['invalid_max']);
  });

  test('a candidate list is counted the same as a number', () => {
    expect(lib.safetyChecks({ ...ok, candidates: new Array(6).fill({}), max: 10 })).toEqual(['candidates_over_2pct']);
  });

  test('every failing condition is reported, not just the first', () => {
    const r = lib.safetyChecks({
      authCount: 100, authReadComplete: false, previousAuthCount: 268, candidates: 11, identifiedPersons: 270, max: null, apply: true,
    });
    expect(r).toEqual(['auth_read_incomplete', 'auth_count_dropped', 'too_many_candidates', 'candidates_over_2pct', 'apply_without_max']);
  });
});

describe('aggregateSnapshot: counts only, never ids', () => {
  const candidates = select({
    persons: [
      deletedPerson(),
      deletedPerson({ id: 'bbbbbbbb-0000-4000-8000-000000000003', distinct_ids: ['aaaaaaaa-0000-4000-8000-000000000003'], properties: { first_seen_at: daysAgo(12) } }),
    ],
    evidenceByDistinctId: {
      [DELETED_USER]: evidence({ deletion_survey: true, survey_reason: 'privacy' }),
      'aaaaaaaa-0000-4000-8000-000000000003': evidence({ deletion_result: false, deletion_survey: true, survey_reason: 'free text from somewhere' }),
    },
    lastEventAt: {
      [DELETED_USER]: { at: daysAgo(10), os_name: 'iOS' },
      'aaaaaaaa-0000-4000-8000-000000000003': { at: daysAgo(8), os_name: 'Android' },
    },
  }).candidates;

  test('counts by evidence, survey reason, $os_name and tenure band', () => {
    expect(candidates).toHaveLength(2);
    const snap = lib.aggregateSnapshot(candidates) as {
      candidates: number; by_evidence: Record<string, number>; by_deletion_reason: Record<string, number>;
      by_os_name: Record<string, number>; by_tenure_band: Record<string, number>;
    };
    expect(snap.candidates).toBe(2);
    expect(snap.by_evidence).toMatchObject({ both: 1, deletion_survey: 1, deletion_result: 0 });
    expect(snap.by_deletion_reason).toMatchObject({ privacy: 1, other: 1 }); // free text collapses to 'other'
    expect(snap.by_os_name).toEqual({ iOS: 1, Android: 1, unknown: 0 });
    expect(snap.by_tenure_band).toMatchObject({ '91_365d': 1, '1_7d': 1 });
  });

  test('no id, timestamp or free text anywhere in the snapshot', () => {
    const snap = lib.aggregateSnapshot(candidates);
    const text = JSON.stringify(snap);
    for (const c of candidates) {
      expect(text).not.toContain(c.person_id);
      expect(text).not.toContain(c.distinct_id);
      expect(text).not.toContain(c.last_event_at);
    }
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
    expect(text).not.toContain('free text');
    const walk = (v: unknown): void => {
      if (v && typeof v === 'object') {
        for (const [k, inner] of Object.entries(v)) {
          expect(k).not.toMatch(/(^|_)(id|ids|distinct|person|email|at)$/i);
          walk(inner);
        }
      } else {
        expect(typeof v).toBe('number');
      }
    };
    walk(snap);
  });

  test('a hostile candidate value cannot become a snapshot key', () => {
    const snap = lib.aggregateSnapshot([{
      person_id: PERSON_1, evidence: PERSON_1, deletion_reason: DELETED_USER, os_name: 'Tesco', tenure_band: DELETED_USER,
    }]);
    expect(JSON.stringify(snap)).not.toContain(PERSON_1);
    expect(JSON.stringify(snap)).not.toContain(DELETED_USER);
    expect(JSON.stringify(snap)).not.toContain('Tesco');
  });

  test('review counts list every reason, zeros included, and nothing else', () => {
    const counts = lib.reviewCounts([{ person_id: PERSON_1, reason: 'internal' }, { person_id: null, reason: 'nope' }]);
    expect(Object.keys(counts)).toEqual([...lib.REVIEW_REASONS]);
    expect(counts.internal).toBe(1);
    expect(JSON.stringify(counts)).not.toContain(PERSON_1);
  });
});

describe('row shaping for the script', () => {
  test('personsFromRows joins distinct ids onto persons and keeps orphan mappings', () => {
    const persons = lib.personsFromRows(
      [{ id: PERSON_1.toUpperCase(), first_seen_at: daysAgo(5), is_internal: null }],
      [
        { person_id: PERSON_1, distinct_id: ANON_1 },
        { person_id: PERSON_1, distinct_id: DELETED_USER },
        { person_id: 'bbbbbbbb-0000-4000-8000-00000000000f', distinct_id: LIVE_USER },
      ],
    );
    expect(persons).toEqual([
      { id: PERSON_1, distinct_ids: [ANON_1, DELETED_USER], properties: { first_seen_at: daysAgo(5), is_internal: null } },
      { id: 'bbbbbbbb-0000-4000-8000-00000000000f', distinct_ids: [LIVE_USER], properties: {} },
    ]);
    expect(lib.countIdentifiedPersons(persons)).toBe(1);
  });

  test('indexLastEvents keeps the newest event per distinct id; zoneless HogQL times are UTC', () => {
    const idx = lib.indexLastEvents([
      { distinct_id: DELETED_USER, last_at: '2026-10-01 12:00:00', os_name: 'iOS' },
      { distinct_id: DELETED_USER, last_at: '2026-09-01T12:00:00Z', os_name: 'Android' },
      { distinct_id: ANON_1, last_at: null },
    ]);
    expect(idx.get(DELETED_USER)).toEqual({ at: Date.parse('2026-10-01T12:00:00Z'), os_name: 'iOS' });
    expect(idx.has(ANON_1)).toBe(false);
    expect(lib.toMs('2026-10-01T13:00:00.123000+01:00')).toBe(Date.parse('2026-10-01T12:00:00.123Z'));
  });

  test('indexEvidence keeps the first (newest) survey reason and clamps unknown codes', () => {
    const idx = lib.indexEvidence([
      { distinct_id: DELETED_USER, event: 'account_deletion_survey', reason: 'duplicate_account' },
      { distinct_id: DELETED_USER, event: 'account_deletion_survey', reason: 'privacy' },
      { distinct_id: ANON_1, event: 'account_deletion_survey', reason: 'My bank is Monzo' },
      { distinct_id: ANON_2, event: 'account_deletion_survey', reason: null },
    ]);
    expect(idx.get(DELETED_USER)).toEqual({ deletion_result: false, deletion_survey: true, survey_reason: 'duplicate_account' });
    expect(idx.get(ANON_1)?.survey_reason).toBe('other');
    expect(idx.get(ANON_2)?.survey_reason).toBe('skipped');
  });

  test('scopeDistinctIds is every distinct id of in-scope persons only', () => {
    const live: Person = { id: 'bbbbbbbb-0000-4000-8000-000000000002', distinct_ids: [LIVE_USER, ANON_2], properties: { first_seen_at: daysAgo(30) } };
    expect(lib.scopeDistinctIds({
      persons: [deletedPerson(), live],
      authUserIds: new Set([LIVE_USER]),
      evidenceByDistinctId: new Map(),
    })).toEqual([ANON_1, DELETED_USER].sort());
  });

  test('uuid version check: v4 is a target, v7 is not', () => {
    expect(lib.isUuidV4(DELETED_USER)).toBe(true);
    expect(lib.isUuidV4(ANON_1)).toBe(false);
    expect(lib.isUuidV4('not-a-uuid')).toBe(false);
  });

  test.each([
    [0, 'lt_1d'], [1, '1_7d'], [7, '1_7d'], [8, '8_30d'], [30, '8_30d'], [31, '31_90d'], [91, '91_365d'], [366, '365d_plus'],
  ])('tenure %d days -> %s', (days, band) => {
    expect(lib.tenureBand(0, days * DAY)).toBe(band);
  });

  test('tenure is unknown without a first-seen date or with a negative span', () => {
    expect(lib.tenureBand(null, DAY)).toBe('unknown');
    expect(lib.tenureBand(2 * DAY, DAY)).toBe('unknown');
  });
});

describe('parseArgs', () => {
  test('dry run is the default', () => {
    expect(lib.parseArgs([])).toEqual({ apply: false, dryRun: false, max: null, dataDir: null, help: false });
  });

  test('--apply without --max parses, and the safety checks refuse it', () => {
    const args = lib.parseArgs(['--apply']);
    expect(args).toMatchObject({ apply: true, max: null });
    expect(lib.safetyChecks({
      authCount: 270, previousAuthCount: 270, candidates: 0, identifiedPersons: 270, max: args.max, apply: args.apply,
    })).toEqual(['apply_without_max']);
  });

  test('--apply --max=N', () => {
    expect(lib.parseArgs(['--apply', '--max=3'])).toMatchObject({ apply: true, max: 3 });
  });

  test.each([
    [['--max=0']], [['--max=-1']], [['--max=abc']], [['--max']], [['--max=1.5']],
    [['--apply', '--dry-run']], [['--delete-everything']], [['--data-dir=']],
  ])('rejects %j', (argv) => {
    expect(() => lib.parseArgs(argv)).toThrow();
  });

  test('--help and --data-dir', () => {
    expect(lib.parseArgs(['--help']).help).toBe(true);
    expect(lib.parseArgs(['--data-dir=/tmp/x']).dataDir).toBe('/tmp/x');
  });
});
