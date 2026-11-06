/**
 * lib/catchUpAnalytics.ts: typed catch-up helpers (docs/metrics/catch-up/EVENTS.md).
 *
 * Pins: every emitted event is valid against the canonical catalogue; enums are
 * closed and an invalid required value drops the event; nothing outside the
 * approved keys (no amount, merchant, date, bank, free text) can ever be sent,
 * even when a caller passes extra fields; retries count once (operation id);
 * analytics failing never throws into the caller; and the expense journey it
 * launches carries `catchup_id` (extension, not a second funnel).
 */
process.env.TZ = 'Europe/London';

import { CANONICAL_EVENTS, validateCanonical, type CanonicalSpec } from '../lib/analyticsCatalogue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';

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

type Catch = typeof import('../lib/catchUpAnalytics');
type Journey = typeof import('../lib/expenseJourney');

const SPECS = CANONICAL_EVENTS as unknown as Record<string, CanonicalSpec>;
const CATCHUP_EVENTS = Object.keys(SPECS).filter((n) => n.startsWith('catchup_'));
const T0 = new Date('2026-11-04T09:00:00.000Z');
/** Platform stamps `track()` adds to every event; not caller-controlled. */
const STAMPS = ['feature', 'feature_area', 'policy_edits'];
/** Words that must never appear in an analytics key of this module. */
const FORBIDDEN_KEY = /amount|merchant|name|date|day|text|note|bank|account|screenshot|image|balance|price|currency|email|title|desc|label|comment|location|address/i;

let C: Catch;
let J: Journey;

function load(): void {
    jest.resetModules();
    const { AppState } = require('react-native');
    jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
    C = require('../lib/catchUpAnalytics');
    J = require('../lib/expenseJourney');
}

const uuid = (): string => jest.requireActual('crypto').randomUUID();
/** An operation id in the durable fact's own format (lib/catchUp/ids.ts). */
const op = (): string => `catchup:${uuid()}`;

/** Captured events with the platform stamps dropped. */
function captured(): [string, Record<string, unknown>][] {
    return mockPosthog.capture.mock.calls.map(([name, props]) => {
        const rest = { ...(props as Record<string, unknown>) };
        for (const k of STAMPS) delete rest[k];
        return [name as string, rest];
    });
}
const names = () => captured().map(([n]) => n);
const only = (event: string) => captured().filter(([n]) => n === event).map(([, p]) => p);

beforeEach(() => {
    mockStore.clear();
    mockPosthog.capture.mockReset();
    mockUuidThrows = false;
    resetPolicyViolations();
    jest.useFakeTimers({ now: T0 });
    load();
});

afterEach(() => {
    J.__resetExpenseJourneysForTests();
    jest.useRealTimers();
    jest.restoreAllMocks();
});

/** One call of every helper with fully valid input. */
function emitEverything(): { catchUpId: string; operationId: string } {
    const catchUpId = uuid();
    const operationId = op();
    C.catchUpShown({ catchUpId, surface: 'home', firstUse: true, cadence: 'unset', hasDraft: false });
    C.catchUpMethodSelected({ catchUpId, method: 'scan', firstUse: true, surface: 'home', switched: false });
    C.catchUpCompleted({
        catchUpId, operationId, kind: 'expense_save', method: 'scan', persistence: 'local_queued',
        firstCompletion: true, cadence: 'unset', itemsSaved: 4, logDelay: '2_7d', elapsedMs: 42_000, journeyId: uuid(),
    });
    C.catchUpSynced({ operationId, kind: 'expense_save', catchUpId, queuedForMs: 90_000 });
    C.catchUpUndone({ operationId, kind: 'expense_save', persistence: 'server_confirmed', catchUpId });
    C.catchUpSummaryViewed({ afterCompletion: true, catchUpId, firstCompletion: true });
    C.catchUpReminderScheduled({ cadence: 'weekly', outcome: 'scheduled', source: 'after_first_catchup', previousCadence: 'unset', firstOffer: true });
    C.catchUpReminderResponse({ cadence: 'weekly', response: 'tapped' });
    return { catchUpId, operationId };
}

