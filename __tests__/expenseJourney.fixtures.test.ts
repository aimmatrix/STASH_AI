/**
 * Synthetic fixture journeys (design/expense_contract.md §6, updated to
 * final_design.md): each scripts what a surface does through the real tracker
 * (lib/expenseJourney.ts), the real legacy builders (lib/analytics.ts) and, for
 * the offline fixtures, the real queue (lib/offlineQueue.ts), then asserts the
 * exact event sequence PostHog would receive. Every captured canonical event is
 * validated on its own (RULE 7), and no captured value may carry a fixture
 * amount, merchant, date or DB id.
 */
process.env.TZ = 'Europe/London';

import { getPolicyViolations, isUuid, resetPolicyViolations } from '../lib/analyticsPolicy';
import { isCanonicalEvent, validateCanonical } from '../lib/analyticsCatalogue';

const mockStore = new Map<string, string>();
const mockPosthog = { capture: jest.fn(), ready: jest.fn(() => Promise.resolve()), getDistinctId: jest.fn(() => 'user-1') };
jest.mock('../lib/posthog', () => ({ posthog: mockPosthog }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockStore.delete(k); }),
        clear: jest.fn(async () => { mockStore.clear(); }),
    },
}));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('../lib/roundupSweep', () => ({ __esModule: true, maybeSweepRoundup: jest.fn(() => Promise.resolve(null)) }));

type Journey = typeof import('../lib/expenseJourney');
type Queue = typeof import('../lib/offlineQueue');
type AnalyticsModule = typeof import('../lib/analytics');

const T0 = new Date('2026-10-12T08:00:00.000Z');
/** What the fixtures typed: none of it may ever be sent. */
const CONTENT = ['Greggs', 'Pret Victoria', 'Tesco', '4.5', '12.34', '2026-10-1', 'row-1', 'txn-', 'local-'];

let J: Journey;
let Q: Queue;
let A: AnalyticsModule;
let appStateHandlers: ((state: string) => void)[] = [];

function launch(): void {
    jest.resetModules();
    appStateHandlers = [];
    const { AppState } = require('react-native');
    jest.spyOn(AppState, 'addEventListener').mockImplementation((...args: unknown[]) => {
        appStateHandlers.push(args[1] as (state: string) => void);
        return { remove: jest.fn() };
    });
    J = require('../lib/expenseJourney');
    Q = require('../lib/offlineQueue');
    A = require('../lib/analytics');
}

const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** Every captured event in order: canonical ones validated (RULE 7); stamps dropped. */
function sent(): [string, Record<string, unknown>][] {
    return mockPosthog.capture.mock.calls
        .filter(([name]) => !String(name).startsWith('$') && name !== 'activated')
        .map(([name, props]) => {
            const { feature: _f, feature_area: _a, policy_edits: _p, ...rest } = props as Record<string, unknown>;
            if (isCanonicalEvent(name as string)) {
                const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
                expect(validateCanonical(name as string, rest).edits).toBe(0);
                expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
            }
            return [name as string, rest] as [string, Record<string, unknown>];
        });
}
const sequence = () => sent().map(([name]) => name);
const one = (name: string) => {
    const found = sent().filter(([n]) => n === name);
    expect(found).toHaveLength(1);
    return found[0][1];
};
function expectNoContent(): void {
    const text = JSON.stringify(sent());
    for (const value of CONTENT) expect(text).not.toContain(value);
}

/** What Quick Expense does on an open (log_sheet_opened, then started when drawn). */
function openQuickExpense(entry: 'home' | 'push' = 'home') {
    const h = J.beginExpenseJourney({
        surface: 'quick_expense', startKind: 'user_open', userId: 'user-1', deferStart: true,
        entryPoint: J.entryPointFromLegacy(entry), legacyEntry: entry, prefillKind: 'none',
    });
    A.Analytics.logSheetOpened({ entry }, { journey_id: h.id });
    h.start();
    h.stage('form');
    return h;
}
const QE_RECORD = { category: 'Food', amount: 4.5, currency: '£', surface: 'quick_expense' as const, entry: 'home' as const, named: true };

beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    mockStore.clear();
    mockPosthog.capture.mockReset();
    mockPosthog.getDistinctId.mockReset().mockReturnValue('user-1');
    resetPolicyViolations();
    launch();
});

afterEach(() => {
    jest.useRealTimers();
});

