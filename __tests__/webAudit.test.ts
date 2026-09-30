/**
 * __tests__/webAudit.test.ts
 *
 * The website money check -> app handoff (lib/webAudit.ts): the code shape,
 * the links that carry it, the pending key, the claim RPC's answers, and the
 * two claimers (the bound consume that navigates and clears, the anonymous
 * onboarding read that never does). supabase, analytics and storage are faked
 * so only the module's own rules run.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/supabase', () => ({
    supabase: { rpc: jest.fn(), auth: { getSession: jest.fn() } },
}));
jest.mock('../lib/analytics', () => ({ Analytics: { webAudit: jest.fn() } }));

const { supabase } = require('../lib/supabase') as {
    supabase: { rpc: jest.Mock; auth: { getSession: jest.Mock } };
};
const { Analytics } = require('../lib/analytics') as { Analytics: { webAudit: jest.Mock } };

import {
    PENDING_WEB_AUDIT_KEY,
    WEB_AUDIT_ALPHABET,
    WEB_AUDIT_CODE_RE,
    __resetWebAuditState,
    acknowledgeWebAuditLoaded,
    claimWebAudit,
    clearPendingWebAuditCode,
    consumePendingWebAudit,
    createAnalysisRunTracker,
    discardWebAudit,
    fillWebAuditCurrencyLine,
    formatWebAuditCode,
    getPendingWebAuditCode,
    isWebAuditCode,
    loadWebAuditForPrefill,
    normalizeWebAuditCode,
    parseWebAuditPayload,
    parseWebAuditUrl,
    releaseWebAuditHandoff,
    resetWebAuditSessionState,
    responseFromWebAuditPayload,
    setPendingWebAuditCode,
    takeWebAuditForAccount,
    type BoundWebAudit,
    webAuditCurrency,
    webAuditCurrencyLabel,
    webAuditCurrencyMismatch,
} from '../lib/webAudit';
import {
    WEB_AUDIT_HANDOFF_TTL_MS,
    clearWebAuditHandoff,
    peekWebAuditHandoffId,
    setWebAuditHandoff,
    subscribeWebAuditHandoff,
    takeWebAuditHandoff,
} from '../lib/webAuditHandoff';
import { normalizeScreenPath } from '../lib/screenTimer';

const CODE = 'ABCDE23456';
const OTHER = 'KQ7M2XJ9TR';

const PAYLOAD = {
    v: 1,
    analysis: { subscriptions: [{ name: 'Netflix', amount: 10.99 }], itemized_transactions: [] },
    closing_balance: { amount: 412.5, date: '2026-09-28' },
    currency_code: 'GBP',
};
const OK_ROW = { status: 'ok', payload: PAYLOAD, expires_at: '2026-10-07T12:00:00Z' };

const realSession = { data: { session: { user: { id: 'u-real', is_anonymous: false } } } };
const anonSession = { data: { session: { user: { id: 'u-anon', is_anonymous: true } } } };
const noSession = { data: { session: null } };
const otherSession = { data: { session: { user: { id: 'u-other', is_anonymous: false } } } };

beforeEach(async () => {
    jest.clearAllMocks();
    __resetWebAuditState();
    clearWebAuditHandoff();
    await AsyncStorage.clear();
});

describe('the code', () => {
    it('is ten characters of the 31-letter alphabet with no I, L, O, 0 or 1', () => {
        expect(WEB_AUDIT_ALPHABET).toHaveLength(31);
        for (const banned of 'ILO01') expect(WEB_AUDIT_ALPHABET).not.toContain(banned);
        expect(WEB_AUDIT_CODE_RE.test(CODE)).toBe(true);
        expect(WEB_AUDIT_CODE_RE.test(OTHER)).toBe(true);
    });

    it('normalises: uppercase, everything but A-Z and 0-9 stripped', () => {
        expect(normalizeWebAuditCode('abcde-23456')).toBe(CODE);
        expect(normalizeWebAuditCode('  ABCDE 23456\n')).toBe(CODE);
        expect(normalizeWebAuditCode('abcde_23456!')).toBe(CODE);
        expect(normalizeWebAuditCode(null)).toBe('');
        expect(normalizeWebAuditCode(undefined)).toBe('');
        expect(normalizeWebAuditCode(12345)).toBe('');
    });

    it('does not let Unicode case folding turn stray characters into letters', () => {
        // ß would uppercase to SS and ﬁ to FI; they are dropped instead.
        expect(normalizeWebAuditCode('ABCDEßﬁ')).toBe('ABCDE');
    });

    it('validates after normalising', () => {
        expect(isWebAuditCode('abcde-23456')).toBe(true);
        expect(isWebAuditCode(CODE)).toBe(true);
        // Wrong length, banned characters, empty.
        expect(isWebAuditCode('ABCDE2345')).toBe(false);
        expect(isWebAuditCode('ABCDE234567')).toBe(false);
        expect(isWebAuditCode('ABCDE2345O')).toBe(false); // O
        expect(isWebAuditCode('ABCDE23451')).toBe(false); // 1
        expect(isWebAuditCode('ABCDE2345L')).toBe(false); // L
        expect(isWebAuditCode('ABCDE2345I')).toBe(false); // I
        expect(isWebAuditCode('ABCDE23450')).toBe(false); // 0
        expect(isWebAuditCode('')).toBe(false);
        expect(isWebAuditCode(undefined)).toBe(false);
    });

    it('is never mistaken for a referral code or a known creator code', () => {
        // Referral codes are server-generated at exactly 8 characters.
        expect(isWebAuditCode('ABCD2345')).toBe(false);
        expect(isWebAuditCode('BRIGHT42')).toBe(false);
        expect(isWebAuditCode('ABCDEFGHJKMN')).toBe(false);
        // Creator codes in use.
        expect(isWebAuditCode('STAYWITHSTASH')).toBe(false);
        expect(isWebAuditCode('JSMCC')).toBe(false);
        expect(isWebAuditCode('CREATOR01')).toBe(false);
    });

    it('formats as XXXXX-XXXXX, and leaves anything else unsplit', () => {
        expect(formatWebAuditCode(CODE)).toBe('ABCDE-23456');
        expect(formatWebAuditCode('abcde23456')).toBe('ABCDE-23456');
        expect(formatWebAuditCode('ABCDE-23456')).toBe('ABCDE-23456');
        expect(formatWebAuditCode('ABC')).toBe('ABC');
        expect(formatWebAuditCode('')).toBe('');
    });
});

describe('parseWebAuditUrl', () => {
    it.each([
        [`stashai://web-audit/${CODE}`],
        [`https://stashai.co.uk/audit/${CODE}`],
        [`https://www.stashai.co.uk/audit/${CODE}`],
        [`https://stashai.co.uk/audit/${CODE}/`],
        [`https://stashai.co.uk/audit/${CODE}?utm_source=qr&utm_campaign=site`],
        [`https://stashai.co.uk/audit/${CODE}#top`],
        [`https://stashai.co.uk/audit/${CODE}/?x=1#y`],
        [`stashai://web-audit/${CODE}?x=1`],
        [`https://stashai.co.uk/audit/ABCDE-23456`],
        [`https://stashai.co.uk/audit/abcde23456`],
        [`  https://stashai.co.uk/audit/${CODE}  `],
        [`HTTPS://STASHAI.CO.UK/AUDIT/${CODE}`],
        [`stashai://web-audit/abcde-23456`],
    ])('reads %s', (url) => {
        expect(parseWebAuditUrl(url)).toBe(CODE);
    });

    it.each([
        ['bare audit page', 'https://stashai.co.uk/audit'],
        ['bare audit page, trailing slash', 'https://stashai.co.uk/audit/'],
        ['bare scheme', 'stashai://web-audit'],
        ['bare scheme, slash', 'stashai://web-audit/'],
        ['the in-app audit tab', 'stashai://audit'],
        ['a scheme link under the wrong name', `stashai://audit/${CODE}`],
        ['plain http', `http://stashai.co.uk/audit/${CODE}`],
        ['another host', `https://example.com/audit/${CODE}`],
        ['a look-alike host', `https://stashai.co.uk.evil.com/audit/${CODE}`],
        ['userinfo trick', `https://stashai.co.uk@evil.com/audit/${CODE}`],
        ['another subdomain', `https://app.stashai.co.uk/audit/${CODE}`],
        ['the legacy host', `https://stash.astraai.co.uk/audit/${CODE}`],
        ['wrong length', 'https://stashai.co.uk/audit/ABCDE2345'],
        ['banned characters', 'https://stashai.co.uk/audit/ABCDE2345O'],
        ['a referral-length code', 'stashai://web-audit/ABCD2345'],
        ['an invite link', 'https://stashai.co.uk/join/ABCDE23456?k=goal'],
        ['an add-friend link', 'https://stashai.co.uk/add-friend/alice?ref=ABCD2345'],
        ['empty', ''],
    ])('ignores %s', (_label, url) => {
        expect(parseWebAuditUrl(url)).toBeNull();
    });

    it('ignores non-strings', () => {
        expect(parseWebAuditUrl(null)).toBeNull();
        expect(parseWebAuditUrl(undefined)).toBeNull();
    });
});

describe('the pending code', () => {
    it('is stored normalised, and only when it is a whole code', async () => {
        expect(await setPendingWebAuditCode('abcde-23456')).toBe(true);
        expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBe(CODE);
        expect(await getPendingWebAuditCode()).toBe(CODE);

        expect(await setPendingWebAuditCode('nope')).toBe(false);
        expect(await setPendingWebAuditCode('ABCD2345')).toBe(false); // referral-shaped
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('lets a newer code replace an older one', async () => {
        await setPendingWebAuditCode(CODE);
        await setPendingWebAuditCode(OTHER);
        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('reads garbage in the key as nothing pending', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, 'not a code');
        expect(await getPendingWebAuditCode()).toBeNull();
    });

    it('clears, and clears-only-if-still-that-code', async () => {
        await setPendingWebAuditCode(OTHER);
        await clearPendingWebAuditCode(CODE); // a newer link arrived meanwhile: keep it
        expect(await getPendingWebAuditCode()).toBe(OTHER);
        await clearPendingWebAuditCode(OTHER);
        expect(await getPendingWebAuditCode()).toBeNull();

        await setPendingWebAuditCode(CODE);
        await clearPendingWebAuditCode();
        expect(await getPendingWebAuditCode()).toBeNull();
    });
});

/* ------------------------------------------------------------------ the queue */