describe('catalogue conformance', () => {
    it('emits every catch-up event, each valid against its canonical spec', () => {
        emitEverything();
        expect(new Set(names())).toEqual(new Set(CATCHUP_EVENTS));
        for (const [name, props] of captured()) {
            expect({ name, edits: validateCanonical(name, props).edits }).toEqual({ name, edits: 0 });
        }
        expect(getPolicyViolations()).toEqual([]);
    });

    it('sends only keys the spec allows, and none that name a forbidden concept', () => {
        emitEverything();
        for (const [name, props] of captured()) {
            const allowed = Object.keys(SPECS[name].props);
            for (const key of Object.keys(props)) {
                expect({ name, key, allowed: allowed.includes(key) }).toEqual({ name, key, allowed: true });
            }
        }
        // The spec itself carries no forbidden key (guards the catalogue, not just the helper).
        for (const name of CATCHUP_EVENTS) {
            for (const key of Object.keys(SPECS[name].props)) {
                expect({ name, key, bad: FORBIDDEN_KEY.test(key) }).toEqual({ name, key, bad: false });
            }
        }
    });

    it('never sends a value that is not an enum, a bool, a client uuid, or a bounded number', () => {
        emitEverything();
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        for (const [name, props] of captured()) {
            for (const [key, value] of Object.entries(props)) {
                const ok = typeof value === 'boolean'
                    || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1_800_000)
                    || (typeof value === 'string' && (uuidRe.test(value) || /^[a-z0-9_<>+\-]{1,32}$/.test(value)));
                expect({ name, key, ok }).toEqual({ name, key, ok: true });
            }
        }
    });

    it('turns a saved-item count and a queue wait into bands, never the raw number', () => {
        const catchUpId = uuid();
        const operationId = op();
        C.catchUpCompleted({
            catchUpId, operationId, kind: 'reviewed_import', method: 'import', persistence: 'server_confirmed',
            firstCompletion: false, cadence: 'daily', itemsSaved: 37,
        });
        C.catchUpSynced({ operationId: op(), kind: 'expense_save', queuedForMs: 2 * 60 * 60 * 1000 });
        expect(only('catchup_completed')[0].items_saved_band).toBe('21+');
        expect(only('catchup_completed')[0]).not.toHaveProperty('items_saved');
        expect(only('catchup_synced')[0].queue_age).toBe('1_6h');
    });
});

describe('hostile input', () => {
    it('ignores extra fields a caller smuggles in (amounts, merchants, dates, text)', () => {
        const catchUpId = uuid();
        const operationId = op();
        const hostile = {
            catchUpId, operationId, kind: 'expense_save', method: 'manual', persistence: 'server_confirmed',
            firstCompletion: false, cadence: 'daily',
            amount: 12.34, total: '£52.10', merchant: 'Tesco Express', merchantName: 'Costa', description: 'lunch',
            date: '2026-11-03', transactionDate: '2026-11-02', note: 'free text', email: 'a@b.co', sortCode: '12-34-56',
            screenshotUri: 'file:///private/shot.png', balance: 7654321, bank: 'Monzo',
        };
        C.catchUpCompleted(hostile as unknown as Parameters<Catch['catchUpCompleted']>[0]);
        C.catchUpShown({ ...hostile, surface: 'home', firstUse: true } as unknown as Parameters<Catch['catchUpShown']>[0]);
        C.catchUpReminderResponse({ ...hostile, cadence: 'daily', response: 'tapped' } as unknown as Parameters<Catch['catchUpReminderResponse']>[0]);
        expect(captured().length).toBe(3);
        const blob = JSON.stringify(captured());
        for (const leak of ['12.34', '52.10', 'Tesco', 'Costa', 'lunch', '2026-11-03', '2026-11-02', 'free text', 'a@b.co', '12-34-56', 'shot.png', '7654321', 'Monzo']) {
            expect({ leak, found: blob.includes(leak) }).toEqual({ leak, found: false });
        }
        for (const [, props] of captured()) {
            for (const key of Object.keys(props)) expect(FORBIDDEN_KEY.test(key)).toBe(false);
        }
    });

    it('ignores a hostile string in an optional enum slot instead of forwarding it', () => {
        C.catchUpCompleted({
            catchUpId: uuid(), operationId: op(), kind: 'no_spend', method: 'no_spend', persistence: 'local_queued',
            firstCompletion: true, cadence: 'off',
            logDelay: '2026-11-03' as never, journeyId: 'Tesco Express' as never,
        });
        const [props] = only('catchup_completed');
        expect(props).not.toHaveProperty('log_delay');
        expect(props).not.toHaveProperty('journey_id');
    });
});