it('F1 typed online: opened, started, one record, ended saved on the server', () => {
    const h = openQuickExpense();
    jest.advanceTimersByTime(7_000);
    const saveTry = h.beginAttempt('typed').beginSave();
    h.stage('saving_server');
    // ...the background tail lands:
    A.Analytics.transactionLogged(QE_RECORD, { journey_id: h.id, direction: 'expense', currency_iso: '£', persistence: 'server_confirmed' });
    saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 }, logDelayNewest: 'same_day', categoryChoice: 'auto', named: true, prefillKind: 'none' });
    h.end();

    expect(sequence()).toEqual(['log_sheet_opened', 'expense_journey_started', 'transaction_logged', 'expense_journey_ended']);
    expect(one('log_sheet_opened')).toEqual({ entry: 'home', journey_id: h.id });
    expect(one('expense_journey_started')).toMatchObject({ surface: 'quick_expense', entry_point: 'home_fab', start_kind: 'user_open' });
    expect(one('transaction_logged')).toMatchObject({
        journey_id: h.id, direction: 'expense', currency_iso: 'GBP', persistence: 'server_confirmed', amount_band: '<10',
    });
    expect(one('expense_journey_ended')).toMatchObject({
        outcome: 'saved', persistence: 'server_confirmed', attempt_count: 1, save_try_count: 1, form_ms: 7_000,
        log_delay: 'same_day', category_choice: 'auto', last_stage: 'done',
    });
    expectNoContent();
});

it('F3 receipt read fails, typed instead: one journey, receipt_scan>typed, one error', () => {
    const h = openQuickExpense();
    h.beginAttempt('receipt_scan').captureResult({ outcome: 'error', errorCode: 'receipt_unreadable', imageSource: 'library', imageCount: 1 });
    const typed = h.beginAttempt('typed', { isFallback: true, fallbackFrom: 'receipt_scan' });
    const saveTry = typed.beginSave();
    A.Analytics.transactionLogged(QE_RECORD, { journey_id: h.id, direction: 'expense', persistence: 'server_confirmed' });
    saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 }, prefillKind: 'none' });
    h.end();

    expect(sequence()).toEqual(['log_sheet_opened', 'expense_journey_started', 'expense_capture_result', 'transaction_logged', 'expense_journey_ended']);
    expect(one('expense_capture_result')).toMatchObject({ input_method: 'receipt_scan', attempt_index: 1, outcome: 'error', error_code: 'receipt_unreadable' });
    expect(one('expense_journey_ended')).toMatchObject({
        outcome: 'saved', methods_path: 'receipt_scan>typed', final_input_method: 'typed', error_count: 1, attempt_count: 2,
    });
    expectNoContent();
});

it('F3b voice fails, typed via the hand-off: still one journey', () => {
    const q = openQuickExpense();
    J.handoffExpenseJourney(q, 'voice');
    q.end({ exitVia: 'close_button' }); // the sheet closing for "Speak it"
    const v = J.beginExpenseJourney({ surface: 'voice', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_direct' });
    v.beginAttempt('voice_dictation').captureResult({ outcome: 'error', errorCode: 'parse_rejected' });
    J.handoffExpenseJourney(v, 'quick_expense');
    v.end({ exitVia: 'unmount' }); // the voice screen unmounting
    const back = J.beginExpenseJourney({
        surface: 'quick_expense', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_fallback', deferStart: true,
    });
    back.start();
    const saveTry = back.beginAttempt('typed', { isFallback: true, fallbackFrom: 'voice_dictation' }).beginSave();
    A.Analytics.transactionLogged(QE_RECORD, { journey_id: back.id, direction: 'expense', persistence: 'server_confirmed' });
    saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 } });
    back.end();

    expect([v.id, back.id]).toEqual([q.id, q.id]);
    // The rejected transcript opened no save try (app/voice-expense.tsx), so the
    // typed save is the journey's first and is not concurrent.
    expect(saveTry).toMatchObject({ n: 1, concurrent: false });
    expect(sequence()).toEqual(['log_sheet_opened', 'expense_journey_started', 'expense_capture_result', 'transaction_logged', 'expense_journey_ended']);
    expect(one('expense_journey_ended')).toMatchObject({
        outcome: 'saved', surfaces_path: 'quick_expense>voice>quick_expense', methods_path: 'voice_dictation>typed',
        entry_point: 'home_fab', surface: 'quick_expense', error_count: 1, save_try_count: 1,
    });
});