type StorageMethod = 'getItem' | 'setItem' | 'removeItem';

function deferred<T = void>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}

/** Let every pending microtask (and a macrotask turn) run. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Hold the NEXT call to a storage method until `release()`. A write is held
 * before it lands; a read is taken immediately and its (by then possibly stale)
 * answer is held, which is how a slow device hands back an old value.
 */
function parkNext(method: StorageMethod) {
    const fn = AsyncStorage[method] as unknown as jest.Mock;
    const real = fn.getMockImplementation() as (...args: unknown[]) => Promise<unknown>;
    const gate = deferred();
    const reached = deferred();
    fn.mockImplementationOnce(async (...args: unknown[]) => {
        if (method === 'getItem') {
            const value = await real(...args);
            reached.resolve();
            await gate.promise;
            return value;
        }
        reached.resolve();
        await gate.promise;
        return real(...args);
    });
    return { reached: reached.promise, release: () => gate.resolve() };
}

function failNext(method: StorageMethod) {
    (AsyncStorage[method] as unknown as jest.Mock).mockImplementationOnce(async () => { throw new Error('storage unavailable'); });
}

describe('the pending key is written through one queue', () => {
    it('a conditional clear cannot remove a newer link that lands between its check and its removal', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        const parked = parkNext('removeItem');

        const clearing = clearPendingWebAuditCode(CODE); // read CODE, matches, parks at the removal
        await parked.reached;
        const setting = setPendingWebAuditCode(OTHER); // the second link arrives right now
        await settle();
        parked.release();
        await Promise.all([clearing, setting]);

        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('the same, when the check itself is the slow step and answers with the old value', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        const parked = parkNext('getItem');

        const clearing = clearPendingWebAuditCode(CODE); // its read has CODE in hand, not yet acted on
        await parked.reached;
        const setting = setPendingWebAuditCode(OTHER);
        await settle();
        parked.release();
        await Promise.all([clearing, setting]);

        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('a clear queued behind a write re-checks what the write left, inside its own turn', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        const parked = parkNext('setItem');

        const setting = setPendingWebAuditCode(OTHER); // parks before it lands
        await parked.reached;
        const clearing = clearPendingWebAuditCode(CODE); // "only if it is still CODE": it is not, by its turn
        await settle();
        parked.release();
        await Promise.all([setting, clearing]);

        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('an acknowledgement racing a newer link (the path Money Scan takes) keeps the newer link', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        const parked = parkNext('removeItem');

        const acknowledging = acknowledgeWebAuditLoaded(CODE);
        await parked.reached;
        const setting = setPendingWebAuditCode(OTHER);
        await settle();
        parked.release();
        await Promise.all([acknowledging, setting]);

        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('a discard racing a newer link keeps the newer link too', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        const parked = parkNext('removeItem');

        const discarding = discardWebAudit(CODE);
        await parked.reached;
        const setting = setPendingWebAuditCode(OTHER);
        await settle();
        parked.release();
        await Promise.all([discarding, setting]);

        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('concurrent writes are applied one at a time, in the order they were asked for', async () => {
        const parked = parkNext('setItem');
        const writes = [setPendingWebAuditCode(CODE), setPendingWebAuditCode(OTHER), setPendingWebAuditCode('MNPQR23456')];
        await parked.reached;
        await settle();

        // The first is in flight; the others have not touched storage yet.
        expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);

        parked.release();
        expect(await Promise.all(writes)).toEqual([true, true, true]);
        expect((AsyncStorage.setItem as jest.Mock).mock.calls.map((call) => call[1])).toEqual([CODE, OTHER, 'MNPQR23456']);
        expect(await getPendingWebAuditCode()).toBe('MNPQR23456');
    });

    it('a write that fails reports false and does not block the ones behind it', async () => {
        failNext('setItem');
        const failed = setPendingWebAuditCode(CODE);
        const after = setPendingWebAuditCode(OTHER);

        expect(await failed).toBe(false);
        expect(await after).toBe(true);
        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('a clear that fails (in its read, or in its removal) does not block the operations behind it', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        failNext('getItem');
        await expect(clearPendingWebAuditCode(CODE)).resolves.toBeUndefined();
        expect(await getPendingWebAuditCode()).toBe(CODE); // the failed check removed nothing

        failNext('removeItem');
        await expect(clearPendingWebAuditCode()).resolves.toBeUndefined();

        expect(await setPendingWebAuditCode(OTHER)).toBe(true);
        await clearPendingWebAuditCode(OTHER);
        expect(await getPendingWebAuditCode()).toBeNull();
    });

    it('reading the pending code never waits behind a write that is stuck (launch must not hang)', async () => {
        await AsyncStorage.setItem(PENDING_WEB_AUDIT_KEY, CODE);
        const parked = parkNext('setItem');
        const setting = setPendingWebAuditCode(OTHER);
        await parked.reached;

        expect(await getPendingWebAuditCode()).toBe(CODE);

        parked.release();
        await setting;
    });
});

describe('the Money Scan run tracker (createAnalysisRunTracker)', () => {
    it('only the latest run is active: a run that begins supersedes every earlier one', () => {
        const runs = createAnalysisRunTracker();
        const audit = runs.begin();
        expect(runs.isActive(audit)).toBe(true);

        const upload = runs.begin();
        expect(upload).not.toBe(audit);
        expect(runs.isActive(upload)).toBe(true);
        expect(runs.isActive(audit)).toBe(false); // so it must not acknowledge
        expect(runs.isActive(0)).toBe(false);
    });

    it('never treats a run nobody began as active', () => {
        const runs = createAnalysisRunTracker();
        expect(runs.isActive(1)).toBe(false);
        runs.begin();
        expect(runs.isActive(2)).toBe(false);
    });

    it('holds a website audit back while an upload is reserved, and lets it start when released', () => {
        const runs = createAnalysisRunTracker();
        expect(runs.canStartWebAudit()).toBe(true);

        expect(runs.reserveUpload()).toBe(true);
        expect(runs.canStartWebAudit()).toBe(false);

        runs.releaseUpload();
        expect(runs.canStartWebAudit()).toBe(true);
    });

    it('reserves one upload at a time', () => {
        const runs = createAnalysisRunTracker();
        expect(runs.reserveUpload()).toBe(true);
        expect(runs.reserveUpload()).toBe(false);
        runs.releaseUpload();
        expect(runs.reserveUpload()).toBe(true);
    });

    it('keeps each tracker on its own (two screens never share a reservation or ids)', () => {
        const a = createAnalysisRunTracker();
        const b = createAnalysisRunTracker();
        a.reserveUpload();
        const ran = a.begin();
        expect(b.canStartWebAudit()).toBe(true);
        expect(b.isActive(ran)).toBe(false);
    });
});

describe('parseWebAuditPayload', () => {
    it('accepts v1 with an analysis object', () => {
        expect(parseWebAuditPayload(PAYLOAD)).toEqual({
            v: 1,
            analysis: PAYLOAD.analysis,
            closing_balance: { amount: 412.5, date: '2026-09-28' },
            currency_code: 'GBP',
        });
    });

    it('tolerates a missing or malformed closing balance and currency', () => {
        expect(parseWebAuditPayload({ v: 1, analysis: {}, closing_balance: null })).toEqual({
            v: 1, analysis: {}, closing_balance: null, currency_code: null,
        });
        expect(parseWebAuditPayload({ v: 1, analysis: {}, closing_balance: { amount: 'x' } })?.closing_balance).toBeNull();
        expect(parseWebAuditPayload({ v: 1, analysis: {}, closing_balance: { amount: '12.5', date: 'yesterday' } })?.closing_balance)
            .toEqual({ amount: 12.5, date: null });
    });

    it.each([
        ['a future version', { v: 2, analysis: {} }],
        ['no version', { analysis: {} }],
        ['no analysis', { v: 1 }],
        ['an array analysis', { v: 1, analysis: [] }],
        ['a string', 'x'],
        ['null', null],
    ])('refuses %s', (_label, raw) => {
        expect(parseWebAuditPayload(raw)).toBeNull();
    });

    it('rebuilds the response a fresh scan returns', () => {
        const payload = parseWebAuditPayload(PAYLOAD)!;
        expect(responseFromWebAuditPayload(payload)).toEqual({
            success: true,
            analysis: PAYLOAD.analysis,
            closing_balance: { amount: 412.5, date: '2026-09-28' },
        });
        // No verdict was saved, so none is invented: the key is not there at all.
        expect('reconciliation' in responseFromWebAuditPayload(payload)).toBe(false);
    });

    describe('the saved balance check (reconciliation)', () => {
        const VERDICT = { ok: false, net: -120.5, expectedNet: -80, delta: -40.5, deltaPct: 50.6 };

        it('is read when present and rides at the top of the rebuilt response, where a fresh scan carries it', () => {
            const payload = parseWebAuditPayload({ ...PAYLOAD, reconciliation: VERDICT })!;
            expect(payload.reconciliation).toEqual(VERDICT);
            expect(responseFromWebAuditPayload(payload)).toEqual({
                success: true,
                analysis: PAYLOAD.analysis,
                closing_balance: { amount: 412.5, date: '2026-09-28' },
                reconciliation: VERDICT,
            });
        });

        it('keeps a verdict that could not be checked (nulls) and one that agrees', () => {
            const unknown = { ok: null, net: 10, expectedNet: null, delta: null, deltaPct: null };
            expect(parseWebAuditPayload({ ...PAYLOAD, reconciliation: unknown })?.reconciliation).toEqual(unknown);
            expect(parseWebAuditPayload({ ...PAYLOAD, reconciliation: { ...VERDICT, ok: true } })?.reconciliation?.ok).toBe(true);
        });

        it.each([
            ['null', null],
            ['a string', 'mismatch'],
            ['an array', [VERDICT]],
            ['a number', 3],
        ])('is left out, never a crash, when it is %s (the audit itself still loads)', (_label, reconciliation) => {
            const payload = parseWebAuditPayload({ ...PAYLOAD, reconciliation });
            expect(payload).not.toBeNull();
            expect('reconciliation' in payload!).toBe(false);
        });

        it('coerces fields that are not numbers to null so the banner never prints NaN', () => {
            const payload = parseWebAuditPayload({
                ...PAYLOAD,
                reconciliation: { ok: 'yes', net: 'x', expectedNet: '5', delta: NaN, deltaPct: Infinity },
            })!;
            expect(payload.reconciliation).toEqual({ ok: null, net: 0, expectedNet: null, delta: null, deltaPct: null });
        });
    });

    describe('the shape of the analysis is checked on read', () => {
        const withAnalysis = (analysis: unknown) => parseWebAuditPayload({ v: 1, analysis });

        it('accepts a complete analysis, and one that leaves every optional list out or null', () => {
            expect(withAnalysis({
                subscriptions: [{ name: 'Netflix', amount: 10.99 }],
                itemized_transactions: [{ date: '2026-09-01', merchant: 'Tesco', amount: 4.2 }],
                observed_spending: [{ category: 'Food', monthly_average: 200 }],
                insights: ['a', 'b'],
                warnings: [],
                suggested_budget: { needs: { total: 1, categories: {} } },
                date_range: { from: '2026-08-01', to: '2026-09-01' },
            })).not.toBeNull();
            expect(withAnalysis({})).not.toBeNull();
            expect(withAnalysis({
                subscriptions: null, itemized_transactions: null, observed_spending: null,
                insights: null, warnings: null, suggested_budget: null, date_range: null,
            })).not.toBeNull();
        });

        it.each([
            ['subscriptions that is not a list', { subscriptions: { name: 'Netflix' } }],
            ['a subscription row that is null', { subscriptions: [null] }],
            ['a subscription row that is a string', { subscriptions: ['Netflix'] }],
            ['itemized rows that are a string', { itemized_transactions: 'lots' }],
            ['itemized rows that are an object, not a list', { itemized_transactions: { 0: { date: '2026-09-01' } } }],
            ['an itemized row that is a number', { itemized_transactions: [{ date: '2026-09-01' }, 5] }],
            ['an itemized row that is a nested array', { itemized_transactions: [[]] }],
            ['observed_spending that is not a list', { observed_spending: 'Food' }],
            ['insights that is a string (mapped and rendered per entry)', { insights: 'Spend less' }],
            ['an insight that is an object (would not render)', { insights: [{ text: 'x' }] }],
            ['warnings that is an object', { warnings: {} }],
            ['a suggested_budget that is a list', { suggested_budget: [] }],
            ['a date_range that is a string', { date_range: '2026-08' }],
        ])('refuses %s', (_label, analysis) => {
            expect(withAnalysis(analysis)).toBeNull();
        });
    });
});

describe('claimWebAudit', () => {
    it('calls the RPC with the normalised code and returns the payload', async () => {
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        const res = await claimWebAudit('abcde-23456');
        expect(supabase.rpc).toHaveBeenCalledWith('claim_web_audit', { p_code: CODE });
        expect(res).toMatchObject({ status: 'ok', code: CODE, expiresAt: '2026-10-07T12:00:00Z' });
        expect(res.status === 'ok' && res.payload.analysis).toEqual(PAYLOAD.analysis);
    });

    it.each([
        ['an itemized list that is not a list', { v: 1, analysis: { itemized_transactions: 'lots' } }],
        ['a subscription row that is null', { v: 1, analysis: { subscriptions: [null] } }],
        ['an analysis that is a list', { v: 1, analysis: [] }],
        ['no analysis at all', { v: 1 }],
    ])('says invalid (terminal, not an error to retry) for a version-1 payload with %s', async (_label, payload) => {
        supabase.rpc.mockResolvedValue({ data: { status: 'ok', payload }, error: null });
        expect(await claimWebAudit(CODE)).toEqual({ status: 'invalid' });
    });

    it('still calls a payload that is not version 1 an error: a newer build may read it', async () => {
        supabase.rpc.mockResolvedValue({ data: { status: 'ok', payload: { v: 2, analysis: {} } }, error: null });
        expect(await claimWebAudit(CODE)).toEqual({ status: 'error' });
    });

    it('carries the saved balance check through the claim', async () => {
        const verdict = { ok: false, net: -5, expectedNet: 5, delta: -10, deltaPct: 200 };
        supabase.rpc.mockResolvedValue({ data: { ...OK_ROW, payload: { ...PAYLOAD, reconciliation: verdict } }, error: null });
        const res = await claimWebAudit(CODE);
        expect(res.status === 'ok' && res.payload.reconciliation).toEqual(verdict);
    });

    it('does not spend a call on something that is not a code', async () => {
        expect(await claimWebAudit('nope')).toEqual({ status: 'not_found' });
        expect(await claimWebAudit('ABCD2345')).toEqual({ status: 'not_found' });
        expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it.each([
        ['not_found', { status: 'not_found' }, { status: 'not_found' }],
        ['rate_limited', { status: 'rate_limited' }, { status: 'rate_limited' }],
        ['an unknown status', { status: 'banana' }, { status: 'error' }],
        ['an ok with an unreadable payload', { status: 'ok', payload: { v: 9 } }, { status: 'error' }],
        ['an ok with no payload', { status: 'ok' }, { status: 'error' }],
        ['null data', null, { status: 'error' }],
        ['a bare string', 'ok', { status: 'error' }],
    ])('maps %s', async (_label, data, expected) => {
        supabase.rpc.mockResolvedValue({ data, error: null });
        expect(await claimWebAudit(CODE)).toEqual(expected);
    });

    it('maps an RPC error and a thrown call to error, never throwing', async () => {
        supabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        expect(await claimWebAudit(CODE)).toEqual({ status: 'error' });
        supabase.rpc.mockRejectedValueOnce(new Error('network'));
        expect(await claimWebAudit(CODE)).toEqual({ status: 'error' });
    });
});

describe('consumePendingWebAudit (the bound claim)', () => {
    const open = jest.fn();
    beforeEach(() => { open.mockReset(); });

    it('does nothing at all when nothing is pending: no session lookup, no network', async () => {
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'none' });
        expect(supabase.auth.getSession).not.toHaveBeenCalled();
        expect(supabase.rpc).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    it('keeps the code for someone who is not a real account yet', async () => {
        await setPendingWebAuditCode(CODE);
        for (const session of [noSession, anonSession]) {
            supabase.auth.getSession.mockResolvedValue(session);
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'signed_out' });
        }
        expect(supabase.rpc).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('on ok: hands the audit over and KEEPS the pending code (navigation is not success)', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        let pendingWhenOpened: string | null = 'unset';
        open.mockImplementation(async () => { pendingWhenOpened = await getPendingWebAuditCode(); });

        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(open).toHaveBeenCalledTimes(1);
        expect(open.mock.calls[0][0]).toMatchObject({ code: CODE, payload: { v: 1 } });
        // Pending while it was handed over, and still pending after: only Money
        // Scan's acknowledgement spends it.
        expect(pendingWhenOpened).toBe(CODE);
        expect(await getPendingWebAuditCode()).toBe(CODE);
        expect(Analytics.webAudit).not.toHaveBeenCalledWith({ stage: 'opened' });
    });

    it('ok + acknowledgement: clears the pending code and counts the open', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });

        await acknowledgeWebAuditLoaded(CODE);
        expect(await getPendingWebAuditCode()).toBeNull();
        expect(Analytics.webAudit).toHaveBeenCalledTimes(1);
        expect(Analytics.webAudit).toHaveBeenCalledWith({ stage: 'opened' });
        // Nothing left to claim on the next run.
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'none' });
        expect(open).toHaveBeenCalledTimes(1);
    });

    it('ok without an acknowledgement: the code is kept for the next launch', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(await getPendingWebAuditCode()).toBe(CODE);

        // A new launch (module state gone, storage kept) claims and opens it again.
        __resetWebAuditState();
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(open).toHaveBeenCalledTimes(2);
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('an expired handoff (Money Scan never took it) keeps the code, and the next launch retries', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        // What openWebAuditInMoneyScan does: hold the audit, then navigate.
        open.mockImplementation((audit) => { setWebAuditHandoff(audit, 1_000); });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });

        // Money Scan shows up too late: the handoff is gone, so nothing loads and
        // nothing acknowledges.
        expect(takeWebAuditHandoff(1_000 + WEB_AUDIT_HANDOFF_TTL_MS + 1)).toBeNull();
        expect(await getPendingWebAuditCode()).toBe(CODE);

        __resetWebAuditState();
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('an acknowledgement clears only its own code: a newer link survives it', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        await setPendingWebAuditCode(OTHER); // a second link lands while Money Scan loads the first
        await acknowledgeWebAuditLoaded(CODE);
        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('the in-session latch: a code handed over and not yet settled is never opened twice', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        supabase.auth.getSession.mockClear();
        supabase.rpc.mockClear();

        // The dashboard's effect re-fires (focus, an onboarding flag blip) five times.
        for (let i = 0; i < 5; i++) {
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'already_opened', code: CODE });
        }
        expect(open).toHaveBeenCalledTimes(1);
        // It costs nothing: no session lookup, no claim.
        expect(supabase.auth.getSession).not.toHaveBeenCalled();
        expect(supabase.rpc).not.toHaveBeenCalled();
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('the latch is per code: a different link still opens', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });

        await setPendingWebAuditCode(OTHER);
        supabase.rpc.mockResolvedValue({ data: { ...OK_ROW }, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: OTHER });
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('a settled code can be opened again by tapping its link again', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        await acknowledgeWebAuditLoaded(CODE);

        // "a second tap keeps working until expiry": the link stores it again.
        await setPendingWebAuditCode(CODE);
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(open).toHaveBeenCalledTimes(2);
    });

    it('a discarded audit (wrong currency) clears the code, frees the latch and is not counted as opened', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });

        await discardWebAudit(CODE);
        expect(await getPendingWebAuditCode()).toBeNull();
        expect(Analytics.webAudit).not.toHaveBeenCalled();
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'none' });
        // Gone for good: a newer code is unaffected by discarding the older one.
        await setPendingWebAuditCode(OTHER);
        await discardWebAudit(CODE);
        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('on not_found: clears the code, never opens, and says so', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: { status: 'not_found' }, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'not_found' });
        expect(open).not.toHaveBeenCalled();
        expect(await getPendingWebAuditCode()).toBeNull();
        expect(Analytics.webAudit).toHaveBeenCalledWith({ stage: 'not_found' });
    });

    it.each([
        ['rate_limited', { data: { status: 'rate_limited' }, error: null }, { kind: 'rate_limited' }],
        ['a failed call', { data: null, error: { message: 'down' } }, { kind: 'error' }],
    ])('on %s: keeps the code for a later launch', async (_label, rpcResult, expected) => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue(rpcResult);
        expect(await consumePendingWebAudit({ open })).toEqual(expected);
        expect(open).not.toHaveBeenCalled();
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('keeps the code when handing over fails (navigation threw)', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        open.mockRejectedValueOnce(new Error('no navigator'));
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'error' });
        expect(await getPendingWebAuditCode()).toBe(CODE);
        expect(Analytics.webAudit).not.toHaveBeenCalledWith({ stage: 'opened' });
        // Nothing was handed over, so nothing is latched: the next try opens it.
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
    });

    it('a session lookup that throws reads as signed out, not a crash', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockRejectedValue(new Error('storage'));
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'signed_out' });
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('only the first of two simultaneous callers claims and navigates', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        let release: (v: unknown) => void = () => {};
        supabase.rpc.mockReturnValue(new Promise((resolve) => { release = resolve; }));

        const first = consumePendingWebAudit({ open });
        const second = await consumePendingWebAudit({ open });
        expect(second).toEqual({ kind: 'busy' });

        release({ data: OK_ROW, error: null });
        expect(await first).toEqual({ kind: 'opened', code: CODE });
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledTimes(1);

        // The code stays pending until Money Scan acknowledges it, so a later
        // caller is stopped by the session latch instead.
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'already_opened', code: CODE });
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledTimes(1);
    });

    it('frees the latch after a failure so the next launch can try again', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockRejectedValueOnce(new Error('network'));
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'error' });
        supabase.rpc.mockResolvedValueOnce({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
    });

    it('does not lose a newer link that arrived while the older one was being claimed', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockImplementation(async () => {
            await setPendingWebAuditCode(OTHER); // a second link lands mid-claim
            return { data: OK_ROW, error: null };
        });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(await getPendingWebAuditCode()).toBe(OTHER);
        await acknowledgeWebAuditLoaded(CODE);
        expect(await getPendingWebAuditCode()).toBe(OTHER);
    });

    it('hands the audit over with the id of the account that claimed it', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(open.mock.calls[0][0]).toMatchObject({ code: CODE, claimantId: 'u-real', payload: { v: 1 } });
    });

    describe('the account changes while the claim is on the wire', () => {
        // Account A's claim is pending; the device signs out and signs in as B
        // (or signs out for good, or is left on an anonymous session); the late
        // answer must never reach Money Scan under whoever is signed in now.
        async function startClaimThenSwitchTo(after: unknown) {
            await setPendingWebAuditCode(CODE);
            supabase.auth.getSession.mockResolvedValueOnce(realSession).mockResolvedValueOnce(after);
            let answer: (v: unknown) => void = () => {};
            supabase.rpc.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
            const pending = consumePendingWebAudit({ open });
            // The claim has reached the wire; the account changes; the answer lands.
            await new Promise((r) => setTimeout(r, 0));
            expect(supabase.rpc).toHaveBeenCalledTimes(1);
            answer({ data: OK_ROW, error: null });
            return pending;
        }

        it.each([
            ['another real account signed in', otherSession],
            ['nobody is signed in', noSession],
            ['only an anonymous session is left', anonSession],
        ])('%s: nothing opens, the pending code is kept and nothing is latched', async (_label, after) => {
            expect(await startClaimThenSwitchTo(after)).toEqual({ kind: 'account_changed' });
            expect(open).not.toHaveBeenCalled();
            expect(takeWebAuditHandoff()).toBeNull();
            expect(await getPendingWebAuditCode()).toBe(CODE);
            expect(Analytics.webAudit).not.toHaveBeenCalled();

            // Not latched, not stuck busy: the account now signed in claims it for itself.
            supabase.auth.getSession.mockResolvedValue(otherSession);
            supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
            expect(supabase.rpc).toHaveBeenCalledTimes(2);
            expect(open.mock.calls[0][0]).toMatchObject({ code: CODE, claimantId: 'u-other' });
        });

        it('a session lookup that throws after the answer is treated as a change, not a pass', async () => {
            await setPendingWebAuditCode(CODE);
            supabase.auth.getSession.mockResolvedValueOnce(realSession).mockRejectedValueOnce(new Error('storage'));
            supabase.rpc.mockResolvedValueOnce({ data: OK_ROW, error: null });
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'account_changed' });
            expect(open).not.toHaveBeenCalled();
            expect(await getPendingWebAuditCode()).toBe(CODE);
        });

        it('does not clear the code on a not_found that was the old account\'s answer', async () => {
            await setPendingWebAuditCode(CODE);
            supabase.auth.getSession.mockResolvedValueOnce(realSession).mockResolvedValueOnce(otherSession);
            supabase.rpc.mockResolvedValueOnce({ data: { status: 'not_found' }, error: null });
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'account_changed' });
            expect(await getPendingWebAuditCode()).toBe(CODE);
            expect(Analytics.webAudit).not.toHaveBeenCalled();
        });

        it('the same account still signed in (a token refresh is not a change) opens as before', async () => {
            await setPendingWebAuditCode(CODE);
            supabase.auth.getSession.mockResolvedValueOnce(realSession).mockResolvedValueOnce({
                data: { session: { user: { id: 'u-real', is_anonymous: false }, access_token: 'refreshed' } },
            });
            supabase.rpc.mockResolvedValueOnce({ data: OK_ROW, error: null });
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
            expect(open).toHaveBeenCalledTimes(1);
        });
    });

    describe('a payload that cannot be read', () => {
        it('is terminal like a missing audit: clears the code, never opens, and says so once', async () => {
            await setPendingWebAuditCode(CODE);
            supabase.auth.getSession.mockResolvedValue(realSession);
            supabase.rpc.mockResolvedValue({
                data: { status: 'ok', payload: { v: 1, analysis: { itemized_transactions: 'lots' } } },
                error: null,
            });
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'not_found' });
            expect(open).not.toHaveBeenCalled();
            expect(await getPendingWebAuditCode()).toBeNull();
            expect(Analytics.webAudit).toHaveBeenCalledWith({ stage: 'not_found' });
            // Nothing left to claim: it is not retried on the next launch.
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'none' });
        });

        it('a payload from a newer version is kept for retry, not cleared', async () => {
            await setPendingWebAuditCode(CODE);
            supabase.auth.getSession.mockResolvedValue(realSession);
            supabase.rpc.mockResolvedValue({ data: { status: 'ok', payload: { v: 2, analysis: {} } }, error: null });
            expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'error' });
            expect(await getPendingWebAuditCode()).toBe(CODE);
        });
    });
});