describe('enum validation', () => {
    it.each([
        ['surface', () => C.catchUpShown({ catchUpId: uuid(), surface: 'checkout' as never, firstUse: true, cadence: 'daily' })],
        ['cadence', () => C.catchUpShown({ catchUpId: uuid(), surface: 'home', firstUse: true, cadence: 'hourly' as never })],
        ['first_use', () => C.catchUpShown({ catchUpId: uuid(), surface: 'home', firstUse: 'yes' as never, cadence: 'daily' })],
        ['catchup_id', () => C.catchUpShown({ catchUpId: 'not-a-uuid', surface: 'home', firstUse: true, cadence: 'daily' })],
        ['catchup_method', () => C.catchUpMethodSelected({ catchUpId: uuid(), method: 'voice' as never, firstUse: true })],
        ['kind', () => C.catchUpCompleted({ catchUpId: uuid(), operationId: op(), kind: 'streak' as never, method: 'scan', persistence: 'local_queued', firstCompletion: true, cadence: 'daily' })],
        ['persistence', () => C.catchUpCompleted({ catchUpId: uuid(), operationId: op(), kind: 'expense_save', method: 'scan', persistence: 'server_synced' as never, firstCompletion: true, cadence: 'daily' })],
        ['operation_id (free text)', () => C.catchUpCompleted({ catchUpId: uuid(), operationId: 'catchup:Tesco-12.50', kind: 'expense_save', method: 'scan', persistence: 'local_queued', firstCompletion: true, cadence: 'daily' })],
        ['operation_id', () => C.catchUpCompleted({ catchUpId: uuid(), operationId: '', kind: 'expense_save', method: 'scan', persistence: 'local_queued', firstCompletion: true, cadence: 'daily' })],
        ['undo persistence', () => C.catchUpUndone({ operationId: op(), kind: 'no_spend', persistence: 'both' as never })],
        ['outcome', () => C.catchUpReminderScheduled({ cadence: 'daily', outcome: 'delivered' as never, source: 'settings' })],
        ['source', () => C.catchUpReminderScheduled({ cadence: 'daily', outcome: 'scheduled', source: 'push' as never })],
        ['response', () => C.catchUpReminderResponse({ cadence: 'daily', response: 'purchased' as never })],
        ['after_completion', () => C.catchUpSummaryViewed({ afterCompletion: undefined as never })],
    ])('drops the event and records a violation for an invalid required %s', (_label, call) => {
        call();
        expect(mockPosthog.capture).not.toHaveBeenCalled();
        expect(getPolicyViolations().some((v) => v.rule === 'catchup_bad_value')).toBe(true);
    });

    it('omits an invalid optional value but still sends the event', () => {
        const catchUpId = uuid();
        C.catchUpShown({ catchUpId, surface: 'home', firstUse: true, cadence: 'daily', hasDraft: 'maybe' as never });
        C.catchUpMethodSelected({ catchUpId, method: 'manual', firstUse: true, surface: 'kitchen' as never });
        C.catchUpReminderScheduled({ cadence: 'weekly', outcome: 'cancelled', source: 'settings', previousCadence: 'monthly' as never });
        expect(only('catchup_shown')[0]).not.toHaveProperty('has_draft');
        expect(only('catchup_method_selected')[0]).not.toHaveProperty('surface');
        expect(only('catchup_reminder_scheduled')[0]).not.toHaveProperty('previous_cadence');
        expect(getPolicyViolations()).toEqual([]);
    });

    it('accepts an operation id as the durable fact stores it, or as a bare uuid, and always sends the bare uuid', () => {
        const base = { catchUpId: uuid(), kind: 'no_spend', method: 'no_spend', persistence: 'local_queued', firstCompletion: true, cadence: 'off' } as const;
        const a = uuid();
        const b = uuid();
        C.catchUpCompleted({ ...base, operationId: `catchup:${a}` });
        C.catchUpCompleted({ ...base, operationId: b });
        expect(only('catchup_completed').map((p) => p.operation_id)).toEqual([a, b]);
        expect(getPolicyViolations()).toEqual([]);
    });

    it('treats the prefixed and the bare form of one id as the same operation', () => {
        const id = uuid();
        const base = { catchUpId: uuid(), kind: 'no_spend', method: 'no_spend', persistence: 'local_queued', firstCompletion: true, cadence: 'off' } as const;
        C.catchUpCompleted({ ...base, operationId: `catchup:${id}` });
        C.catchUpCompleted({ ...base, operationId: id });
        C.catchUpCompleted({ ...base, operationId: id.toUpperCase() });
        expect(only('catchup_completed')).toHaveLength(1);
    });

    it('is never redacted by the sanitiser, whatever digits the uuid holds', () => {
        for (let i = 0; i < 300; i++) {
            const id = uuid();
            C.catchUpUndone({ operationId: `catchup:${id}`, kind: 'no_spend', persistence: 'local_queued' });
        }
        const sent = only('catchup_undone').map((p) => p.operation_id as string);
        expect(sent).toHaveLength(300);
        expect(sent.filter((v) => !/^[0-9a-f-]{36}$/.test(v))).toEqual([]);
        // A uuid with a long digit run, the shape the sanitiser would redact if prefixed.
        C.catchUpUndone({ operationId: 'catchup:12345678-1234-4123-8123-123456789012', kind: 'no_spend', persistence: 'local_queued' });
        expect(only('catchup_undone').at(-1)?.operation_id).toBe('12345678-1234-4123-8123-123456789012');
    });

    it('accepts every approved cadence, method, kind and persistence', () => {
        for (const cadence of ['daily', 'weekly', 'off', 'unset'] as const) {
            C.catchUpReminderResponse({ cadence, response: 'tapped' });
        }
        for (const method of ['scan', 'manual', 'import', 'no_spend', 'up_to_date'] as const) {
            C.catchUpMethodSelected({ catchUpId: uuid(), method, firstUse: false });
        }
        for (const kind of ['expense_save', 'reviewed_import', 'up_to_date', 'no_spend'] as const) {
            for (const persistence of ['local_queued', 'server_confirmed'] as const) {
                C.catchUpUndone({ operationId: op(), kind, persistence });
            }
        }
        expect(mockPosthog.capture).toHaveBeenCalledTimes(4 + 5 + 8);
        expect(getPolicyViolations()).toEqual([]);
    });
});

