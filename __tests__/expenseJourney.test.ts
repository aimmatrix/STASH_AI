/**
 * lib/expenseJourney.ts, the expense journey tracker (analytics schema 2,
 * final_design.md §A.2 and §D.2): one journey per "record this spending" task,
 * across hand-offs, with its attempts and save tries, ended exactly once (or
 * reconstructed at the next launch), and never a word of what was typed.
 *
 * Every captured canonical event is checked against the catalogue on its own
 * (RULE 7): `feature`, `feature_area` and `policy_edits` dropped, then
 * validateCanonical(...).edits === 0 and no new `canonical_*` violation.
 */
// Local day buckets and the 30-minute link are clock maths: pin the zone.
process.env.TZ = 'Europe/London';

import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

const mockStore = new Map<string, string>();
const mockPosthog = {
    capture: jest.fn(),
    ready: jest.fn(() => Promise.resolve()),
    getDistinctId: jest.fn(() => 'user-1'),
};
let mockUuidThrows = false;
jest.mock('../lib/posthog', () => ({ posthog: mockPosthog }));
jest.mock('expo-crypto', () => ({
    randomUUID: () => {
        if (mockUuidThrows) throw new Error('no crypto');
        return jest.requireActual('crypto').randomUUID();
    },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockStore.delete(k); }),
        clear: jest.fn(async () => { mockStore.clear(); }),
    },
}));

type Journey = typeof import('../lib/expenseJourney');
type Bus = typeof import('../lib/analyticsBus');
type SaveInput = import('../lib/expenseJourney').SaveResultInput;
const STORE_KEY = 'analytics:expense_journeys_v1';
const T0 = new Date('2026-10-12T09:00:00.000Z');

let J: Journey;
let bus: Bus;
let appStateHandlers: ((state: string) => void)[] = [];

/** A fresh JS runtime: new module instances (new runtime id), the same AsyncStorage. */
function launch(): void {
    jest.resetModules();
    appStateHandlers = [];
    const { AppState } = require('react-native');
    jest.spyOn(AppState, 'addEventListener').mockImplementation((...args: unknown[]) => {
        appStateHandlers.push(args[1] as (state: string) => void);
        return { remove: jest.fn() };
    });
    J = require('../lib/expenseJourney');
    bus = require('../lib/analyticsBus');
}

const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
};
const settle = async () => {
    await jest.advanceTimersByTimeAsync(600);
    await flush();
};

/** Captured events (policy/feature stamps dropped), each validated on its own (RULE 7). */
function events(): [string, Record<string, unknown>][] {
    return mockPosthog.capture.mock.calls
        .filter(([name]) => String(name).startsWith('expense_'))
        .map(([name, props]) => {
            const { feature: _f, feature_area: _a, policy_edits: _p, ...rest } = props as Record<string, unknown>;
            const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
            expect(validateCanonical(name as string, rest).edits).toBe(0);
            expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
            return [name as string, rest] as [string, Record<string, unknown>];
        });
}
const names = () => events().map(([name]) => name);
const all = (name: string) => events().filter(([n]) => n === name).map(([, p]) => p);
const last = (name: string) => all(name).pop();
const stored = (): { open: { id: string; ended_at: number | null }[]; lastEnded: unknown } =>
    JSON.parse(mockStore.get(STORE_KEY) ?? '{"open":[],"lastEnded":null}');

const qe = (o: Partial<Parameters<Journey['beginExpenseJourney']>[0]> = {}) =>
    J.beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'user-1', entryPoint: 'home_fab', ...o });

beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    mockStore.clear();
    mockPosthog.capture.mockReset();
    mockPosthog.ready.mockClear();
    mockPosthog.getDistinctId.mockReset().mockReturnValue('user-1');
    mockUuidThrows = false;
    resetPolicyViolations();
    launch();
});

afterEach(() => {
    jest.useRealTimers();
});

