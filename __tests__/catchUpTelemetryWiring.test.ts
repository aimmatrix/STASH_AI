/**
 * lib/catchUpTelemetry.ts: the adapter between the catch-up journey and the typed helpers in lib/catchUpAnalytics.ts.
 * The helpers are mocked here so the test pins WHAT the journey asks for (one catchUpId per offer, completed once, never
 * for a partial batch or a retry, synced only when the fact is stored as synced, undone with the persistence at that
 * moment); catchUpTelemetryEndToEnd.test.ts runs the same calls through the real helpers.
 */
import {
    resetCatchUpTelemetryForTests,
    trackCatchUpComplete,
    trackCatchUpMethod,
    trackCatchUpQueueDrained,
    trackCatchUpReminderTap,
    trackCatchUpReminderTurnedOff,
    trackCatchUpShown,
    trackCatchUpSummaryViewed,
    trackCatchUpUndo,
} from '../lib/catchUpTelemetry';

const mockPilot = { on: true };
jest.mock('../lib/catchUpPilotFlag', () => ({ catchUpPilotOn: () => mockPilot.on }));
jest.mock('../lib/analyticsBus', () => ({ registerBeforeResetHook: jest.fn() }));

let idCounter = 0;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const mockHelpers = {
    newCatchUpId: jest.fn(() => uuid(900 + ++idCounter)),
    catchUpShown: jest.fn(),
    catchUpMethodSelected: jest.fn(),
    catchUpCompleted: jest.fn(),
    catchUpSynced: jest.fn(),
    catchUpUndone: jest.fn(),
    catchUpSummaryViewed: jest.fn(),
    catchUpReminderScheduled: jest.fn(),
    catchUpReminderResponse: jest.fn(),
};
jest.mock('../lib/catchUpAnalytics', () => new Proxy({}, { get: (_t, key: string) => (mockHelpers as Record<string, unknown>)[key] }));

const mockReminder: { value: unknown } = { value: null };
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: jest.fn(async () => mockReminder.value) }));
const mockFacts: { list: { operation_id: string; undone_at: string | null; sync: string }[] } = { list: [] };
jest.mock('../lib/catchUp/storage', () => ({ loadState: jest.fn(async () => ({ facts: mockFacts.list })) }));

const USER = 'user-1';
const OP = `catchup:${uuid(1)}`;
const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };
const credited = (op: string, sync = 'synced') => ({ operation_id: op, undone_at: null, sync });

beforeEach(() => {
    jest.clearAllMocks();
    idCounter = 0;
    resetCatchUpTelemetryForTests();
    mockPilot.on = true;
    mockReminder.value = null;
    mockFacts.list = [];
});

describe('catchup_shown', () => {
    it('is one offer per visit: a re-render, a state change or a reopen does not make a second', async () => {
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home', hasDraft: true });
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home', hasDraft: true });
        await flush();
        expect(mockHelpers.newCatchUpId).toHaveBeenCalledTimes(1);
        expect(mockHelpers.catchUpShown).toHaveBeenCalledTimes(1);
        expect(mockHelpers.catchUpShown).toHaveBeenCalledWith({
            catchUpId: uuid(901), surface: 'home', firstUse: true, cadence: 'unset', hasDraft: true,
        });
    });

    it('reads first-use and cadence from this phone: a credited check-in means not first use, a weekly reminder is weekly', async () => {
        mockFacts.list = [credited(`catchup:${uuid(7)}`)];
        mockReminder.value = { enabled: true, hour: 8, minute: 0, cadence: 'weekly' };
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'reminder' });
        await flush();
        expect(mockHelpers.catchUpShown).toHaveBeenCalledWith(expect.objectContaining({ surface: 'reminder', firstUse: false, cadence: 'weekly' }));
    });

    it('a reminder that is off is cadence off; an enabled one with no cadence is daily', async () => {
        mockReminder.value = { enabled: false, hour: 8, minute: 0 };
        trackCatchUpShown({ userId: USER, operationId: OP });
        await flush();
        expect(mockHelpers.catchUpShown).toHaveBeenLastCalledWith(expect.objectContaining({ cadence: 'off', surface: 'unknown' }));
        mockReminder.value = { enabled: true, hour: 8, minute: 0 };
        trackCatchUpShown({ userId: USER, operationId: `catchup:${uuid(2)}` });
        await flush();
        expect(mockHelpers.catchUpShown).toHaveBeenLastCalledWith(expect.objectContaining({ cadence: 'daily' }));
    });
});