describe('dedupe: retries count once', () => {
    it('sends one catchup_completed for one operation id, however often it is called', () => {
        const catchUpId = uuid();
        const operationId = op();
        const base = { catchUpId, kind: 'expense_save', method: 'scan', persistence: 'local_queued', firstCompletion: true, cadence: 'daily' } as const;
        for (let i = 0; i < 4; i++) C.catchUpCompleted({ ...base, operationId });
        expect(only('catchup_completed')).toHaveLength(1);
        C.catchUpCompleted({ ...base, operationId: op() });
        expect(only('catchup_completed')).toHaveLength(2);
    });

    it('does not let a retry with different details emit a second completion', () => {
        const operationId = op();
        const base = { catchUpId: uuid(), operationId, kind: 'expense_save', method: 'manual', firstCompletion: false, cadence: 'weekly' } as const;
        C.catchUpCompleted({ ...base, persistence: 'local_queued' });
        C.catchUpCompleted({ ...base, persistence: 'server_confirmed' });
        expect(only('catchup_completed')).toHaveLength(1);
        expect(only('catchup_completed')[0].persistence).toBe('local_queued');
    });

    it('dedupes synced and undone by operation id', () => {
        const operationId = op();
        for (let i = 0; i < 3; i++) {
            C.catchUpSynced({ operationId, kind: 'no_spend' });
            C.catchUpUndone({ operationId, kind: 'no_spend', persistence: 'server_confirmed' });
        }
        expect(only('catchup_synced')).toHaveLength(1);
        expect(only('catchup_undone')).toHaveLength(1);
    });

    it('sends catchup_shown once per catch-up and method selection once per method', () => {
        const catchUpId = uuid();
        for (let i = 0; i < 3; i++) {
            C.catchUpShown({ catchUpId, surface: 'home', firstUse: true, cadence: 'unset' });
            C.catchUpMethodSelected({ catchUpId, method: 'scan', firstUse: true });
        }
        C.catchUpMethodSelected({ catchUpId, method: 'manual', firstUse: true, switched: true });
        expect(only('catchup_shown')).toHaveLength(1);
        expect(only('catchup_method_selected').map((p) => p.catchup_method)).toEqual(['scan', 'manual']);
        expect(only('catchup_method_selected')[1].switched).toBe(true);
        // A new catch-up is shown again.
        C.catchUpShown({ catchUpId: uuid(), surface: 'home', firstUse: false, cadence: 'daily' });
        expect(only('catchup_shown')).toHaveLength(2);
    });

    it('forgets the dedupe keys on identity reset (the next account starts clean)', () => {
        const input = { catchUpId: uuid(), operationId: op(), kind: 'no_spend', method: 'no_spend', persistence: 'local_queued', firstCompletion: true, cadence: 'off' } as const;
        C.catchUpCompleted(input);
        C.catchUpCompleted(input);
        expect(only('catchup_completed')).toHaveLength(1);
        require('../lib/analyticsBus').runBeforeResetHooks();
        C.catchUpCompleted(input);
        expect(only('catchup_completed')).toHaveLength(2);
    });
});