describe('one journey, ended once', () => {
    it('started once with exactly the §A.2 props; a second end is a no-op', () => {
        const h = qe({ legacyEntry: 'home', prefillKind: 'none' });
        h.end({ exitVia: 'close_button' });
        h.end({ exitVia: 'backdrop' });
        h.end({ outcome: 'saved' });
        expect(names()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        expect(last('expense_journey_started')).toEqual({
            journey_id: h.id, surface: 'quick_expense', entry_point: 'home_fab', start_kind: 'user_open', net: 'unknown',
            legacy_entry: 'home', prefill_kind: 'none',
        });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'close_button' });
        expect(h.isEnded()).toBe(true);
    });

    it('the network comes from the in-memory cache', () => {
        bus.noteNetworkState(false);
        const h = qe();
        h.end();
        expect(last('expense_journey_started')).toMatchObject({ net: 'offline' });
        expect(last('expense_journey_ended')).toMatchObject({ net: 'offline' });
    });

    it('a deferred journey starts only at start(), once; one never drawn ends without an event', () => {
        const drawn = qe({ deferStart: true });
        expect(names()).toEqual([]);
        drawn.start();
        drawn.start();
        expect(names()).toEqual(['expense_journey_started']);
        const hidden = qe({ deferStart: true });
        hidden.end({ exitVia: 'unknown' });
        expect(hidden.isEnded()).toBe(true);
        expect(names()).toEqual(['expense_journey_started']);
    });

    it('StrictMode-style double begin/end in one tick: one journey per begin', () => {
        const a = qe();
        a.end({ exitVia: 'unmount' });
        const b = qe();
        b.end({ exitVia: 'unmount' });
        expect(a.id).not.toBe(b.id);
        expect(all('expense_journey_started').map((p) => p.journey_id)).toEqual([a.id, b.id]);
        expect(all('expense_journey_ended').map((p) => p.journey_id)).toEqual([a.id, b.id]);
    });

    it('no uuid (expo-crypto throws): a no-op journey, nothing sent, nothing thrown', () => {
        mockUuidThrows = true;
        const h = qe();
        expect(h.id).toBe('');
        expect(() => {
            h.stage('saving_server');
            h.beginAttempt('typed').beginSave().result({ outcome: 'failed' });
            h.end();
        }).not.toThrow();
        expect(names()).toEqual([]);
    });

    it('at most 10 open journeys: the 11th ends the oldest (exit unknown)', () => {
        const first = qe();
        for (let i = 0; i < 9; i++) {
            jest.advanceTimersByTime(10);
            qe();
        }
        expect(names().filter((n) => n === 'expense_journey_ended')).toHaveLength(0);
        jest.advanceTimersByTime(10);
        qe();
        expect(all('expense_journey_ended')).toEqual([
            expect.objectContaining({ journey_id: first.id, exit_via: 'unknown', outcome: 'abandoned' }),
        ]);
    });
});