describe('catchup_method_selected', () => {
    it('maps the sheet methods onto the analytics ones, and a balance check is not a way to catch up', async () => {
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home' });
        trackCatchUpMethod({ operationId: OP, method: 'type' });
        trackCatchUpMethod({ operationId: OP, method: 'balance' });
        trackCatchUpMethod({ operationId: OP, method: 'statement' });
        await flush();
        const calls = mockHelpers.catchUpMethodSelected.mock.calls.map(c => c[0]);
        expect(calls.map(c => c.method)).toEqual(['manual', 'import']);
        expect(calls[0]).toMatchObject({ catchUpId: uuid(901), firstUse: true, switched: false });
        expect(calls[1]).toMatchObject({ switched: true });
    });

    it('does nothing for a method chosen with no offer shown', async () => {
        trackCatchUpMethod({ operationId: OP, method: 'scan' });
        await flush();
        expect(mockHelpers.catchUpMethodSelected).not.toHaveBeenCalled();
    });
});

describe('catchup_completed', () => {
    it('is reported once, with the offer\'s catchUpId, the chosen method and how it is durable right now', async () => {
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home' });
        trackCatchUpMethod({ operationId: OP, method: 'scan' });
        trackCatchUpComplete({ userId: USER, kind: 'reviewed_import', savedRows: 7, unresolvedRows: 0, synced: false, operationId: OP });
        trackCatchUpComplete({ userId: USER, kind: 'reviewed_import', savedRows: 7, unresolvedRows: 0, synced: false, operationId: OP });
        await flush();
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledTimes(1);
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledWith({
            catchUpId: uuid(901), operationId: uuid(1), kind: 'reviewed_import', method: 'scan', persistence: 'local_queued',
            firstCompletion: true, cadence: 'unset', itemsSaved: 7,
        });
    });

    it('server-confirmed when the write reached the server; no-spend sends no item count', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: OP });
        await flush();
        const sent = mockHelpers.catchUpCompleted.mock.calls[0][0];
        expect(sent).toMatchObject({ kind: 'no_spend', method: 'no_spend', persistence: 'server_confirmed' });
        expect(sent.itemsSaved).toBeUndefined();
    });

    it('a save with no offer open still mints its own catchUpId; a typed spend\'s catchup:x: id carries its uuid', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: true, operationId: `catchup:x:${uuid(5)}` });
        await flush();
        expect(mockHelpers.newCatchUpId).toHaveBeenCalledTimes(1);
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledWith(expect.objectContaining({ operationId: uuid(5), method: 'manual', catchUpId: uuid(901) }));
    });

    it('joins the open visit: the scanner\'s own batch id reports under the offer\'s catchUpId and method', async () => {
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'reminder' });
        trackCatchUpMethod({ operationId: OP, method: 'scan' });
        trackCatchUpComplete({ userId: USER, kind: 'reviewed_import', savedRows: 2, unresolvedRows: 0, synced: true, operationId: `catchup:${uuid(3)}`, offerOperationId: OP });
        await flush();
        expect(mockHelpers.newCatchUpId).toHaveBeenCalledTimes(1);
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledWith(expect.objectContaining({ catchUpId: uuid(901), operationId: uuid(3), method: 'scan' }));
    });

    it('is not the first completion once another credited check-in exists, and ignores the one being reported', async () => {
        mockFacts.list = [credited(`catchup:${uuid(8)}`), credited(OP)];
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: true, operationId: OP });
        await flush();
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledWith(expect.objectContaining({ firstCompletion: false }));

        resetCatchUpTelemetryForTests();
        mockHelpers.catchUpCompleted.mockClear();
        mockFacts.list = [credited(OP)];
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: true, operationId: OP });
        await flush();
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledWith(expect.objectContaining({ firstCompletion: true }));
    });

    it('a partial batch is not a catch-up; the later full resolution of the same batch is reported once', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'reviewed_import', savedRows: 3, unresolvedRows: 2, synced: true, operationId: OP });
        await flush();
        expect(mockHelpers.catchUpCompleted).not.toHaveBeenCalled();
        // The retry of the same operation id reports "duplicate", but nothing was claimed yet, so it is reported now.
        trackCatchUpComplete({ userId: USER, kind: 'reviewed_import', savedRows: 5, unresolvedRows: 0, synced: true, operationId: OP, duplicate: true });
        trackCatchUpComplete({ userId: USER, kind: 'reviewed_import', savedRows: 5, unresolvedRows: 0, synced: true, operationId: OP, duplicate: true });
        await flush();
        expect(mockHelpers.catchUpCompleted).toHaveBeenCalledTimes(1);
    });

    it('a duplicate record (retry, double tap) of something never held back claims nothing new', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: OP, duplicate: true });
        await flush();
        expect(mockHelpers.catchUpCompleted).not.toHaveBeenCalled();
    });

    it('an id that holds no uuid (never minted by the app) is not reported', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: 'catchup:batch-0001' });
        await flush();
        expect(mockHelpers.catchUpCompleted).not.toHaveBeenCalled();
    });
});

