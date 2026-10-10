/**
 * scripts/ops/payer-report: classification of every Pro-signal account and the
 * normalised MRR, on fixtures built from the 10 Oct 2026 data pack
 * (stash-data-2026-10/s1-billing: profiles-pro-signals.tsv + the RevenueCat
 * dashboard). The pack's RevenueCat facts: 4 active subscriptions, GBP 25 MRR,
 * 0 trials; renewals GBP 6.99 / 5.34-5.55 (an NGN storefront) / 6.99; one expired.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    buildReport, classifyAccount, DEFAULT_FX_TO_GBP, monthlyGbp, normaliseRow, parseMirrorText, parseRevenueCatCsv,
    parseWhen, renderReport, splitCsvLine, type SignalRow,
} from '../scripts/ops/lib/payerClassification';

const NOW = Date.parse('2026-10-10T12:00:00Z');
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');
const rows: SignalRow[] = JSON.parse(fixture('payer-signals-2026-10-10.json')).map(normaliseRow);
const byUid = (r: { accounts: { uid: string }[] }, uid: string) => r.accounts.find(a => a.uid === uid) as any;
// RevenueCat ids in the CSV fixture are masked; map them to the pack's hashed uids.
const RC_TO_UID: Record<string, string> = {
    'rc-a4fc': '2c5e43fb8c', 'rc-3a3f': 'e23f56faa7', 'rc-04ba': 'ab767c80d5', 'rc-0f8d': '9763a5c60f',
};

describe('the 10 Oct data pack, database markers only', () => {
    const report = buildReport(rows, { now: NOW });

    test('4 real accounts look paid, none is verified, MRR is the normalised sum', () => {
        expect(report.classes.paid).toEqual({ all: 4, real: 4, internal: 0 });
        expect(report.paid).toEqual({ verified: 0, db_markers_only: 4, real_verified: 0, real_unverified: 4 });
        // 6.99 + 6.99 + NGN 9,900 x 0.00055 + 44.99 / 12
        expect(report.mrr_gbp).toEqual({ verified: 0, unverified: 23.18, total_real: 23.18, internal_excluded: 0 });
    });

    test('the NGN row is a live monthly subscription priced from its own currency, not GBP 9,900', () => {
        const ngn = byUid(report, 'e23f56faa7');
        expect(ngn.class).toBe('paid');
        expect(ngn.mrr_gbp).toBe(5.45);
        expect(ngn.mrr_basis).toBe('9900 NGN monthly x 0.00055');
    });

    test('the yearly plan counts as one twelfth', () => {
        const yearly = byUid(report, '06230bf29f');
        expect(yearly.mrr_gbp).toBe(3.75);
        expect(yearly.mrr_basis).toBe('44.99 GBP yearly / 12');
        expect(yearly.flags).toContain('pro_plan is null on an account with a store subscription');
    });

    test('4 stale mirror rows (due dates in Jun-Aug, not Pro) are "expired but still flagged"', () => {
        const stale = ['eeb78ec4a3', '9763a5c60f', '41f25fd723', '92f5d882af'].map(u => byUid(report, u));
        for (const a of stale) {
            expect(a.class).toBe('expired_but_still_flagged');
            expect(a.mrr_gbp).toBe(0);
            expect(a.flags).toContain('stale mirror row (due date has passed)');
        }
        expect(report.classes.expired_but_still_flagged.real).toBe(4);
    });

    test('948d4f83c5: Pro flag with no source is "unexplained", with the reasons spelled out', () => {
        const a = byUid(report, '948d4f83c5');
        expect(a.class).toBe('unexplained');
        expect(a.mrr_gbp).toBe(0);
        expect(a.flags).toEqual(expect.arrayContaining([
            "tier='free' on a Pro account (tier is not maintained; ignore it)",
            'no period end: the nightly stale-Pro job never expires this flag',
        ]));
        expect(a.flags.join(' ')).toMatch(/status 'inactive'/);
    });

    test('a running referral window is promotional, not paid; internal accounts never count', () => {
        expect(byUid(report, 'a63c8bd20f').class).toBe('promotional_or_gifted');
        expect(report.classes.unexplained).toEqual({ all: 4, real: 1, internal: 3 });
        expect(report.mrr_gbp.internal_excluded).toBe(0);
    });

    test('every tier=free payer is flagged, whatever the class', () => {
        const flagged = new Set(report.flags.filter(f => f.flag.startsWith("tier='free'")).map(f => f.uid));
        for (const u of ['ab767c80d5', '2c5e43fb8c', 'e23f56faa7', '06230bf29f']) expect(flagged.has(u)).toBe(true);
    });
});

describe('with the RevenueCat export', () => {
    const csv = parseRevenueCatCsv(fixture('revenuecat-export-2026-10-10.csv'), id => RC_TO_UID[id]);
    const report = buildReport(rows, { now: NOW, revenuecat: csv, rcMrrGbp: 25, rcActiveSubscriptions: 4 });

    test('three monthly payers become verified at the price RevenueCat actually charged', () => {
        expect(report.paid.real_verified).toBe(3);
        expect(byUid(report, 'ab767c80d5')).toMatchObject({ class: 'paid', evidence: 'revenuecat', verified: true, mrr_gbp: 6.99 });
        expect(byUid(report, 'e23f56faa7')).toMatchObject({ class: 'paid', evidence: 'revenuecat', verified: true, mrr_gbp: 5.55 });
    });

    test('the yearly plan (not in the export) stays unverified, and the totals say so', () => {
        expect(byUid(report, '06230bf29f')).toMatchObject({ class: 'paid', verified: false, evidence: 'db_markers' });
        expect(report.mrr_gbp.verified).toBe(19.53);
        expect(report.mrr_gbp.unverified).toBe(3.75);
        expect(report.comparison).toEqual({ revenuecat_mrr_gbp: 25, revenuecat_active_subscriptions: 4, delta_gbp: -1.72 });
    });

    test('a lapsed subscription whose bill row survived is flagged as a stale mirror', () => {
        const a = byUid(report, '9763a5c60f');
        expect(a).toMatchObject({ class: 'expired_but_still_flagged', evidence: 'revenuecat' });
        expect(a.flags.join(' ')).toMatch(/stale mirror row/);
    });
});

describe('classification rules', () => {
    const fx = DEFAULT_FX_TO_GBP;
    const base: SignalRow = { uid: 'u', is_pro: true, sub_status: 'active', sub_expires: '2026-11-03T00:00:00Z' };
    const cls = (row: Partial<SignalRow>, ctx: object = {}) => classifyAccount({ ...base, ...row }, { now: NOW, fx, ...ctx });

    test('sandbox: only sandbox events, or a sandbox row in the export', () => {
        expect(cls({}, { webhook: { uid: 'u', production_events: 0, sandbox_events: 3 } })).toMatchObject({ class: 'sandbox', verified: true });
        expect(cls({}, { webhook: { uid: 'u', production_events: 1, sandbox_events: 3 } }).class).not.toBe('sandbox');
        expect(cls({}, { revenuecat: { uid: 'u', status: 'active', sandbox: true } }).class).toBe('sandbox');
    });

    test('trial: store evidence or the export says so, and a trial is worth GBP 0 MRR', () => {
        const t = cls({ ev_store: 'app_store', ev_period_type: 'trial', ev_paid: false, ev_active_until: '2026-10-15T00:00:00Z' });
        expect(t).toMatchObject({ class: 'trial', verified: true, mrr_gbp: 0 });
        expect(cls({}, { revenuecat: { uid: 'u', status: 'trial' } }).class).toBe('trial');
    });

    test('store evidence: a paid production period is paid and verified even with no mirror row', () => {
        const p = cls({ ev_store: 'app_store', ev_period_type: 'normal', ev_paid: true, ev_active_until: '2026-11-03T00:00:00Z',
            mirror_amount: 6.99, mirror_currency: 'GBP', mirror_frequency: 'monthly', mirror_next_due: '2026-11-03' });
        expect(p).toMatchObject({ class: 'paid', evidence: 'store', verified: true, mrr_gbp: 6.99 });
    });

    test('RevenueCat promotional entitlement is gifted, never paid', () => {
        expect(cls({}, { revenuecat: { uid: 'u', status: 'active', store: 'promotional' } })).toMatchObject({ class: 'promotional_or_gifted', verified: true, mrr_gbp: 0 });
    });

    test('a mirror row beside a running free window does not prove payment', () => {
        const a = cls({ referral_until: '2026-10-15T00:00:00Z', mirror_amount: 6.99, mirror_currency: 'GBP', mirror_frequency: 'monthly', mirror_next_due: '2026-10-18' });
        expect(a).toMatchObject({ class: 'promotional_or_gifted', verified: false, mrr_gbp: 0 });
    });

    test('a creator gift window that is still running is promotional', () => {
        expect(cls({ creator_until: '2026-10-17T00:00:00Z' }).class).toBe('promotional_or_gifted');
        // ...and once it has ended it explains nothing.
        expect(cls({ creator_until: '2026-10-01T00:00:00Z' }).class).toBe('unexplained');
    });

    test('expired-but-still-flagged: is_pro with a period end in the past', () => {
        expect(cls({ sub_expires: '2026-10-01T00:00:00Z' })).toMatchObject({ class: 'expired_but_still_flagged', verified: false });
    });

    test('the webhook says the subscription expired, yet is_pro is still on', () => {
        const a = cls({ sub_expires: '2026-11-03T00:00:00Z' }, { webhook: {
            uid: 'u', production_events: 4, sandbox_events: 0, last_event_type: 'EXPIRATION',
            last_event_at: '2026-10-09T04:27:00Z', last_expiry_event_at: '2026-10-09T04:27:00Z' } });
        expect(a).toMatchObject({ class: 'expired_but_still_flagged', evidence: 'webhook', verified: true });
    });

    test('RevenueCat active but profiles.is_pro false is paid, with the gap flagged', () => {
        const a = cls({ is_pro: false, sub_status: 'inactive' }, { revenuecat: { uid: 'u', status: 'active', price: 6.99, currency: 'GBP', frequency: 'monthly' } });
        expect(a).toMatchObject({ class: 'paid', verified: true, mrr_gbp: 6.99 });
        expect(a.flags.join(' ')).toMatch(/webhook\/sync gap/);
    });

    test('a billing-retry subscription is still paid, and says the revenue is at risk', () => {
        const a = cls({}, { revenuecat: { uid: 'u', status: 'billing_issue', price: 6.99, currency: 'GBP', frequency: 'monthly' } });
        expect(a).toMatchObject({ class: 'paid', mrr_gbp: 6.99 });
        expect(a.flags).toContain('billing issue: revenue at risk');
    });

    test('a non-Pro account with no signal is "none"', () => {
        expect(cls({ is_pro: false, sub_status: 'inactive', sub_expires: null }).class).toBe('none');
    });

    test('exact period-end boundary: ended at "now" is no longer active', () => {
        expect(cls({ sub_expires: new Date(NOW).toISOString() }).class).toBe('expired_but_still_flagged');
        expect(cls({ sub_expires: new Date(NOW + 1).toISOString() }).class).toBe('unexplained');
    });
});

describe('MRR arithmetic and FX', () => {
    test('annual / 12, monthly as is, currencies through the stated rates', () => {
        expect(monthlyGbp(44.99, 'GBP', 'yearly', DEFAULT_FX_TO_GBP)?.value).toBe(3.75);
        expect(monthlyGbp(6.99, 'GBP', 'monthly', DEFAULT_FX_TO_GBP)?.value).toBe(6.99);
        expect(monthlyGbp(9900, 'NGN', 'monthly', DEFAULT_FX_TO_GBP)?.value).toBe(5.45);
        expect(monthlyGbp(9900, 'NGN', 'monthly', { ...DEFAULT_FX_TO_GBP, NGN: 0.00056 })?.value).toBe(5.54);
    });

    test('an unknown currency, zero or missing price is not guessed', () => {
        expect(monthlyGbp(10, 'XYZ', 'monthly', DEFAULT_FX_TO_GBP)).toBeNull();
        expect(monthlyGbp(0, 'GBP', 'monthly', DEFAULT_FX_TO_GBP)).toBeNull();
        expect(monthlyGbp(null, 'GBP', 'monthly', DEFAULT_FX_TO_GBP)).toBeNull();
        const r = buildReport([{ uid: 'x', is_pro: true, sub_status: 'active', sub_expires: '2026-11-03T00:00:00Z',
            mirror_amount: 10, mirror_currency: 'XYZ', mirror_frequency: 'monthly', mirror_next_due: '2026-11-03' }], { now: NOW });
        expect(r.accounts[0].flags.join(' ')).toMatch(/no usable price\/currency/);
    });
});

describe('inputs', () => {
    test('anonymous sessions are excluded, not counted', () => {
        const r = buildReport([{ uid: 'a', anon: true, is_pro: true }, { uid: 'b', is_pro: false }], { now: NOW });
        expect(r.excluded_anonymous).toBe(1);
        expect(r.accounts_considered).toBe(1);
    });

    test('Postgres timestamp text and plain dates parse; garbage does not become a date', () => {
        expect(parseWhen('2026-10-15 00:00:00+00')).toBe(Date.parse('2026-10-15T00:00:00Z'));
        expect(parseWhen('2026-10-15')).toBe(Date.parse('2026-10-15T00:00:00Z'));
        expect(parseWhen('2026-10-15T01:30:00.123456+01:00')).toBe(Date.parse('2026-10-15T00:30:00.123Z'));
        expect(parseWhen('not a date')).toBeNull();
        expect(parseWhen('')).toBeNull();
        expect(parseWhen(null)).toBeNull();
    });

    test('the pack TSV text form of the mirror row parses', () => {
        expect(parseMirrorText('9900 NGN monthly next=2026-10-20 created=2026-06-19')).toEqual({
            mirror_amount: 9900, mirror_currency: 'NGN', mirror_frequency: 'monthly',
            mirror_next_due: '2026-10-20', mirror_created: '2026-06-19',
        });
        expect(parseMirrorText('')).toEqual({});
        expect(normaliseRow({ uid: 'x', is_pro: 'true', stash_pro_mirror_rows: '44.99 GBP yearly next=2027-05-13 created=2026-07-29' }))
            .toMatchObject({ is_pro: true, mirror_amount: 44.99, mirror_frequency: 'yearly' });
    });

    test('CSV: quoted commas, header aliases, ids hashed and never kept, unknown statuses ignored by classification', () => {
        expect(splitCsvLine('a,"b,c",d,"e ""q"""')).toEqual(['a', 'b,c', 'd', 'e "q"']);
        const parsed = parseRevenueCatCsv(
            'Customer ID,Store,Product,Subscription Status,Environment,Expiry,Revenue,Currency\n' +
            '00000000-0000-4000-8000-000000000001,APP_STORE,stash_ai_pro_yearly,In Trial,production,2026-10-12,0,GBP\n' +
            '00000000-0000-4000-8000-000000000002,PLAY_STORE,stash_ai_pro_monthly,Active,sandbox,2026-10-12,6.99,GBP\n' +
            '00000000-0000-4000-8000-000000000003,APP_STORE,stash_ai_pro_monthly,???,production,,,\n',
            id => `h${id.slice(-1)}`,
        );
        expect(parsed.map(p => [p.uid, p.status, p.sandbox, p.frequency, p.store])).toEqual([
            ['h1', 'trial', false, 'yearly', 'app_store'],
            ['h2', 'active', true, 'monthly', 'play_store'],
            ['h3', 'unknown', false, 'monthly', 'app_store'],
        ]);
        expect(() => parseRevenueCatCsv('store,status\napp_store,active', id => id)).toThrow(/app_user_id/);
    });

    test('the printed report never contains a raw user id', () => {
        const text = renderReport(buildReport(rows, { now: NOW }));
        expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
        expect(text).toContain('MRR (GBP, normalised): verified 0.00 + unverified 23.18 = 23.18');
        expect(text).toContain('FX to GBP (assumptions');
    });
});

const nodeMajor = Number(process.versions.node.split('.')[0]);
(nodeMajor >= 22 ? describe : describe.skip)('the CLI (node scripts/ops/payer-report.ts)', () => {
    const run = (...extra: string[]) => execFileSync(process.execPath, ['--no-warnings', join(__dirname, '../scripts/ops/payer-report.ts'),
        join(__dirname, 'fixtures/payer-signals-2026-10-10.json'), '--now', '2026-10-10T12:00:00Z', ...extra], { encoding: 'utf8' });

    test('prints the text report and the --json report from the same fixture', () => {
        expect(run()).toContain('Paying (real): 0 verified, 4 on DB markers only');
        const json = JSON.parse(run('--json', '--rc-mrr', '25', '--rc-subs', '4', '--fx', 'NGN=0.00056'));
        expect(json.mrr_gbp.total_real).toBe(23.27);
        expect(json.comparison.delta_gbp).toBe(-1.73);
    });
});

describe('RevenueCat facts from a live production-aware lookup (scripts/ops/rc-reconcile.ts)', () => {
    const { revenueCatFactsFromState } = require('../scripts/ops/lib/payerClassification');
    const prod = { isPro: true, expiresAt: '2026-11-03T00:00:00Z', productId: 'stash_ai_pro_monthly', environment: 'production' as const,
        sandboxIgnored: false, evidence: { store: 'app_store', product_id: 'stash_ai_pro_monthly', period_type: 'normal', paid: true, active_until: '2026-11-03T00:00:00Z' } };

    test('production monthly -> active, store known, price unknown so MRR comes from the bill row', () => {
        const f = revenueCatFactsFromState('2c5e43fb8c', prod, NOW);
        expect(f).toMatchObject({ uid: '2c5e43fb8c', status: 'active', store: 'app_store', frequency: 'monthly', price: null });
        const report = buildReport(rows, { now: NOW, revenuecat: [f] });
        expect(byUid(report, '2c5e43fb8c')).toMatchObject({ class: 'paid', evidence: 'revenuecat', verified: true, mrr_gbp: 6.99 });
    });

    test('trial, yearly, lifetime, promotional, sandbox, ignored sandbox, expired, unknown', () => {
        expect(revenueCatFactsFromState('u', { ...prod, evidence: { ...prod.evidence!, period_type: 'trial', paid: false } }, NOW).status).toBe('trial');
        expect(revenueCatFactsFromState('u', { ...prod, productId: 'stash_ai_pro_yearly' }, NOW).frequency).toBe('yearly');
        expect(revenueCatFactsFromState('u', { ...prod, productId: 'stash_ai_pro_lifetime', expiresAt: null }, NOW).frequency).toBe('lifetime');
        expect(revenueCatFactsFromState('u', { ...prod, environment: 'promotional', evidence: null }, NOW)).toMatchObject({ store: 'promotional' });
        expect(revenueCatFactsFromState('u', { ...prod, environment: 'sandbox', evidence: null }, NOW)).toMatchObject({ sandbox: true, status: 'active' });
        expect(revenueCatFactsFromState('u', { isPro: false, expiresAt: null, productId: null, environment: null, sandboxIgnored: true, evidence: null }, NOW))
            .toMatchObject({ sandbox: true, status: 'expired' });
        expect(revenueCatFactsFromState('u', { isPro: false, expiresAt: '2026-10-08T00:00:00Z', productId: 'stash_ai_pro_monthly', environment: null, sandboxIgnored: false, evidence: null }, NOW).status).toBe('expired');
        expect(revenueCatFactsFromState('u', { isPro: false, expiresAt: null, productId: null, environment: null, sandboxIgnored: false, evidence: null }, NOW).status).toBe('unknown');
    });

    test('promotional and sandbox are never counted as revenue', () => {
        const promo = revenueCatFactsFromState('2c5e43fb8c', { ...prod, environment: 'promotional', evidence: null }, NOW);
        expect(byUid(buildReport(rows, { now: NOW, revenuecat: [promo] }), '2c5e43fb8c')).toMatchObject({ class: 'promotional_or_gifted', mrr_gbp: 0 });
        const sandbox = revenueCatFactsFromState('2c5e43fb8c', { ...prod, environment: 'sandbox', evidence: null }, NOW);
        expect(byUid(buildReport(rows, { now: NOW, revenuecat: [sandbox] }), '2c5e43fb8c')).toMatchObject({ class: 'sandbox', mrr_gbp: 0 });
    });
});
