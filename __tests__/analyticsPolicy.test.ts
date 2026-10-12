/**
 * __tests__/analyticsPolicy.test.ts
 *
 * Guards lib/analyticsPolicy.ts, the pure rules every analytics event obeys
 * (final_design.md §A.1, §B.5): bands, currency_iso, the calendar-day logging
 * delay (DST-safe), the queue-age bucket, the closed error_code vocabulary (no
 * input text ever comes back out), the legacy sanitiser (one test per rule,
 * UUIDs never redacted) and the violation sink.
 *
 * Local-day buckets are asserted in Europe/London, where the clocks change; jest
 * runs in UTC otherwise.
 */
process.env.TZ = 'Europe/London';

import { randomUUID } from 'crypto';
import { FunctionsFetchError, FunctionsRelayError } from '@supabase/supabase-js';

// lib/analytics.ts (imported only for the amountBand parity check) constructs a
// real PostHog client at import time; mocked so nothing native loads.
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));

import { amountBand as legacyAmountBand } from '../lib/analytics';
import {
    ERROR_CODES,
    FORBIDDEN_KEYS,
    LEGACY_EXEMPTIONS,
    RESERVED_PROP_NAMES,
    amountBand,
    countBand,
    currencyIso,
    errorCode,
    getPolicyViolations,
    isReservedPropName,
    isUuid,
    logDelayBucket,
    purchaseErrorCode,
    queueAgeBucket,
    recordPolicyViolation,
    resetPolicyViolations,
    safeEmit,
    sanitizeProps,
} from '../lib/analyticsPolicy';

beforeEach(() => {
    resetPolicyViolations();
});

function rules(): string[] {
    return getPolicyViolations().map((v) => v.rule);
}

describe('countBand', () => {
    it.each([
        [0, '0'],
        [0.5, '0'],
        [-3, '0'],
        [NaN, '0'],
        [Infinity, '0'],
        [1, '1'],
        [1.9, '1'],
        [2, '2-5'],
        [5, '2-5'],
        [6, '6-20'],
        [20, '6-20'],
        [21, '21+'],
        [5000, '21+'],
    ])('%p -> %p', (n, band) => {
        expect(countBand(n)).toBe(band);
    });
});

describe('amountBand', () => {
    it.each([
        [0, '0'],
        [9.99, '<10'],
        [10, '10-50'],
        [49.99, '10-50'],
        [50, '50-100'],
        [99.99, '50-100'],
        [100, '100-500'],
        [499.99, '100-500'],
        [500, '500+'],
        [-12, '10-50'],
    ])('%p -> %p, identical to lib/analytics.ts amountBand', (n, band) => {
        expect(amountBand(n)).toBe(band);
        expect(amountBand(n)).toBe(legacyAmountBand(n));
    });
});

describe('currencyIso', () => {
    it.each([
        ['£', 'GBP'],
        ['$', 'USD'],
        ['€', 'EUR'],
        ['₦', 'NGN'],
        ['GBP', 'GBP'],
        ['ngn', 'NGN'],
        [' usd ', 'USD'],
        ['US$', undefined],
        ['GBPX', undefined],
        ['£5', undefined],
        ['', undefined],
        ['   ', undefined],
        [null, undefined],
        [undefined, undefined],
    ])('%p -> %p', (input, iso) => {
        expect(currencyIso(input)).toBe(iso);
    });
});