describe('catchup_synced', () => {
    it('fires when the queue drains and the fact is stored as synced, never for a completion that was already confirmed', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: false, operationId: OP });
        trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: `catchup:${uuid(2)}` });
        mockFacts.list = [credited(OP), credited(`catchup:${uuid(2)}`)];
        trackCatchUpQueueDrained(USER);
        await flush();
        expect(mockHelpers.catchUpSynced).toHaveBeenCalledTimes(1);
        expect(mockHelpers.catchUpSynced).toHaveBeenCalledWith(expect.objectContaining({ operationId: uuid(1), kind: 'expense_save' }));
        // A second drain sends nothing: confirmed once.
        trackCatchUpQueueDrained(USER);
        await flush();
        expect(mockHelpers.catchUpSynced).toHaveBeenCalledTimes(1);
    });

    it('does not claim a fact the server refused (parked) or one still pending, and ignores another account', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: false, operationId: OP });
        mockFacts.list = [credited(OP, 'rejected')];
        trackCatchUpQueueDrained(USER);
        await flush();
        mockFacts.list = [credited(OP, 'pending')];
        trackCatchUpQueueDrained(USER);
        trackCatchUpQueueDrained('someone-else');
        await flush();
        expect(mockHelpers.catchUpSynced).not.toHaveBeenCalled();
        // Later it really does sync.
        mockFacts.list = [credited(OP)];
        trackCatchUpQueueDrained(USER);
        await flush();
        expect(mockHelpers.catchUpSynced).toHaveBeenCalledTimes(1);
    });
});

describe('catchup_undone', () => {
    it('reports the persistence at that moment, and an undone completion is never "synced" afterwards', async () => {
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 1, unresolvedRows: 0, synced: false, operationId: OP });
        trackCatchUpUndo({ operationId: OP });
        expect(mockHelpers.catchUpUndone).toHaveBeenCalledWith(expect.objectContaining({ operationId: uuid(1), kind: 'expense_save', persistence: 'local_queued' }));
        mockFacts.list = [credited(OP)];
        trackCatchUpQueueDrained(USER);
        await flush();
        expect(mockHelpers.catchUpSynced).not.toHaveBeenCalled();
    });

    it('a synced completion is undone as server_confirmed; one the runtime never saw uses the caller\'s kind, or nothing', () => {
        trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: OP });
        trackCatchUpUndo({ operationId: OP });
        expect(mockHelpers.catchUpUndone).toHaveBeenLastCalledWith(expect.objectContaining({ persistence: 'server_confirmed' }));
        trackCatchUpUndo({ operationId: `catchup:${uuid(4)}`, kind: 'up_to_date' });
        expect(mockHelpers.catchUpUndone).toHaveBeenLastCalledWith(expect.objectContaining({ operationId: uuid(4), kind: 'up_to_date' }));
        mockHelpers.catchUpUndone.mockClear();
        trackCatchUpUndo({ operationId: `catchup:${uuid(6)}` });
        expect(mockHelpers.catchUpUndone).not.toHaveBeenCalled();
    });
});