describe('the currency guard (a website check is always GBP)', () => {
    it('reads the audit currency, and a payload that names none is GBP', () => {
        expect(webAuditCurrency({ currency_code: 'GBP' })).toBe('GBP');
        expect(webAuditCurrency({ currency_code: 'eur' })).toBe('EUR');
        expect(webAuditCurrency({ currency_code: null })).toBe('GBP');
        expect(webAuditCurrency(parseWebAuditPayload({ v: 1, analysis: {} })!)).toBe('GBP');
    });

    it.each([
        ['GBP audit, GBP account', 'GBP', 'GBP', null],
        ['no currency in the audit, GBP account', null, 'GBP', null],
        ['case and padding are ignored', 'gbp', ' GBP ', null],
        ['an account with no currency is GBP, like the rest of the app', 'GBP', '', null],
        ['an account with no currency (undefined) is GBP', 'GBP', undefined, null],
        ['GBP audit, USD account', 'GBP', 'USD', { audit: 'GBP', account: 'USD' }],
        ['GBP audit, EUR account', 'GBP', 'EUR', { audit: 'GBP', account: 'EUR' }],
        ['no currency in the audit (GBP), NGN account', null, 'NGN', { audit: 'GBP', account: 'NGN' }],
        ['EUR audit, GBP account', 'EUR', 'GBP', { audit: 'EUR', account: 'GBP' }],
    ])('%s', (_label, auditCurrency, accountCurrency, expected) => {
        expect(webAuditCurrencyMismatch({ currency_code: auditCurrency }, accountCurrency)).toEqual(expected);
    });

    it('labels a known currency with its symbol and anything else as the bare code', () => {
        expect(webAuditCurrencyLabel('GBP')).toBe('£ (GBP)');
        expect(webAuditCurrencyLabel('USD')).toBe('$ (USD)');
        expect(webAuditCurrencyLabel('XXX')).toBe('XXX');
    });

    it('fills {0} and {1}, each as one bidi-isolated run, in whatever order a translation puts them', () => {
        expect(fillWebAuditCurrencyLine('in {0}, but uses {1}.', { audit: 'GBP', account: 'USD' }))
            .toBe('in \u2068£ (GBP)\u2069, but uses \u2068$ (USD)\u2069.');
        expect(fillWebAuditCurrencyLine('{1} / {0}', { audit: 'GBP', account: 'EUR' }))
            .toBe('\u2068€ (EUR)\u2069 / \u2068£ (GBP)\u2069');
        expect(fillWebAuditCurrencyLine('{1}', { audit: 'GBP', account: 'USD' })).not.toContain('{');
    });
});