it('F3c a scan fails, then a new Quick Expense within 30 minutes: two journeys, the second linked to the first', () => {
    J.noteExpenseEntryPoint('home_daily_scan');
    const s = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1', scanAccess: 'pro' });
    s.stage('picking');
    s.beginAttempt('screenshot_scan').captureResult({ outcome: 'error', errorCode: 'rate_limited', errorStatus: 429, imageSource: 'library' });
    s.end({ exitVia: 'header_back' });
    jest.advanceTimersByTime(5 * 60 * 1000);
    const q = openQuickExpense();
    const saveTry = q.beginAttempt('typed').beginSave();
    A.Analytics.transactionLogged(QE_RECORD, { journey_id: q.id, persistence: 'server_confirmed' });
    saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 } });
    q.end();

    expect(sequence()).toEqual([
        'expense_journey_started', 'expense_capture_result', 'expense_journey_ended',
        'log_sheet_opened', 'expense_journey_started', 'transaction_logged', 'expense_journey_ended',
    ]);
    const [scanEnd, quickEnd] = sent().filter(([n]) => n === 'expense_journey_ended').map(([, p]) => p);
    expect(scanEnd).toMatchObject({ outcome: 'abandoned', exit_via: 'header_back', last_stage: 'picking', entry_point: 'home_daily_scan' });
    expect(scanEnd).not.toHaveProperty('error_code'); // abandoned: the last error is only counted
    expect(quickEnd).toMatchObject({ outcome: 'saved' });
    const quickStart = sent().filter(([n]) => n === 'expense_journey_started')[1][1];
    expect(quickStart).toMatchObject({ prev_journey_outcome: 'abandoned', prev_had_error: true, prev_input_method: 'screenshot_scan' });
});

it('F4 cancelled: push quick-add, an amount typed, then the X', () => {
    const h = openQuickExpense('push');
    h.dirty({ hadAmount: true, hadName: false });
    h.end({ exitVia: 'close_button' });
    expect(sequence()).toEqual(['log_sheet_opened', 'expense_journey_started', 'expense_journey_ended']);
    expect(one('expense_journey_started')).toMatchObject({ entry_point: 'push_quick_add' });
    expect(one('expense_journey_ended')).toMatchObject({
        outcome: 'abandoned', exit_via: 'close_button', last_stage: 'form', had_amount: true, had_name: false, persistence: 'none',
    });
});

it('F5a interrupted and resumed: backgrounded 40 s (the vault hid the sheet), then saved', () => {
    const h = openQuickExpense();
    jest.advanceTimersByTime(5_000);
    appStateHandlers.forEach((fn) => fn('background'));
    h.suspended();
    jest.advanceTimersByTime(40_000);
    appStateHandlers.forEach((fn) => fn('active'));
    jest.advanceTimersByTime(3_000);
    const saveTry = h.beginAttempt('typed').beginSave();
    saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 } });
    h.end();
    expect(sequence().filter((n) => n === 'expense_journey_started')).toHaveLength(1);
    expect(one('expense_journey_ended')).toMatchObject({ outcome: 'saved', background_count: 1, suspended_count: 1, active_ms: 8_000 });
});

it('F5b a scan cut off by the process in the background: reconstructed abandoned at the next launch', async () => {
    const s = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1' });
    s.beginAttempt('screenshot_scan');
    s.stage('extracting');
    const lastActivity = Date.now();
    appStateHandlers.forEach((fn) => fn('background'));
    await flush();
    mockPosthog.capture.mockReset();
    jest.advanceTimersByTime(3_600_000);
    launch();
    await J.recoverInterruptedExpenseJourneys('user-1');
    expect(sequence()).toEqual(['expense_journey_ended']);
    expect(one('expense_journey_ended')).toMatchObject({
        journey_id: s.id, outcome: 'abandoned', exit_via: 'process_ended_background', last_stage: 'extracting', reconstructed: true,
    });
    expect(mockPosthog.capture.mock.calls[0][2]).toEqual({ timestamp: new Date(lastActivity) });
});

it('F5c the optimistic Quick Expense tail lost with the process: reconstructed unconfirmed (saving_server)', async () => {
    const h = openQuickExpense();
    h.beginAttempt('typed').beginSave();
    h.stage('saving_server');
    h.end(); // the sheet closing at Save: ignored, the tail owns the end
    await flush();
    mockPosthog.capture.mockReset();
    launch();
    await J.recoverInterruptedExpenseJourneys('user-1');
    expect(sequence()).toEqual(['expense_journey_ended']);
    expect(one('expense_journey_ended')).toMatchObject({
        journey_id: h.id, outcome: 'unconfirmed', last_stage: 'saving_server', exit_via: 'process_ended_foreground', reconstructed: true,
    });
});

