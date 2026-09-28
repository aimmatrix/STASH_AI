/**
 * Guards for the staged store-offer-code ledger (U5, 20260928224832).
 * Creators' App Store custom offer codes (redeemed from an apps.apple.com
 * link, never in the app) are attributed from RevenueCat events. The SQL is
 * applied by name through MCP, never from this repo, so this test pins the
 * contract revenuecat-webhook and scripts/creator-promos.mjs code against.
 * The text guards always run; the PGlite smoke executes the SQL when
 * PGLITE_MODULE is set, and REQUIRE_SQL_SMOKE=1 makes a skip a failure.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { storeOfferEvent } from '../supabase/functions/_shared/creatorPromoWebhook';

const MIGRATION_PATH = join(__dirname, '../supabase/migrations/20260928224832_creator_store_codes.sql');
const raw = readFileSync(MIGRATION_PATH, 'utf8');
// Executable SQL only: the header quotes live definitions, verification and rollback.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

function block(start: string, end: string): string {
    const from = sql.indexOf(start);
    expect(from).toBeGreaterThan(-1);
    const to = sql.indexOf(end, from);
    expect(to).toBeGreaterThan(from);
    return sql.slice(from, to);
}
const fnBody = (name: string) => block(`create or replace function public.${name}(`, '$$;');
const viewBody = (name: string) => block(`create view public.${name} `, ';\n');

describe('creator store codes migration', () => {
    it('is staged, applied by name, with a pre-apply smoke, read-only checks and a rollback', () => {
        expect(raw).toMatch(/^-- APPLIED 2026-09-28 to prod/);
        expect(raw).toContain('apply_migration (name: creator_store_codes)');
        expect(raw).toContain('never\n-- `supabase db push`');
        const pre = raw.indexOf('-- ── Before applying: execute this file in PGlite');
        expect(pre).toBeGreaterThan(-1);
        expect(pre).toBeLessThan(raw.indexOf('-- ── Verify after applying (read-only)'));
        expect(raw).toContain('--   REQUIRE_SQL_SMOKE=1 \\');
        expect(raw).toContain('npx jest __tests__/creatorStoreCodesMigration.test.ts');
        for (const drop of [
            'DROP VIEW IF EXISTS public.store_offer_codes_unmatched;',
            'DROP VIEW IF EXISTS public.creator_store_code_report;',
            'DROP FUNCTION IF EXISTS public.register_creator_store_code(text, text, text);',
            'DROP FUNCTION IF EXISTS public.record_store_offer_event(jsonb);',
            'DROP TABLE IF EXISTS public.store_offer_code_events;',
            'DROP TABLE IF EXISTS public.creator_store_codes;',
        ]) expect(raw).toContain(drop);
    });

    it('never touches the in-app creator system', () => {
        for (const name of [
            'creator_promo_codes', 'creator_promo_redemptions', 'creator_subscription_events',
            'confirm_creator_store_promo', 'record_creator_subscription_event', 'creator_promo_report',
            'creator_trial_report', 'creator_trial_outcomes', 'profiles',
        ]) expect(sql).not.toContain(name);
        expect(sql).not.toMatch(/alter table public\.creator_partners|drop |create or replace view/);
        // creator_partners is only read, plus the one insert in register.
        expect(sql.match(/insert into public\.creator_partners/g)).toHaveLength(1);
    });

    it('defines the two tables with the agreed keys and constraints', () => {
        const codes = block('create table public.creator_store_codes (', ');\n');
        expect(codes).toContain('code text primary key');
        expect(codes).toContain("check (code = upper(code) and length(code) between 3 and 64 and code ~ '^[a-z0-9]+$')");
        expect(codes).toContain('creator_id uuid not null references public.creator_partners(id)');
        expect(codes).toContain('apple_offer_reference text unique');
        const events = block('create table public.store_offer_code_events (', ');\n');
        expect(events).toContain('event_id text primary key');
        expect(events).toMatch(/app_user_id text not null/);
        expect(events).not.toMatch(/app_user_id uuid|references auth\.users/);
        expect(events).toContain('original_transaction_id text not null');
        expect(sql).toContain('on public.store_offer_code_events (original_transaction_id, store);');
        expect(sql).toContain('on public.store_offer_code_events (upper(offer_code))');
    });

    it('locks both tables to the service role with RLS on and no policies', () => {
        expect(sql).toContain('alter table public.creator_store_codes enable row level security;');
        expect(sql).toContain('alter table public.store_offer_code_events enable row level security;');
        expect(sql).toContain('revoke all on public.creator_store_codes, public.store_offer_code_events from public, anon, authenticated;');
        expect(sql).not.toContain('create policy');
        expect(sql).not.toMatch(/grant [^;]* to [^;]*\b(anon|authenticated|public)\b/);
    });

    it('makes both functions SECURITY DEFINER with an empty search path, service_role only', () => {
        for (const [name, sig] of [
            ['record_store_offer_event', 'jsonb'],
            ['register_creator_store_code', 'text, text, text'],
        ]) {
            expect(fnBody(name)).toMatch(/security definer\s+set search_path = ''/);
            expect(sql).toContain(`revoke all on function public.${name}(${sig}) from public, anon, authenticated;`);
            const grants = sql.match(new RegExp(`grant execute on function public\\.${name}\\([^)]*\\) to [^;]+;`, 'g'));
            expect(grants).toEqual([`grant execute on function public.${name}(${sig}) to service_role;`]);
        }
    });

    it('records offer-code events and every later event of the same subscription, idempotently', () => {
        const record = fnBody('record_store_offer_event');
        expect(record).toContain('returns boolean');
        expect(record).toMatch(/if v_offer is null and not exists \(\s+select 1\s+from public\.store_offer_code_events e\s+where e\.original_transaction_id = v_otx\s+and e\.store = v_store/);
        expect(record).toContain('on conflict (event_id) do nothing;');
        expect(record).toContain('return v_rows > 0;');
        // Bad input answers false; nothing in the function raises on purpose.
        expect(record).not.toContain('raise');
    });

    it('registers codes upper-cased, reusing the oldest same-name partner, and refuses another creator\'s code', () => {
        const register = fnBody('register_creator_store_code');
        expect(register).toContain('returns uuid');
        expect(register).toContain('v_code     text := upper(btrim(p_code));');
        expect(register).toMatch(/where lower\(btrim\(cp\.name\)\) = lower\(v_name\)\s+order by cp\.created_at, cp\.id\s+limit 1;/);
        expect(register).toContain("values (v_name, 'agreed')");
        expect(register).toContain('already belongs to another creator');
    });

    it('reports PRODUCTION only, first offer code per subscription, one code per subscription', () => {
        const report = viewBody('creator_store_code_report');
        expect(report).toContain('with (security_invoker = true)');
        expect(report).toContain("where environment = 'production'");
        expect(report).toContain('select distinct on (store, original_transaction_id)');
        expect(report).toMatch(/where c\.code = upper\(f\.offer_code\)\s+or c\.apple_offer_reference = f\.offer_code/);
        expect(report).toContain('limit 1');
        for (const col of ['redemptions', 'paid', 'renewed', 'cancelled', 'expired', 'last_event_at']) {
            expect(report).toMatch(new RegExp(`as ${col}\\b`));
        }
        const unmatched = viewBody('store_offer_codes_unmatched');
        expect(unmatched).toContain('with (security_invoker = true)');
        expect(unmatched).toContain("where e.environment = 'production'");
        expect(sql).toContain('revoke all on public.creator_store_code_report, public.store_offer_codes_unmatched from public, anon, authenticated;');
        expect(sql).toContain('grant select on public.creator_store_code_report, public.store_offer_codes_unmatched to service_role;');
    });
});

/**
 * Executes the migration in PGlite (synthetic Postgres, never Supabase).
 * Payloads are built by the real storeOfferEvent from RevenueCat-shaped
 * events, so the TS keys and the SQL keys cannot drift apart.
 *   REQUIRE_SQL_SMOKE=1 PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/creatorStoreCodesMigration.test.ts
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// Mirrors the live creator_partners shape and grants (pulled 2026-09-28).
const STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create table public.creator_partners (
        id uuid primary key default gen_random_uuid(),
        name text not null check (length(trim(name)) between 1 and 120),
        contact text,
        status text not null default 'agreed' check (status in ('prospect','agreed','paused')),
        created_at timestamptz not null default now());
    alter table public.creator_partners enable row level security;
    revoke all on public.creator_partners from public, anon, authenticated;
    grant all on public.creator_partners to service_role;
`;

const DAY = 86400000;
const T0 = Date.parse('2026-10-08T10:00:00Z');
const base = {
    store: 'APP_STORE', environment: 'PRODUCTION', app_user_id: '11111111-1111-4111-8111-111111111111',
    product_id: 'stash_ai_pro_monthly', currency: 'GBP', purchased_at_ms: T0,
};
function ev(id: string, otx: string, type: string, at: number, extra: Record<string, unknown> = {}) {
    const payload = storeOfferEvent({ ...base, id, original_transaction_id: otx, type, event_timestamp_ms: at, ...extra });
    if (!payload) throw new Error(`storeOfferEvent rejected fixture ${id}`);
    return payload;
}
const PAYLOADS = {
    // o1: custom code SARA, free month, then a paid RENEWAL with no offer_code.
    sara: ev('e1', 'o1', 'INITIAL_PURCHASE', T0, { offer_code: 'SARA', period_type: 'TRIAL', price_in_purchased_currency: 0 }),
    saraRenewal: ev('e2', 'o1', 'RENEWAL', T0 + 31 * DAY, { period_type: 'NORMAL', price_in_purchased_currency: 6.99 }),
    // Same original transaction id on the other store, no code: not tracked.
    otherStore: ev('e2p', 'o1', 'RENEWAL', T0 + 31 * DAY, { store: 'PLAY_STORE', price_in_purchased_currency: 6.99 }),
    // An ordinary payer: no code, never seen before.
    unrelated: ev('e3', 'o9', 'RENEWAL', T0, { price_in_purchased_currency: 6.99 }),
    // o2: Apple reports the offer REFERENCE NAME; discounted first month, then unsubscribes.
    reference: ev('e4', 'o2', 'INITIAL_PURCHASE', T0 + DAY, { offer_code: 'Sara Creator Month', price_in_purchased_currency: 2.99 }),
    referenceCancel: ev('e5', 'o2', 'CANCELLATION', T0 + 2 * DAY, { cancel_reason: 'UNSUBSCRIBE', price_in_purchased_currency: 2.99 }),
    // o3: lower-case code on an anonymous RevenueCat id; expires unpaid (the EXPIRATION price is not a charge).
    lower: ev('e6', 'o3', 'INITIAL_PURCHASE', T0 + 3 * DAY, { offer_code: 'sara', app_user_id: '$RCAnonymousID:abc', price_in_purchased_currency: 0 }),
    lowerExpired: ev('e7', 'o3', 'EXPIRATION', T0 + 34 * DAY, { app_user_id: '$RCAnonymousID:abc', price_in_purchased_currency: 6.99 }),
    // o4: sandbox redemption: stored, never counted.
    sandbox: ev('e8', 'o4', 'INITIAL_PURCHASE', T0, { offer_code: 'SARA', environment: 'SANDBOX', price_in_purchased_currency: 0 }),
    // o5: first offer code is the promo-end offer; a later SARA does not re-attribute it.
    stay: ev('e9', 'o5', 'INITIAL_PURCHASE', T0 + 5 * DAY, { offer_code: 'STAYWITHSTASH', price_in_purchased_currency: 3.99 }),
    stayLaterSara: ev('e10', 'o5', 'PRODUCT_CHANGE', T0 + 6 * DAY, { offer_code: 'SARA', price_in_purchased_currency: 3.99 }),
};

const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const P = JSON.parse(process.env.PAYLOADS);
const db = new PGlite();
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const record = async (p) => (await q('select public.record_store_offer_event($1::jsonb) as ok', [p === undefined ? null : JSON.stringify(p)]))[0].ok;
const register = async (name, code, ref) =>
    (await q('select public.register_creator_store_code($1, $2, $3) as id', [name, code, ref ?? null]))[0].id;
const eventIds = async () => (await q('select event_id from public.store_offer_code_events order by event_id')).map((r) => r.event_id);
const report = async () => Object.fromEntries((await q(
    'select code, creator, redemptions, paid, renewed, cancelled, expired, last_event_at from public.creator_store_code_report'))
    .map((r) => [r.code, r]));
const unmatched = async () => (await q(
    'select offer_code, store, subscriptions, events from public.store_offer_codes_unmatched order by offer_code collate "C"'));
const denied = /permission denied/;
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    assert.equal((await q("select count(*)::int as n from pg_policies where tablename in ('creator_store_codes','store_offer_code_events')"))[0].n, 0);

    // ── register: reuse the OLDEST same-name partner, else create one ──
    await db.query("insert into public.creator_partners (name, status, created_at) values ('Maya', 'prospect', '2026-09-01'), (' maya ', 'agreed', '2026-09-20')");
    const mayaOldest = (await q("select id from public.creator_partners where created_at = '2026-09-01'"))[0].id;
    assert.equal(await register('MAYA', 'maya'), mayaOldest);
    const sara = await register('  Sara ', ' sara ');
    assert.equal((await q('select name, status from public.creator_partners where id = $1', [sara]))[0].name, 'Sara');
    assert.equal((await q('select status from public.creator_partners where id = $1', [sara]))[0].status, 'agreed');
    assert.equal(await register('SARA', 'SARA'), sara, 're-running for the same creator is a no-op');
    assert.equal((await q("select count(*)::int as n from public.creator_partners where lower(btrim(name)) = 'sara'"))[0].n, 1);
    assert.deepEqual(await q("select code, apple_offer_reference from public.creator_store_codes where code = 'SARA'"),
        [{ code: 'SARA', apple_offer_reference: null }]);
    await assert.rejects(register('Maya', 'SARA'), /already belongs to another creator/);
    await assert.rejects(register('Nobody', 'SARA'), /already belongs to another creator/);
    assert.equal((await q("select count(*)::int as n from public.creator_partners where name = 'Nobody'"))[0].n, 0, 'a refused code creates no partner');
    await assert.rejects(register('Sara', 'SA'), /3-64 characters/);
    await assert.rejects(register('Sara', 'SA-RA'), /3-64 characters/);
    await assert.rejects(register('', 'SARA2'), /1-120 characters/);
    await assert.rejects(register(null, 'SARA2'), /1-120 characters/);
    // A reference may not collide with another code, nor a code with another reference.
    await register('Joe', 'JOE', 'joeoffer');
    await assert.rejects(register('Kim', 'JOEOFFER'), /equals the offer reference/);
    await assert.rejects(register('Kim', 'KIM', 'maya'), /would also match store code MAYA/);
    await assert.rejects(register('Kim', 'KIM', 'joeoffer'), /would also match store code JOE/);

    // ── record_store_offer_event ──
    assert.equal(await record(P.sara), true, 'offer-code event recorded');
    assert.equal(await record(P.sara), false, 'duplicate event_id ignored');
    assert.equal(await record({ ...P.sara, offer_code: 'OTHER' }), false, 'redelivery never overwrites');
    assert.equal(await record(P.saraRenewal), true, 'no-code RENEWAL of a code-started subscription recorded');
    assert.equal(await record(P.otherStore), false, 'same id on another store is a different subscription');
    assert.equal(await record(P.unrelated), false, 'unrelated no-code event ignored');
    for (const p of Object.values(P).slice(4)) assert.equal(await record(p), true, p.event_id);
    assert.deepEqual(await eventIds(), ['e1', 'e10', 'e2', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9']);
    assert.equal((await q("select app_user_id from public.store_offer_code_events where event_id = 'e6'"))[0].app_user_id, '$RCAnonymousID:abc');
    assert.deepEqual(await q("select price::text as price, currency, period_type, offer_code from public.store_offer_code_events where event_id = 'e2'"),
        [{ price: '6.99', currency: 'GBP', period_type: 'NORMAL', offer_code: null }]);

    // Bad input answers false and never raises.
    for (const bad of [
        undefined, [], 'x', {}, { ...P.sara, event_id: 'b1', store: 'STRIPE' }, { ...P.sara, event_id: '' },
        { ...P.sara, event_id: 'b2', event_at: 'not a date' }, { ...P.sara, event_id: 'b3', event_at: 1700000000000 },
        { ...P.sara, event_id: 'b4', purchased_at: 'soon' }, { ...P.sara, event_id: 'b5', app_user_id: null },
        { ...P.sara, event_id: 'b6', environment: '  ' }, { ...P.sara, event_id: 7 },
        { ...P.sara, event_id: 'b7', original_transaction_id: '' },
    ]) assert.equal(await record(bad), false, JSON.stringify(bad));
    assert.equal(await record({ ...P.sara, event_id: 'b8', price: '9.99', offer_code: '  ' , original_transaction_id: 'o1' }), true,
        'a non-numeric price is dropped, a blank code is none, the subscription is still tracked');
    assert.deepEqual(await q("select price, offer_code from public.store_offer_code_events where event_id = 'b8'"), [{ price: null, offer_code: null }]);
    await db.query("delete from public.store_offer_code_events where event_id = 'b8'");

    // ── report before the reference is registered ──
    let r = await report();
    assert.deepEqual(Object.keys(r).sort(), ['JOE', 'MAYA', 'SARA']);
    assert.deepEqual({ ...r.SARA, last_event_at: undefined }, { code: 'SARA', creator: 'Sara', redemptions: 2, paid: 1, renewed: 1,
        cancelled: 0, expired: 1, last_event_at: undefined });
    assert.equal(new Date(r.SARA.last_event_at).toISOString(), P.lowerExpired.event_at);
    assert.deepEqual({ ...r.MAYA, last_event_at: null }, { code: 'MAYA', creator: 'Maya', redemptions: 0, paid: 0, renewed: 0,
        cancelled: 0, expired: 0, last_event_at: null });
    assert.deepEqual(await unmatched(), [
        { offer_code: 'STAYWITHSTASH', store: 'APP_STORE', subscriptions: 1, events: 1 },
        { offer_code: 'Sara Creator Month', store: 'APP_STORE', subscriptions: 1, events: 1 },
    ]);

    // ── the first-redemption check: Apple sent the reference name, so register it ──
    assert.equal(await register('sara', 'SARA', 'Sara Creator Month'), sara);
    assert.equal(await register('Sara', 'SARA'), sara, 'a re-run without --offer-ref keeps the reference');
    assert.equal((await q("select apple_offer_reference from public.creator_store_codes where code = 'SARA'"))[0].apple_offer_reference, 'Sara Creator Month');
    r = await report();
    assert.deepEqual({ ...r.SARA, last_event_at: undefined }, { code: 'SARA', creator: 'Sara', redemptions: 3, paid: 2, renewed: 1,
        cancelled: 1, expired: 1, last_event_at: undefined });
    assert.deepEqual(await unmatched(), [{ offer_code: 'STAYWITHSTASH', store: 'APP_STORE', subscriptions: 1, events: 1 }]);

    // ── grants: nobody but service_role ──
    for (const role of ['anon', 'authenticated']) {
        await db.exec('set role ' + role);
        for (const text of [
            'select * from public.creator_store_codes', 'select * from public.store_offer_code_events',
            'select * from public.creator_store_code_report', 'select * from public.store_offer_codes_unmatched',
            'select public.record_store_offer_event(null)', "select public.register_creator_store_code('x', 'XYZ')",
        ]) await assert.rejects(q(text), denied, role + ': ' + text);
        await db.exec('reset role');
    }
    await db.exec('set role service_role');
    assert.equal((await report()).SARA.redemptions, 3);
    assert.equal((await unmatched()).length, 1);
    assert.equal(await record({ ...P.saraRenewal, event_id: 'e11', event_at: new Date(Date.parse(P.saraRenewal.event_at) + 31 * 86400000).toISOString() }), true);
    const tom = await register('Tom', 'TOM');
    await db.exec('reset role');
    assert.equal((await q('select status from public.creator_partners where id = $1', [tom]))[0].status, 'agreed');
    console.log('PASS creator-store-codes migration smoke');
} finally {
    await db.close();
}
`;

describeDb('creator store codes migration (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir (npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite) '
                + 'and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATH,
                STUB_SQL,
                PAYLOADS: JSON.stringify(PAYLOADS),
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS creator-store-codes migration smoke');
    }, 120_000);
});