describe('loadWebAuditForPrefill (the anonymous read)', () => {
    const ensureSession = jest.fn();
    beforeEach(() => { ensureSession.mockReset(); ensureSession.mockResolvedValue(undefined); });

    it('needs a pending code and does nothing without one', async () => {
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(ensureSession).not.toHaveBeenCalled();
        expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('reads the audit on an anonymous session and NEVER clears the pending code', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        const audit = await loadWebAuditForPrefill({ ensureSession });
        expect(ensureSession).toHaveBeenCalledTimes(1);
        expect(audit).toMatchObject({ code: CODE, payload: { v: 1 } });
        // The bound claim after sign-up still needs it.
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('also works when the anonymous scan session already exists', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(anonSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await loadWebAuditForPrefill({ ensureSession })).not.toBeNull();
    });

    it('leaves a real signed-in account to the bound path (would bind it otherwise)', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(ensureSession).not.toHaveBeenCalled();
        expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('is null, not a crash, when the anonymous session cannot be made', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        ensureSession.mockRejectedValue(new Error('anonymous sign-ins are off'));
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('spends one call across remounts: a found audit is cached', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        const a = await loadWebAuditForPrefill({ ensureSession });
        const b = await loadWebAuditForPrefill({ ensureSession });
        expect(b).toBe(a);
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
    });

    it('does not keep asking about a code the server does not know', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        supabase.rpc.mockResolvedValue({ data: { status: 'not_found' }, error: null });
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        // Still pending: the bound claim decides what to tell the user.
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('does not keep asking about an audit saved in a shape that cannot be read', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        supabase.rpc.mockResolvedValue({
            data: { status: 'ok', payload: { v: 1, analysis: { subscriptions: 'Netflix' } } },
            error: null,
        });
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
    });

    it('retries after a transient failure', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        supabase.rpc.mockResolvedValueOnce({ data: { status: 'rate_limited' }, error: null });
        expect(await loadWebAuditForPrefill({ ensureSession })).toBeNull();
        supabase.rpc.mockResolvedValueOnce({ data: OK_ROW, error: null });
        expect(await loadWebAuditForPrefill({ ensureSession })).not.toBeNull();
    });

    it('shares one in-flight read between simultaneous callers', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(noSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        const [a, b] = await Promise.all([
            loadWebAuditForPrefill({ ensureSession }),
            loadWebAuditForPrefill({ ensureSession }),
        ]);
        expect(a).toBe(b);
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
    });
});

describe('the handoff store', () => {
    const audit: BoundWebAudit = {
        code: CODE,
        payload: parseWebAuditPayload(PAYLOAD)!,
        expiresAt: null,
        claimantId: 'u-real',
    };

    it('is take-once', () => {
        setWebAuditHandoff(audit);
        expect(takeWebAuditHandoff()).toBe(audit);
        expect(takeWebAuditHandoff()).toBeNull();
    });

    it('goes stale, so a failed navigation cannot hijack a later visit', () => {
        setWebAuditHandoff(audit, 1_000);
        expect(takeWebAuditHandoff(1_000 + WEB_AUDIT_HANDOFF_TTL_MS + 1)).toBeNull();
        setWebAuditHandoff(audit, 1_000);
        expect(takeWebAuditHandoff(1_000 + WEB_AUDIT_HANDOFF_TTL_MS)).toBe(audit);
    });

    it('can be looked at without being taken, and every handoff set has an id of its own', () => {
        expect(peekWebAuditHandoffId()).toBeNull();

        setWebAuditHandoff(audit);
        const first = peekWebAuditHandoffId();
        expect(first).not.toBeNull();
        expect(peekWebAuditHandoffId()).toBe(first); // looking takes nothing
        expect(takeWebAuditHandoff()).toBe(audit);
        expect(peekWebAuditHandoffId()).toBeNull();

        // The same audit set again is a different handoff: it is never mistaken for the first.
        setWebAuditHandoff(audit);
        expect(peekWebAuditHandoffId()).not.toBe(first);
    });

    it('does not report a stale handoff as held', () => {
        setWebAuditHandoff(audit, 1_000);
        expect(peekWebAuditHandoffId(1_000 + WEB_AUDIT_HANDOFF_TTL_MS)).not.toBeNull();
        expect(peekWebAuditHandoffId(1_000 + WEB_AUDIT_HANDOFF_TTL_MS + 1)).toBeNull();
    });

    it('tells a screen that is already mounted, and stops when it unsubscribes', () => {
        const heard = jest.fn();
        const off = subscribeWebAuditHandoff(heard);
        setWebAuditHandoff(audit);
        expect(heard).toHaveBeenCalledTimes(1);
        expect(takeWebAuditHandoff()).toBe(audit);
        off();
        setWebAuditHandoff(audit);
        expect(heard).toHaveBeenCalledTimes(1);
    });

    it('a listener that throws does not break the handoff', () => {
        const off = subscribeWebAuditHandoff(() => { throw new Error('bad listener'); });
        expect(() => setWebAuditHandoff(audit)).not.toThrow();
        expect(takeWebAuditHandoff()).toBe(audit);
        off();
    });
});

describe('Money Scan only takes the audit its own account claimed (takeWebAuditForAccount)', () => {
    const audit: BoundWebAudit = {
        code: CODE,
        payload: parseWebAuditPayload(PAYLOAD)!,
        expiresAt: null,
        claimantId: 'u-real',
    };
    const open = jest.fn();
    beforeEach(() => { open.mockReset(); });

    it('hands the claimant its audit, once', () => {
        setWebAuditHandoff(audit);
        expect(takeWebAuditForAccount('u-real')).toBe(audit);
        expect(takeWebAuditForAccount('u-real')).toBeNull();
    });

    it('goes stale like the raw store', () => {
        setWebAuditHandoff(audit, 1_000);
        expect(takeWebAuditForAccount('u-real', 1_000 + WEB_AUDIT_HANDOFF_TTL_MS + 1)).toBeNull();
    });

    it.each([
        ['another account', 'u-other'],
        ['no account', null],
        ['an undefined id', undefined],
        ['an empty id', ''],
    ])('refuses it for %s, drops it, and keeps the pending code', async (_label, userId) => {
        await setPendingWebAuditCode(CODE);
        setWebAuditHandoff(audit);
        expect(takeWebAuditForAccount(userId)).toBeNull();
        // Dropped, not left for the next taker.
        expect(takeWebAuditHandoff()).toBeNull();
        expect(await getPendingWebAuditCode()).toBe(CODE);
        // Not discardWebAudit: nothing is counted as opened either.
        expect(Analytics.webAudit).not.toHaveBeenCalled();
    });

    it('an audit of account A reaching account B frees the code: B claims it for itself next', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        open.mockImplementation((a: BoundWebAudit) => { setWebAuditHandoff(a); });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        // The latch would answer already_opened until Money Scan settles it.
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'already_opened', code: CODE });

        // B's Money Scan hears about A's audit and refuses it.
        expect(takeWebAuditForAccount('u-other')).toBeNull();
        supabase.auth.getSession.mockResolvedValue(otherSession);
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        expect(open).toHaveBeenCalledTimes(2);
        expect(takeWebAuditForAccount('u-other')).toMatchObject({ claimantId: 'u-other' });
    });

    it('releaseWebAuditHandoff frees the latch and does not touch the pending code', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        releaseWebAuditHandoff('abcde-23456');
        expect(await getPendingWebAuditCode()).toBe(CODE);
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
    });
});