describe('hand-offs', () => {
    it('Quick Expense → scanner continues the journey: no second started, the path grows, the old handle is stale', () => {
        const q = qe({ deferStart: true });
        q.start();
        J.handoffExpenseJourney(q, 'scanner');
        q.end({ exitVia: 'close_button' }); // the closing sheet: ignored while the hand-off is fresh
        const s = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1', scanAccess: 'pro' });
        expect(s.id).toBe(q.id);
        expect(s.surface).toBe('scanner');
        s.start();
        expect(names()).toEqual(['expense_journey_started']);
        q.end({ exitVia: 'unknown' }); // stale handle (the scanner owns it now)
        expect(names()).toEqual(['expense_journey_started']);
        s.end({ exitVia: 'header_back' });
        expect(last('expense_journey_ended')).toMatchObject({
            journey_id: q.id, surface: 'scanner', surfaces_path: 'quick_expense>scanner', entry_point: 'home_fab', exit_via: 'header_back',
        });
    });

    it('a hand-off nobody picks up within 15 s ends the journey (cause unknown)', () => {
        const q = qe();
        J.handoffExpenseJourney(q, 'voice');
        q.end({ exitVia: 'close_button' });
        expect(names()).toEqual(['expense_journey_started']);
        jest.advanceTimersByTime(15_200);
        expect(last('expense_journey_ended')).toMatchObject({ journey_id: q.id, exit_via: 'unknown', outcome: 'abandoned' });
        // A later voice screen is a new journey.
        const v = J.beginExpenseJourney({ surface: 'voice', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_direct' });
        expect(v.id).not.toBe(q.id);
    });

    it('a noted entry point is consumed once by the next journey without its own, and goes stale after 15 s', () => {
        J.noteExpenseEntryPoint('home_daily_scan');
        const a = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        const b = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        J.noteExpenseEntryPoint('scan_gift');
        jest.advanceTimersByTime(15_001);
        const c = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        const entry = (id: string) => all('expense_journey_started').find((p) => p.journey_id === id)!.entry_point;
        expect([entry(a.id), entry(b.id), entry(c.id)]).toEqual(['home_daily_scan', 'unknown', 'unknown']);
    });
});

describe('save tries and the derived outcome (§A.2)', () => {
    const typedSave = (h: ReturnType<typeof qe>, p: SaveInput) => {
        const attempt = h.currentAttempt() ?? h.beginAttempt('typed');
        attempt.beginSave().result(p);
    };

    it.each([
        ['saved (server)', [{ outcome: 'server_confirmed', items: { saved: 1 } }], 'saved', 'server_confirmed'],
        ['saved (queued)', [{ outcome: 'local_queued', items: { queued: 1 } }], 'saved', 'local_queued'],
        ['saved (both, mixed)', [{ outcome: 'server_confirmed', items: { saved: 1 } }, { outcome: 'local_queued', items: { queued: 1 } }], 'saved', 'mixed'],
        ['partially_saved (a partial try)', [{ outcome: 'partial', items: { saved: 1, notSaved: 2 }, errorCode: 'server' }], 'partially_saved', 'server_confirmed'],
        ['partially_saved (durable, then a failed retry)', [{ outcome: 'server_confirmed', items: { saved: 1 } }, { outcome: 'failed', errorCode: 'network' }], 'partially_saved', 'server_confirmed'],
        ['duplicates_only', [{ outcome: 'duplicates_only', items: { duplicate: 2 } }], 'duplicates_only', 'none'],
        ['unconfirmed', [{ outcome: 'unconfirmed' }], 'unconfirmed', 'none'],
        ['failed', [{ outcome: 'failed', errorCode: 'rpc_wallet_failed' }], 'failed', 'none'],
        ['abandoned (only a blocked try: nothing reached a write)', [{ outcome: 'blocked', blockReason: 'invalid_amount' }], 'abandoned', 'none'],
        ['abandoned (no try)', [], 'abandoned', 'none'],
    ] as [string, SaveInput[], string, string][])('%s', (_label, tries, outcome, persistence) => {
        const h = qe();
        for (const t of tries) typedSave(h, t);
        h.end({ exitVia: 'close_button' });
        const ended = last('expense_journey_ended')!;
        expect(ended).toMatchObject({ outcome, persistence });
        if (['saved', 'partially_saved', 'duplicates_only'].includes(outcome)) expect(ended).not.toHaveProperty('exit_via');
        else expect(ended).toMatchObject({ exit_via: 'close_button' });
        if (outcome === 'failed') expect(ended).toMatchObject({ error_code: 'rpc_wallet_failed' });
        if (outcome === 'partially_saved') expect(ended.error_code).toBeDefined();
    });

    it('blocked = nothing durable and the journey stopped at a gate', () => {
        const h = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        h.stage('gate_pro');
        h.end({ exitVia: 'header_back' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'blocked', last_stage: 'gate_pro' });
    });

    it('a build without the voice module (stage unavailable) is blocked, not abandoned (contract §2.2)', () => {
        const h = J.beginExpenseJourney({ surface: 'voice', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_direct' });
        h.stage('unavailable');
        h.end({ exitVia: 'close_button' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'blocked', last_stage: 'unavailable', exit_via: 'close_button' });
    });

    it('an explicit outcome wins over the derivation', () => {
        const h = qe();
        h.stage('saving_server');
        h.beginAttempt('typed').beginSave().result({ outcome: 'failed', errorCode: 'save_threw' });
        h.end({ outcome: 'failed', exitVia: 'unknown' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'failed', error_code: 'save_threw', exit_via: 'unknown' });
    });

    it('a failed try that already wrote items is reported as partial, and the journey as partially_saved', () => {
        const h = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'u1', entryPoint: 'home_daily_scan' });
        h.start();
        h.beginAttempt('screenshot_scan').beginSave().result({ outcome: 'failed', errorCode: 'save_threw', items: { saved: 3, notSaved: 2 } });
        expect(last('expense_save_result')).toMatchObject({ outcome: 'partial', error_code: 'save_threw', items_saved_band: '2-5' });
        h.end({ exitVia: 'header_back' });
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'partially_saved', persistence: 'server_confirmed', error_code: 'save_threw',
        });
    });

    it('durable tries fold into the end with no save_result; non-durable ones are their own event', () => {
        const h = qe();
        const attempt = h.beginAttempt('typed');
        attempt.beginSave().result({ outcome: 'blocked', blockReason: 'invalid_amount' });
        attempt.beginSave().result({
            outcome: 'server_confirmed', items: { saved: 1 }, logDelayNewest: 'same_day', categoryChoice: 'auto', named: true,
            prefillKind: 'none', correctedFields: [],
        });
        h.end();
        expect(names()).toEqual(['expense_journey_started', 'expense_save_result', 'expense_journey_ended']);
        expect(last('expense_save_result')).toEqual({
            journey_id: h.id, attempt_index: 1, save_try: 1, surface: 'quick_expense', input_method: 'typed', outcome: 'blocked',
            net: 'unknown', block_reason: 'invalid_amount',
        });
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'saved', attempt_count: 1, save_try_count: 2, blocked_count: 1, error_count: 0, log_delay: 'same_day',
            category_choice: 'auto', named: true, prefill_kind: 'none', items_saved_band: '1', items_queued: 0, last_stage: 'done',
        });
        expect(last('expense_journey_ended')).not.toHaveProperty('corrected_fields');
    });

    it('a concurrent second save gets n+1 and concurrent:true, and its durable result is sent', () => {
        const h = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        const attempt = h.beginAttempt('screenshot_scan');
        const first = attempt.beginSave();
        const second = attempt.beginSave();
        expect([first.n, first.concurrent, second.n, second.concurrent]).toEqual([1, false, 2, true]);
        second.result({ outcome: 'server_confirmed', items: { saved: 3 } });
        first.result({ outcome: 'server_confirmed', items: { saved: 3 } });
        expect(all('expense_save_result')).toEqual([
            expect.objectContaining({ save_try: 2, outcome: 'server_confirmed', concurrent: true, items_saved_band: '2-5' }),
        ]);
    });

    it('a close while the save is still on its way is ignored: the save tail ends the journey', () => {
        const h = qe();
        const saveTry = h.beginAttempt('typed').beginSave();
        h.stage('saving_server');
        h.end({ exitVia: 'close_button' });
        expect(names()).toEqual(['expense_journey_started']);
        saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 } });
        h.end();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', last_stage: 'done' });
    });

    it('form_ms (typed) runs from the start to the Save tap; active_ms counts foreground time only', () => {
        const h = qe();
        jest.advanceTimersByTime(4_000);
        appStateHandlers.forEach((fn) => fn('background'));
        jest.advanceTimersByTime(40_000);
        appStateHandlers.forEach((fn) => fn('active'));
        jest.advanceTimersByTime(2_000);
        h.beginAttempt('typed').beginSave().result({ outcome: 'server_confirmed', items: { saved: 1 } });
        h.end();
        expect(last('expense_journey_ended')).toMatchObject({ form_ms: 46_000, active_ms: 6_000, background_count: 1 });
    });

    it('capture results: assisted methods only, once per attempt, counts banded and capped, errors counted', () => {
        const h = qe();
        h.beginAttempt('typed').captureResult({ outcome: 'rows' }); // typed never has one
        const receipt = h.beginAttempt('receipt_scan');
        receipt.captureResult({
            outcome: 'error', errorCode: 'receipt_unreadable', imageSource: 'camera', imageCount: 9, extractMs: 5_000_000,
        });
        receipt.captureResult({ outcome: 'rows' }); // a second one for the same attempt is dropped
        const typed = h.beginAttempt('typed', { isFallback: true, fallbackFrom: 'receipt_scan' });
        typed.beginSave().result({ outcome: 'server_confirmed', items: { saved: 1 } });
        h.end();
        expect(all('expense_capture_result')).toEqual([{
            journey_id: h.id, attempt_index: 2, surface: 'quick_expense', input_method: 'receipt_scan', outcome: 'error', net: 'unknown',
            error_code: 'receipt_unreadable', image_source: 'camera', image_count: 6, extract_ms: 1_800_000,
        }]);
        expect(last('expense_journey_ended')).toMatchObject({
            methods_path: 'typed>receipt_scan>typed', attempt_count: 3, error_count: 1, final_input_method: 'typed', outcome: 'saved',
        });
    });

    it('a fallback capture attempt says so; one after the journey ended is marked', () => {
        const h = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        h.beginAttempt('screenshot_scan', { isFallback: true, fallbackFrom: 'receipt_scan' })
            .captureResult({ outcome: 'empty', responseShape: 'list', resultCount: 0 });
        expect(last('expense_capture_result')).toMatchObject({
            is_fallback: true, fallback_from: 'receipt_scan', result_count_band: '0', response_shape: 'list',
        });
        const late = h.beginAttempt('screenshot_scan');
        h.end({ exitVia: 'header_back' });
        late.captureResult({ outcome: 'rows', resultCount: 2 });
        expect(last('expense_capture_result')).toMatchObject({ outcome: 'rows', after_journey_end: true });
    });
});

