/**
 * Atlas memory V1 migrations (STAGED, NOT APPLIED):
 *   20261008150000_atlas_memory.sql             tables, RLS, RPCs
 *   20261008150100_atlas_plan_action_memory.sql atlas_apply_plan_action + add_planned_bill + memory linking
 *
 * Part 1 pins the security shape as text (RLS on, authenticated SELECT only,
 * the capture RPC service_role only, cascade from auth.users, the unique
 * active-subject index, and that the plan action keeps every prior kind).
 *
 * Part 2 EXECUTES the SQL in PGlite when PGLITE_MODULE points at an install
 * (PGlite is not a dependency; a plain `npx jest` skips it):
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/atlasMemoryMigration.test.ts
 * REQUIRE_SQL_SMOKE=1 turns a missing PGLITE_MODULE into a failure. It runs in a
 * child node process because PGlite is ESM + WASM. What is real: both new
 * migrations, the live 20260913162000 + 20260929123403 plan-action definitions
 * and the real planned_cashflows migration. What is stubbed: the auth schema,
 * profiles/goals/pots/transactions/category_budgets/conversations, _set_updated_at,
 * and Supabase's default table privileges (granted to anon/authenticated so the
 * migration's revokes are exercised).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';

const MIG = path.join(__dirname, '../supabase/migrations');
const MEMORY_PATH = path.join(MIG, '20261008150000_atlas_memory.sql');
const PLAN_PATH = path.join(MIG, '20261008150100_atlas_plan_action_memory.sql');
const memorySql = readFileSync(MEMORY_PATH, 'utf8');
const planSql = readFileSync(PLAN_PATH, 'utf8');
const TABLES = ['atlas_memory_settings', 'atlas_memories', 'atlas_memory_turns', 'atlas_memory_conversation_optouts'];

describe('atlas_memory migration (text guards)', () => {
    it('says it is staged and not applied, how to apply it, and how to roll it back', () => {
        const header = memorySql.slice(0, 3500);
        expect(header).toMatch(/STAGED, NOT APPLIED/);
        expect(header).toMatch(/apply_migration/);
        expect(header).toMatch(/never `supabase db push`/);
        expect(header).toMatch(/Rollback/);
        expect(memorySql).not.toMatch(/create or replace function public\.delete_user_account/i);
    });

    it('enables RLS on all four tables', () => {
        for (const t of TABLES) {
            expect(memorySql).toMatch(new RegExp(`alter table public\\.${t} enable row level security`, 'i'));
        }
    });

    it('gives authenticated SELECT and nothing else on the tables, and the receipts table no client access', () => {
        expect(memorySql).not.toMatch(/grant\s+(?:insert|update|delete|all)[^;]*\bon\b[^;]*\bto\s+[^;]*\b(?:authenticated|anon|public)\b/i);
        expect(memorySql).toMatch(/grant select on public\.atlas_memory_settings, public\.atlas_memories,\s*public\.atlas_memory_conversation_optouts to authenticated/);
        const granted = memorySql.match(/grant select on ([^;]*) to authenticated/)![1];
        expect(granted).not.toContain('atlas_memory_turns');
        expect(memorySql).toMatch(/revoke all on public\.atlas_memory_settings[^;]*from public, anon, authenticated/);
        // The only policies are select-own; the receipts table has none.
        const policies = [...memorySql.matchAll(/create policy (\w+) on public\.(\w+)\s+for (\w+) to (\w+)/g)];
        expect(policies.length).toBe(3);
        for (const p of policies) {
            expect(p[3]).toBe('select');
            expect(p[4]).toBe('authenticated');
            expect(p[2]).not.toBe('atlas_memory_turns');
        }
        expect(memorySql).toMatch(/using \(user_id = auth\.uid\(\)\)/);
    });

    it('grants the capture RPC to service_role only', () => {
        expect(memorySql).toMatch(/revoke all on function public\.atlas_memory_apply_turn\(uuid, text, int, uuid, jsonb\) from public, anon, authenticated/);
        expect(memorySql).toMatch(/grant execute on function public\.atlas_memory_apply_turn\(uuid, text, int, uuid, jsonb\) to service_role/);
        expect(memorySql).not.toMatch(/grant execute on function public\.atlas_memory_apply_turn[^;]*(authenticated|anon|public)\s*;/);
        for (const internal of ['_atlas_memory_apply_ops', '_atlas_memory_hydrate', '_atlas_memory_strip', '_atlas_memory_dedupe_key', '_atlas_memory_is_sensitive']) {
            expect(memorySql).toMatch(new RegExp(`revoke all on function public\\.${internal}\\([^)]*\\) from public, anon, authenticated`));
            expect(memorySql).not.toMatch(new RegExp(`grant execute on function public\\.${internal}`));
        }
    });

    it('revokes the client RPCs from anon and grants them to authenticated only', () => {
        for (const fn of ['atlas_memory_set_enabled', 'atlas_memory_dismiss_offer', 'atlas_memory_save_from_offer', 'atlas_memory_forget',
            'atlas_memory_clear_all', 'atlas_memory_dismiss_suggestion', 'atlas_memory_pause_conversation', 'atlas_memory_link_record', 'atlas_memory_link_state']) {
            expect(memorySql).toMatch(new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon;`));
            expect(memorySql).toMatch(new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to authenticated;`));
        }
    });

    it('every function is security definer with a pinned search_path', () => {
        const fns = [...memorySql.matchAll(/create or replace function public\.(\w+)\(([\s\S]*?)\$\$;/g)];
        expect(fns.length).toBeGreaterThanOrEqual(13);
        for (const fn of fns) {
            const name = fn[1];
            if (['_atlas_memory_dedupe_key', '_atlas_memory_strip', '_atlas_memory_is_sensitive'].includes(name)) continue; // pure SQL helpers
            expect(fn[0]).toMatch(/security definer/);
            expect(fn[0]).toMatch(/set search_path = public/);
        }
    });

    it('every table cascades from auth.users', () => {
        for (const t of ['atlas_memory_settings', 'atlas_memories', 'atlas_memory_turns', 'atlas_memory_conversation_optouts']) {
            const body = memorySql.match(new RegExp(`create table if not exists public\\.${t} \\(([\\s\\S]*?)\\n\\);`))![1];
            expect(body).toMatch(/user_id uuid (?:primary key|not null) references auth\.users\(id\) on delete cascade/);
        }
        expect(memorySql).toMatch(/source_conversation_id uuid references public\.conversations\(id\) on delete set null/);
        expect(memorySql).toMatch(/conversation_id uuid not null references public\.conversations\(id\) on delete cascade/);
    });

    it('has the unique ACTIVE dedupe index and the contract constraints', () => {
        expect(memorySql).toMatch(/create unique index if not exists atlas_memories_active_dedupe\s+on public\.atlas_memories \(user_id, dedupe_key\) where status = 'active'/);
        expect(memorySql).toMatch(/kind in \('commitment', 'saving_intention', 'circumstance', 'preference'\)/);
        expect(memorySql).toMatch(/char_length\(fact\) between 3 and 200/);
        expect(memorySql).toMatch(/char_length\(subject\) between 1 and 60/);
        expect(memorySql).toMatch(/amount > 0 and amount <= 100000000/);
        expect(memorySql).toMatch(/currency_code ~ '\^\[A-Z\]\{3\}\$'/);
        expect(memorySql).toMatch(/due_precision in \('exact', 'month', 'approximate', 'none'\)/);
        expect(memorySql).toMatch(/\(due_precision = 'exact' and due_date is not null\) or \(due_precision <> 'exact' and due_date is null\)/);
        expect(memorySql).toMatch(/recurrence in \('one_off', 'weekly', 'monthly', 'yearly'\)/);
        expect(memorySql).toMatch(/linked_record_kind in \('goal', 'planned_cashflow'\)/);
        expect(memorySql).toMatch(/primary key \(user_id, turn_ref\)/);
        expect(memorySql).toMatch(/active_count >= 200/);
    });

    it('bumps the generation on disable and on clear-all, and the capture RPC checks it', () => {
        expect(memorySql).toMatch(/generation = public\.atlas_memory_settings\.generation \+ case when excluded\.enabled then 0 else 1 end/);
        expect(memorySql).toMatch(/generation = public\.atlas_memory_settings\.generation \+ 1/);
        expect(memorySql).toMatch(/s\.generation <> p_generation/);
        expect(memorySql).toMatch(/reject := 'stale'/);
        expect(memorySql).toMatch(/reject := 'disabled'/);
    });

    it('keeps no memory text in the receipts', () => {
        expect(memorySql).toMatch(/public\._atlas_memory_strip\(res\)/);
    });
});

describe('atlas_plan_action_memory migration (text guards)', () => {
    const latest = readFileSync(path.join(MIG, '20260929123403_atlas_create_goal_priority.sql'), 'utf8');

    it('is staged, ordered after the memory migration, and says how to roll back', () => {
        const header = planSql.slice(0, 2500);
        expect(header).toMatch(/STAGED, NOT APPLIED/);
        expect(header).toMatch(/AFTER 20261008150000_atlas_memory\.sql/);
        expect(header).toMatch(/Rollback/);
    });

    it('still contains every prior kind and every guard of the live definition', () => {
        for (const needle of [
            "kind = 'update_budget'", "kind in ('create_goal', 'create_pot')", "kind = 'create_goal'",
            "raise exception 'Unsupported action'", "raise exception 'Currency changed. Ask Atlas for a new proposal.'",
            "raise exception 'Action already used'", "raise exception 'Goal deadline has passed'", "raise exception 'Invalid budget'",
            "raise exception 'Invalid name'", "raise exception 'Invalid target'", "raise exception 'Invalid starting amount'",
            'goal_priority := case when goal_date is not null and goal_date <= local_today + 56', 'public.transfer_to_pot(uid, row_id, amount)',
            'insert into atlas_plan_action_receipts(user_id, reference, action, result) values(uid, p_reference, p_action, result)',
            'for update', 'security invoker set search_path = public',
        ]) {
            expect(latest).toContain(needle);
            expect(planSql).toContain(needle);
        }
        expect(planSql).toMatch(/revoke all on function public\.atlas_apply_plan_action\(text,jsonb,text\) from public, anon;/);
        expect(planSql).toMatch(/grant execute on function public\.atlas_apply_plan_action\(text,jsonb,text\) to authenticated;/);
    });

    it('differs from the live definition only by the memory additions', () => {
        const body = (s: string) => s.slice(s.indexOf('create or replace function public.atlas_apply_plan_action')).split('\n');
        const live = body(latest);
        const next = body(planSql);
        // Every line of the live definition survives, in order.
        let at = 0;
        for (const line of live) {
            const found = next.indexOf(line, at);
            expect(found).toBeGreaterThanOrEqual(at);
            at = found + 1;
        }
    });

    it('adds add_planned_bill as one planned_cashflows expense bill keyed by the reference, and links memories in-transaction', () => {
        expect(planSql).toMatch(/elsif kind = 'add_planned_bill' then/);
        expect(planSql).toMatch(/insert into planned_cashflows\(user_id, label, direction, source, amount, currency_code, due_date, status, origin_key\)/);
        expect(planSql).toMatch(/'expense', 'bill'/);
        expect(planSql).toMatch(/'atlas:' \|\| p_reference/);
        expect(planSql).toMatch(/amount > 0 and amount <= 1000000/);
        expect(planSql).toMatch(/length\(bill_label\) not between 1 and 80/);
        expect(planSql).toMatch(/perform public\.atlas_memory_link_record\(memory_id, 'goal', row_id\)/);
        expect(planSql).toMatch(/perform public\.atlas_memory_link_record\(memory_id, 'planned_cashflow', row_id\)/);
    });
});

// ── PGlite smoke ─────────────────────────────────────────────────────────────

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

const STUB_SQL = String.raw`
create role authenticated; create role anon; create role service_role;
create schema auth; grant usage on schema auth to authenticated, anon, service_role;
create function auth.uid() returns uuid language sql stable as
  'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
create table auth.users(id uuid primary key);
-- Supabase hands every new public table to these roles; the migration must take it back.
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
const ok = (c, m) => { assert.ok(c, m); checks++; console.log('ok  -', m); };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; console.log('ok  -', m); };
const rejects = async (p, re, m) => { await assert.rejects(p, re); checks++; console.log('ok  -', m); };
const tuition = (over = {}) => ({ op: 'save', kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: 2000, currency_code: 'GBP',
  due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'stated', ...over });
const apply = async (user, ref, gen, ops, conversation = null) => (await q(
  'select public.atlas_memory_apply_turn($1,$2,$3,$4,$5::jsonb) r', [uid(user), ref, gen, conversation, JSON.stringify(ops)]))[0].r;
const candidate = (over = {}) => { const { op, ...rest } = tuition(over); return rest; };
const count = async (sql, args = []) => (await q(sql, args))[0].n;
const futureDate = async days => (await q("select (current_date + $1::int)::text d", [days]))[0].d;

try {
  await db.exec(process.env.STUB_SQL);
  await db.exec(process.env.PLANNED_CASHFLOWS_SQL);
  await db.exec(process.env.ATLAS_PLAN_ACTIONS_SQL);
  await db.exec(process.env.ATLAS_GOAL_PRIORITY_SQL);
  await db.exec(process.env.MEMORY_SQL);
  await db.exec(process.env.PLAN_MEMORY_SQL);
  for (const n of [1, 2, 3]) {
    await q('insert into auth.users(id) values($1)', [uid(n)]);
    await q("insert into public.profiles(id, currency_code, timezone) values($1,'GBP','Europe/London')", [uid(n)]);
  }
  await q('insert into public.conversations(id, user_id) values($1,$2), ($3,$4)', [conv(1), uid(1), conv(2), uid(2)]);

  // ── Grants ────────────────────────────────────────────────────────────────
  const priv = (role, fn) => q("select has_function_privilege($1,$2,'execute') p", [role, fn]).then(r => r[0].p);
  const APPLY = 'public.atlas_memory_apply_turn(uuid,text,int,uuid,jsonb)';
  eq([await priv('anon', APPLY), await priv('authenticated', APPLY), await priv('service_role', APPLY)], [false, false, true],
    'apply_turn: service_role only');
  eq([await priv('anon', 'public.atlas_memory_forget(uuid)'), await priv('authenticated', 'public.atlas_memory_forget(uuid)')], [false, true],
    'forget: authenticated only');
  for (const t of ['atlas_memories', 'atlas_memory_settings', 'atlas_memory_conversation_optouts']) {
    const r = (await q("select has_table_privilege('authenticated',$1,'select') s, has_table_privilege('authenticated',$1,'insert') i, has_table_privilege('authenticated',$1,'update') u, has_table_privilege('authenticated',$1,'delete') d, has_table_privilege('anon',$1,'select') a", ['public.' + t]))[0];
    eq(r, { s: true, i: false, u: false, d: false, a: false }, t + ': authenticated SELECT only, anon nothing');
  }
  const rt = (await q("select has_table_privilege('authenticated','public.atlas_memory_turns','select') s, has_table_privilege('anon','public.atlas_memory_turns','select') a"))[0];
  eq(rt, { s: false, a: false }, 'atlas_memory_turns: no client access');
  eq((await q("select relname, relrowsecurity r from pg_class where relname in ('atlas_memories','atlas_memory_settings','atlas_memory_turns','atlas_memory_conversation_optouts') order by relname")).map(r => r.r),
    [true, true, true, true], 'RLS is on for all four tables');

  // ── Enabling, and a capture ──────────────────────────────────────────────
  await asUser(1);
  eq(await q('select public.atlas_memory_set_enabled(true) r').then(r => r[0].r), { enabled: true, generation: 0 }, 'set_enabled(true) starts at generation 0');
  await asService();
  const r1 = await apply(1, 'turn-aaaaaaa1', 0, [tuition()], conv(1));
  eq(r1.saved.length, 1, 'a save inserts one memory');
  eq(r1.saved[0].fact, 'Tuition payment due', 'the result carries the fact');
  const memId = r1.saved[0].id;
  await asOwner();
  const stored = (await q("select result::text t from public.atlas_memory_turns where turn_ref='turn-aaaaaaa1'"))[0].t;
  ok(!/Tuition/i.test(stored), 'the stored receipt holds no memory text');
  eq((await q('select amount::float8 a, currency_code c, due_date::text d, due_precision p, revision r, source_turn_ref s, source_conversation_id::text sc, status st from public.atlas_memories where id=$1', [memId]))[0],
    { a: 2000, c: 'GBP', d: '2026-11-15', p: 'exact', r: 1, s: 'turn-aaaaaaa1', sc: conv(1), st: 'active' }, 'every field of the memory is stored');

  // ── Replay ────────────────────────────────────────────────────────────────
  await asService();
  const replay = await apply(1, 'turn-aaaaaaa1', 0, [tuition({ subject: 'something else' })], conv(1));
  eq(replay.replayed, true, 'a replay of the same turn_ref is flagged replayed');
  eq(replay.saved, [{ id: memId, fact: 'Tuition payment due', revision: 1 }], 'a replay returns the original result, fact re-attached');
  await asOwner();
  eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(1)]), 1, 'a replay does not duplicate');

  // ── Same subject twice is one active row at revision 2 ────────────────────
  await asService();
  const r2 = await apply(1, 'turn-aaaaaaa2', 0, [tuition({ fact: 'Tuition now £2,500', amount: 2500, subject: 'Tuition!', due_date: null, due_precision: 'none', due_text: null })], conv(1));
  eq(r2.saved, [], 'the correction is not a new save');
  eq(r2.updated, [{ id: memId, fact: 'Tuition now £2,500', revision: 2 }], 'the correction is reported as an update at revision 2');
  await asOwner();
  eq((await q("select count(*)::int n, max(revision)::int r from public.atlas_memories where user_id=$1 and status='active'", [uid(1)]))[0], { n: 1, r: 2 }, 'one active row, revision 2');
  eq((await q('select amount::float8 a, due_date::text d, due_precision p from public.atlas_memories where id=$1', [memId]))[0],
    { a: 2500, d: '2026-11-15', p: 'exact' }, 'a correction that restates no date keeps the date');

  // ── update op: revision check ─────────────────────────────────────────────
  await asService();
  const u1 = await apply(1, 'turn-aaaaaaa3', 0, [{ op: 'update', memory_id: memId, expected_revision: 1, fields: { amount: 1 } }]);
  eq(u1.conflicts, [memId], 'an update at a stale revision is a conflict');
  const u2 = await apply(1, 'turn-aaaaaaa4', 0, [{ op: 'update', memory_id: memId, expected_revision: 2, fields: { amount: 2600, due_date: '2026-11-20', due_text: '20 November', due_precision: 'exact' } }]);
  eq(u2.updated[0].revision, 3, 'an update at the right revision applies');
  await asOwner();
  eq((await q('select amount::float8 a, due_date::text d from public.atlas_memories where id=$1', [memId]))[0], { a: 2600, d: '2026-11-20' }, 'the update changed amount and date');

  // ── Isolation between users ───────────────────────────────────────────────
  await asUser(2);
  eq(await count('select count(*)::int n from public.atlas_memories'), 0, 'user B sees none of user A\'s memories');
  eq(await q('select public.atlas_memory_forget($1) r', [memId]).then(r => r[0].r), false, 'user B cannot forget user A\'s memory');
  await rejects(q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key) values($1,'preference','x y z','x','k')", [uid(2)]), /permission denied/, 'a client cannot insert a memory directly');
  await rejects(q('update public.atlas_memories set fact=\'hacked\' where id=$1', [memId]), /permission denied/, 'a client cannot update a memory directly');
  await rejects(q('select * from public.atlas_memory_turns'), /permission denied/, 'a client cannot read receipts');
  await rejects(q('select public.atlas_memory_apply_turn($1,$2,0,null,\'[]\'::jsonb)', [uid(2), 'turn-bbbbbbb1']), /permission denied/, 'a client cannot call the capture RPC');
  await asUser(1);
  eq(await count('select count(*)::int n from public.atlas_memories'), 1, 'user A sees her own memory');
  await asOwner();
  eq(await count('select count(*)::int n from public.atlas_memories where id=$1', [memId]), 1, 'A\'s memory survived B\'s forget attempt');

  // ── Forget, then replay: not recreated ───────────────────────────────────
  await asUser(1);
  eq(await q('select public.atlas_memory_forget($1) r', [memId]).then(r => r[0].r), true, 'the owner can forget');
  await asService();
  const again = await apply(1, 'turn-aaaaaaa1', 0, [tuition()], conv(1));
  eq(again.replayed, true, 'the forgotten turn replays from its receipt');
  eq(again.saved, [{ id: memId, fact: '', revision: 1 }], 'a forgotten memory comes back with no text');
  await asOwner();
  eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(1)]), 0, 'forget then replay does not recreate it');
  ok(!(await q("select string_agg(result::text, '') t from public.atlas_memory_turns where user_id=$1", [uid(1)]))[0].t.match(/Tuition/i), 'no receipt retains a forgotten fact');

  // ── Stale generation and disabled ─────────────────────────────────────────
  await asService();
  await apply(1, 'turn-aaaaaaa5', 0, [tuition({ subject: 'rent', fact: 'Rent due' })]);
  await asUser(1);
  eq(await q('select public.atlas_memory_clear_all() r').then(r => r[0].r), 1, 'clear_all removes the memories');
  await asService();
  const stale = await apply(1, 'turn-aaaaaaa6', 0, [tuition({ subject: 'rent', fact: 'Rent due' })]);
  eq(stale.rejected, 'stale', 'a capture from before clear_all is stale');
  await asOwner();
  eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(1)]), 0, 'a stale capture writes nothing');
  eq((await q('select generation g, enabled e from public.atlas_memory_settings where user_id=$1', [uid(1)]))[0], { g: 1, e: true }, 'clear_all bumped the generation and left memory on');
  await asService();
  eq((await apply(1, 'turn-aaaaaaa7', 1, [tuition({ subject: 'rent', fact: 'Rent due' })])).saved.length, 1, 'a capture at the new generation works');
  await asUser(1);
  eq(await q('select public.atlas_memory_set_enabled(false) r').then(r => r[0].r), { enabled: false, generation: 2 }, 'disabling bumps the generation');
  await asService();
  eq((await apply(1, 'turn-aaaaaaa8', 2, [tuition({ subject: 'gym', fact: 'Gym fee' })])).rejected, 'disabled', 'disabled: nothing is written');
  eq((await apply(1, 'turn-aaaaaaa9', 1, [tuition({ subject: 'gym', fact: 'Gym fee' })])).rejected, 'disabled', 'disabled beats a stale generation too');
  await asUser(1);
  await q('select public.atlas_memory_set_enabled(true)');
  await asService();
  eq((await apply(1, 'turn-aaaaaab1', 2, [tuition({ subject: 'gym', fact: 'Gym fee' })])).saved.length, 1, 'turning it back on keeps the generation and captures again');
  eq((await apply(1, 'turn-aaaaaab2', 1, [tuition({ subject: 'bike', fact: 'Bike fee' })])).rejected, 'stale', 'an in-flight capture from before the disable stays stale');
  await asOwner();
  eq(await count('select count(*)::int n from public.atlas_memory_turns where user_id=$1 and turn_ref=\'turn-aaaaaaa8\'', [uid(1)]), 1, 'a rejected capture still leaves a receipt, so a retry cannot slip in later');

  // ── A user who never decided ──────────────────────────────────────────────
  await asService();
  eq((await apply(3, 'turn-ccccccc1', 0, [tuition()])).rejected, 'disabled', 'a user who never turned memory on cannot be captured');
  await asOwner();
  eq(await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(3)]), 0, 'and has no memory');

  // ── resolve, pause ────────────────────────────────────────────────────────
  await asOwner();
  const keep = (await q("select id from public.atlas_memories where user_id=$1 and subject='gym'", [uid(1)]))[0].id;
  await asService();
  const res = await apply(1, 'turn-aaaaaab3', 2, [{ op: 'resolve', memory_id: keep }]);
  eq(res.resolved.length, 1, 'resolve marks the memory resolved');
  await asOwner();
  eq((await q('select status s, resolved_at is not null r from public.atlas_memories where id=$1', [keep]))[0], { s: 'resolved', r: true }, 'status resolved with a timestamp');
  await asService();
  const gym2 = await apply(1, 'turn-aaaaaab4', 2, [tuition({ subject: 'gym', fact: 'Gym fee again' })]);
  eq(gym2.saved.length, 1, 'a resolved subject can be saved again');
  const laterGym = gym2.saved[0].id;
  const pz = await apply(1, 'turn-aaaaaab5', 2, [{ op: 'pause_conversation' }], conv(1));
  eq(pz.paused, true, 'pause_conversation records an opt-out');
  const blocked = await apply(1, 'turn-aaaaaab6', 2, [tuition({ subject: 'phone', fact: 'Phone bill' })], conv(1));
  eq([blocked.saved.length, blocked.paused], [0, true], 'a paused conversation saves nothing');
  await asOwner();
  eq(await count("select count(*)::int n from public.atlas_memories where user_id=$1 and subject='phone'", [uid(1)]), 0, 'and no row was written');
  await asService();
  const fix = await apply(1, 'turn-aaaaaab9a', 2, [{ op: 'resolve', memory_id: laterGym }], conv(1));
  eq(fix.resolved.length, 1, 'but a resolve still works in a paused conversation');
  await asService();
  eq((await apply(1, 'turn-aaaaaab7', 2, [tuition({ subject: 'phone', fact: 'Phone bill' })], conv(2))).saved.length, 1, 'a conversation that is not hers is treated as no conversation');

  // ── Constraints ───────────────────────────────────────────────────────────
  await asOwner();
  await rejects(q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key, due_precision, due_date) values($1,'commitment','abc','abc','k1','exact',null)", [uid(1)]), /atlas_memories_due_precision_date/, 'precision exact needs a date');
  await rejects(q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key, amount) values($1,'commitment','abc','abc','k2',-5)", [uid(1)]), /check/i, 'a negative amount is refused');
  await rejects(q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key, currency_code) values($1,'commitment','abc','abc','k3','gbp')", [uid(1)]), /check/i, 'a lower-case currency is refused');
  await rejects(q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key) values($1,'commitment','ab','abc','k4')", [uid(1)]), /check/i, 'a 2-character fact is refused');
  await rejects(q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key) values($1,'commitment','abc','abc','dup'), ($1,'commitment','abd','abd','dup')", [uid(1)]), /atlas_memories_active_dedupe|duplicate key/, 'two active rows cannot share a dedupe key');

  // ── The 200 cap ──────────────────────────────────────────────────────────
  await q("insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key) select $1,'preference','fact '||g,'subject '||g,'preference:cap '||g from generate_series(1,200) g", [uid(2)]);
  await asUser(2);
  await q('select public.atlas_memory_set_enabled(true)');
  await asService();
  const full = await apply(2, 'turn-bbbbbbb2', 0, [tuition({ subject: 'one more', fact: 'One more' })]);
  eq([full.full, full.saved.length], [true, 0], 'past 200 active memories the save is refused');

  // ── save_from_offer ───────────────────────────────────────────────────────
  await asUser(3);
  await rejects(q('select public.atlas_memory_save_from_offer($1,$2::jsonb)', ['turn-ccccccc2', JSON.stringify(candidate())]), /Memory is off/, 'save_from_offer needs memory on');
  await q('select public.atlas_memory_set_enabled(true)');
  const offered = await q('select public.atlas_memory_save_from_offer($1,$2::jsonb) r', ['turn-ccccccc2', JSON.stringify(candidate())]).then(r => r[0].r);
  eq(offered.saved.length, 1, 'save_from_offer saves the candidate once memory is on');
  const offeredAgain = await q('select public.atlas_memory_save_from_offer($1,$2::jsonb) r', ['turn-ccccccc2', JSON.stringify(candidate())]).then(r => r[0].r);
  eq(offeredAgain.replayed, true, 'save_from_offer is idempotent on turn_ref');
  eq(await count('select count(*)::int n from public.atlas_memories'), 1, 'and creates one row');
  await q('select public.atlas_memory_dismiss_suggestion($1)', [offered.saved[0].id]);
  ok((await q('select suggestion_dismissed_at is not null d from public.atlas_memories'))[0].d, 'dismiss_suggestion stamps the memory');
  await q('select public.atlas_memory_dismiss_offer()');
  ok((await q('select offer_dismissed_at is not null d from public.atlas_memory_settings'))[0].d, 'dismiss_offer stamps the settings');
  await rejects(q('select public.atlas_memory_pause_conversation($1)', [conv(1)]), /Conversation not found/, 'a user cannot pause a conversation that is not hers');

  // ── Plan actions: create_goal with memory_id ──────────────────────────────
  const act = async (ref, action) => (await q('select public.atlas_apply_plan_action($1,$2::jsonb,$3) r', [ref, JSON.stringify(action), 'GBP']))[0].r;
  await asService();
  const target = await apply(1, 'turn-aaaaaab9', 2, [tuition({ subject: 'laptop', fact: 'Saving for a laptop', kind: 'saving_intention' })]);
  const laptop = target.saved[0].id;
  await asUser(1);
  const g1 = await act('goal-ref-1', { kind: 'create_goal', name: 'Laptop', target_amount: 900, target_date: await futureDate(120), memory_id: laptop });
  const g2 = await act('goal-ref-1', { kind: 'create_goal', name: 'Laptop', target_amount: 900, target_date: await futureDate(120), memory_id: laptop });
  eq(g2, g1, 'the same reference returns the same goal');
  await asOwner();
  eq(await count("select count(*)::int n from public.goals where user_id=$1 and name='Laptop'", [uid(1)]), 1, 'repeated calls create exactly one goal');
  eq((await q('select linked_record_kind k, linked_record_id::text i from public.atlas_memories where id=$1', [laptop]))[0], { k: 'goal', i: g1.id }, 'the memory is linked to the goal');
  await asUser(1);
  await rejects(act('goal-ref-2', { kind: 'create_goal', name: 'Laptop again', target_amount: 900, target_date: null, memory_id: laptop }), /Already recorded/, 'a second link attempt raises');
  await asOwner();
  eq(await count("select count(*)::int n from public.goals where user_id=$1 and name='Laptop again'", [uid(1)]), 0, 'and the second goal was rolled back');
  await asUser(1);
  // A memory that was forgotten meanwhile no longer fails a confirmed card: the goal is created unlinked.
  const orphan = await act('goal-ref-3', { kind: 'create_goal', name: 'Orphan', target_amount: 5, target_date: null, memory_id: memId });
  eq([!!orphan.id, orphan.memory_linked], [true, false], 'a forgotten memory does not fail the card: the goal is created with memory_linked false');
  eq((await act('goal-ref-3', { kind: 'create_goal', name: 'Orphan', target_amount: 5, target_date: null, memory_id: memId })), orphan, 'and the same reference replays it');
  await asUser(2);
  const stolen = await act('goal-ref-4', { kind: 'create_goal', name: 'Steal', target_amount: 5, target_date: null, memory_id: laptop });
  eq(stolen.memory_linked, false, 'user B using user A\'s memory id gets an unlinked goal, never a link');
  await asOwner();
  eq((await q('select linked_record_id::text i from public.atlas_memories where id=$1', [laptop]))[0].i, g1.id, 'and A\'s link is untouched');
  await asUser(1);
  await rejects(act('goal-ref-5', { kind: 'create_goal', name: 'Bad', target_amount: 5, target_date: null, memory_id: 'not-a-uuid' }), /Invalid memory/, 'a malformed memory id is refused');

  // A goal without memory_id behaves exactly as before.
  const plain = await act('goal-ref-6', { kind: 'create_goal', name: 'Plain', target_amount: 50, target_date: await futureDate(10) });
  ok(!!plain.id, 'create_goal without memory_id is unchanged');
  eq((await q('select priority p, kind k from public.goals where id=$1', [plain.id]))[0], { p: 'high', k: 'event' }, 'priority and kind still follow the date');
  ok(!!(await act('pot-ref-1', { kind: 'create_pot', name: 'Trip', initial_amount: 0 })).id, 'create_pot still works');
  eq((await act('budget-ref-1', { kind: 'update_budget', monthly_budget: 700 })).monthly_budget, 700, 'update_budget still works');

  // ── Plan actions: add_planned_bill ────────────────────────────────────────
  await asService();
  const bill = await apply(1, 'turn-aaaaaac1', 2, [tuition({ subject: 'tuition fees', fact: 'Tuition fees due', due_date: await futureDate(30) })]);
  const billMem = bill.saved[0].id;
  await asUser(1);
  const dueDate = await futureDate(30);
  const b1 = await act('bill-ref-1', { kind: 'add_planned_bill', label: 'Tuition', amount: 2000, due_date: dueDate, memory_id: billMem });
  const b2 = await act('bill-ref-1', { kind: 'add_planned_bill', label: 'Tuition', amount: 2000, due_date: dueDate, memory_id: billMem });
  eq(b2, b1, 'the same reference returns the same bill');
  await asOwner();
  eq(await count('select count(*)::int n from public.planned_cashflows where user_id=$1', [uid(1)]), 1, 'repeated calls create exactly one planned bill');
  eq((await q("select label l, direction d, source s, amount::float8 a, currency_code c, due_date::text dd, status st, origin_key o from public.planned_cashflows where user_id=$1", [uid(1)]))[0],
    { l: 'Tuition', d: 'expense', s: 'bill', a: 2000, c: 'GBP', dd: dueDate, st: 'planned', o: 'atlas:bill-ref-1' }, 'the planned bill is an expense bill in the profile currency');
  eq((await q('select linked_record_kind k, linked_record_id::text i from public.atlas_memories where id=$1', [billMem]))[0], { k: 'planned_cashflow', i: b1.id }, 'the memory is linked to the planned bill');
  eq(await count('select count(*)::int n from public.transactions'), 0, 'no transaction was written: a plan moves no money');
  await asUser(1);
  await rejects(act('bill-ref-2', { kind: 'add_planned_bill', label: 'Tuition again', amount: 2000, due_date: dueDate, memory_id: billMem }), /Already recorded/, 'a linked memory cannot be linked again');
  await asOwner();
  eq(await count('select count(*)::int n from public.planned_cashflows where user_id=$1', [uid(1)]), 1, 'and no second bill was kept');
  await asUser(1);
  await rejects(act('bill-ref-3', { kind: 'add_planned_bill', label: 'Old', amount: 5, due_date: await futureDate(-5) }), /Bill date has passed/, 'a bill date in the past is refused');
  await rejects(act('bill-ref-4', { kind: 'add_planned_bill', label: 'Zero', amount: 0, due_date: dueDate }), /Invalid amount/, 'a zero amount is refused');
  await rejects(act('bill-ref-5', { kind: 'add_planned_bill', label: '', amount: 5, due_date: dueDate }), /Invalid name/, 'an empty label is refused');
  await rejects(act('bill-ref-6', { kind: 'add_planned_bill', label: 'X', amount: 5, due_date: dueDate }).then(() => act('bill-ref-6', { kind: 'add_planned_bill', label: 'Y', amount: 5, due_date: dueDate })), /Action already used/, 'reusing a reference for a different action is refused');
  await rejects(act('bill-ref-7', { kind: 'nope' }), /Unsupported action/, 'an unknown kind is still refused');

  // ── Review regressions ────────────────────────────────────────────────────
  await asService();
  const resolvedMem = (await apply(1, 'turn-aaaaaad1', 2, [tuition({ subject: 'passport', fact: 'Passport fee', kind: 'commitment' })])).saved[0].id;
  await apply(1, 'turn-aaaaaad2', 2, [{ op: 'resolve', memory_id: resolvedMem }]);
  await asUser(1);
  const afterResolve = await act('bill-ref-8', { kind: 'add_planned_bill', label: 'Passport', amount: 82, due_date: dueDate, memory_id: resolvedMem });
  eq([!!afterResolve.id, afterResolve.memory_linked], [true, false], 'a bill whose memory was resolved meanwhile is still created, unlinked');
  eq(await act('bill-ref-8', { kind: 'add_planned_bill', label: 'Passport', amount: 82, due_date: dueDate, memory_id: resolvedMem }), afterResolve, 'and a retry of the same reference succeeds');
  const noMemId = await act('bill-ref-9', { kind: 'add_planned_bill', label: 'Plain bill', amount: 9, due_date: dueDate });
  eq(Object.keys(noMemId), ['id'], 'an action without memory_id returns exactly {id}');

  await asService();
  const cur = (await apply(1, 'turn-aaaaaad3', 2, [tuition({ subject: 'visa', fact: 'Visa fee' })])).saved[0];
  await apply(1, 'turn-aaaaaad4', 2, [{ op: 'update', memory_id: cur.id, expected_revision: 1, fields: { amount: 700, currency_code: null, recurrence: null } }]);
  await asOwner();
  eq((await q('select amount::float8 a, currency_code c, due_date::text d from public.atlas_memories where id=$1', [cur.id]))[0], { a: 700, c: 'GBP', d: '2026-11-15' },
    'an update with null currency, recurrence keeps them (null means unchanged)');

  await asUser(1);
  await q('select public.atlas_memory_set_enabled(true)');
  const cand = (over = {}) => JSON.stringify({ ...candidate(), subject: 'offer test', fact: 'Offer test fact', ...over });
  for (const [label, over] of [
    ['a card number', { fact: 'Card 4111 1111 1111 1111' }], ['a password', { fact: 'my password is x' }], ['a PIN', { subject: 'PIN 1234' }],
    ['an OTP', { fact: 'the OTP is 482913' }], ['a verification code', { due_text: 'verification code 5592' }],
    ['a bad kind', { kind: 'bank_login' }], ['an over-long fact', { fact: 'x'.repeat(201) }], ['a 2-char fact', { fact: 'ab' }],
    ['an over-long subject', { subject: 'y'.repeat(61) }], ['a bad precision', { due_precision: 'whenever' }], ['a bad recurrence', { recurrence: 'daily' }],
    ['a bad currency', { currency_code: 'gbp' }], ['a negative amount', { amount: -4 }], ['exact without a date', { due_precision: 'exact', due_date: null }],
  ]) {
    await rejects(q('select public.atlas_memory_save_from_offer($1,$2::jsonb)', ['turn-ofr' + Math.random().toString(36).slice(2, 9), cand(over)]), /Invalid memory/, 'save_from_offer refuses ' + label);
  }
  const fine = await q('select public.atlas_memory_save_from_offer($1,$2::jsonb) r', ['turn-ofrfine01', cand()]).then(r => r[0].r);
  eq(fine.saved.length, 1, 'save_from_offer still accepts an ordinary candidate');
  await asService();
  const sneaky = await apply(1, 'turn-aaaaaad5', 2, [tuition({ subject: 'sneak', fact: 'my password is hunter2' })]);
  eq(sneaky.saved, [], 'apply_turn skips a sensitive save even if the proxy let it through');

  // ── Batch B2/B3/B4: auto-link, fact check, conversation on offers ─────────
  await asUser(1);
  const conv1 = await q('select public.atlas_memory_save_from_offer($1,$2::jsonb,$3) r', ['turn-ofrconv01', JSON.stringify(candidate({ subject: 'conv one', fact: 'Conv one' })), conv(1)]).then(r => r[0].r);
  await q('select public.atlas_memory_save_from_offer($1,$2::jsonb,$3) r', ['turn-ofrconv02', JSON.stringify(candidate({ subject: 'conv two', fact: 'Conv two' })), conv(2)]);
  await q('select public.atlas_memory_save_from_offer($1,$2::jsonb) r', ['turn-ofrconv03', JSON.stringify(candidate({ subject: 'conv three', fact: 'Conv three' }))]);
  await asOwner();
  eq((await q("select subject s, source_conversation_id::text c from public.atlas_memories where user_id=$1 and subject like 'conv %' order by subject", [uid(1)])),
    [{ s: 'conv one', c: conv(1) }, { s: 'conv three', c: null }, { s: 'conv two', c: null }],
    'save_from_offer stores the conversation only when it is the caller\'s own (and the 2-argument call still works)');
  await asUser(1);
  for (const [label, fact] of [['an amount', 'Tuition of £2,000'], ['an ISO date', 'Rent due 2026-11-15'], ['a day and month', 'Rent due 15 November'], ['a month and day', 'Rent due Nov 15']]) {
    await rejects(q('select public.atlas_memory_save_from_offer($1,$2::jsonb)', ['turn-ofrfact' + Math.random().toString(36).slice(2, 7), JSON.stringify(candidate({ subject: 'fact check', fact }))]), /Invalid memory/, 'save_from_offer refuses a fact that embeds ' + label);
  }
  const ins = await act('bill-ref-ins', { kind: 'add_planned_bill', label: 'Insurance', amount: 90, due_date: dueDate });
  await asService();
  const insMem = (await apply(1, 'turn-aaaaaae1', 2, [tuition({ subject: 'insurance', fact: 'Insurance', amount: 90 })])).saved[0].id;
  await asOwner();
  await q("insert into public.planned_cashflows(user_id, label, direction, source, amount, currency_code, due_date, origin_key) values($1,'Foreign','expense','bill',5,'GBP',current_date + 3,'x:1')", [uid(3)]);
  const foreignBill = (await q("select id from public.planned_cashflows where user_id=$1", [uid(3)]))[0].id;
  await asService();
  const link = (m, k, r) => q('select public.atlas_memory_auto_link($1,$2,$3,$4) r', [uid(1), m, k, r]).then(x => x[0].r);
  eq(await link(insMem, 'planned_cashflow', foreignBill), false, 'auto_link refuses a record that is not the user\'s');
  eq(await link(insMem, 'planned_cashflow', ins.id), true, 'auto_link links an unlinked memory to the user\'s own record');
  eq(await link(insMem, 'planned_cashflow', ins.id), false, 'and never links twice');
  eq(await link(insMem, 'subscription', ins.id), false, 'or to a kind the schema does not allow');
  await asOwner();
  eq((await q('select linked_record_kind k, linked_record_id::text i, revision r from public.atlas_memories where id=$1', [insMem]))[0], { k: 'planned_cashflow', i: ins.id, r: 1 }, 'the link is bookkeeping: the record is untouched and the revision unchanged');
  eq((await q('select amount::float8 a, label l from public.planned_cashflows where id=$1', [ins.id]))[0], { a: 90, l: 'Insurance' }, 'the record itself was not changed');
  eq(await priv('authenticated', 'public.atlas_memory_auto_link(uuid,uuid,text,uuid)'), false, 'auto_link is service-role only');
  eq(await priv('service_role', 'public.atlas_memory_auto_link(uuid,uuid,text,uuid)'), true, 'and service_role can run it');

  // ── Account deletion cascades ─────────────────────────────────────────────
  await asOwner();
  await q('delete from public.goals where user_id=$1', [uid(2)]);
  await q('delete from auth.users where id=$1', [uid(2)]);
  eq([
    await count('select count(*)::int n from public.atlas_memories where user_id=$1', [uid(2)]),
    await count('select count(*)::int n from public.atlas_memory_settings where user_id=$1', [uid(2)]),
    await count('select count(*)::int n from public.atlas_memory_turns where user_id=$1', [uid(2)]),
  ], [0, 0, 0], 'deleting the account deletes its memory, settings and receipts');

  console.log('PASS atlas memory migration smoke - ' + checks + ' checks');
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
}
`;

describeDb('atlas memory migrations (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 150_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                STUB_SQL,
                PLANNED_CASHFLOWS_SQL: readFileSync(path.join(MIG, '20260905120000_planned_cashflows.sql'), 'utf8'),
                ATLAS_PLAN_ACTIONS_SQL: readFileSync(path.join(MIG, '20260913162000_atlas_plan_actions.sql'), 'utf8'),
                ATLAS_GOAL_PRIORITY_SQL: readFileSync(path.join(MIG, '20260929123403_atlas_create_goal_priority.sql'), 'utf8'),
                MEMORY_SQL: memorySql,
                PLAN_MEMORY_SQL: planSql,
            },
        });
        if (res.status !== 0) {
            const readable = String(res.stderr).split('\n').filter((line) => line.length < 400).join('\n');
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${readable}`);
        }
        expect(res.stdout).toContain('PASS atlas memory migration smoke');
    }, 180_000);
});