describe('signing out, or another account signing in, resets the in-memory handoff (resetWebAuditSessionState)', () => {
    const audit: BoundWebAudit = {
        code: CODE,
        payload: parseWebAuditPayload(PAYLOAD)!,
        expiresAt: null,
        claimantId: 'u-real',
    };
    const open = jest.fn();

    it('empties the handoff, so even its own account finds nothing, and keeps the pending code', async () => {
        await setPendingWebAuditCode(CODE);
        setWebAuditHandoff(audit);
        resetWebAuditSessionState();
        expect(takeWebAuditForAccount('u-real')).toBeNull();
        expect(takeWebAuditHandoff()).toBeNull();
        expect(await getPendingWebAuditCode()).toBe(CODE);
    });

    it('forgets what was handed over, so the next account is not told already_opened', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        open.mockReset();
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
        resetWebAuditSessionState();
        supabase.auth.getSession.mockResolvedValue(otherSession);
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'opened', code: CODE });
    });

    it('leaves a screen that is listening subscribed (only the stored audit goes)', () => {
        const heard = jest.fn();
        const off = subscribeWebAuditHandoff(heard);
        resetWebAuditSessionState();
        setWebAuditHandoff(audit);
        expect(heard).toHaveBeenCalledTimes(1);
        off();
    });

    it('does not release a claim that is still in flight: that one checks the account itself', async () => {
        await setPendingWebAuditCode(CODE);
        supabase.auth.getSession.mockResolvedValue(realSession);
        let answer: (v: unknown) => void = () => {};
        supabase.rpc.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
        open.mockReset();
        const first = consumePendingWebAudit({ open });
        await new Promise((r) => setTimeout(r, 0));
        resetWebAuditSessionState();
        // Still the only claimer: a second caller is told to wait.
        expect(await consumePendingWebAudit({ open })).toEqual({ kind: 'busy' });
        answer({ data: OK_ROW, error: null });
        await first;
    });
});

describe('screen tracking never carries the code', () => {
    it('scrubs /web-audit/<code> even when the code has no digit', () => {
        // looksLikeId would let an all-letters code through.
        expect(normalizeScreenPath('/web-audit/ABCDEFGHJK')).toBe('/web-audit/:code');
        expect(normalizeScreenPath(`/web-audit/${CODE}`)).toBe('/web-audit/:code');
        expect(normalizeScreenPath(`/web-audit/${CODE}?utm_source=qr`)).toBe('/web-audit/:code');
    });
});