describe('logDelayBucket (Europe/London calendar days)', () => {
    const noon = new Date('2026-10-10T12:00:00Z');

    it.each([
        ['2026-10-10', 'same_day'],
        ['2026-10-09', '1d'],
        ['2026-10-08', '2_7d'],
        ['2026-10-03', '2_7d'],
        ['2026-10-02', '8_30d'],
        ['2026-09-10', '8_30d'],
        ['2026-09-09', '31d_plus'],
        ['2025-01-01', '31d_plus'],
        ['2026-10-11', 'future'],
    ])('%s at 2026-10-10 noon -> %s', (key, bucket) => {
        expect(logDelayBucket(key, noon)).toBe(bucket);
    });

    it.each([['garbage'], ['2026-02-30'], ['2026-10-10T00:00:00Z'], ['26-10-10'], [''], [null], [undefined]])(
        '%p -> unknown',
        (key) => {
            expect(logDelayBucket(key as string | null | undefined, noon)).toBe('unknown');
        },
    );

    it('an invalid `now` gives unknown instead of throwing', () => {
        expect(logDelayBucket('2026-10-10', new Date('nope'))).toBe('unknown');
    });

    it('uses the LOCAL day: 23:30 UTC on the 24th is already the 25th in BST', () => {
        expect(logDelayBucket('2026-10-24', new Date('2026-10-24T23:30:00Z'))).toBe('1d');
        expect(logDelayBucket('2026-10-25', new Date('2026-10-24T23:30:00Z'))).toBe('same_day');
    });

    it('autumn clock change (2026-10-25): one day before is 1d on both sides of 01:00 UTC', () => {
        const before = new Date('2026-10-25T00:30:00Z'); // 01:30 BST
        const after = new Date('2026-10-25T02:30:00Z'); // 02:30 GMT
        expect(before.getTimezoneOffset()).not.toBe(after.getTimezoneOffset());
        expect(logDelayBucket('2026-10-24', before)).toBe('1d');
        expect(logDelayBucket('2026-10-24', after)).toBe('1d');
        expect(logDelayBucket('2026-10-18', after)).toBe('2_7d');
        expect(logDelayBucket('2026-10-17', after)).toBe('8_30d');
    });

    it('spring clock change (2027-03-28): one day before is 1d on both sides of 01:00 UTC', () => {
        const before = new Date('2027-03-28T00:30:00Z'); // 00:30 GMT
        const after = new Date('2027-03-28T01:30:00Z'); // 02:30 BST
        expect(before.getTimezoneOffset()).not.toBe(after.getTimezoneOffset());
        expect(logDelayBucket('2027-03-27', before)).toBe('1d');
        expect(logDelayBucket('2027-03-27', after)).toBe('1d');
        expect(logDelayBucket('2027-03-28', after)).toBe('same_day');
    });
});

describe('queueAgeBucket', () => {
    it.each([
        [0, 'lt_1m'],
        [59_999, 'lt_1m'],
        [60_000, '1_10m'],
        [599_999, '1_10m'],
        [600_000, '10_60m'],
        [3_599_999, '10_60m'],
        [3_600_000, '1_6h'],
        [21_599_999, '1_6h'],
        [21_600_000, '6_24h'],
        [86_399_999, '6_24h'],
        [86_400_000, '1_7d'],
        [604_799_999, '1_7d'],
        [604_800_000, '7d_plus'],
        [-1, 'unknown'],
        [NaN, 'unknown'],
        [Infinity, 'unknown'],
        [null, 'unknown'],
        [undefined, 'unknown'],
    ])('%p ms -> %p', (ms, bucket) => {
        expect(queueAgeBucket(ms as number | null | undefined)).toBe(bucket);
    });
});

/** What fetch rejects with when its AbortSignal fires (timeout or user abort). */
function abortError(): Error {
    const e = new Error('Aborted');
    e.name = 'AbortError';
    return e;
}

