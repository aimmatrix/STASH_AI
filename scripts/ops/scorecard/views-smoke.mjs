// Runs the two S3 migrations (profiles_acquisition_attribution, analytics_canonical_views)
// in PGlite against stub tables and a hand-made cast of accounts, and asserts the
// classification the scorecard relies on. Touches no real database.
//
//   mkdir -p "$SCRATCH/pglite" && cd "$SCRATCH/pglite" && npm init -y && npm i @electric-sql/pglite
//   PGLITE_MODULE="$SCRATCH/pglite/node_modules/@electric-sql/pglite/dist/index.js" \
//     node scripts/ops/scorecard/views-smoke.mjs
//
// @electric-sql/pglite is deliberately NOT a project dependency (see the other
// scripts/audit/*-smoke.mjs). The stubs below carry only the columns the views read;
// the real tables have more. If a view starts reading a new column, add it here.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..', '..');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE ?? '@electric-sql/pglite').href);

const db = new PGlite();
let failures = 0;
function check(name, actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a === e) console.log(`ok   ${name}`);
    else {
        failures += 1;
        console.log(`FAIL ${name}\n     expected ${e}\n     actual   ${a}`);
    }
}
const rows = async (sql, params) => (await db.query(sql, params)).rows;

// ── stubs ────────────────────────────────────────────────────────────────────
await db.exec(`
  create role service_role; create role authenticated; create role anon;
  create schema auth;
  create table auth.users (id uuid primary key, email text, is_anonymous boolean default false, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create table public.profiles (
    id uuid primary key, created_at timestamptz default now(), full_name text, is_internal boolean not null default false,
    timezone text, region_code text, currency_code text, has_completed_onboarding boolean default false,
    platform text, app_version text, referred_by uuid);
  create table public.transactions (
    id uuid primary key default gen_random_uuid(), user_id uuid, amount numeric, type text, category text, merchant text,
    source text default 'manual', external_id text, is_one_off boolean, is_sample boolean default false,
    bank_account_id uuid, recorded_at timestamptz default clock_timestamp());
  create table public.weekly_plans (user_id uuid primary key, saved_at timestamptz default now());
  create table public.spend_plans (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now());
  create table public.goal_plans (id uuid primary key default gen_random_uuid(), user_id uuid, accepted_at timestamptz default now());
  create table public.web_audits (id uuid primary key default gen_random_uuid(), created_by uuid, claimed_by uuid);
  create table public.creator_promo_redemptions (user_id uuid primary key);
  create table public.referral_redemptions (referee_id uuid primary key);
`);

for (const file of ['20261010152745_profiles_acquisition_attribution.sql', '20261010152821_analytics_canonical_views.sql']) {
    await db.exec(readFileSync(join(repo, 'supabase', 'migrations', file), 'utf8'));
    console.log(`applied ${file}`);
}

// ── cast ─────────────────────────────────────────────────────────────────────
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ANON = id(1), INTERNAL = id(2), UK = id(3), NG = id(4), NOPROFILE = id(5), DEMO = id(6), UNFLAGGED = id(7);
const MON1 = '2026-09-14T10:00:00Z';   // a Monday
const insertUser = (u, email, anon, createdAt) =>
    db.query('insert into auth.users (id, email, is_anonymous, created_at) values ($1,$2,$3,$4)', [u, email, anon, createdAt]);