describe('elapsed time', () => {
    it('measures offer-to-completion from catchup_shown when the caller gives none', () => {
        const catchUpId = uuid();
        C.catchUpShown({ catchUpId, surface: 'home', firstUse: true, cadence: 'unset' });
        jest.advanceTimersByTime(95_000);
        C.catchUpCompleted({ catchUpId, operationId: op(), kind: 'expense_save', method: 'scan', persistence: 'server_confirmed', firstCompletion: true, cadence: 'unset' });
        expect(only('catchup_completed')[0].elapsed_ms).toBe(95_000);
    });

    it('prefers an explicit elapsedMs, clamps it, and omits it with no information', () => {
        C.catchUpCompleted({ catchUpId: uuid(), operationId: op(), kind: 'no_spend', method: 'no_spend', persistence: 'local_queued', firstCompletion: false, cadence: 'daily', elapsedMs: 9e12 });
        C.catchUpCompleted({ catchUpId: uuid(), operationId: op(), kind: 'no_spend', method: 'no_spend', persistence: 'local_queued', firstCompletion: false, cadence: 'daily' });
        const [clamped, none] = only('catchup_completed');
        expect(clamped.elapsed_ms).toBe(1_800_000);
        expect(none).not.toHaveProperty('elapsed_ms');
    });
});

describe('analytics failure never reaches the caller', () => {
    function allCalls(): void {
        emitEverything();
    }

    it('does not throw when the analytics client throws', () => {
        jest.resetModules();
        jest.doMock('../lib/analytics', () => ({
            track: () => { throw new Error('posthog exploded'); },
        }));
        const { AppState } = require('react-native');
        jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
        C = require('../lib/catchUpAnalytics');
        J = require('../lib/expenseJourney');
        expect(() => allCalls()).not.toThrow();
        jest.dontMock('../lib/analytics');
    });

    it('does not throw when the analytics module cannot even be loaded', () => {
        jest.resetModules();
        jest.doMock('../lib/analytics', () => { throw new Error('native module missing'); });
        const { AppState } = require('react-native');
        jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
        C = require('../lib/catchUpAnalytics');
        J = require('../lib/expenseJourney');
        expect(() => allCalls()).not.toThrow();
        jest.dontMock('../lib/analytics');
    });

    it('does not throw when posthog.capture throws', () => {
        mockPosthog.capture.mockImplementation(() => { throw new Error('capture failed'); });
        expect(() => allCalls()).not.toThrow();
    });

    it('does not throw on garbage input', () => {
        const garbage = [undefined, null, 0, 'x', [], {}, () => 1, NaN, Symbol.iterator as unknown];
        const fns = [C.catchUpShown, C.catchUpMethodSelected, C.catchUpCompleted, C.catchUpSynced, C.catchUpUndone, C.catchUpSummaryViewed, C.catchUpReminderScheduled, C.catchUpReminderResponse];
        for (const fn of fns) {
            for (const g of garbage) expect(() => (fn as (x: unknown) => void)(g)).not.toThrow();
        }
        expect(mockPosthog.capture).not.toHaveBeenCalled();
    });

    it('hands out no id, and emits nothing, when expo-crypto is unavailable', () => {
        mockUuidThrows = true;
        expect(C.newCatchUpId()).toBeUndefined();
        expect(C.newCatchUpOperationId()).toBeUndefined();
        C.catchUpShown({ catchUpId: C.newCatchUpId() as string, surface: 'home', firstUse: true, cadence: 'daily' });
        expect(mockPosthog.capture).not.toHaveBeenCalled();
    });

    it('hands out valid uuids when expo-crypto works', () => {
        expect(C.newCatchUpId()).toMatch(/^[0-9a-f-]{36}$/);
        expect(C.newCatchUpOperationId()).not.toBe(C.newCatchUpOperationId());
    });
});