describe('errorCode', () => {
    it.each<[string, unknown, { error_code: string; error_status?: number }]>([
        ['HTTP 401', { status: 401 }, { error_code: 'auth', error_status: 401 }],
        ['FunctionsHttpError context 503', { context: { status: 503 } }, { error_code: 'server', error_status: 503 }],
        ['statusCode 500', { statusCode: 500 }, { error_code: 'server', error_status: 500 }],
        ['HTTP 400', { status: 400 }, { error_code: 'bad_request', error_status: 400 }],
        ['HTTP 422', { status: 422 }, { error_code: 'bad_request', error_status: 422 }],
        ['HTTP 402', { status: 402 }, { error_code: 'pro_required', error_status: 402 }],
        ['HTTP 403', { status: 403 }, { error_code: 'permission', error_status: 403 }],
        ['HTTP 404', { status: 404 }, { error_code: 'not_found', error_status: 404 }],
        ['HTTP 409', { status: 409 }, { error_code: 'conflict', error_status: 409 }],
        ['HTTP 429', { status: 429 }, { error_code: 'rate_limited', error_status: 429 }],
        ['status wins over pg code', { status: 409, code: '23514' }, { error_code: 'conflict', error_status: 409 }],
        ['unmapped status keeps the status', { status: 418, message: 'timed out' }, { error_code: 'timeout', error_status: 418 }],
        ['out-of-range status ignored', { status: 0, message: 'boom' }, { error_code: 'unknown' }],
        ['pg 23505', { code: '23505' }, { error_code: 'conflict' }],
        ['pg 23514', { code: '23514' }, { error_code: 'constraint' }],
        ['pg 23502', { code: '23502' }, { error_code: 'constraint' }],
        ['pg 42501', { code: '42501' }, { error_code: 'permission' }],
        ['pg 22P02', { code: '22P02' }, { error_code: 'bad_request' }],
        ['pg 42703', { code: '42703' }, { error_code: 'bad_request' }],
        ['pg 42P01', { code: '42P01' }, { error_code: 'bad_request' }],
        ['pg 42883', { code: '42883' }, { error_code: 'bad_request' }],
        ['PGRST301', { code: 'PGRST301' }, { error_code: 'auth' }],
        ['PGRST116', { code: 'PGRST116' }, { error_code: 'not_found' }],
        ['network', new Error('Network request failed'), { error_code: 'network' }],
        ['fetch failed', new TypeError('fetch failed'), { error_code: 'network' }],
        ['ECONNRESET', new Error('read ECONNRESET'), { error_code: 'network' }],
        ['AbortError name', { name: 'AbortError' }, { error_code: 'timeout' }],
        ['timed out message', new Error('Request timed out'), { error_code: 'timeout' }],
        ['GEMINI_TIMEOUT code', { code: 'GEMINI_TIMEOUT' }, { error_code: 'timeout' }],
        ['PRO_REQUIRED', new Error('PRO_REQUIRED'), { error_code: 'pro_required' }],
        ['RATE_LIMIT code', { code: 'RATE_LIMIT', message: 'busy' }, { error_code: 'rate_limited' }],
        ['RATE_LIMIT message', new Error('RATE_LIMIT'), { error_code: 'rate_limited' }],
        ['AUTH_ERROR', new Error('AUTH_ERROR'), { error_code: 'auth' }],
        // supabase.functions.invoke (every scanner/receipt/voice/Siri AI call): the
        // cause of a failed fetch is in `context`, the outer message is fixed.
        [
            'FunctionsFetchError(TypeError network)',
            new FunctionsFetchError(new TypeError('Network request failed')),
            { error_code: 'network' },
        ],
        ['FunctionsFetchError(AbortError)', new FunctionsFetchError(abortError()), { error_code: 'timeout' }],
        [
            'FunctionsFetchError(RN timed out)',
            new FunctionsFetchError(new TypeError('Network request timed out')),
            { error_code: 'timeout' },
        ],
        ['FunctionsFetchError without a cause', new FunctionsFetchError(undefined), { error_code: 'network' }],
        ['FunctionsRelayError 502', new FunctionsRelayError({ status: 502 }), { error_code: 'server', error_status: 502 }],
        ['FunctionsRelayError without a status', new FunctionsRelayError({}), { error_code: 'server' }],
        // lib/userFacingError.ts sentinels gemini_v2 throws after dropping the status.
        ['SERVICE_UNAVAILABLE', new Error('SERVICE_UNAVAILABLE'), { error_code: 'server' }],
        ['SERVER_CONFIG', new Error('SERVER_CONFIG'), { error_code: 'server' }],
        ['SERVICE_UNAVAILABLE code', { code: 'SERVICE_UNAVAILABLE', message: 'x' }, { error_code: 'server' }],
        ['ATLAS_QUOTA', new Error('ATLAS_QUOTA'), { error_code: 'rate_limited' }],
        ['NETWORK code (normalized error)', { code: 'NETWORK', message: 'x' }, { error_code: 'network' }],
        ['Firebase', new Error('FirebaseApp not initialized'), { error_code: 'push_no_fcm' }],
        ['FCM', new Error('FCM token unavailable'), { error_code: 'push_no_fcm' }],
        ['thrown string', 'PRO_REQUIRED', { error_code: 'pro_required' }],
        ['plain object', { foo: 'bar' }, { error_code: 'unknown' }],
        ['undefined', undefined, { error_code: 'unknown' }],
        ['null', null, { error_code: 'unknown' }],
    ])('%s', (_label, input, expected) => {
        expect(errorCode(input)).toEqual(expected);
    });

    it('a Proxy whose getters throw gives unknown and never throws', () => {
        const hostile = new Proxy(
            {},
            {
                get() {
                    throw new Error('getter boom');
                },
            },
        );
        expect(() => errorCode(hostile)).not.toThrow();
        expect(errorCode(hostile)).toEqual({ error_code: 'unknown' });
    });

    it('every result is in the closed vocabulary and never carries input text', () => {
        const secret = 'Tesco Express Leeds 4111111111111111 alex@example.com';
        const inputs: unknown[] = [
            new Error(secret),
            { status: 400, message: secret },
            { code: '23505', message: secret, details: secret, hint: secret },
            { context: { status: 503, body: secret } },
            secret,
            { name: secret, message: secret },
            new FunctionsFetchError(new TypeError(secret)),
            new FunctionsRelayError({ status: 503, statusText: secret }),
        ];
        for (const input of inputs) {
            const out = errorCode(input);
            expect(ERROR_CODES).toContain(out.error_code);
            expect(Object.keys(out).every((k) => k === 'error_code' || k === 'error_status')).toBe(true);
            const json = JSON.stringify(out);
            expect(json).not.toContain('Tesco');
            expect(json).not.toContain('4111');
            expect(json).not.toContain('example.com');
        }
    });
});