const supabaseWith = (insertResults: { error: unknown }[]) => {
    let n = 0;
    return {
        auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
        from: () => ({ insert: () => Promise.resolve(insertResults[Math.min(n++, insertResults.length - 1)]) }),
        rpc: () => Promise.resolve({ error: null }),
    };
};

async function offlineSave() {
    const h = openQuickExpense();
    const saveTry = h.beginAttempt('typed').beginSave();
    h.stage('saving_local');
    await Q.enqueue({
        localId: 'local-1', user_id: 'user-1', amount: -4.5, merchant: 'Greggs', category: 'Food', type: 'expense',
        created_at: T0.toISOString(), queued_at: new Date().toISOString(), currency_code: 'GBP',
        analytics: { qk: J.newLocalId()!, jid: h.id, origin: 'qe_offline', input_method: 'typed' },
    });
    A.Analytics.transactionLogged(QE_RECORD, { journey_id: h.id, direction: 'expense', currency_iso: '£', persistence: 'local_queued' });
    saveTry.result({ outcome: 'local_queued', items: { queued: 1 }, logDelayNewest: 'same_day' });
    h.end();
    return h;
}

it('F6 offline save, synced two hours later: the resolution carries the journey', async () => {
    const h = await offlineSave();
    jest.advanceTimersByTime(2 * 60 * 60 * 1000 + 1_000);
    await Q.flushQueue(supabaseWith([{ error: null }]), undefined, { trigger: 'netinfo' });

    expect(sequence()).toEqual([
        'log_sheet_opened', 'expense_journey_started', 'transaction_logged', 'expense_journey_ended', 'offline_record_resolved',
    ]);
    expect(one('transaction_logged')).toMatchObject({ persistence: 'local_queued', journey_id: h.id });
    expect(one('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'local_queued', items_queued: 1 });
    const resolved = one('offline_record_resolved');
    expect(resolved).toMatchObject({
        resolution: 'synced', res_n: 1, attempts: 0, queue_age: '1_6h', trigger: 'netinfo', origin: 'qe_offline',
        journey_id: h.id, input_method: 'typed',
    });
    expect(isUuid(resolved.qk)).toBe(true);
    expectNoContent();
});

it('F6b parked (rejected), restored, then synced: res_n 1 then 2 on the same row', async () => {
    await offlineSave();
    await Q.flushQueue(supabaseWith([{ error: { code: '23514', message: 'violates check constraint' } }]), undefined, { trigger: 'netinfo' });
    await Q.restoreDeadLetter();
    await Q.flushQueue(supabaseWith([{ error: null }]), undefined, { trigger: 'needs_attention_retry' });
    const resolutions = sent().filter(([n]) => n === 'offline_record_resolved').map(([, p]) => p);
    expect(resolutions.map((p) => [p.resolution, p.res_n, p.park_reason ?? null, p.error_code ?? null, p.trigger])).toEqual([
        ['parked', 1, 'rejected_permanent', 'constraint', 'netinfo'],
        ['synced', 2, null, null, 'needs_attention_retry'],
    ]);
    expect(resolutions[0].qk).toBe(resolutions[1].qk);
    expectNoContent();
});

it('F7b Atlas proposal with 3 items: one journey, three records, one saved end', () => {
    const h = J.beginExpenseJourney({ surface: 'atlas_proposal', startKind: 'commit_tap', entryPoint: 'atlas_proposal_card', userId: 'user-1' });
    const saveTry = h.beginAttempt('atlas_proposal').beginSave();
    for (const [category, amount, direction] of [['Food', 3.2, 'expense'], ['Transport', 2.5, 'expense'], ['Other', 20, 'income']] as const) {
        A.Analytics.transactionLogged({ category, amount, currency: 'GBP', surface: 'atlas_proposal' }, {
            journey_id: h.id, direction, currency_iso: 'GBP', persistence: 'server_confirmed',
        });
    }
    saveTry.result({ outcome: 'server_confirmed', items: { saved: 3, duplicate: 0, notSaved: 0 }, logDelayNewest: 'same_day' });
    h.end();
    expect(sequence()).toEqual([
        'expense_journey_started', 'transaction_logged', 'transaction_logged', 'transaction_logged', 'expense_journey_ended',
    ]);
    expect(one('expense_journey_ended')).toMatchObject({ outcome: 'saved', items_saved_band: '2-5', save_try_count: 1, start_kind: 'commit_tap' });
});

it('F8b Atlas logs 1 of 3, then the retry finishes: save_try 2, one saved journey', () => {
    const h = J.beginExpenseJourney({ surface: 'atlas_proposal', startKind: 'commit_tap', entryPoint: 'atlas_proposal_card', userId: 'user-1' });
    const attempt = h.beginAttempt('atlas_proposal');
    const first = attempt.beginSave();
    A.Analytics.transactionLogged({ category: 'Food', amount: 3.2, currency: 'GBP', surface: 'atlas_proposal' }, { journey_id: h.id, persistence: 'server_confirmed' });
    first.result({ outcome: 'partial', items: { saved: 1, notSaved: 2 }, errorCode: 'network' });
    const second = (h.currentAttempt() ?? attempt).beginSave();
    for (const amount of [2.5, 20]) {
        A.Analytics.transactionLogged({ category: 'Transport', amount, currency: 'GBP', surface: 'atlas_proposal' }, { journey_id: h.id, persistence: 'server_confirmed' });
    }
    second.result({ outcome: 'server_confirmed', items: { saved: 2, duplicate: 1, notSaved: 0 } });
    h.end();
    expect(sequence()).toEqual([
        'expense_journey_started', 'transaction_logged', 'expense_save_result', 'transaction_logged', 'transaction_logged', 'expense_journey_ended',
    ]);
    expect(one('expense_save_result')).toMatchObject({
        save_try: 1, outcome: 'partial', items_saved_band: '1', items_not_saved_band: '2-5', error_code: 'network',
    });
    expect(one('expense_journey_ended')).toMatchObject({
        outcome: 'saved', save_try_count: 2, attempt_count: 1, items_saved_band: '2-5', items_not_saved_band: '0', items_duplicate_band: '1',
    });
});

it('F9 sign-out with 2 pending and 1 parked: one discard event, read before the clear', async () => {
    await Q.enqueue({ localId: 'local-1', user_id: 'user-1', amount: -4.5, merchant: 'Greggs', category: 'Food', created_at: T0.toISOString(), queued_at: T0.toISOString() });
    await Q.enqueue({ localId: 'local-2', user_id: 'user-1', amount: -12.34, merchant: 'Pret Victoria', category: 'Food', created_at: T0.toISOString(), queued_at: T0.toISOString() });
    mockStore.set('@stashai_offline_dead_letter', JSON.stringify([{ localId: 'local-3', user_id: 'user-1', amount: -1, merchant: 'Tesco', category: 'Food', created_at: T0.toISOString(), queued_at: T0.toISOString(), parkedAt: T0.toISOString(), parkedReason: 'x' }]));
    jest.advanceTimersByTime(30 * 60 * 1000);
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    Q.measureOfflineDiscard('sign_out');
    await AsyncStorage.clear();
    await flush();
    expect(sequence()).toEqual(['offline_queue_discarded']);
    expect(one('offline_queue_discarded')).toEqual({
        reason: 'sign_out', pending_band: '2-5', parked_band: '1', read_ok: true, oldest_pending_age: '10_60m',
    });
    expectNoContent();
});

it('F10 two scanner saves in the same tick: the second is flagged concurrent (behaviour documented, not changed)', () => {
    const s = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'user-1', scanAccess: 'pro' });
    const attempt = s.beginAttempt('screenshot_scan');
    attempt.captureResult({ outcome: 'rows', resultCount: 5, imageCount: 2, imageSource: 'library', responseShape: 'list' });
    const first = attempt.beginSave();
    const second = attempt.beginSave();
    first.result({ outcome: 'server_confirmed', items: { saved: 5 } });
    second.result({ outcome: 'server_confirmed', items: { saved: 5 } });
    s.end();
    expect(sequence()).toEqual(['expense_journey_started', 'expense_capture_result', 'expense_save_result', 'expense_journey_ended']);
    expect(one('expense_save_result')).toMatchObject({ save_try: 2, concurrent: true, outcome: 'server_confirmed' });
    expect(one('expense_journey_ended')).toMatchObject({ outcome: 'saved', save_try_count: 2, items_saved_band: '6-20' });
});