describe('joins the existing expense journey (extension, not a second funnel)', () => {
    const begin = (o: Partial<Parameters<Journey['beginExpenseJourney']>[0]> = {}) =>
        J.beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'u1', ...o });

    it('stamps catchup_id on the next journey after a scan, manual or import selection', () => {
        for (const method of ['scan', 'manual', 'import'] as const) {
            mockPosthog.capture.mockClear();
            const catchUpId = uuid();
            C.catchUpMethodSelected({ catchUpId, method, firstUse: true });
            const h = begin();
            h.end({ exitVia: 'close_button' });
            const started = only('expense_journey_started')[0];
            const ended = only('expense_journey_ended')[0];
            expect({ method, started: started.catchup_id, ended: ended.catchup_id }).toEqual({ method, started: catchUpId, ended: catchUpId });
            expect(started.journey_id).toBe(h.id);
        }
    });

    it('does not note no_spend or up_to_date (they launch no expense journey)', () => {
        for (const method of ['no_spend', 'up_to_date'] as const) {
            C.catchUpMethodSelected({ catchUpId: uuid(), method, firstUse: false });
        }
        begin();
        expect(only('expense_journey_started')[0]).not.toHaveProperty('catchup_id');
    });

    it('consumes the note once: a second journey does not inherit it', () => {
        C.catchUpMethodSelected({ catchUpId: uuid(), method: 'scan', firstUse: true });
        begin().end({ exitVia: 'close_button' });
        begin().end({ exitVia: 'close_button' });
        const starts = only('expense_journey_started');
        expect(starts[0]).toHaveProperty('catchup_id');
        expect(starts[1]).not.toHaveProperty('catchup_id');
    });

    it('lets the note go stale after 15 seconds', () => {
        C.catchUpMethodSelected({ catchUpId: uuid(), method: 'scan', firstUse: true });
        jest.advanceTimersByTime(16_000);
        begin();
        expect(only('expense_journey_started')[0]).not.toHaveProperty('catchup_id');
    });

    it('prefers an explicit catchUpId option, and ignores one that is not a uuid', () => {
        const noted = uuid();
        const explicit = uuid();
        C.catchUpMethodSelected({ catchUpId: noted, method: 'scan', firstUse: true });
        begin({ catchUpId: explicit });
        begin({ catchUpId: 'not-a-uuid' });
        const starts = only('expense_journey_started');
        expect(starts[0].catchup_id).toBe(explicit);
        // The note was not consumed by the explicit journey, so the next one without an option takes it.
        expect(starts[1].catchup_id).toBe(noted);
    });

    it('carries catchup_id on a non-durable expense_save_result and keeps it across a hand-off', () => {
        const catchUpId = uuid();
        const h = begin({ catchUpId });
        const saveTry = h.beginAttempt('typed').beginSave();
        saveTry.result({ outcome: 'failed', errorCode: 'network' });
        J.handoffExpenseJourney(h, 'scanner');
        const continued = J.beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'u1' });
        continued.end({ exitVia: 'close_button' });
        expect(only('expense_save_result')[0].catchup_id).toBe(catchUpId);
        expect(only('expense_journey_ended')[0].catchup_id).toBe(catchUpId);
        expect(only('expense_journey_started')).toHaveLength(1);
    });

    it('leaves journeys with no catch-up exactly as before (no catchup_id key at all)', () => {
        begin().end({ exitVia: 'close_button' });
        for (const [, props] of captured()) expect(props).not.toHaveProperty('catchup_id');
    });

    it('keeps every journey event valid against the catalogue with catchup_id present', () => {
        const h = begin({ catchUpId: uuid() });
        h.beginAttempt('typed').beginSave().result({ outcome: 'failed', errorCode: 'network' });
        h.end({ exitVia: 'close_button' });
        for (const [name, props] of captured()) {
            expect({ name, edits: validateCanonical(name, props).edits }).toEqual({ name, edits: 0 });
        }
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
    });
});