describe('purchaseErrorCode (RevenueCat PURCHASES_ERROR_CODE)', () => {
    it.each<[unknown, string]>([
        [1, 'cancelled'],
        ['1', 'cancelled'],
        [20, 'store_pending'],
        [3, 'store_not_allowed'],
        [5, 'store_unavailable'],
        [6, 'store_already_owned'],
        [7, 'store_already_owned'],
        [13, 'store_already_owned'],
        [18, 'store_ineligible'],
        [10, 'network'],
        [35, 'network'],
        [11, 'store_config'],
        [14, 'store_config'],
        [17, 'store_config'],
        [23, 'store_config'],
        [24, 'store_config'],
        [33, 'store_config'],
        [15, 'conflict'],
        [2, 'store_problem'],
        [8, 'store_problem'],
        [9, 'store_problem'],
        [12, 'store_problem'],
        [16, 'store_problem'],
        [29, 'store_problem'],
        [30, 'store_problem'],
        [32, 'store_problem'],
        ['32', 'store_problem'],
        [{ code: '1' }, 'cancelled'],
        [0, 'unknown'],
        [4, 'unknown'],
        [99, 'unknown'],
        ['1.5', 'unknown'],
        ['PURCHASE_CANCELLED', 'unknown'],
        [null, 'unknown'],
        [undefined, 'unknown'],
    ])('%p -> %p', (input, code) => {
        expect(purchaseErrorCode(input)).toBe(code);
    });
});

describe('isUuid', () => {
    it('accepts client uuids and rejects everything else', () => {
        expect(isUuid(randomUUID())).toBe(true);
        expect(isUuid('12345678-1234-4123-8123-123456789012')).toBe(true);
        expect(isUuid('12345678-1234-4123-7123-123456789012')).toBe(false); // bad variant
        expect(isUuid('12345678-1234-0123-8123-123456789012')).toBe(false); // version 0
        expect(isUuid('not-a-uuid')).toBe(false);
        expect(isUuid(42)).toBe(false);
        expect(isUuid(null)).toBe(false);
    });
});