describe('the previous journey link (prev_*), across a relaunch', () => {
    const failedScan = () => {
        const s = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1', entryPoint: 'home_daily_scan' });
        s.beginAttempt('screenshot_scan').captureResult({ outcome: 'error', errorCode: 'rate_limited', errorStatus: 429 });
        s.end({ exitVia: 'header_back' });
    };

    it('set within 30 minutes (the store reloaded by the next runtime)', async () => {
        failedScan();
        await settle();
        launch();
        await flush();
        jest.advanceTimersByTime(29 * 60 * 1000);
        qe();
        expect(last('expense_journey_started')).toMatchObject({
            prev_journey_outcome: 'abandoned', prev_had_error: true, prev_input_method: 'screenshot_scan',
        });
    });

    it('not after 31 minutes, nor for another account', async () => {
        failedScan();
        await settle();
        launch();
        await flush();
        qe({ userId: 'user-2' });
        expect(last('expense_journey_started')).not.toHaveProperty('prev_journey_outcome');
        jest.advanceTimersByTime(31 * 60 * 1000);
        qe();
        expect(last('expense_journey_started')).not.toHaveProperty('prev_journey_outcome');
    });
});

describe('identity and recovery', () => {
    it('before every identity reset, open journeys end as sign_out; their later end/result are no-ops', () => {
        const a = qe();
        const b = J.beginExpenseJourney({ surface: 'voice', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_direct' });
        const saveTry = b.beginAttempt('voice_dictation').beginSave();
        bus.runBeforeResetHooks();
        expect(all('expense_journey_ended').map((p) => [p.journey_id, p.exit_via])).toEqual([[a.id, 'sign_out'], [b.id, 'sign_out']]);
        a.end({ outcome: 'saved' });
        saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 } });
        expect(names().filter((n) => n !== 'expense_journey_started')).toEqual(['expense_journey_ended', 'expense_journey_ended']);
    });

    it('sign-out that cleared storage leaves it cleared: the endings\' writes are followed by removing the key', async () => {
        const h = qe();
        h.beginAttempt('typed');
        await settle();
        expect(mockStore.get(STORE_KEY)).toContain('user-1');
        // Profile sign-out: AsyncStorage.clear(), then signOut() -> SIGNED_OUT -> the before-reset hooks.
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        await AsyncStorage.clear();
        bus.runBeforeResetHooks();
        expect(last('expense_journey_ended')).toMatchObject({ journey_id: h.id, exit_via: 'sign_out' });
        await settle();
        expect(mockStore.has(STORE_KEY)).toBe(false);
    });

    it('nothing of the signed-out account is written back under the next one (same runtime)', async () => {
        // An earlier runtime's user-1 journey is still waiting for recovery, and
        // user-1 finishes a journey in this one (lastEnded holds its uid).
        const prior = {
            id: 'prior-runtime-journey', uid: 'user-1', runtime_id: 'old', last_activity_at: Date.now(), ended_at: null,
            started_emitted: true, surfaces_path: ['quick_expense'], tries: [], attempts: [],
        };
        mockStore.set(STORE_KEY, JSON.stringify({ v: 1, open: [prior], lastEnded: null }));
        launch();
        const writes: string[] = [];
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => {
            writes.push(v);
            mockStore.set(k, v);
        });
        await flush();
        qe().end({ exitVia: 'close_button' });
        await settle();
        bus.runBeforeResetHooks();
        await settle();
        expect(mockStore.has(STORE_KEY)).toBe(false);
        writes.length = 0;
        // user-2 signs in: launch recovery, then a first journey, in the same runtime.
        mockPosthog.getDistinctId.mockReturnValue('user-2');
        await J.recoverInterruptedExpenseJourneys('user-2');
        const next = J.beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'user-2', entryPoint: 'home_fab' });
        next.end({ exitVia: 'close_button' });
        await settle();
        expect(writes.length).toBeGreaterThan(0);
        for (const w of writes) expect(w).not.toContain('user-1');
        expect(all('expense_journey_ended').filter((p) => p.journey_id === 'prior-runtime-journey')).toEqual([]);
        expect(last('expense_journey_started')).not.toHaveProperty('prev_journey_outcome');
    });

    it('a recovery still waiting for the store when the identity resets emits and writes nothing', async () => {
        qe();
        await settle();
        mockPosthog.capture.mockReset();
        launch();
        const done = J.recoverInterruptedExpenseJourneys('user-1');
        bus.runBeforeResetHooks();
        await done;
        await settle();
        expect(names()).toEqual([]);
        expect(mockStore.has(STORE_KEY)).toBe(false);
    });

    it('a journey a previous runtime left open ends at the next launch, reconstructed, at its last activity', async () => {
        const h = qe();
        h.beginAttempt('typed').beginSave();
        jest.advanceTimersByTime(3_000);
        h.stage('saving_server'); // written at once
        const lastActivity = Date.now();
        await flush();
        // The process dies here. Next launch:
        mockPosthog.capture.mockReset();
        jest.advanceTimersByTime(60_000);
        launch();
        const analytics = require('../lib/analytics');
        const track = jest.spyOn(analytics, 'track');
        await J.recoverInterruptedExpenseJourneys('user-1');
        expect(track).toHaveBeenCalledWith(
            'expense_journey_ended',
            expect.objectContaining({ journey_id: h.id, reconstructed: true }),
            { timestamp: new Date(lastActivity) },
        );
        expect(last('expense_journey_ended')).toMatchObject({
            journey_id: h.id, outcome: 'unconfirmed', last_stage: 'saving_server', exit_via: 'process_ended_foreground', net: 'unknown',
            reconstructed: true, save_try_count: 1,
        });
        expect(mockPosthog.capture.mock.calls.find(([n]) => n === 'expense_journey_ended')![2]).toEqual({ timestamp: new Date(lastActivity) });
        await flush();
        expect(stored().open).toEqual([]);
        // Recovered once: a second call finds nothing.
        await J.recoverInterruptedExpenseJourneys('user-1');
        expect(all('expense_journey_ended')).toHaveLength(1);
    });

    it('a journey cut off in the background is process_ended_background; derived when no save was on its way', async () => {
        const h = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
        h.stage('extracting');
        appStateHandlers.forEach((fn) => fn('background'));
        await flush();
        launch();
        await J.recoverInterruptedExpenseJourneys('user-1');
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'abandoned', exit_via: 'process_ended_background', last_stage: 'extracting', background_count: 1, reconstructed: true,
        });
    });

    it('another account\'s journeys are dropped silently', async () => {
        qe();
        await settle();
        mockPosthog.capture.mockReset();
        launch();
        await J.recoverInterruptedExpenseJourneys('user-2');
        expect(names()).toEqual([]);
        await flush();
        expect(stored().open).toEqual([]);
    });

    it('when the SDK is not identified as the user after 3 tries (2 s apart), all are dropped without an event', async () => {
        qe();
        await settle();
        mockPosthog.capture.mockReset();
        launch();
        mockPosthog.getDistinctId.mockReturnValue('anonymous-device-id');
        const done = J.recoverInterruptedExpenseJourneys('user-1');
        await jest.advanceTimersByTimeAsync(4_100);
        await done;
        expect(mockPosthog.ready).toHaveBeenCalled();
        expect(mockPosthog.getDistinctId).toHaveBeenCalledTimes(3);
        expect(names()).toEqual([]);
        await flush();
        expect(stored().open).toEqual([]);
    });

    it('journeys idle for more than 7 days are dropped without an event', async () => {
        qe();
        await settle();
        mockPosthog.capture.mockReset();
        jest.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
        launch();
        await J.recoverInterruptedExpenseJourneys('user-1');
        expect(names()).toEqual([]);
    });

    it('F5d: the end was captured but the last store write never landed: exactly one end (saved), never a second', async () => {
        const writes: string[] = [];
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => {
            writes.push(v);
            mockStore.set(k, v);
        });
        const h = qe();
        h.beginAttempt('typed').beginSave().result({ outcome: 'server_confirmed', items: { saved: 1 } });
        h.end();
        await flush();
        // The write that holds ended_at landed; the one after the capture "did not".
        const withEndedAt = writes.find((w) => (JSON.parse(w).open as { id: string; ended_at: number | null }[])
            .some((j) => j.id === h.id && j.ended_at !== null));
        expect(withEndedAt).toBeDefined();
        mockStore.set(STORE_KEY, withEndedAt!);
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { mockStore.set(k, v); });
        launch();
        await J.recoverInterruptedExpenseJourneys('user-1');
        expect(all('expense_journey_ended')).toEqual([expect.objectContaining({ journey_id: h.id, outcome: 'saved' })]);
        expect(all('expense_journey_ended')[0]).not.toHaveProperty('reconstructed');
    });

    it('a journey never drawn is not reconstructed', async () => {
        qe({ deferStart: true });
        await settle();
        launch();
        await J.recoverInterruptedExpenseJourneys('user-1');
        expect(names()).toEqual([]);
    });

    it('a store write that rejects never reaches the caller', async () => {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async () => { throw new Error('disk full'); });
        expect(() => {
            const h = qe();
            h.stage('saving_local');
            h.beginAttempt('typed').beginSave().result({ outcome: 'local_queued', items: { queued: 1 } });
            h.end();
        }).not.toThrow();
        await settle();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'local_queued', items_queued: 1 });
    });
});

