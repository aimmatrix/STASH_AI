/**
 * Atlas memory V2 migration (STAGED, NOT APPLIED): 20261010170000_atlas_memory_v2.sql
 *
 * Part 1 pins the shape as text: grants (service_role only for the capture RPC,
 * authenticated for the two client functions, anon nothing), SECURITY DEFINER +
 * a pinned search_path, no `supabase db push` instruction, and that the three
 * redefined V1 functions still hold their V1 behaviour.
 *
 * Part 2 EXECUTES the SQL in PGlite when PGLITE_MODULE points at an install
 * (PGlite is not a dependency; a plain `npx jest` skips it):
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js REQUIRE_SQL_SMOKE=1 \
 *     npx jest __tests__/atlasMemoryV2Migration.test.ts
 * REQUIRE_SQL_SMOKE=1 turns a missing PGLITE_MODULE into a failure. It runs in a
 * child node process because PGlite is ESM + WASM, and follows the V1 harness
 * (__tests__/atlasMemoryMigration.test.ts): the V1 migrations run first, V1 rows
 * are seeded, THEN the V2 migration runs on top of them. What is stubbed: the
 * auth schema, profiles/goals/pots/transactions/category_budgets/conversations,
 * _set_updated_at, and Supabase's default table privileges (granted to
 * anon/authenticated so the migrations' revokes are exercised). Each `it` below
 * is one executed case; the child process runs them in order against one database.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';
import {
    AMOUNT_BASES, CLEARABLE_FIELDS, INTENT_STRENGTHS, MEMORY_KINDS_V2, MEMORY_OUTCOMES, REASON_CODES, TIME_PRECISIONS, V2_BOUNDS,
} from '../supabase/functions/_shared/atlasMemoryV2Types';

const MIG = path.join(__dirname, '../supabase/migrations');
const V1_PATH = path.join(MIG, '20261008160000_atlas_memory.sql');
const V2_PATH = path.join(MIG, '20261010170000_atlas_memory_v2.sql');
const v1Sql = readFileSync(V1_PATH, 'utf8');
const v2Sql = readFileSync(V2_PATH, 'utf8');

/** The body of one `create or replace function public.<name>(` ... `$$;` block. */
function fnBody(sql: string, name: string): string {
    const m = sql.match(new RegExp(`create or replace function public\\.${name}\\(([\\s\\S]*?)\\n\\$\\$;`));
    if (!m) throw new Error(`function ${name} not found`);
    return m[0];
}