await insertUser(ANON, null, true, MON1);
await insertUser(INTERNAL, 'owner@stashai.co.uk', false, MON1);
await insertUser(UK, 'a@example.org', false, MON1);
await insertUser(NG, 'b@example.org', false, MON1);
await insertUser(NOPROFILE, 'c@example.org', false, MON1);
await insertUser(DEMO, 'd@example.org', false, MON1);
await insertUser(UNFLAGGED, 'qa@example.com', false, MON1);
const insertProfile = (u, o) => db.query(
    `insert into public.profiles (id, created_at, full_name, is_internal, timezone, region_code, currency_code)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [u, MON1, o.name ?? null, o.internal ?? false, o.tz ?? null, o.region ?? null, o.currency ?? null]);
await insertProfile(INTERNAL, { internal: true, tz: 'Europe/London' });
await insertProfile(UK, { tz: 'Europe/London', currency: 'GBP' });
await insertProfile(NG, { tz: 'Not/AZone', currency: 'NGN' });          // an unknown zone must not break the view
await insertProfile(DEMO, { name: 'Alex Carter', currency: 'GBP' });
await insertProfile(UNFLAGGED, { currency: 'GBP' });

const tx = (u, at, o) => db.query(
    `insert into public.transactions (user_id, amount, type, category, merchant, source, external_id, is_one_off, is_sample, recorded_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [u, o.amount ?? 10, o.type, o.category ?? 'Food', o.merchant ?? 'Shop', o.source ?? 'manual',
     o.ext ?? null, o.oneOff ?? null, o.sample ?? false, at]);

// UK person: onboarding batch in week 1 (Mon 14 Sep), then real activity in week 2 (Mon 21 Sep) and week 3.
await tx(UK, '2026-09-14T10:00:00Z', { type: 'income', category: 'Initial Setup', merchant: 'Starting Balance' });
await tx(UK, '2026-09-14T10:01:00Z', { type: 'expense', ext: 'local:onb1' });                       // onboarding spend
await tx(UK, '2026-09-14T10:02:00Z', { type: 'expense', source: 'statement_scan', ext: 'local:onb2' });
await tx(UK, '2026-09-14T10:03:00Z', { type: 'income', category: 'Income', merchant: 'Income', oneOff: false }); // payday credit
await tx(UK, '2026-09-15T09:00:00Z', { type: 'expense', category: 'Subscriptions', ext: 'subscription:abc:2026-09-15' });
await tx(UK, '2026-09-15T12:00:00Z', { type: 'expense', ext: 'local:typed1' });                     // week 1, deliberate, > 10 min after setup
await tx(UK, '2026-09-22T12:00:00Z', { type: 'transfer', category: 'Adjustment', merchant: 'Balance check-in' }); // week 2
await tx(UK, '2026-09-23T08:00:00Z', { type: 'income', category: 'Income', merchant: 'Wage', ext: 'local:in1', oneOff: true });
await tx(UK, '2026-09-23T09:00:00Z', { type: 'expense', category: 'Food', ext: 'local:smp', sample: true });
await tx(UK, '2026-09-23T09:05:00Z', { type: 'income', category: 'Goal', merchant: 'Refunded from Holiday' });
await tx(UK, '2026-09-29T21:30:00Z', { type: 'expense', category: 'Goal', merchant: 'Saved to Holiday', ext: 'local:g1' }); // week 3
await db.query(`insert into public.weekly_plans (user_id, saved_at) values ($1,'2026-09-14T10:04:00Z')`, [UK]); // setup plan save

// Nigerian person: setup only.
await tx(NG, '2026-09-14T10:00:00Z', { type: 'income', category: 'Initial Setup', merchant: 'Starting Balance' });
// Sunday-night entry in Lagos zone-less profile falls back to UTC.
await tx(NG, '2026-09-20T23:30:00Z', { type: 'expense', ext: 'local:ng1' });                       // Sunday 20 Sep (week of 14 Sep)

// Anonymous session activity must never count.
await tx(ANON, '2026-09-16T10:00:00Z', { type: 'expense', ext: 'local:anon' });

// ── populations ──────────────────────────────────────────────────────────────
check('populations', await rows(`select population, count(*)::int n from analytics.account_labels group by 1 order by 1`),
    [{ population: 'anonymous', n: 1 }, { population: 'internal', n: 1 },
     { population: 'registered', n: 4 }, { population: 'registered_no_profile', n: 1 }]);
check('real_accounts = registered + no profile', (await rows(`select count(*)::int n from analytics.real_accounts`))[0].n, 5);
check('uncertain accounts are kept and labelled',
    await rows(`select user_id, uncertain_reasons from analytics.real_accounts where account_confidence = 'uncertain' order by 1`),
    [{ user_id: NOPROFILE, uncertain_reasons: ['no_profile_row'] },
     { user_id: DEMO, uncertain_reasons: ['demo_persona_name'] },
     { user_id: UNFLAGGED, uncertain_reasons: ['internal_email_pattern_not_flagged'] }]);
check('market is a label: unknown zone falls back, nobody is excluded',
    await rows(`select user_id, market, market_detail, market_basis, tz_effective from analytics.real_accounts where user_id in ('${UK}','${NG}') order by 1`),
    [{ user_id: UK, market: 'uk', market_detail: 'uk', market_basis: 'timezone', tz_effective: 'Europe/London' },
     { user_id: NG, market: 'other', market_detail: 'other', market_basis: 'timezone', tz_effective: 'UTC' }]);

// ── classification ───────────────────────────────────────────────────────────
const cls = await rows(`select merchant_key, action_kind, excluded_reason from (
    select m.action_kind, m.excluded_reason, coalesce(t.merchant, 'plan') ||'|'|| coalesce(t.external_id,'') as merchant_key, m.action_at
    from analytics.money_action_candidates m left join public.transactions t on m.source_table = 'transactions' and t.id::text = m.source_id
    where m.user_id = '${UK}') x order by action_at`);
check('classification of the UK person', cls.map((r) => [r.merchant_key, r.action_kind, r.excluded_reason]), [
    ['Starting Balance|', 'money_in', 'setup_balance'],
    ['Shop|local:onb1', 'money_out', 'onboarding_entry'],
    ['Shop|local:onb2', 'scan_import', 'onboarding_entry'],
    ['Income|', 'money_in', 'auto_payday_income'],
    ['plan|', 'plan_save', 'setup_plan_save'],                      // 10:04, inside the setup window
    ['Shop|subscription:abc:2026-09-15', 'money_out', 'auto_billed_subscription'],
    ['Shop|local:typed1', 'money_out', null],
    ['Balance check-in|', 'balance_correction', null],
    ['Wage|local:in1', 'money_in', null],
    ['Shop|local:smp', 'money_out', 'sample_row'],
    ['Refunded from Holiday|', 'goal_withdrawal', 'auto_goal_refund'],
    ['Saved to Holiday|local:g1', 'goal_contribution', null],
]);
check('anonymous activity never reaches the candidates',
    (await rows(`select count(*)::int n from analytics.money_action_candidates where user_id = '${ANON}'`))[0].n, 0);
check('strict vs lenient for the UK person',
    (await rows(`select count(*) filter (where counts_strict)::int s, count(*) filter (where counts_lenient)::int l
                 from analytics.money_action_candidates where user_id = '${UK}'`))[0],
    { s: 4, l: 7 });

// ── weeks ────────────────────────────────────────────────────────────────────
check('weekly value activity (local ISO weeks, Monday start)',
    await rows(`select week_start::text w, actions::int a from analytics.weekly_value_activity where user_id = '${UK}' order by 1`),
    [{ w: '2026-09-14', a: 1 }, { w: '2026-09-21', a: 2 }, { w: '2026-09-28', a: 1 }]);
check('returning weekly value users',
    await rows(`select week_start::text w, is_returning from analytics.returning_weekly_value_users where user_id = '${UK}' order by 1`),
    [{ w: '2026-09-14', is_returning: false }, { w: '2026-09-21', is_returning: true }, { w: '2026-09-28', is_returning: true }]);
check('a Sunday-night entry belongs to the week that is ending',
    await rows(`select week_start::text w from analytics.weekly_value_activity where user_id = '${NG}'`), [{ w: '2026-09-14' }]);
check('first value ignores setup rows',
    await rows(`select user_id, first_value_at::text f from analytics.account_first_value where user_id = '${UK}'`),
    [{ user_id: UK, f: '2026-09-15 12:00:00+00' }]);

// ── record_acquisition ───────────────────────────────────────────────────────
async function asUser(u, claims, fn) {
    await db.exec(`select set_config('request.jwt.sub', '${u ?? ''}', false), set_config('request.jwt.claims', '${JSON.stringify(claims)}', false)`);
    return fn();
}
const rec = (u, claims, args) => asUser(u, claims, async () =>
    (await db.query('select public.record_acquisition($1,$2,$3,$4,$5,$6) r', args)).rows[0].r);
const read = async (u) => (await rows(`select acquisition_source s, acquisition_method m, acquisition_confidence c from public.profiles where id = '${u}'`))[0];

check('no session', (await rec(null, {}, ['tiktok', null, null, 'deep_link', 'medium', null])).reason, 'no_session');
check('anonymous refused', (await rec(UK, { is_anonymous: true }, ['tiktok', null, null, 'deep_link', 'medium', null])).reason, 'anonymous');
check('missing profile can be retried', (await rec(NOPROFILE, {}, ['tiktok', null, null, 'deep_link', 'medium', null])).reason, 'no_profile');
check('invalid values rejected', (await rec(UK, {}, ['Tik Tok!', null, null, 'deep_link', 'medium', null])).reason, 'invalid');
check('invalid method rejected', (await rec(UK, {}, ['tiktok', null, null, 'guess', 'medium', null])).reason, 'invalid');
check('first write may be unknown', (await rec(UK, {}, ['unknown', null, null, 'unknown', 'unknown', null])).applied, true);
check('stored unknown', await read(UK), { s: 'unknown', m: 'unknown', c: 'unknown' });
check('a deep link beats unknown', (await rec(UK, {}, ['tiktok', 'creator', 'ng_payday_oct26', 'deep_link', 'medium', '2026-09-14T11:00:00Z'])).applied, true);
check('a weaker touch never replaces it', (await rec(UK, {}, ['google_play', 'organic', null, 'play_install_referrer', 'low', null])).reason, 'not_stronger');
check('an equal touch keeps the first', (await rec(UK, {}, ['instagram', null, null, 'deep_link', 'medium', null])).reason, 'not_stronger');
check('a creator code beats a deep link', (await rec(UK, {}, ['creator', 'creator', 'JSMCC', 'creator_code', 'high', null])).applied, true);
check('stored creator', await read(UK), { s: 'creator', m: 'creator_code', c: 'high' });
check('a future device clock is clamped',
    (await rows(`select (acquisition_captured_at <= now()) ok from public.profiles where id = '${UK}'`))[0].ok, true);
check('the client cannot write acquisition columns directly (no column grant)',
    (await rows(`select count(*)::int n from information_schema.column_privileges
                 where table_name = 'profiles' and column_name like 'acquisition_%' and grantee = 'authenticated'`))[0].n, 0);

// The effective source: a derived creator redemption beats a recorded unknown.
await db.query('insert into public.creator_promo_redemptions (user_id) values ($1)', [NG]);
await rec(NG, {}, ['unknown', null, null, 'unknown', 'unknown', null]);
check('derived attribution beats a recorded unknown',
    (await rows(`select source_effective s, method_effective m, attribution_origin o from analytics.real_accounts where user_id = '${NG}'`))[0],
    { s: 'creator', m: 'creator_code', o: 'derived' });

// ── every scorecard query must at least run on the seeded cast ────────────────
// (The seeded dates are September 2026; the windows are relative to now(), so the value
// assertions below only apply while those weeks are still inside them.)
const sqlDir = here;
const ran = {};
for (const file of readdirSync(sqlDir).filter((f) => f.endsWith('.sql')).sort()) {
    try {
        ran[file] = await rows(readFileSync(join(sqlDir, file), 'utf8').replace(/;\s*$/, ''));
        console.log(`ok   ${file} runs (${ran[file].length} rows)`);
    } catch (err) {
        failures += 1;
        console.log(`FAIL ${file}: ${err.message}`);
    }
}
const inWindow = (await rows(`select now() < '2026-12-01'::timestamptz and now() > '2026-09-30'::timestamptz ok`))[0].ok;
if (inWindow && ran['population_reconcile.sql']) {
    const total = ran['population_reconcile.sql'].find((r) => r.population === null);
    check('population_reconcile total row', total?.n, 7);
}
if (inWindow && ran['returning_weekly_value.sql']) {
    const uk = ran['returning_weekly_value.sql'].filter((r) => r.market === 'uk' && r.weekly_value_users > 0)
        .map((r) => [r.week_start, r.weekly_value_users, r.returning_weekly_value_users]);
    check('returning weekly value, UK strict', uk, [['2026-09-14', 1, 0], ['2026-09-21', 1, 1], ['2026-09-28', 1, 1]]);
}
if (inWindow && ran['funnel_registered.sql']) {
    const uk = ran['funnel_registered.sql'].filter((r) => r.market === 'uk' && r.cohort_week === '2026-09-14')
        .reduce((a, r) => ({ signups: a.signups + r.signups, eligible: a.eligible + r.eligible_7d,
            fv: a.fv + r.first_value_7d, fvl: a.fvl + r.first_value_7d_lenient, rep: a.rep + r.repeat_2days_7d }),
            { signups: 0, eligible: 0, fv: 0, fvl: 0, rep: 0 });
    // The UK person: strict actions on 15 Sep only in days 0-6 -> first value yes, repeat (2 days) no.
    check('funnel_registered UK cohort of 14 Sep', uk, { signups: 1, eligible: 1, fv: 1, fvl: 1, rep: 0 });
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