describe('sanitizeProps', () => {
    it('passes ordinary legacy props through untouched with zero edits', () => {
        const props = {
            category: 'Food',
            amount_band: '10-50',
            currency: '£',
            plan: 'pro_monthly',
            count: 3,
            ok: true,
            nothing: null,
            tags: ['a', 'b'],
        };
        expect(sanitizeProps('transaction_logged', props)).toEqual({ props, edits: 0 });
        expect(getPolicyViolations()).toEqual([]);
    });

    it('undefined props -> {} with no edit', () => {
        expect(sanitizeProps('x', undefined)).toEqual({ props: {}, edits: 0 });
    });

    it('reserved keys are dropped (reserved_key)', () => {
        const out = sanitizeProps('pot_created', {
            $set: { a: 1 },
            $os_name: 'iOS',
            feature: 'hacked',
            feature_area: 'x',
            ota_update_id: 'u',
            analytics_schema: 9,
            local_hour: 3,
            policy_edits: 1,
            keep: 'yes',
        });
        expect(out.props).toEqual({ keep: 'yes' });
        expect(out.edits).toBe(8);
        expect(new Set(rules())).toEqual(new Set(['reserved_key']));
        expect(isReservedPropName('$anything')).toBe(true);
        for (const name of RESERVED_PROP_NAMES) expect(isReservedPropName(name)).toBe(true);
    });

    it('forbidden exact keys are dropped (forbidden_key), including merchant_hash', () => {
        const out = sanitizeProps('checkin_opened', {
            merchant: 'Tesco',
            name: 'Alex',
            amount: 12.5,
            invite_code: 'AB12CD',
            merchant_hash: 'h123',
            checkin_id: 'c1',
        });
        expect(out.props).toEqual({ checkin_id: 'c1' });
        expect(out.edits).toBe(5);
        expect(getPolicyViolations().map((v) => v.key).sort()).toEqual(
            ['amount', 'invite_code', 'merchant', 'merchant_hash', 'name'].sort(),
        );
        expect(new Set(rules())).toEqual(new Set(['forbidden_key']));
        expect(FORBIDDEN_KEYS.has('merchant_hash')).toBe(true);
    });

    it('contact/credential pattern drops non-boolean values only', () => {
        const out = sanitizeProps('e', { user_email: 'x', push_token_id: 'abc', has_email: true, phone_verified: false });
        expect(out.props).toEqual({ has_email: true, phone_verified: false });
        expect(out.edits).toBe(2);
    });

    it('money-word pattern drops numbers only, and never band/bucket/pct/count keys', () => {
        const out = sanitizeProps('e', {
            filled_amount: true,
            has_price: true,
            amount_band: '10-50',
            est_saving_band: '<10',
            saving_pct: 12,
            balance_count: 3,
            income_mode: 'salary',
            goal_amount: 50,
            monthly_income: 2000,
            amount_change: 'same',
        });
        expect(out.props).toEqual({
            filled_amount: true,
            has_price: true,
            amount_band: '10-50',
            est_saving_band: '<10',
            saving_pct: 12,
            balance_count: 3,
            income_mode: 'salary',
            amount_change: 'same',
        });
        expect(out.edits).toBe(2);
        expect(sanitizeProps('e', { amount: 12.5 }).props).toEqual({});
    });

    it('any *_hash string is dropped (foo_hash)', () => {
        const out = sanitizeProps('e', { foo_hash: 'abc', bar_hash: 7 });
        expect(out.props).toEqual({ bar_hash: 7 });
        expect(rules()).toEqual(['forbidden_key']);
    });

    it('undefined values are dropped silently on any key; null passes through', () => {
        expect(sanitizeProps('e', { a: undefined, b: null })).toEqual({ props: { b: null }, edits: 0 });
        // Builders pass optional props straight through: no false policy_edits.
        expect(sanitizeProps('e', { has_email: undefined, phone_ok: null })).toEqual({
            props: { phone_ok: null },
            edits: 0,
        });
        expect(
            sanitizeProps('e', {
                feature: undefined,
                $set: undefined,
                merchant: undefined,
                user_email: undefined,
                goal_amount: null,
                foo_hash: null,
            }),
        ).toEqual({ props: { goal_amount: null, foo_hash: null }, edits: 0 });
        expect(getPolicyViolations()).toEqual([]);
    });

    it('a null on a reserved or exact forbidden key is still dropped', () => {
        expect(sanitizeProps('e', { feature: null, merchant: null, ok: null })).toEqual({ props: { ok: null }, edits: 2 });
        expect(rules().sort()).toEqual(['forbidden_key', 'reserved_key']);
    });

    it('nested objects (and Dates) are dropped (nested_dropped)', () => {
        const out = sanitizeProps('e', { meta: { a: 1 }, when: new Date('2026-10-10T00:00:00Z'), ok: 1 });
        expect(out.props).toEqual({ ok: 1 });
        expect(out.edits).toBe(2);
        expect(new Set(rules())).toEqual(new Set(['nested_dropped']));
    });

    it('arrays: <=20 primitives kept (strings content-checked), otherwise dropped (array_dropped)', () => {
        const twentyOne = Array.from({ length: 21 }, (_, i) => `k${i}`);
        const out = sanitizeProps('e', {
            ok: ['a', 1, true, null],
            long: twentyOne,
            objects: [{ a: 1 }],
            nan: [1, NaN],
            mixed: ['a@b.co', 'fine'],
        });
        expect(out.props).toEqual({ ok: ['a', 1, true, null], mixed: ['[redacted]', 'fine'] });
        expect(rules().sort()).toEqual(['array_dropped', 'array_dropped', 'array_dropped', 'redacted_content'].sort());
        expect(out.edits).toBe(4);
    });

    it('non-finite numbers are dropped (non_finite)', () => {
        const out = sanitizeProps('e', { a: NaN, b: Infinity, c: -Infinity, d: 0 });
        expect(out.props).toEqual({ d: 0 });
        expect(out.edits).toBe(3);
        expect(new Set(rules())).toEqual(new Set(['non_finite']));
    });

    it('functions, symbols and bigints are dropped (unsupported_type)', () => {
        const out = sanitizeProps('e', { f: () => 1, s: Symbol('x'), b: BigInt(1) });
        expect(out.props).toEqual({});
        expect(out.edits).toBe(3);
    });

    it.each([['4111 1111 1111 1111'], ['a@b.co'], ['https://x.y/z'], ['eyJabc.def'], ['call 07700-900-123'], ['2026-10-10'], ['www.example.com'], ['ftp://host']])(
        '%p is redacted whole (redacted_content)',
        (value) => {
            const out = sanitizeProps('e', { label: `${value}` });
            expect(out.props).toEqual({ label: '[redacted]' });
            expect(out.edits).toBe(1);
            expect(rules()).toEqual(['redacted_content']);
        },
    );

    it('short digit runs and ordinary text are not redacted', () => {
        const props = { a: '1234567', b: 'pro_monthly', c: '£12.50', d: '10-50', e: 'v6_uk_spend' };
        expect(sanitizeProps('e', props)).toEqual({ props, edits: 0 });
    });

    it('strings longer than 120 chars are truncated (truncated)', () => {
        const long = 'x'.repeat(121);
        const out = sanitizeProps('e', { s: long, ok: 'y'.repeat(120) });
        expect(out.props.s).toBe('x'.repeat(120));
        expect(out.props.ok).toBe('y'.repeat(120));
        expect(out.edits).toBe(1);
        expect(rules()).toEqual(['truncated']);
    });

    it('content checks are bounded: crafted 100k-char values take well under 50 ms', () => {
        // deep_link_opened.path is normalizeScreenPath(url path): unbounded and
        // reachable from outside the app, and track() runs this synchronously.
        const crafted = ['a/'.repeat(50_000), 'a'.repeat(100_000), 'eyJ'.repeat(30_000), `${'a.'.repeat(50_000)}@x`];
        for (const value of crafted) {
            const started = Date.now();
            const out = sanitizeProps('deep_link_opened', { path: value });
            expect(Date.now() - started).toBeLessThan(50);
            expect(out.props.path).toBe(value.slice(0, 120));
            expect(out.edits).toBe(1);
        }
        expect(new Set(rules())).toEqual(new Set(['truncated']));
    });

    it('a token straddling the 120-char cut still redacts the whole value; one past the probe is cut off', () => {
        expect(sanitizeProps('e', { s: `${'x'.repeat(110)} alex@example.com` }).props).toEqual({ s: '[redacted]' });
        expect(sanitizeProps('e', { s: `${'x'.repeat(100)} 4111 1111 1111 1111` }).props).toEqual({ s: '[redacted]' });
        const far = sanitizeProps('e', { s: `${'x'.repeat(600)} alex@example.com` });
        expect(far.props).toEqual({ s: 'x'.repeat(120) });
        expect(far.edits).toBe(1);
    });

    it('10 000 random UUIDs pass with zero redactions and zero edits', () => {
        let edits = 0;
        for (let i = 0; i < 10_000; i++) {
            const id = randomUUID();
            const out = sanitizeProps('checkin_opened', { checkin_id: id, ids: [id] });
            edits += out.edits;
            if (out.props.checkin_id !== id) throw new Error(`uuid changed: ${id}`);
        }
        expect(edits).toBe(0);
        expect(getPolicyViolations()).toEqual([]);
    });

    it('a uuid containing an 8-digit run survives on a legacy event', () => {
        const id = '12345678-1234-4123-8123-123456789012';
        expect(sanitizeProps('checkin_advised', { request_id: id })).toEqual({ props: { request_id: id }, edits: 0 });
    });

    it('reviewed exemptions keep their value (only truncated)', () => {
        expect(LEGACY_EXEMPTIONS.map((x) => `${x.event}.${x.key}`)).toEqual([
            'credit_health_resource_tapped.name',
            'debt_resource_tapped.name',
        ]);
        expect(sanitizeProps('credit_health_resource_tapped', { name: 'StepChange' })).toEqual({
            props: { name: 'StepChange' },
            edits: 0,
        });
        expect(sanitizeProps('debt_resource_tapped', { name: 'National Debtline' }).props).toEqual({
            name: 'National Debtline',
        });
        const long = sanitizeProps('debt_resource_tapped', { name: 'n'.repeat(130) });
        expect(long.props.name).toBe('n'.repeat(120));
        expect(long.edits).toBe(1);
        // The same key on any other event is still forbidden.
        expect(sanitizeProps('pot_created', { name: 'Holiday' }).props).toEqual({});
    });

    it('never throws: hostile props fail closed to {} (sanitizer_error)', () => {
        const hostile = new Proxy(
            {},
            {
                ownKeys() {
                    throw new Error('boom');
                },
            },
        ) as Record<string, unknown>;
        expect(() => sanitizeProps('e', hostile)).not.toThrow();
        expect(sanitizeProps('e', hostile)).toEqual({ props: {}, edits: 1 });
        expect(rules()).toContain('sanitizer_error');
        expect(sanitizeProps('e', 'oops' as unknown as Record<string, unknown>)).toEqual({ props: {}, edits: 1 });
    });

    it('records one violation per edit with the event and key, never the value', () => {
        sanitizeProps('goal_invite_shared', { invite_code: 'SECRET1', note: 'buy milk at Tesco' });
        const all = getPolicyViolations();
        expect(all).toEqual([
            { event: 'goal_invite_shared', key: 'invite_code', rule: 'forbidden_key' },
            { event: 'goal_invite_shared', key: 'note', rule: 'forbidden_key' },
        ]);
        expect(JSON.stringify(all)).not.toContain('SECRET1');
        expect(JSON.stringify(all)).not.toContain('Tesco');
    });
});