describe('atlas_memory_v2 migration (text guards)', () => {
    it('says it is staged and not applied, how to apply it, the deploy order, and how to roll it back', () => {
        const header = v2Sql.slice(0, 4500);
        expect(header).toMatch(/STAGED, NOT APPLIED/);
        expect(header).toMatch(/Apply BY NAME \(atlas_memory_v2\)/);
        expect(header).toMatch(/apply_migration/);
        expect(header).toMatch(/Deploy order: this migration, then gemini-proxy, then the app\s+-- OTA/);
        expect(header).toMatch(/Rollback/);
        expect(header).toMatch(/restore atlas_memory_set_enabled, atlas_memory_forget and[\s\S]{0,12}atlas_memory_clear_all from 20261008160000_atlas_memory\.sql/);
        expect(v2Sql).not.toMatch(/create or replace function public\.delete_user_account/i);
    });

    it('never tells anyone to run supabase db push', () => {
        for (const m of v2Sql.matchAll(/supabase db push/g)) {
            expect(v2Sql.slice(Math.max(0, m.index! - 8), m.index!)).toMatch(/never `/);
        }
        expect(v2Sql).not.toMatch(/^\s*supabase db push/m);
    });

    it('grants the capture RPC to service_role only', () => {
        expect(v2Sql).toMatch(/revoke all on function public\.atlas_memory_apply_turn_v2\(uuid, text, int, uuid, jsonb, timestamptz\) from public, anon, authenticated;/);
        expect(v2Sql).toMatch(/grant execute on function public\.atlas_memory_apply_turn_v2\(uuid, text, int, uuid, jsonb, timestamptz\) to service_role;/);
        expect(v2Sql).not.toMatch(/grant execute on function public\.atlas_memory_apply_turn_v2[^;]*\b(authenticated|anon|public)\s*;/);
    });

    it('grants the two new client functions to authenticated and nothing to anon or public', () => {
        for (const sig of ['atlas_memory_save_from_offer_v2\\(text, jsonb, uuid\\)', 'atlas_memory_suppress_callbacks\\(uuid, boolean\\)']) {
            expect(v2Sql).toMatch(new RegExp(`revoke all on function public\\.${sig} from public, anon;`));
            expect(v2Sql).toMatch(new RegExp(`grant execute on function public\\.${sig} to authenticated;`));
        }
        expect(v2Sql).not.toMatch(/grant [^;]*\bto\s+(?:anon|public)\b/i);
    });

    it('keeps every internal helper away from clients', () => {
        for (const internal of ['_atlas_memory_entity_key\\(text\\)', '_atlas_memory_try_date\\(text\\)', '_atlas_memory_try_uuid\\(text\\)',
            '_atlas_memory_try_timestamptz\\(text\\)', '_atlas_memory_v2_str_ok\\(jsonb, text, int, int\\)', '_atlas_memory_v2_evidence\\(jsonb, timestamptz\\)',
            '_atlas_memory_v2_merge_evidence\\(jsonb, jsonb\\)', '_atlas_memory_v2_check_fields\\(jsonb\\)',
            '_atlas_memory_v2_save\\(uuid, uuid, text, jsonb, jsonb\\)', '_atlas_memory_v2_row_guard\\(\\)']) {
            expect(v2Sql).toMatch(new RegExp(`revoke all on function public\\.${internal} from public, anon, authenticated;`));
            expect(v2Sql).not.toMatch(new RegExp(`grant execute on function public\\.${internal}`));
        }
    });

    it('every new function pins search_path, and every function that writes is security definer', () => {
        const fns = [...v2Sql.matchAll(/create or replace function public\.(\w+)\(([\s\S]*?)\n\$\$;/g)];
        expect(fns.length).toBe(16);
        for (const fn of fns) {
            expect(fn[0]).toMatch(/set search_path = public/);
        }
        for (const name of ['atlas_memory_apply_turn_v2', 'atlas_memory_save_from_offer_v2', 'atlas_memory_suppress_callbacks', '_atlas_memory_v2_save',
            'atlas_memory_set_enabled', 'atlas_memory_forget', 'atlas_memory_clear_all']) {
            expect(fnBody(v2Sql, name)).toMatch(/security definer/);
        }
    });

    it('never echoes memory text or JSON in a raise message', () => {
        for (const m of v2Sql.matchAll(/raise exception ([^;]*);/g)) {
            expect(m[1]).toMatch(/^'[A-Za-z ]+'$/);
        }
        expect(v2Sql).not.toMatch(/raise (notice|warning|log|info|debug)/i);
    });

    it('adds every column of the contract with its check, extends kind, and adds the settings columns', () => {
        for (const col of ['schema_version smallint not null default 1', 'entity_key text', "aliases text[] not null default '{}'", 'occurrence_key text',
            'intent_strength text', 'condition_text text', 'reason_text text', 'amount_basis text', 'time_precision text', 'window_start date',
            'window_end date', 'time_anchor_date date', 'time_zone text', 'outcome text', 'asserted_at timestamptz', 'confirmed_at timestamptz',
            'review_after date', "evidence jsonb not null default '[]'::jsonb", "reason_codes text[] not null default '{}'",
            'callback_suppressed_at timestamptz', 'last_callback_at timestamptz', 'context_floor_at timestamptz', 'enabled_at timestamptz']) {
            expect(v2Sql).toContain(`add column if not exists ${col}`);
        }
        expect(v2Sql).toMatch(/check \(kind in \('commitment', 'saving_intention', 'intention', 'circumstance', 'preference', 'pattern'\)\)/);
        expect(v2Sql).toMatch(/check \(outcome is null or status = 'resolved'\)/);
        expect(v2Sql).toMatch(/check \(window_start is null or window_end is null or window_end >= window_start\)/);
        expect(v2Sql).toMatch(/check \(cardinality\(aliases\) <= 8\)/);
        expect(v2Sql).toMatch(/check \(cardinality\(reason_codes\) <= 4\)/);
        expect(v2Sql).toMatch(/jsonb_array_length\(evidence\) <= 8/);
        expect(v2Sql).toMatch(/alter table public\.atlas_memories alter column entity_key set not null/);
        // The backfill must not reorder every user's memories by updated_at.
        expect(v2Sql.indexOf('disable trigger trg_atlas_memories_set_updated_at')).toBeLessThan(v2Sql.indexOf('set entity_key = left('));
        expect(v2Sql.indexOf('set entity_key = left(')).toBeLessThan(v2Sql.indexOf('enable trigger trg_atlas_memories_set_updated_at'));
    });

    it('the capture RPC enforces the contract limits and the stale rule', () => {
        const body = fnBody(v2Sql, 'atlas_memory_apply_turn_v2');
        expect(body).toMatch(/jsonb_array_length\(p_ops\) > 6/);
        expect(body).toMatch(/content_ops > 5/);
        expect(body).toMatch(/p_turn_started_at is null then raise exception/);
        expect(body).toMatch(/s\.generation <> p_generation or s\.context_floor_at > p_turn_started_at/);
        expect(body).toMatch(/for update/);
        expect(body).toMatch(/public\._atlas_memory_strip\(res\)/);
        expect(body).toMatch(/_atlas_memory_hydrate\(p_user_id, receipt\) \|\| jsonb_build_object\('replayed', true\)/);
    });

    it('the three redefined V1 functions still contain their V1 behaviour', () => {
        const setEnabled = fnBody(v2Sql, 'atlas_memory_set_enabled');
        for (const needle of ["raise exception 'Authentication required'", "raise exception 'Invalid value'",
            'generation = public.atlas_memory_settings.generation + case when excluded.enabled then 0 else 1 end',
            "return jsonb_build_object('enabled', s.enabled, 'generation', s.generation)"]) {
            expect(fnBody(v1Sql, 'atlas_memory_set_enabled')).toContain(needle);
            expect(setEnabled).toContain(needle);
        }
        expect(setEnabled).toMatch(/enabled_at = case when excluded\.enabled/);
        expect(setEnabled).toMatch(/context_floor_at = case when public\.atlas_memory_settings\.enabled is distinct from excluded\.enabled/);

        const forget = fnBody(v2Sql, 'atlas_memory_forget');
        for (const needle of ['delete from public.atlas_memories where id = p_memory_id and user_id = uid;', 'get diagnostics n = row_count;', 'return n > 0;']) {
            expect(fnBody(v1Sql, 'atlas_memory_forget')).toContain(needle);
            expect(forget).toContain(needle);
        }
        expect(forget).toMatch(/update public\.atlas_memory_settings set context_floor_at = now\(\) where user_id = uid/);

        const clearAll = fnBody(v2Sql, 'atlas_memory_clear_all');
        for (const needle of ['delete from public.atlas_memories where user_id = uid;', 'generation = public.atlas_memory_settings.generation + 1', 'return n;']) {
            expect(fnBody(v1Sql, 'atlas_memory_clear_all')).toContain(needle);
            expect(clearAll).toContain(needle);
        }
        expect(clearAll).toMatch(/context_floor_at = now\(\)/);
    });
});

describe('atlas_memory_v2 migration vs the shared contract (atlasMemoryV2Types.ts)', () => {
    const quoted = (v: string) => `'${v}'`;

    it('uses every enum value of the contract, character for character', () => {
        const checkBlock = (marker: string) => v2Sql.slice(v2Sql.lastIndexOf(marker), v2Sql.lastIndexOf(marker) + 400); // the rollback comment quotes the V1 check first
        for (const v of MEMORY_KINDS_V2) expect(checkBlock('add constraint atlas_memories_kind_check')).toContain(quoted(v));
        for (const v of INTENT_STRENGTHS) expect(checkBlock('add constraint atlas_memories_v2_intent_strength')).toContain(quoted(v));
        for (const v of MEMORY_OUTCOMES) expect(checkBlock('add constraint atlas_memories_v2_outcome\n')).toContain(quoted(v));
        for (const v of TIME_PRECISIONS) expect(checkBlock('add constraint atlas_memories_v2_time_precision')).toContain(quoted(v));
        for (const v of AMOUNT_BASES) expect(checkBlock('add constraint atlas_memories_v2_amount_basis')).toContain(quoted(v));
        for (const v of MEMORY_OUTCOMES) expect(fnBody(v2Sql, 'atlas_memory_apply_turn_v2')).toContain(quoted(v));
        for (const v of CLEARABLE_FIELDS) expect(fnBody(v2Sql, 'atlas_memory_apply_turn_v2')).toContain(quoted(v));
        for (const v of MEMORY_KINDS_V2) expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(quoted(v));
        for (const v of TIME_PRECISIONS) expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(quoted(v));
    });

    it('every contract reason code survives the SQL reason-code filter', () => {
        for (const code of REASON_CODES) expect(code).toMatch(/^[a-z_]{2,40}$/);
        expect(v2Sql).toContain("'^[a-z_]{2,40}$'");
    });

    it('uses the contract bounds', () => {
        expect(V2_BOUNDS.aliasesMax).toBe(8);
        expect(V2_BOUNDS.evidenceMax).toBe(8);
        expect(V2_BOUNDS.reasonCodesMax).toBe(4);
        expect(V2_BOUNDS.opsPerTurn).toBe(6);
        expect(V2_BOUNDS.contentOpsPerTurn).toBe(5);
        expect(V2_BOUNDS.activeCap).toBe(200);
        const [aMin, aMax] = V2_BOUNDS.aliasLen;
        expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(`not between ${aMin} and ${aMax}`);
        const [cMin, cMax] = V2_BOUNDS.conditionText;
        expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(`'condition_text', ${cMin}, ${cMax}`);
        const [rMin, rMax] = V2_BOUNDS.reasonText;
        expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(`'reason_text', ${rMin}, ${rMax}`);
        const [fMin, fMax] = V2_BOUNDS.fact;
        expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(`'fact', ${fMin}, ${fMax}`);
        expect(fnBody(v2Sql, '_atlas_memory_v2_check_fields')).toContain(`'text', ${V2_BOUNDS.timeText[0]}, ${V2_BOUNDS.timeText[1]}`);
        expect(fnBody(v2Sql, '_atlas_memory_v2_save')).toContain('active_count >= 200');
        expect(v2Sql).toContain(`between ${V2_BOUNDS.entityKey[0]} and ${V2_BOUNDS.entityKey[1]}`);
        expect(v2Sql).toContain(`between ${V2_BOUNDS.occurrenceKey[0]} and ${V2_BOUNDS.occurrenceKey[1]}`);
    });

    it('creates every column the integrator code reads (MEMORY_COLUMNS_V2 and the settings read)', () => {
        const columns = memoryColumnsV2();
        expect(columns.length).toBeGreaterThan(30);
        const known = new Set([...v1Sql.matchAll(/^\s{2}(\w+) (?:uuid|text|int|numeric|date|boolean|timestamptz|jsonb)/gm)].map((m) => m[1]));
        for (const c of columns) {
            expect(known.has(c) || new RegExp(`add column if not exists ${c}\\b`).test(v2Sql)).toBe(true);
        }
    });
});

/** The column list `MEMORY_COLUMNS_V2` in the integrator's code, read from the source text. */
function memoryColumnsV2(): string[] {
    const src = readFileSync(path.join(__dirname, '../supabase/functions/_shared/atlasMemoryV2.ts'), 'utf8');
    const m = src.match(/export const MEMORY_COLUMNS_V2 = \[([\s\S]*?)\]\.join/);
    if (!m) throw new Error('MEMORY_COLUMNS_V2 not found');
    return [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]);
}

// ── PGlite smoke ─────────────────────────────────────────────────────────────

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// The V1 harness stub (same roles, auth schema and tables), kept in step by hand.
const STUB_SQL = String.raw`
create role authenticated; create role anon; create role service_role;
create schema auth; grant usage on schema auth to authenticated, anon, service_role;
create function auth.uid() returns uuid language sql stable as
  'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
create table auth.users(id uuid primary key);
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create function public._set_updated_at() returns trigger language plpgsql as 'begin new.updated_at = now(); return new; end';
create table public.profiles(id uuid primary key references auth.users on delete cascade, currency_code text default 'GBP',
  timezone text, monthly_budget numeric);
create table public.conversations(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade);
create table public.goals(id uuid primary key default gen_random_uuid(), user_id uuid not null,
  name text, emoji text, target_amount numeric, current_amount numeric, currency_code text,
  is_shared boolean, is_top_goal boolean, target_date date,
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  kind text not null default 'goal' check (kind in ('goal','event','wishlist')));
create table public.pots(id uuid primary key default gen_random_uuid(), user_id uuid, name text, amount_locked numeric);
create table public.transactions(id uuid primary key default gen_random_uuid(), user_id uuid, amount numeric, merchant text,
  category text, type text, is_one_off boolean);
create table public.category_budgets(user_id uuid, category_name text, monthly_limit numeric, primary key (user_id, category_name));
create function public.transfer_to_pot(u uuid, p uuid, a numeric) returns void language sql as 'select';
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.goals, public.pots, public.category_budgets to authenticated;
grant insert on public.transactions to authenticated;
`;

const CASES = [
    'existing V1 rows survive',
    'tentative November console intention',
    'patch: same entity again',
    'update with clear: amount',
    'stale expected_revision conflicts',
    'two tuition instalments coexist',
    'resolve outcomes and the outcome constraint',
    'time mirrors and V1 CHECKs',
    'context floor',
    'replay never re-applies or recreates',
    'note_callback and suppress_callbacks',
    'the 200 cap',
    'ownership, disabled, generation',
    'paused conversation',
    'sensitive text is skipped',
    'save_from_offer_v2',
    'receipts hold no memory text',
    'ops limits',
    'grants',
    'every column the integrator code selects exists',
];

// The child process prints "CASE <n> PASS" / "CASE <n> FAIL" lines so each `it` below can assert its own case.
const SMOKE = String.raw`
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const conv = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0');
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const asUser = async n => { await db.exec('reset role; set role authenticated'); await q("select set_config('request.jwt.claim.sub',$1,false)", [uid(n)]); };
const asService = () => db.exec('reset role; set role service_role');
const asOwner = () => db.exec('reset role');
let checks = 0;
let current = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; console.log('ok  -', m); };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; console.log('ok  -', m); };
const rejects = async (p, re, m) => { await assert.rejects(p, re); checks++; console.log('ok  -', m); };
const count = async (sql, args = []) => (await q(sql, args))[0].n;
const soon = () => new Date(Date.now() + 5000).toISOString();   // fresh evidence / a turn that started after any floor
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const ev = (ref, at) => ({ source: 'turn', ref, at: at || soon() });
let turnSeq = 0;
const tref = () => 'turn-v2-' + String(++turnSeq).padStart(5, '0');
const apply = async (user, ops, o = {}) => (await q(
  'select public.atlas_memory_apply_turn_v2($1,$2,$3,$4,$5::jsonb,$6) r',
  [uid(user), o.ref || tref(), o.gen ?? 0, o.conv ?? null, JSON.stringify(ops), o.started || soon()]))[0].r;
const enable = async n => { await asUser(n); await q('select public.atlas_memory_set_enabled(true)'); await asService(); };
const row = async id => { const r = (await q('select * from public.atlas_memories where id=$1', [id]))[0]; if (r && r.amount !== null) r.amount = Number(r.amount); return r; };
const day = d => (d ? new Date(d).toISOString().slice(0, 10) : d);
const norm = r => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));
const time = (over = {}) => ({ precision: 'none', due_date: null, window_start: null, window_end: null, text: null, anchor_date: null, time_zone: null, ...over });
const save = (over = {}) => ({ op: 'save', kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console', aliases: ['ps5', 'playstation'],
  occurrence_key: null, intent_strength: 'considering', condition_text: null, reason_text: null, amount: null, currency_code: null, amount_basis: null,
  time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', text: 'next month', anchor_date: '2026-10-10', time_zone: 'Europe/London' }),
  recurrence: null, certainty: 'stated', review_after: '2026-12-01', evidence: [ev('msg-1')], reason_codes: ['tentative_plan', 'future_plan'], ...over });
const tuition = (over = {}) => save({ kind: 'commitment', fact: 'Tuition payment', subject: 'tuition', entity_key: 'tuition', aliases: [], intent_strength: 'committed',
  amount: 2000, currency_code: 'GBP', amount_basis: 'stated', time: time({ precision: 'exact', due_date: '2026-11-15', text: '15 November', anchor_date: '2026-10-10' }),
  review_after: null, reason_codes: ['obligation'], ...over });
const update = (id, rev, over = {}) => ({ op: 'update', memory_id: id, expected_revision: rev, set: {}, clear: [], reaffirm: false, evidence: [ev('upd-' + (++turnSeq))], reason_codes: ['user_correction'], ...over });
const resolve = (id, rev, outcome, over = {}) => ({ op: 'resolve', memory_id: id, expected_revision: rev, outcome, evidence: [ev('res-' + (++turnSeq))], reason_codes: ['outcome_fulfilled'], ...over });
const priv = (role, fn) => q("select has_function_privilege($1,$2,'execute') p", [role, fn]).then(r => r[0].p);
const run = async (n, fn) => { current = n; await fn(); console.log('CASE ' + n + ' PASS'); };

try {
  await db.exec(process.env.STUB_SQL);
  await db.exec(process.env.PLANNED_CASHFLOWS_SQL);
  await db.exec(process.env.ATLAS_PLAN_ACTIONS_SQL);
  await db.exec(process.env.ATLAS_GOAL_PRIORITY_SQL);
  await db.exec(process.env.V1_SQL);
  await db.exec(process.env.PLAN_MEMORY_SQL);
  for (let n = 1; n <= 16; n++) await q('insert into auth.users(id) values($1)', [uid(n)]);
  // user 3 owns conversations 3 and 10; user 1 owns 1; user 8 owns 8; user 5 owns 5; user 12 owns 12
  for (const [c, u] of [[1, 1], [2, 2], [3, 3], [5, 5], [8, 8], [10, 10], [12, 12]]) await q('insert into public.conversations(id, user_id) values($1,$2)', [conv(c), uid(u)]);

  // ── Seed V1 rows BEFORE the V2 migration ──────────────────────────────────
  await asUser(1);
  await q('select public.atlas_memory_set_enabled(true)');
  await asService();
  const v1Tuition = { op: 'save', kind: 'commitment', fact: 'Tuition payment due', subject: 'Tuition!', amount: 2000, currency_code: 'GBP',
    due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'stated' };
  const v1Pref = { op: 'save', kind: 'preference', fact: 'Likes short answers', subject: 'Short answers', amount: null, currency_code: null,
    due_date: null, due_text: null, due_precision: 'none', recurrence: null, certainty: 'stated' };
  const seeded = (await q('select public.atlas_memory_apply_turn($1,$2,0,null,$3::jsonb) r', [uid(1), 'turn-v1-seed01', JSON.stringify([v1Tuition, v1Pref])]))[0].r;
  const v1Id = seeded.saved[0].id;
  const v1PrefId = seeded.saved[1].id;
  await asOwner();
  const before = (await q('select id, updated_at::text u from public.atlas_memories where user_id=$1 order by id', [uid(1)]));
  await new Promise(r => setTimeout(r, 30));
  await db.exec(process.env.V2_SQL);

  // ── 1. V1 rows survive ───────────────────────────────────────────────────
  await run(1, async () => {
    await asOwner();
    const r = await row(v1Id);
    eq([r.schema_version, r.entity_key, r.asserted_at, r.confirmed_at, r.time_precision, r.outcome, r.intent_strength, r.evidence, r.aliases],
      [1, 'tuition', null, null, null, null, null, [], []], 'V1 row: schema_version 1, entity_key backfilled from the subject, no fabricated provenance or strength');
    eq((await row(v1PrefId)).entity_key, 'short answers', 'a second V1 row is backfilled too');
    eq((await q('select id, updated_at::text u from public.atlas_memories where user_id=$1 order by id', [uid(1)])), before, 'the backfill did not bump updated_at');
    eq((await q("select context_floor_at, enabled_at from public.atlas_memory_settings where user_id=$1", [uid(1)]))[0], { context_floor_at: null, enabled_at: null },
      'V1 settings keep a null floor (unknown)');
    // V1 RPCs keep working on the V2 schema.
    await asService();
    const v1b = (await q('select public.atlas_memory_apply_turn($1,$2,0,null,$3::jsonb) r', [uid(1), 'turn-v1-after1',
      JSON.stringify([{ ...v1Pref, kind: 'circumstance', fact: 'Is a student', subject: 'Student life!' }])]))[0].r;
    eq(v1b.saved.length, 1, 'the V1 capture RPC still saves');
    await asOwner();
    const after = await row(v1b.saved[0].id);
    eq([after.schema_version, after.entity_key, after.asserted_at], [1, 'student life', null], 'a V1 insert gets schema_version 1 and an entity_key from the trigger');
    await asService();
    const v1c = (await q('select public.atlas_memory_apply_turn($1,$2,0,null,$3::jsonb) r', [uid(1), 'turn-v1-after2',
      JSON.stringify([{ ...v1Tuition, fact: 'Tuition now bigger', amount: 2500 }])]))[0].r;
    eq(v1c.updated[0].revision, 2, 'a V1 correction of a V1 row still patches it');
    await asUser(1);
    await q("select public.atlas_memory_save_from_offer('turn-v1-offer1', $1::jsonb) r", [JSON.stringify({ kind: 'preference', fact: 'Prefers buying used', subject: 'used goods',
      amount: null, currency_code: null, due_date: null, due_text: null, due_precision: 'none', recurrence: null, certainty: 'stated' })]);
    eq(await q('select public.atlas_memory_forget($1) r', [v1PrefId]).then(r => r[0].r), true, 'the V1 forget still works');
    await asOwner();
    ok((await q('select context_floor_at from public.atlas_memory_settings where user_id=$1', [uid(1)]))[0].context_floor_at !== null, 'and forget set the floor');
  });

  // ── 2. A tentative November console intention ────────────────────────────
  await enable(2);
  let consoleId;
  await run(2, async () => {
    const r = await apply(2, [save()], { conv: conv(2) });
    eq([r.saved.length, r.updated.length, r.skipped, r.full, r.paused], [1, 0, 0, false, false], 'a V2 save inserts one memory');
    eq(r.saved[0].kind, 'intention', 'the ref carries the kind');
    consoleId = r.saved[0].id;
    await asOwner();
    const m = norm(await row(consoleId));
    eq([m.schema_version, m.kind, m.entity_key, m.dedupe_key, m.aliases, m.occurrence_key, m.intent_strength, m.certainty, m.status, m.outcome, m.revision],
      [2, 'intention', 'console', 'intention:console', ['ps5', 'playstation'], null, 'considering', 'tentative', 'active', null, 1], 'identity, strength, tentative certainty');
    eq([m.time_precision, m.due_precision, m.due_date, m.due_text, day(m.window_start), day(m.window_end), day(m.time_anchor_date), m.time_zone],
      ['month', 'month', null, 'next month', '2026-11-01', '2026-11-30', '2026-10-10', 'Europe/London'], 'month meaning: window set, mirror month, no due_date');
    eq([m.amount, m.currency_code, m.amount_basis, m.condition_text, m.reason_text, day(m.review_after)], [null, null, null, null, null, '2026-12-01'], 'no amount, condition or reason were invented');
    ok(m.asserted_at instanceof Date || typeof m.asserted_at === 'string', 'asserted_at is set');
    eq([m.confirmed_at, m.last_callback_at, m.callback_suppressed_at], [null, null, null], 'a first mention is not a reaffirmation');
    eq(m.evidence.length, 1, 'one evidence entry');
    eq(Object.keys(m.evidence[0]).sort(), ['at', 'ref', 'source'], 'evidence is content-free: source, ref, at');
    eq(m.reason_codes, ['tentative_plan', 'future_plan'], 'reason codes stored');
    eq(m.source_conversation_id, conv(2), 'the owned conversation is recorded');
    await asService();
  });

  // ── 3. Patch: the same entity again ──────────────────────────────────────
  await run(3, async () => {
    const r = await apply(2, [save({ fact: 'Thinking of a PS5', aliases: ['PS5', 'ps 5', 'xbox'], amount: 400, currency_code: 'GBP', amount_basis: 'budget',
      time: time(), evidence: [ev('msg-2')], reason_codes: ['tentative_plan'] })]);
    eq([r.saved.length, r.updated.length], [0, 1], 'the same entity is a patch, reported in updated');
    eq([r.updated[0].id, r.updated[0].revision, r.updated[0].fact], [consoleId, 2, 'Thinking of a PS5'], 'revision 2, new fact');
    await asOwner();
    const m = norm(await row(consoleId));
    eq(m.aliases, ['ps5', 'playstation', 'ps 5', 'xbox'], 'aliases are the deduped union');
    eq([m.amount, m.currency_code, m.amount_basis], [400, 'GBP', 'budget'], 'amount stated now');
    eq([m.time_precision, m.due_text, day(m.window_start)], ['month', 'next month', '2026-11-01'], 'a save with no time keeps the stored time');
    ok(m.confirmed_at !== null, 'a restatement sets confirmed_at');
    eq(m.evidence.map(e => e.ref), ['msg-1', 'msg-2'], 'evidence is appended');
    eq([m.certainty, m.intent_strength], ['tentative', 'considering'], 'still considering, so still tentative');
    await asService();
    for (let i = 0; i < 8; i++) await apply(2, [save({ evidence: [ev('more-' + i, new Date(Date.now() + 6000 + i * 100).toISOString())] })]);
    await asOwner();
    const capped = norm(await row(consoleId));
    eq(capped.evidence.length, 8, 'evidence is capped at 8');
    eq(capped.evidence.map(e => e.ref), ['more-0', 'more-1', 'more-2', 'more-3', 'more-4', 'more-5', 'more-6', 'more-7'], 'the newest 8 are kept, oldest first');
    eq(capped.revision, 10, 'every restatement is a revision');
    eq(await count("select count(*)::int n from public.atlas_memories where user_id=$1 and kind='intention'", [uid(2)]), 1, 'still one row');
    await asService();
    // The same ref twice is one entry.
    const later = new Date(Date.now() + 20000).toISOString();
    await apply(2, [save({ evidence: [ev('dup-ref', later), ev('dup-ref', later)] })]);
    await asOwner();
    eq((await row(consoleId)).evidence.filter(e => e.ref === 'dup-ref').length, 1, 'evidence dedupes by ref');
    await asService();
  });

  // ── 4. Update with clear: ["amount"] ─────────────────────────────────────
  await run(4, async () => {
    await asOwner();
    let rev = (await row(consoleId)).revision;
    await asService();
    const u0 = await apply(2, [update(consoleId, rev, { set: { condition_text: 'if my bonus comes', reason_text: 'my old one broke' } })]);
    eq(u0.updated[0].revision, rev + 1, 'an update at the right revision applies');
    rev = u0.updated[0].revision;
    const u1 = await apply(2, [update(consoleId, rev, { clear: ['amount'] })]);
    eq(u1.updated.length, 1, 'the clear is an update');
    await asOwner();
    const m = norm(await row(consoleId));
    eq([m.amount, m.currency_code, m.amount_basis], [null, null, null], 'clear amount empties amount, currency_code and amount_basis');
    eq([m.time_precision, m.due_text, day(m.window_start), day(m.window_end), m.condition_text, m.reason_text], ['month', 'next month', '2026-11-01', '2026-11-30', 'if my bonus comes', 'my old one broke'],
      'time and condition are untouched');
    eq(m.certainty, 'tentative', 'a condition keeps it tentative');
    await asService();
    // Clearing the condition on a planning row returns it to stated; setting and clearing one field in one op does nothing.
    const u2 = await apply(2, [update(consoleId, rev + 1, { set: { intent_strength: 'planning' }, clear: ['condition_text'] })]);
    await asOwner();
    const m2 = await row(consoleId);
    eq([m2.intent_strength, m2.condition_text, m2.certainty], ['planning', null, 'stated'], 'planning with no condition is stated again');
    await asService();
    const amb = await apply(2, [update(consoleId, u2.updated[0].revision, { set: { amount: 300 }, clear: ['amount'] })]);
    eq([amb.skipped, amb.updated.length], [1, 0], 'set + clear of one field in one op is skipped, not guessed');
  });

  // ── 5. Stale expected_revision ───────────────────────────────────────────
  await run(5, async () => {
    await asOwner();
    const m0 = norm(await row(consoleId));
    await asService();
    const r = await apply(2, [update(consoleId, m0.revision - 1, { set: { fact: 'Overwritten by a stale reader' } })]);
    eq([r.conflicts, r.updated], [[consoleId], []], 'a stale expected_revision is a conflict');
    await asOwner();
    const m1 = norm(await row(consoleId));
    eq([m1.fact, m1.revision, m1.updated_at], [m0.fact, m0.revision, m0.updated_at], 'the row is exactly as it was');
    await asService();
  });

  // ── 6. Two tuition instalments ───────────────────────────────────────────
  await enable(3);
  await run(6, async () => {
    const r = await apply(3, [tuition({ occurrence_key: '2026-11' }), tuition({ occurrence_key: '2027-01', amount: 1500, time: time({ precision: 'exact', due_date: '2027-01-15', text: '15 January' }) })]);
    eq(r.saved.length, 2, 'two occurrences of one entity are two memories');
    await asOwner();
    eq((await q('select dedupe_key k, occurrence_key o, entity_key e from public.atlas_memories where user_id=$1 order by occurrence_key', [uid(3)])),
      [{ k: 'commitment:tuition 2026 11', o: '2026-11', e: 'tuition' }, { k: 'commitment:tuition 2027 01', o: '2027-01', e: 'tuition' }], 'dedupe_key = kind + entity_key + occurrence_key');
    await asService();
    const again = await apply(3, [tuition({ occurrence_key: '2026-11', amount: 2200 })]);
    eq([again.saved.length, again.updated.length], [0, 1], 'the same occurrence key patches');
    await asOwner();
    eq(await count("select count(*)::int n from public.atlas_memories where user_id=$1 and status='active'", [uid(3)]), 2, 'still two rows');
    eq((await q("select amount::float8 a from public.atlas_memories where user_id=$1 and occurrence_key='2026-11'", [uid(3)]))[0].a, 2200, 'the right instalment moved');
    eq((await q("select amount::float8 a from public.atlas_memories where user_id=$1 and occurrence_key='2027-01'", [uid(3)]))[0].a, 1500, 'the other did not');
    await asService();
    // A no-occurrence tuition is a third, different memory (never merged on similarity).
    const plain = await apply(3, [tuition({ evidence: [ev('plain-1')] })]);
    eq(plain.saved.length, 1, 'tuition without an occurrence is its own memory');
    // Changing occurrence_key through an update re-keys; colliding with another active row is a conflict.
    await asOwner();
    const first = await q("select id, revision from public.atlas_memories where user_id=$1 and occurrence_key='2026-11'", [uid(3)]);
    await asService();
    const clash = await apply(3, [update(first[0].id, first[0].revision, { set: { occurrence_key: '2027-01' } })]);
    eq(clash.conflicts, [first[0].id], 'an update that would collide with another active row is a conflict');
    const moved = await apply(3, [update(first[0].id, first[0].revision, { set: { occurrence_key: '2026-12' } })]);
    eq(moved.updated.length, 1, 'a non-colliding occurrence change applies');
    await asOwner();
    eq((await row(first[0].id)).dedupe_key, 'commitment:tuition 2026 12', 'and the dedupe_key follows');
    await asService();
  });

  // ── 7. Resolve outcomes ──────────────────────────────────────────────────
  await enable(4);
  await run(7, async () => {
    const mk = await apply(4, ['a', 'b', 'c', 'd'].map(e => save({ kind: 'commitment', fact: 'Thing ' + e, subject: 'thing ' + e, entity_key: 'thing ' + e, aliases: [], time: time(), evidence: [ev('mk-' + e)] })));
    eq(mk.saved.length, 4, 'four memories');
    const outcomes = ['paid', 'fulfilled', 'cancelled', 'retracted'];
    const res = await apply(4, mk.saved.map((s, i) => resolve(s.id, s.revision, outcomes[i])));
    eq(res.resolved.map(r => r.outcome), outcomes, 'resolve reports each outcome (cancelled/fulfilled/retracted are never paid)');
    eq(res.resolved.map(r => r.revision), [2, 2, 2, 2], 'revision + 1');
    await asOwner();
    const rows = await q("select outcome, status, resolved_at is not null r from public.atlas_memories where user_id=$1 order by outcome", [uid(4)]);
    eq(rows, [{ outcome: 'cancelled', status: 'resolved', r: true }, { outcome: 'fulfilled', status: 'resolved', r: true }, { outcome: 'paid', status: 'resolved', r: true }, { outcome: 'retracted', status: 'resolved', r: true }],
      'each row is resolved with its outcome');
    const live = await apply(4, [save({ kind: 'commitment', fact: 'Another', subject: 'live one', entity_key: 'live one', aliases: [], time: time(), evidence: [ev('live-1')] })]);
    await asOwner();
    await rejects(q("update public.atlas_memories set outcome='paid' where id=$1", [live.saved[0].id]), /atlas_memories_v2_outcome_resolved/, 'an ACTIVE row can never carry an outcome');
    await rejects(q("update public.atlas_memories set status='resolved', resolved_at=now(), outcome='done' where id=$1", [live.saved[0].id]), /atlas_memories_v2_outcome/, 'an unknown outcome is refused by the table');
    await asService();
    const bad = await apply(4, [resolve(live.saved[0].id, 1, 'done')]);
    eq([bad.skipped, bad.resolved.length], [1, 0], 'an unknown outcome in an op is skipped');
    // A resolved memory frees its key: the same entity can be saved again.
    const again = await apply(4, [save({ kind: 'commitment', fact: 'Thing a again', subject: 'thing a', entity_key: 'thing a', aliases: [], time: time(), evidence: [ev('mk-a2')] })]);
    eq(again.saved.length, 1, 'a resolved memory frees its subject');
    // Resolving an already resolved row is a conflict (it is not active any more).
    const dup = await apply(4, [resolve(mk.saved[0].id, 2, 'paid')]);
    eq(dup.conflicts, [mk.saved[0].id], 'a resolved row cannot be resolved again');
  });

  // ── 8. Time mirrors and V1 CHECKs ────────────────────────────────────────
  await enable(5);
  await run(8, async () => {
    const base = { kind: 'commitment', aliases: [], time: time() };
    const r = await apply(5, [
      save({ ...base, fact: 'Interval one', subject: 'interval one', entity_key: 'interval one', time: time({ precision: 'interval', window_start: '2027-01-01', window_end: '2027-12-31', text: 'next year' }), evidence: [ev('t-1')] }),
      save({ ...base, fact: 'Exact one', subject: 'exact one', entity_key: 'exact one', time: time({ precision: 'exact', due_date: '2026-11-15', window_start: '2026-11-01', window_end: '2026-11-30', text: '15 Nov' }), evidence: [ev('t-2')] }),
      save({ ...base, fact: 'Approx one', subject: 'approx one', entity_key: 'approx one', time: time({ precision: 'approximate', window_start: '2026-12-26', text: 'after Christmas' }), evidence: [ev('t-3')] }),
      save({ ...base, fact: 'Exact no date', subject: 'exact no date', entity_key: 'exact no date', time: time({ precision: 'exact', text: 'soon' }), evidence: [ev('t-4')] }),
      save({ ...base, fact: 'Window backwards', subject: 'window backwards', entity_key: 'window backwards', time: time({ precision: 'interval', window_start: '2027-02-01', window_end: '2027-01-01' }), evidence: [ev('t-5')] }),
    ]);
    eq([r.saved.length, r.skipped], [3, 2], 'an exact time with no date, and a backwards window, are skipped');
    await asOwner();
    const m = Object.fromEntries((await q("select entity_key e, time_precision tp, due_precision dp, due_date::text dd, due_text dt, window_start::text ws, window_end::text we from public.atlas_memories where user_id=$1", [uid(5)])).map(x => [x.e, x]));
    eq([m['interval one'].tp, m['interval one'].dp, m['interval one'].dd, m['interval one'].ws, m['interval one'].we], ['interval', 'approximate', null, '2027-01-01', '2027-12-31'], 'interval -> V1 mirror approximate, window kept');
    eq([m['exact one'].tp, m['exact one'].dp, m['exact one'].dd, m['exact one'].ws, m['exact one'].we], ['exact', 'exact', '2026-11-15', null, null], 'exact -> due_date set, no window');
    eq([m['approx one'].tp, m['approx one'].dp, m['approx one'].dd, m['approx one'].ws, m['approx one'].we], ['approximate', 'approximate', null, '2026-12-26', null], 'approximate keeps a lower bound only');
    eq(await count("select count(*)::int n from public.atlas_memories where user_id=$1 and not ((due_precision = 'exact' and due_date is not null) or (due_precision <> 'exact' and due_date is null))", [uid(5)]), 0, 'the V1 exact <=> due_date CHECK holds for every row');
    // update.set.time replaces every time column and the mirror; clear time empties them.
    const ids = Object.fromEntries((await q("select entity_key e, id, revision from public.atlas_memories where user_id=$1", [uid(5)])).map(x => [x.e, x]));
    await asService();
    const u = await apply(5, [update(ids['interval one'].id, ids['interval one'].revision, { set: { time: time({ precision: 'exact', due_date: '2027-03-03', text: '3 March', anchor_date: '2026-10-10' }) } })]);
    eq(u.updated.length, 1, 'the time replacement applies');
    await asOwner();
    const t1 = await row(ids['interval one'].id);
    eq([t1.time_precision, t1.due_precision, day(t1.due_date), t1.due_text, t1.window_start, t1.window_end], ['exact', 'exact', '2027-03-03', '3 March', null, null], 'a time object replaces all time columns and the mirror');
    await asService();
    const c = await apply(5, [update(ids['exact one'].id, ids['exact one'].revision, { clear: ['time'] })]);
    eq(c.updated.length, 1, 'clear time applies');
    await asOwner();
    const t2 = await row(ids['exact one'].id);
    eq([t2.time_precision, t2.due_precision, t2.due_date, t2.due_text, t2.window_start, t2.window_end], ['none', 'none', null, null, null, null], 'clear time empties the time and the mirror');
    // A V1 writer that changes the mirror of a V2 row keeps the V2 columns in step.
    await asService();
    const v2m = await apply(5, [save({ kind: 'commitment', fact: 'Rent', subject: 'rent', entity_key: 'rent', aliases: [], time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', text: 'November' }), evidence: [ev('t-rent')] })]);
    const v1patch = (await q('select public.atlas_memory_apply_turn($1,$2,0,null,$3::jsonb) r', [uid(5), 'turn-v1-rent01', JSON.stringify([{ op: 'save', kind: 'commitment', fact: 'Rent', subject: 'rent', amount: null, currency_code: null,
      due_date: '2026-11-20', due_text: '20 November', due_precision: 'exact', recurrence: null, certainty: 'stated' }])]))[0].r;
    eq(v1patch.updated.length, 1, 'a V1 save patches the V2 row');
    await asOwner();
    const rent = await row(v2m.saved[0].id);
    eq([rent.time_precision, rent.due_precision, day(rent.due_date), rent.window_start, rent.window_end], ['exact', 'exact', '2026-11-20', null, null], 'and the V2 time columns follow the V1 mirror');
    await asService();
  });

  // ── 9. Context floor ─────────────────────────────────────────────────────
  await enable(6);
  await run(9, async () => {
    const first = await apply(6, [save({ entity_key: 'tablet', subject: 'tablet', fact: 'Considering a tablet', aliases: [], evidence: [ev('fl-1')] })]);
    const tabletId = first.saved[0].id;
    await asOwner();
    const f0 = (await q('select context_floor_at f, enabled_at e from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0];
    ok(f0.f !== null && f0.e !== null, 'enabling sets context_floor_at and enabled_at');
    await asUser(6);
    await q('select public.atlas_memory_set_enabled(true)');
    await asOwner();
    eq(String((await q('select context_floor_at f from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0].f), String(f0.f), 'turning on twice does not move the floor');
    await asUser(6);
    eq(await q('select public.atlas_memory_forget($1) r', ['00000000-0000-4000-8000-0000000000ff']).then(r => r[0].r), false, 'forgetting nothing');
    await asOwner();
    eq(String((await q('select context_floor_at f from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0].f), String(f0.f), 'forgetting nothing does not move the floor');
    await new Promise(r => setTimeout(r, 30));
    await asUser(6);
    eq(await q('select public.atlas_memory_forget($1) r', [tabletId]).then(r => r[0].r), true, 'forget');
    await asOwner();
    const f1 = (await q('select context_floor_at f from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0].f;
    ok(new Date(f1) > new Date(f0.f), 'forget bumps context_floor_at');
    await asService();
    const stale = await apply(6, [save({ entity_key: 'tablet', subject: 'tablet', fact: 'Considering a tablet', aliases: [], evidence: [ev('fl-2')] })], { started: ago(1) });
    eq(stale.rejected, 'stale', 'a turn that started before the floor is rejected stale');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(6)]), 0, 'and wrote nothing');
    eq(await count('select count(*)::int n from public.atlas_memory_turns where user_id=$1 and turn_ref like $2', [uid(6), 'turn-v2-%']), 2, 'but a receipt is still stored');
    await asService();
    const old = await apply(6, [save({ entity_key: 'tablet', subject: 'tablet', fact: 'Considering a tablet', aliases: [], evidence: [ev('fl-old', ago(2))] })]);
    eq([old.saved.length, old.skipped], [0, 1], 'evidence from before the floor is dropped, so the op is skipped');
    const fresh = await apply(6, [save({ entity_key: 'tablet', subject: 'tablet', fact: 'Considering a tablet', aliases: [], evidence: [ev('fl-old2', ago(2)), ev('fl-new')] })]);
    eq(fresh.saved.length, 1, 'a NEW statement after the floor can save it again');
    await asOwner();
    eq((await q("select jsonb_array_length(evidence) n from public.atlas_memories where user_id=$1", [uid(6)]))[0].n, 1, 'only the post-floor evidence was kept');
    const f2 = (await q('select context_floor_at f from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0].f;
    await new Promise(r => setTimeout(r, 30));
    await asUser(6);
    await q('select public.atlas_memory_clear_all()');
    await asOwner();
    const f3 = (await q('select context_floor_at f, generation g from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0];
    ok(new Date(f3.f) > new Date(f2) && f3.g === 1, 'clear_all bumps the floor and the generation');
    await new Promise(r => setTimeout(r, 30));
    await asUser(6);
    await q('select public.atlas_memory_set_enabled(false)');
    await asOwner();
    const f4 = (await q('select context_floor_at f, enabled from public.atlas_memory_settings where user_id=$1', [uid(6)]))[0];
    ok(new Date(f4.f) > new Date(f3.f) && f4.enabled === false, 'turning memory off bumps the floor');
    const ft = (await q("select context_floor_at is null n from public.atlas_memory_settings where user_id=$1", [uid(6)]))[0];
    eq(ft.n, false, 'the floor is never cleared');
    await asService();
  });

  // ── 10. Replay ───────────────────────────────────────────────────────────
  await enable(7);
  await run(10, async () => {
    const op = save({ entity_key: 'bike', subject: 'bike', fact: 'Considering a bike', aliases: [], evidence: [ev('rp-1')] });
    const a = await apply(7, [op], { ref: 'turn-replay-aaa' });
    const b = await apply(7, [save({ ...op, fact: 'Something else entirely', entity_key: 'other' })], { ref: 'turn-replay-aaa' });
    eq(b.replayed, true, 'the same turn_ref again is flagged replayed');
    eq(b.saved, [{ id: a.saved[0].id, fact: 'Considering a bike', revision: 1, kind: 'intention', outcome: null }], 'it returns the original result with the fact re-attached');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(7)]), 1, 'no new row');
    await asUser(7);
    await q('select public.atlas_memory_forget($1) r', [a.saved[0].id]);
    await asService();
    const c = await apply(7, [op], { ref: 'turn-replay-aaa' });
    eq([c.replayed, c.saved[0].fact], [true, ''], 'after forgetting, the replay returns fact empty');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(7)]), 0, 'and does NOT recreate the memory');
    await asService();
  });

  // ── 11. note_callback and suppress_callbacks ─────────────────────────────
  await enable(8);
  await run(11, async () => {
    const s = await apply(8, [save({ entity_key: 'laptop', subject: 'laptop', fact: 'Considering a laptop', aliases: [], evidence: [ev('cb-1')] }), save({ entity_key: 'desk', subject: 'desk', fact: 'Considering a desk', aliases: [], evidence: [ev('cb-2')] })]);
    const [lap, desk] = s.saved;
    await asOwner();
    const m0 = norm(await row(lap.id));
    await asService();
    const n = await apply(8, [{ op: 'note_callback', memory_id: lap.id }]);
    eq([n.updated, n.saved, n.skipped], [[], [], 0], 'note_callback reports nothing');
    await asOwner();
    const m1 = norm(await row(lap.id));
    ok(m1.last_callback_at !== null, 'note_callback sets last_callback_at');
    eq([m1.revision, m1.confirmed_at, m1.evidence, m1.fact, m1.callback_suppressed_at], [m0.revision, m0.confirmed_at, m0.evidence, m0.fact, null], 'and nothing else: no revision bump, no evidence, no confirmed_at');
    await asService();
    const sup = await apply(8, [{ op: 'suppress_callbacks', memory_id: lap.id }]);
    eq([sup.suppressed, sup.updated], [[lap.id], []], 'suppress_callbacks is reported in suppressed, not updated');
    await asOwner();
    const m2 = norm(await row(lap.id));
    ok(m2.callback_suppressed_at !== null && m2.revision === m0.revision, 'it sets callback_suppressed_at without a revision bump');
    // a resolved memory cannot be called back, but can be suppressed
    await asService();
    await apply(8, [resolve(desk.id, 1, 'cancelled')]);
    const nr = await apply(8, [{ op: 'note_callback', memory_id: desk.id }]);
    eq(nr.skipped, 1, 'note_callback on a resolved memory is skipped');
    // client RPC
    await asUser(8);
    eq(await q('select public.atlas_memory_suppress_callbacks($1,false) r', [lap.id]).then(r => r[0].r), true, 'the client RPC clears the suppression');
    eq(await q('select public.atlas_memory_suppress_callbacks($1,false) r', [lap.id]).then(r => r[0].r), false, 'clearing again changes nothing');
    eq(await q('select public.atlas_memory_suppress_callbacks($1,true) r', [lap.id]).then(r => r[0].r), true, 'and sets it');
    await asUser(9);
    eq(await q('select public.atlas_memory_suppress_callbacks($1,false) r', [lap.id]).then(r => r[0].r), false, "another user cannot touch it");
    await asOwner();
    ok((await row(lap.id)).callback_suppressed_at !== null, "and the owner's suppression stands");
    await asService();
  });

  // ── 12. The 200 cap ──────────────────────────────────────────────────────
  await enable(9);
  await run(12, async () => {
    await asOwner();
    await q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key) select $1, 'preference', 'Preference ' || g, 'pref ' || g, 'preference:pref ' || g from generate_series(1, 200) g", [uid(9)]);
    eq(await count("select count(*)::int n from public.atlas_memories where user_id=$1 and entity_key like 'pref %'", [uid(9)]), 200, 'raw V1-style inserts get an entity_key from the trigger');
    await asService();
    const r = await apply(9, [save({ entity_key: 'one too many', subject: 'one too many', fact: 'One too many', aliases: [], evidence: [ev('cap-1')] })]);
    eq([r.full, r.saved.length], [true, 0], 'at 200 active a save returns full');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(9)]), 200, 'and the row count is unchanged (nothing auto-deleted)');
    await asService();
    const p = await apply(9, [save({ kind: 'preference', entity_key: 'pref 7', subject: 'pref 7', fact: 'Preference seven restated', aliases: [], intent_strength: null, evidence: [ev('cap-2')] })]);
    eq([p.full, p.updated.length], [false, 1], 'a patch of an existing memory still works at the cap');
  });

  // ── 13. Ownership, disabled, generation ──────────────────────────────────
  await enable(10);
  await run(13, async () => {
    await asOwner();
    const mine = norm(await row(consoleId)); // user 2's
    await asService();
    const o = await apply(10, [update(consoleId, mine.revision, { set: { fact: 'Hijacked' } }), resolve(consoleId, mine.revision, 'paid'), { op: 'suppress_callbacks', memory_id: consoleId }, { op: 'note_callback', memory_id: consoleId }]);
    eq([o.conflicts, o.updated, o.resolved, o.suppressed, o.skipped], [[consoleId, consoleId], [], [], [], 2], "another user's memory id is a conflict for update/resolve and skipped for suppress/note");
    await asOwner();
    const after = norm(await row(consoleId));
    eq([after.fact, after.revision, after.status, after.callback_suppressed_at, after.last_callback_at], [mine.fact, mine.revision, 'active', mine.callback_suppressed_at, mine.last_callback_at], "user 2's memory is untouched");
    await asService();
    const c = await apply(10, [save({ entity_key: 'foreign conv', subject: 'foreign conv', fact: 'Foreign conversation', aliases: [], evidence: [ev('own-1')] })], { conv: conv(1) });
    await asOwner();
    eq((await row(c.saved[0].id)).source_conversation_id, null, "a conversation that is not the caller's is treated as none");
    await asService();
    const d = await apply(11, [save({ evidence: [ev('dis-1')] })]);
    eq(d.rejected, 'disabled', 'a user who never enabled memory is rejected disabled');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(11)]), 0, 'and nothing was written');
    await asService();
    const g = await apply(10, [save({ entity_key: 'gen', subject: 'gen', fact: 'Generation test', aliases: [], evidence: [ev('gen-1')] })], { gen: 5 });
    eq(g.rejected, 'stale', 'a generation mismatch is rejected stale');
  });

  // ── 14. Paused conversation ──────────────────────────────────────────────
  await enable(12);
  await run(14, async () => {
    const s = await apply(12, [save({ entity_key: 'sofa', subject: 'sofa', fact: 'Considering a sofa', aliases: [], evidence: [ev('pz-1')] })], { conv: conv(12) });
    const sofa = s.saved[0];
    const p = await apply(12, [{ op: 'pause_conversation' }], { conv: conv(12) });
    eq(p.paused, true, 'pause_conversation records an opt-out');
    const blocked = await apply(12, [save({ entity_key: 'lamp', subject: 'lamp', fact: 'Considering a lamp', aliases: [], evidence: [ev('pz-2')] }), { op: 'pause_conversation' }], { conv: conv(12) });
    eq([blocked.saved.length, blocked.paused], [0, true], 'a paused conversation saves nothing');
    const upd = await apply(12, [update(sofa.id, sofa.revision, { set: { fact: 'Considering a sofa bed' } })], { conv: conv(12) });
    eq([upd.updated.length, upd.paused], [1, true], 'but an update still applies');
    const res = await apply(12, [resolve(sofa.id, upd.updated[0].revision, 'retracted')], { conv: conv(12) });
    eq(res.resolved.length, 1, 'and so does a resolve');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(12)]), 1, 'no new memory exists');
    await asService();
  });

  // ── 15. Sensitive text ───────────────────────────────────────────────────
  await enable(13);
  await run(15, async () => {
    const r = await apply(13, [
      save({ entity_key: 'card', subject: 'card', fact: 'Pays with 4111 1111 1111 1111', aliases: [], evidence: [ev('sx-1')] }),
      save({ entity_key: 'alias one', subject: 'alias one', fact: 'Alias holds a secret', aliases: ['my pin'], evidence: [ev('sx-2')] }),
      save({ entity_key: 'cond one', subject: 'cond one', fact: 'Condition holds a secret', aliases: [], condition_text: 'if the otp is 123456', evidence: [ev('sx-3')] }),
      save({ entity_key: 'time one', subject: 'time one', fact: 'Time holds a secret', aliases: [], time: time({ precision: 'approximate', text: 'sort code 12-34-56' }), evidence: [ev('sx-4')] }),
      save({ entity_key: 'reason one', subject: 'reason one', fact: 'Reason holds a secret', aliases: [], reason_text: 'my password is hunter2', evidence: [ev('sx-5')] }),
    ]);
    eq([r.saved.length, r.skipped], [0, 5], 'sensitive text in fact / alias / condition / time text / reason is skipped, never saved');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(13)]), 0, 'nothing was stored');
    await asService();
    const fine = await apply(13, [save({ entity_key: 'plain', subject: 'plain', fact: 'Considering a plain thing', aliases: [], evidence: [ev('sx-6')] })]);
    eq(fine.saved.length, 1, 'ordinary text still saves');
    const noEvidence = await apply(13, [save({ entity_key: 'no evidence', subject: 'no evidence', fact: 'No evidence at all', aliases: [], evidence: [] }),
      save({ entity_key: 'bad evidence', subject: 'bad evidence', fact: 'Bad evidence', aliases: [], evidence: [{ source: 'guess', ref: 'x', at: soon() }, { source: 'turn', ref: '', at: soon() }, { source: 'turn', ref: 'ok-ref', at: new Date(Date.now() + 3600e3).toISOString() }] })]);
    eq([noEvidence.saved.length, noEvidence.skipped], [0, 2], 'a save with no usable evidence (none, bad source, empty ref, future time) is skipped');
  });

  // ── 16. save_from_offer_v2 ───────────────────────────────────────────────
  await run(16, async () => {
    const { op, evidence, reason_codes, ...cand } = save({ entity_key: 'camera', subject: 'camera', fact: 'Considering a camera', aliases: ['dslr'] });
    const offer = { ...cand, v: 2 };
    await asUser(14);
    await rejects(q('select public.atlas_memory_save_from_offer_v2($1,$2::jsonb)', ['turn-offer-001', JSON.stringify(offer)]), /Memory is off/, 'rejects when memory is not enabled');
    await q('select public.atlas_memory_set_enabled(true)');
    const bad = {
      'a bad kind': { ...offer, kind: 'weird' }, 'a bad strength': { ...offer, intent_strength: 'sure' }, 'a bad amount basis': { ...offer, amount_basis: 'x' },
      'a bad time precision': { ...offer, time: time({ precision: 'daily' }) }, 'a bad recurrence': { ...offer, recurrence: 'daily' }, 'a bad certainty': { ...offer, certainty: 'maybe' },
      'an exact time with no date': { ...offer, time: time({ precision: 'exact' }) }, 'a backwards window': { ...offer, time: time({ precision: 'interval', window_start: '2027-02-01', window_end: '2027-01-01' }) },
      'a long fact': { ...offer, fact: 'x'.repeat(201) }, 'a short fact': { ...offer, fact: 'ab' }, 'a long subject': { ...offer, subject: 'x'.repeat(61) },
      'a long condition': { ...offer, condition_text: 'x'.repeat(121) }, 'a long reason': { ...offer, reason_text: 'x'.repeat(161) },
      'a bad amount': { ...offer, amount: -5 }, 'a huge amount': { ...offer, amount: 1e9 }, 'a bad currency': { ...offer, amount: 5, currency_code: 'gbp' },
      'nine aliases': { ...offer, aliases: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'gg', 'hh', 'ii'] }, 'a one-letter alias': { ...offer, aliases: ['a'] }, 'a long alias': { ...offer, aliases: ['x'.repeat(31)] },
      'a sensitive fact': { ...offer, fact: 'Card number 4111 1111 1111 1111' }, 'a sensitive alias': { ...offer, aliases: ['my passcode'] }, 'a sensitive condition': { ...offer, condition_text: 'if the otp 123456 arrives' },
      'an amount in the fact': { ...offer, fact: 'Camera costs £400' }, 'a date in the fact': { ...offer, fact: 'Camera due 15 November' },
      'no v': (({ v, ...x }) => x)(offer), 'v 1': { ...offer, v: 1 }, 'a missing entity_key': (({ entity_key, ...x }) => x)(offer), 'a non-object': 'nope',
    };
    for (const [label, c] of Object.entries(bad)) {
      await rejects(q('select public.atlas_memory_save_from_offer_v2($1,$2::jsonb)', ['turn-offer-002', JSON.stringify(c)]), /Invalid memory/, 'rejects ' + label);
    }
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(14)]), 0, 'every refusal left no memory');
    await asUser(14);
    const forged = { ...offer, evidence: [{ source: 'message', ref: 'forged-ref', at: '2020-01-01T00:00:00Z' }], reason_codes: ['sensitive', 'duplicate'] };
    const r = (await q('select public.atlas_memory_save_from_offer_v2($1,$2::jsonb,$3) r', ['turn-offer-003', JSON.stringify(forged), conv(1)]))[0].r;
    eq([r.saved.length, r.saved[0].kind, r.full], [1, 'intention', false], 'a valid candidate saves');
    await asOwner();
    const m = norm(await row(r.saved[0].id));
    eq(m.evidence.map(e => [e.source, e.ref]), [['turn', 'turn-offer-003']], 'client-supplied evidence is ignored: the turn_ref is the evidence');
    ok(Math.abs(new Date(m.evidence[0].at) - Date.now()) < 60000, 'with at = now');
    eq([m.reason_codes, m.schema_version, m.source_conversation_id, m.certainty, m.aliases], [[], 2, null, 'tentative', ['dslr']], 'reason codes ignored, schema 2, a foreign conversation dropped, certainty derived');
    ok(m.asserted_at !== null, 'asserted_at is set');
    await asUser(14);
    const again = (await q('select public.atlas_memory_save_from_offer_v2($1,$2::jsonb) r', ['turn-offer-003', JSON.stringify({ ...offer, entity_key: 'something else', fact: 'Something else' })]))[0].r;
    eq([again.replayed, again.saved[0].id], [true, r.saved[0].id], 'idempotent on turn_ref');
    await asOwner();
    eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(14)]), 1, 'a replay writes nothing');
    await asUser(14);
    const patch = (await q('select public.atlas_memory_save_from_offer_v2($1,$2::jsonb) r', ['turn-offer-004', JSON.stringify({ ...offer, aliases: ['canon'] })]))[0].r;
    eq([patch.saved.length, patch.updated.length], [0, 1], 'a second offer for the same entity patches through the same path');
    await asOwner();
    eq((await row(r.saved[0].id)).aliases, ['dslr', 'canon'], 'aliases unioned');
    await db.exec('reset role; set role anon');
    await rejects(q('select public.atlas_memory_save_from_offer_v2($1,$2::jsonb)', ['turn-offer-005', JSON.stringify(offer)]), /permission denied/, 'anon cannot call it');
    await asOwner();
  });

  // ── 17. Receipts hold no memory text ─────────────────────────────────────
  await run(17, async () => {
    await asOwner();
    const receipts = await q('select user_id, turn_ref, result::text t from public.atlas_memory_turns');
    ok(receipts.length > 30, 'there are plenty of receipts to inspect (' + receipts.length + ')');
    const words = /console|tuition|ps5|playstation|tablet|laptop|camera|sofa|bike|bonus|hijacked|xbox|thing [a-d]|short answers/i;
    eq(receipts.filter(r => words.test(r.t)).map(r => r.turn_ref), [], 'no receipt contains any memory text');
    eq(receipts.filter(r => /"fact"/.test(r.t)).map(r => r.turn_ref), [], 'no receipt has a fact key at all');
    const one = (await q("select result from public.atlas_memory_turns where user_id=$1 and turn_ref='turn-replay-aaa'", [uid(7)]))[0].result;
    eq(Object.keys(one).sort(), ['conflicts', 'full', 'paused', 'resolved', 'saved', 'skipped', 'suppressed', 'updated'], 'a receipt is the content-free result');
    eq(Object.keys(one.saved[0]).sort(), ['id', 'kind', 'outcome', 'revision'], 'with ids, revisions, kinds and outcomes only');
    await asService();
  });

  // ── 18. Ops limits ───────────────────────────────────────────────────────
  await run(18, async () => {
    const note = { op: 'note_callback', memory_id: '00000000-0000-4000-8000-0000000000aa' };
    const sup = { op: 'suppress_callbacks', memory_id: '00000000-0000-4000-8000-0000000000aa' };
    await rejects(apply(7, Array(7).fill(note)), /Invalid operations/, '7 ops raise');
    await rejects(apply(7, Array(6).fill(sup)), /Invalid operations/, '6 content ops raise');
    const six = await apply(7, [...Array(5).fill(sup), note]);
    eq(six.skipped, 6, '5 content ops + 1 note_callback is allowed');
    await rejects(apply(7, { op: 'save' }), /Invalid operations/, 'ops must be an array');
    await rejects(q('select public.atlas_memory_apply_turn_v2($1,$2,0,null,$3::jsonb,null)', [uid(7), 'turn-nostart-1', '[]']), /Turn start required/, 'a missing turn start raises');
    await rejects(q('select public.atlas_memory_apply_turn_v2(null,$1,0,null,$2::jsonb,now())', ['turn-nouser-01', '[]']), /User required/, 'a missing user raises');
    await rejects(q('select public.atlas_memory_apply_turn_v2($1,$2,0,null,$3::jsonb,now())', [uid(7), 'short', '[]']), /Invalid turn reference/, 'a short turn_ref raises');
    const unknown = await apply(7, [{ op: 'frobnicate' }, 'junk', 5]);
    eq(unknown.skipped, 3, 'unknown ops and junk entries are skipped, not errors');
    // Raises never echo memory text.
    await assert.rejects(apply(7, [save({ fact: 'SECRET-MARKER-fact' }), ...Array(6).fill(sup)]), e => !/SECRET-MARKER/.test(String(e.message)) && /Invalid operations/.test(String(e.message)));
    checks++; console.log('ok  - a raise does not echo the ops');
  });

  // ── 19. Grants ───────────────────────────────────────────────────────────
  await run(19, async () => {
    const APPLY = 'public.atlas_memory_apply_turn_v2(uuid,text,int,uuid,jsonb,timestamptz)';
    eq([await priv('anon', APPLY), await priv('authenticated', APPLY), await priv('service_role', APPLY)], [false, false, true], 'apply_turn_v2: service_role only');
    for (const fn of ['public.atlas_memory_save_from_offer_v2(text,jsonb,uuid)', 'public.atlas_memory_suppress_callbacks(uuid,boolean)']) {
      eq([await priv('anon', fn), await priv('authenticated', fn)], [false, true], fn + ': authenticated only');
    }
    for (const fn of ['public._atlas_memory_v2_save(uuid,uuid,text,jsonb,jsonb)', 'public._atlas_memory_v2_check_fields(jsonb)', 'public._atlas_memory_v2_evidence(jsonb,timestamptz)',
      'public._atlas_memory_v2_merge_evidence(jsonb,jsonb)', 'public._atlas_memory_entity_key(text)', 'public._atlas_memory_try_date(text)']) {
      eq([await priv('anon', fn), await priv('authenticated', fn), await priv('service_role', fn)], [false, false, false], fn + ': internal');
    }
    for (const fn of ['public.atlas_memory_set_enabled(boolean)', 'public.atlas_memory_forget(uuid)', 'public.atlas_memory_clear_all()']) {
      eq([await priv('anon', fn), await priv('authenticated', fn)], [false, true], fn + ': still authenticated only');
    }
    await asUser(2);
    await rejects(q('select public.atlas_memory_apply_turn_v2($1,$2,0,null,$3::jsonb,now())', [uid(2), 'turn-client-01', '[]']), /permission denied/, 'a client cannot call the V2 capture RPC');
    await rejects(q("update public.atlas_memories set outcome='paid'"), /permission denied/, 'a client cannot write the new columns directly');
    const seen = await count('select count(*)::int n from public.atlas_memories');
    await asOwner();
    eq(seen, await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(2)]), 'RLS: user 2 sees only their own rows');
  });

  // ── 20. The integrator's column list ─────────────────────────────────────
  await run(20, async () => {
    await asOwner();
    const cols = JSON.parse(process.env.MEMORY_COLUMNS);
    const rows = await q('select ' + cols.join(', ') + ' from public.atlas_memories limit 1');
    ok(rows.length === 1, 'MEMORY_COLUMNS_V2 (' + cols.length + ' columns) selects from atlas_memories');
    await q('select enabled, generation, offer_dismissed_at, context_floor_at, enabled_at from public.atlas_memory_settings limit 1');
    ok(true, 'the settings read (incl. context_floor_at) works');
    const types = await q("select column_name c, data_type t, is_nullable n from information_schema.columns where table_name='atlas_memories' and column_name = any($1)", [['entity_key', 'schema_version', 'aliases', 'evidence', 'reason_codes', 'outcome']]);
    eq(Object.fromEntries(types.map(x => [x.c, x.t + ':' + x.n])), { entity_key: 'text:NO', schema_version: 'smallint:NO', aliases: 'ARRAY:NO', evidence: 'jsonb:NO', reason_codes: 'ARRAY:NO', outcome: 'text:YES' }, 'types and nullability');
  });

  console.log('PASS atlas memory V2 migration smoke - ' + checks + ' checks');
} catch (e) {
  console.log('CASE ' + current + ' FAIL');
  console.error('FAIL in case ' + current, e);
  process.exitCode = 1;
}
`;

describeDb('atlas memory V2 migration (PGlite smoke)', () => {
    let out = '';
    let status: number | null = null;
    let err = '';

    beforeAll(() => {
        if (!PGLITE_MODULE) return;
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 280_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                STUB_SQL,
                PLANNED_CASHFLOWS_SQL: readFileSync(path.join(MIG, '20260905120000_planned_cashflows.sql'), 'utf8'),
                ATLAS_PLAN_ACTIONS_SQL: readFileSync(path.join(MIG, '20260913162000_atlas_plan_actions.sql'), 'utf8'),
                ATLAS_GOAL_PRIORITY_SQL: readFileSync(path.join(MIG, '20260929123403_atlas_create_goal_priority.sql'), 'utf8'),
                V1_SQL: v1Sql,
                PLAN_MEMORY_SQL: readFileSync(path.join(MIG, '20261008160100_atlas_plan_action_memory.sql'), 'utf8'),
                V2_SQL: v2Sql,
                MEMORY_COLUMNS: JSON.stringify(memoryColumnsV2()),
            },
        });
        out = String(res.stdout);
        if (process.env.SMOKE_VERBOSE === '1') process.stdout.write(out);
        status = res.status;
        err = String(res.stderr).split('\n').filter((line) => line.length < 400).join('\n');
    }, 300_000);

    it('has PGlite available', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        expect(status === 0 || out.includes('CASE')).toBe(true);
    });

    CASES.forEach((label, i) => {
        it(`executed case ${i + 1}: ${label}`, () => {
            if (!PGLITE_MODULE) throw new Error('PGLITE_MODULE is not set: this case was never executed');
            if (!out.includes(`CASE ${i + 1} PASS`)) {
                throw new Error(`case ${i + 1} did not pass (exit ${status})\n${out.slice(-3000)}\n${err}`);
            }
        });
    });

    it('the whole smoke finished cleanly', () => {
        if (!PGLITE_MODULE) throw new Error('PGLITE_MODULE is not set: nothing was executed');
        if (status !== 0) throw new Error(`smoke failed (exit ${status})\n${out.slice(-3000)}\n${err}`);
        expect(out).toContain('PASS atlas memory V2 migration smoke');
    });
});