describe('helpers', () => {
    it('entryPointFromLegacy maps every legacy entry 1:1', () => {
        const table: [Parameters<Journey['entryPointFromLegacy']>[0], string][] = [
            ['home', 'home_fab'], ['plan_card', 'plan_card'], ['weekly_recap', 'weekly_recap'], ['offline', 'offline_fab'],
            ['shake', 'shake'], ['push', 'push_quick_add'], ['siri_widget', 'siri_or_widget'], ['whisper', 'whisper'],
            ['check_in', 'check_in_link'], ['plan_checkin', 'plan_checkin'], ['first_wins', 'first_wins'], ['audit', 'audit'],
            ['scanner', 'unknown'], ['unknown', 'unknown'],
        ];
        for (const [entry, ep] of table) expect(J.entryPointFromLegacy(entry)).toBe(ep);
    });

    it('classifyExpenseError: the domain wins, then the expense sentinels, then the generic classes; never the message', () => {
        class PendingSpendsError extends Error {
            constructor() { super('Some spends are still saving'); this.name = 'PendingSpendsError'; }
        }
        const { SiriInputError } = require('../lib/siriExpense') as typeof import('../lib/siriExpense');
        class SiriSaveUnconfirmedError extends SiriInputError {}
        expect(J.classifyExpenseError(new PendingSpendsError())).toEqual({ error_code: 'pending_spends' });
        expect(J.classifyExpenseError(new SiriInputError('Say an amount, like £15 at Tesco.'))).toEqual({ error_code: 'parse_rejected' });
        // An unconfirmed save is not a rejected transcript: it falls through to the generic classes.
        expect(J.classifyExpenseError(new SiriSaveUnconfirmedError('I could not confirm whether that expense was saved.'))).toEqual({ error_code: 'unknown' });
        expect(J.classifyExpenseError({ status: 429, message: 'Too many at Tesco' })).toEqual({ error_code: 'rate_limited', error_status: 429 });
        expect(J.classifyExpenseError({ code: '23514' })).toEqual({ error_code: 'constraint' });
        expect(J.classifyExpenseError(new Error('boom'), 'save_threw')).toEqual({ error_code: 'save_threw' });
        expect(J.classifyExpenseError(null)).toEqual({ error_code: 'unknown' });
        expect(JSON.stringify(J.classifyExpenseError(new Error('£15 at Tesco')))).not.toContain('Tesco');
    });

    it('newLocalId is a uuid, or undefined when there is none', () => {
        expect(J.newLocalId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        mockUuidThrows = true;
        expect(J.newLocalId()).toBeUndefined();
    });
});