describe('violation sink', () => {
    it('records, returns a copy, and resetPolicyViolations empties it', () => {
        recordPolicyViolation({ event: 'a', key: 'b', rule: 'c' });
        const copy = getPolicyViolations();
        expect(copy).toEqual([{ event: 'a', key: 'b', rule: 'c' }]);
        (copy as { event: string; key: string; rule: string }[]).push({ event: 'x', key: 'y', rule: 'z' });
        expect(getPolicyViolations()).toHaveLength(1);
        resetPolicyViolations();
        expect(getPolicyViolations()).toEqual([]);
    });

    it('is shared on globalThis and capped at 500 entries', () => {
        for (let i = 0; i < 600; i++) recordPolicyViolation({ event: 'e', key: String(i), rule: 'r' });
        const all = getPolicyViolations();
        expect(all).toHaveLength(500);
        expect(all[all.length - 1].key).toBe('599');
        const g = globalThis as unknown as { __stashAnalyticsPolicyViolations?: unknown[] };
        expect(g.__stashAnalyticsPolicyViolations).toHaveLength(500);
    });

    it('safeEmit swallows a throw and records emit_threw', () => {
        expect(() =>
            safeEmit(() => {
                throw new Error('x');
            }),
        ).not.toThrow();
        expect(getPolicyViolations()).toEqual([{ event: '(safeEmit)', key: '', rule: 'emit_threw' }]);
    });

    it('safeEmit runs the call and records nothing when it succeeds', () => {
        const fn = jest.fn();
        safeEmit(fn);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(getPolicyViolations()).toEqual([]);
    });
});