describe('catchup_summary_viewed', () => {
    it('carries the offer\'s catchUpId and is after a completion', async () => {
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home' });
        trackCatchUpSummaryViewed({ operationId: OP, afterCompletion: true });
        expect(mockHelpers.catchUpSummaryViewed).toHaveBeenCalledWith({ afterCompletion: true, catchUpId: uuid(901) });
    });
});

describe('reminder events', () => {
    it('the notice\'s turn-off is a schedule change with source migration; keeping sends nothing', () => {
        trackCatchUpReminderTurnedOff('weekly');
        expect(mockHelpers.catchUpReminderScheduled).toHaveBeenCalledWith({ cadence: 'off', outcome: 'cancelled', source: 'migration', previousCadence: 'weekly' });
    });

    it('a tap reports the payload\'s cadence, or unset for anything else', () => {
        trackCatchUpReminderTap('daily');
        trackCatchUpReminderTap('weekly');
        trackCatchUpReminderTap('<script>');
        trackCatchUpReminderTap(undefined);
        expect(mockHelpers.catchUpReminderResponse.mock.calls.map(c => c[0])).toEqual([
            { cadence: 'daily', response: 'tapped' },
            { cadence: 'weekly', response: 'tapped' },
            { cadence: 'unset', response: 'tapped' },
            { cadence: 'unset', response: 'tapped' },
        ]);
    });
});

describe('safety', () => {
    it('flag off: nothing is read and nothing is sent', async () => {
        mockPilot.on = false;
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home' });
        trackCatchUpMethod({ operationId: OP, method: 'scan' });
        trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: OP });
        trackCatchUpUndo({ operationId: OP, kind: 'no_spend' });
        trackCatchUpQueueDrained(USER);
        trackCatchUpSummaryViewed({ operationId: OP, afterCompletion: true });
        trackCatchUpReminderTap('daily');
        trackCatchUpReminderTurnedOff('daily');
        await flush();
        for (const fn of Object.values(mockHelpers)) expect(fn).not.toHaveBeenCalled();
    });

    it('a helper that throws never reaches the caller', async () => {
        mockHelpers.catchUpCompleted.mockImplementationOnce(() => { throw new Error('analytics down'); });
        mockHelpers.catchUpUndone.mockImplementationOnce(() => { throw new Error('analytics down'); });
        mockHelpers.catchUpReminderResponse.mockImplementationOnce(() => { throw new Error('analytics down'); });
        expect(() => {
            trackCatchUpComplete({ userId: USER, kind: 'no_spend', savedRows: 0, unresolvedRows: 0, synced: true, operationId: OP });
            trackCatchUpUndo({ operationId: OP });
            trackCatchUpReminderTap('daily');
        }).not.toThrow();
        await flush();
    });

    it('an unreadable phone (storage throws) still reports, as a first use with no cadence', async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('../lib/catchUp/storage').loadState as jest.Mock).mockRejectedValueOnce(new Error('disk'));
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('../lib/loggingReminder').loadLoggingReminder as jest.Mock).mockRejectedValueOnce(new Error('disk'));
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home' });
        await flush();
        expect(mockHelpers.catchUpShown).toHaveBeenCalledWith(expect.objectContaining({ firstUse: true, cadence: 'unset' }));
    });

    it('carries no amount, merchant or date: only ids, enums, booleans and a count', async () => {
        trackCatchUpShown({ userId: USER, operationId: OP, surface: 'home' });
        trackCatchUpComplete({ userId: USER, kind: 'expense_save', savedRows: 3, unresolvedRows: 0, synced: true, operationId: OP });
        await flush();
        const keys = Object.keys(mockHelpers.catchUpCompleted.mock.calls[0][0]).sort();
        expect(keys).toEqual(['cadence', 'catchUpId', 'firstCompletion', 'itemsSaved', 'kind', 'method', 'operationId', 'persistence']);
    });
});
