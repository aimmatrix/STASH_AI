// lib/catchUp.ts and where it is wired (logging habit plan, sections 2, 3, 12C, 12D).
//
// Pins: the pure helpers (what counts as today's catch-up, declared days as day numbers, real spend on
// a date, the stale-balance threshold across the clock change); that a declared no-spend day reaches
// the safe-to-spend loader and so the calculation, with the SAME output as before when the flag is
// off; that flag off reads and writes no check-in anywhere; and that a failed check-in write or read
// never throws into a caller.

process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => mockFlag.on) }));
const mockLoadFacts = jest.fn();
const mockRecord = jest.fn();
const mockUndo = jest.fn();
const mockFlush = jest.fn();
const mockClear = jest.fn();
jest.mock('../lib/checkIns', () => ({
    loadCheckInFacts: (...a: unknown[]) => mockLoadFacts(...a),
    recordCheckIn: (...a: unknown[]) => mockRecord(...a),
    undoCheckIn: (...a: unknown[]) => mockUndo(...a),
    flushPendingCheckIns: (...a: unknown[]) => mockFlush(...a),
    clearCheckInsForUser: (...a: unknown[]) => mockClear(...a),
    onCheckInChanged: jest.fn(() => () => undefined),
}));
const mockCancelReminder = jest.fn(async () => undefined);
jest.mock('../lib/loggingReminder', () => ({ cancelTodaysLoggingReminder: (...a: unknown[]) => mockCancelReminder(...(a as [])) }));

import {
    BALANCE_CHECK_IN_MERCHANT,
    BALANCE_STALE_DAYS,
    catchUpEnabled,
    catchUpRowState,
    declaredDayNumbersFromFacts,
    expensesSavedOn,
    flushCatchUpCheckIns,
    clearCatchUpCheckIns,
    hasCatchUpOn,
    hasRealSpendOnDay,
    latestCatchUpOn,
    loadDeclaredNoSpendDayNumbers,
    recordCatchUp,
    recordExpenseSavedCheckIn,
    staleBalanceCheckedOn,
    undoExpenseSavedCheckIn,
} from '../lib/catchUp';
import type { CheckInFact } from '../lib/checkIns';
import { computeSafeToSpend, loadSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { dayNumberFromKey } from '../utils/calendarDays';

const fact = (over: Partial<CheckInFact>): CheckInFact => ({
    opId: 'op',
    userId: 'u1',
    kind: 'expense_saved',
    creditDay: '2026-11-04',
    targetDay: null,
    timeZone: 'Europe/London',
    capturedAt: '2026-11-04T10:00:00.000Z',
    undoneAt: null,
    syncState: 'synced',
    ...over,
});

beforeEach(() => {
    mockFlag.on = true;
    jest.clearAllMocks();
    mockRecord.mockImplementation(async (input: { kind: string }) => fact({ kind: input.kind as CheckInFact['kind'] }));
    mockUndo.mockResolvedValue(fact({}));
    mockLoadFacts.mockResolvedValue([]);
});

describe('what counts as the day\'s catch-up', () => {
    it('any non-undone fact except a balance check, once per day', () => {
        const facts = [
            fact({ opId: 'a', kind: 'balance_checked' }),
            fact({ opId: 'b', kind: 'expense_saved', undoneAt: '2026-11-04T11:00:00.000Z' }),
        ];
        expect(hasCatchUpOn(facts, '2026-11-04')).toBe(false);
        expect(catchUpRowState(facts, '2026-11-04')).toBe('open');
        const withNoSpend = [...facts, fact({ opId: 'c', kind: 'no_spend', targetDay: '2026-11-04' })];
        expect(hasCatchUpOn(withNoSpend, '2026-11-04')).toBe(true);
        expect(catchUpRowState(withNoSpend, '2026-11-04')).toBe('done');
        // Another day's credit is not today's.
        expect(hasCatchUpOn(withNoSpend, '2026-11-05')).toBe(false);
    });

    it('the latest wins and expenses are counted one per fact', () => {
        const facts = [
            fact({ opId: 'e1', capturedAt: '2026-11-04T09:00:00.000Z' }),
            fact({ opId: 'e2', capturedAt: '2026-11-04T09:30:00.000Z' }),
            fact({ opId: 'e3', capturedAt: '2026-11-04T09:45:00.000Z', undoneAt: '2026-11-04T09:50:00.000Z' }),
            fact({ opId: 's', kind: 'scan_reviewed', capturedAt: '2026-11-04T10:00:00.000Z' }),
        ];
        expect(latestCatchUpOn(facts, '2026-11-04')?.opId).toBe('s');
        expect(expensesSavedOn(facts, '2026-11-04')).toBe(2);
    });

    it('declared days become day numbers; undone and malformed ones are dropped', () => {
        const declared = declaredDayNumbersFromFacts([
            fact({ opId: 'a', kind: 'no_spend', targetDay: '2026-11-02' }),
            fact({ opId: 'b', kind: 'no_spend', targetDay: '2026-11-03', undoneAt: '2026-11-03T10:00:00.000Z' }),
            fact({ opId: 'c', kind: 'no_spend', targetDay: 'not-a-day' }),
            fact({ opId: 'd', kind: 'expense_saved', targetDay: '2026-11-01' }),
        ]);
        expect([...declared]).toEqual([dayNumberFromKey('2026-11-02')]);
    });
});

describe('hasRealSpendOnDay', () => {
    const at = (iso: string) => new Date(iso).toISOString();
    it('sees a spend on the LOCAL day, not the UTC one', () => {
        // 00:30 on 26 Oct in London is still 25 Oct in UTC after the clock change; and 23:30 UTC is next day in BST.
        const rows = [{ amount: -4, created_at: at('2026-06-10T23:30:00Z'), merchant: 'Cafe' }];
        expect(hasRealSpendOnDay(rows, '2026-06-11')).toBe(true);
        expect(hasRealSpendOnDay(rows, '2026-06-10')).toBe(false);
    });
    it('ignores income, balance check-ins, our own auto-billed rows and unparseable dates', () => {
        const day = '2026-11-04';
        const created_at = new Date(2026, 10, 4, 12).toISOString();
        expect(hasRealSpendOnDay([{ amount: 20, created_at }], day)).toBe(false);
        expect(hasRealSpendOnDay([{ amount: -20, created_at, merchant: BALANCE_CHECK_IN_MERCHANT }], day)).toBe(false);
        expect(hasRealSpendOnDay([{ amount: -9, created_at, merchant: 'Netflix', description: 'Netflix – auto-billed subscription' }], day)).toBe(false);
        expect(hasRealSpendOnDay([{ amount: -9, created_at: 'nope' }], day)).toBe(false);
        expect(hasRealSpendOnDay(null, day)).toBe(false);
        expect(hasRealSpendOnDay([{ amount: -9, created_at }], day)).toBe(true);
    });
    it('keeps its copy of the balance check-in merchant equal to the real one', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { CHECK_IN_MERCHANT } = jest.requireActual('../lib/balanceCheckIn') as { CHECK_IN_MERCHANT: string };
        expect(BALANCE_CHECK_IN_MERCHANT).toBe(CHECK_IN_MERCHANT);
    });
});

describe('staleBalanceCheckedOn (freshness line, plan 12D)', () => {
    const now = new Date(2026, 10, 4, 12, 0, 0);
    it('names the date only once the balance is a week old or more', () => {
        expect(BALANCE_STALE_DAYS).toBe(7);
        expect(staleBalanceCheckedOn(new Date(2026, 10, 3, 9).toISOString(), now)).toBeNull();
        expect(staleBalanceCheckedOn(new Date(2026, 10, 1, 9).toISOString(), now)).toBeNull();
        expect(staleBalanceCheckedOn(new Date(2026, 9, 28, 9).toISOString(), now)?.getDate()).toBe(28);
    });
    it('counts calendar days across the 25 Oct clock change (a 25-hour day is still one day)', () => {
        const sunday = new Date(2026, 10, 1, 12, 0, 0); // 1 Nov
        const lastSunday = new Date(2026, 9, 25, 0, 30, 0).toISOString(); // 25 Oct, clock change day
        expect(staleBalanceCheckedOn(lastSunday, sunday)).not.toBeNull(); // exactly 7 calendar days
    });
    it('null, unparseable and future stamps never produce a line', () => {
        expect(staleBalanceCheckedOn(null, now)).toBeNull();
        expect(staleBalanceCheckedOn('garbage', now)).toBeNull();
        expect(staleBalanceCheckedOn(new Date(2026, 10, 9).toISOString(), now)).toBeNull();
    });
});

describe('flag off: no check-in is read or written anywhere', () => {
    beforeEach(() => { mockFlag.on = false; });

    it('catchUpEnabled is false and every entry point is inert', async () => {
        expect(catchUpEnabled()).toBe(false);
        expect(await loadDeclaredNoSpendDayNumbers('u1', '2026-11-01')).toBeUndefined();
        expect(await recordCatchUp({ userId: 'u1', kind: 'no_spend', targetDay: '2026-11-04' })).toBeNull();
        await recordExpenseSavedCheckIn('u1', 'txn-1');
        await undoExpenseSavedCheckIn('u1', 'txn-1');
        await flushCatchUpCheckIns('u1');
        await clearCatchUpCheckIns('u1');
        for (const fn of [mockLoadFacts, mockRecord, mockUndo, mockFlush, mockClear, mockCancelReminder]) {
            expect(fn).not.toHaveBeenCalled();
        }
    });

    it('the safe-to-spend loader reads no check-ins and its inputs carry no declared days', async () => {
        const { inputs } = await loadWith([]);
        expect(mockLoadFacts).not.toHaveBeenCalled();
        expect('declaredNoSpendDays' in inputs).toBe(false);
    });
});

describe('flag on', () => {
    it('loads declared days from the start of the window to today, as day numbers', async () => {
        mockLoadFacts.mockResolvedValueOnce([fact({ kind: 'no_spend', targetDay: '2026-11-02', creditDay: '2026-11-04' })]);
        const days = await loadDeclaredNoSpendDayNumbers('u1', '2026-11-01', new Date(2026, 10, 4, 9));
        expect(mockLoadFacts).toHaveBeenCalledWith('u1', { fromDay: '2026-11-01', toDay: '2026-11-04' });
        expect([...(days ?? [])]).toEqual([dayNumberFromKey('2026-11-02')]);
    });

    it('no declared day and a failed read both give undefined (the existing assumption stands)', async () => {
        expect(await loadDeclaredNoSpendDayNumbers('u1', '2026-11-01')).toBeUndefined();
        mockLoadFacts.mockRejectedValueOnce(new Error('offline'));
        expect(await loadDeclaredNoSpendDayNumbers('u1', '2026-11-01')).toBeUndefined();
    });

    it('records a catch-up and stands today\'s reminder down; a balance check does not', async () => {
        const fact1 = await recordCatchUp({ userId: 'u1', kind: 'no_spend', targetDay: '2026-11-04' });
        expect(fact1?.kind).toBe('no_spend');
        await Promise.resolve();
        expect(mockCancelReminder).toHaveBeenCalledWith('u1');
        mockCancelReminder.mockClear();
        await recordCatchUp({ userId: 'u1', kind: 'balance_checked' });
        await Promise.resolve();
        expect(mockCancelReminder).not.toHaveBeenCalled();
    });

    it('a failed check-in write resolves null instead of throwing into the save that triggered it', async () => {
        mockRecord.mockRejectedValueOnce(new Error('invalid'));
        await expect(recordCatchUp({ userId: 'u1', kind: 'expense_saved' })).resolves.toBeNull();
        mockRecord.mockRejectedValueOnce(new Error('invalid'));
        await expect(recordExpenseSavedCheckIn('u1', 'txn-1')).resolves.toBeUndefined();
        mockUndo.mockRejectedValueOnce(new Error('x'));
        await expect(undoExpenseSavedCheckIn('u1', 'txn-1')).resolves.toBeUndefined();
    });

    it('credits an expense with the transaction id as the op id, and undoes by the same id', async () => {
        await recordExpenseSavedCheckIn('u1', 'txn-42');
        expect(mockRecord).toHaveBeenCalledWith({ userId: 'u1', kind: 'expense_saved', opId: 'txn-42' });
        await undoExpenseSavedCheckIn('u1', 'txn-42');
        expect(mockUndo).toHaveBeenCalledWith('u1', 'txn-42');
    });

    it('lifecycle: flush and clear go to the check-in store', async () => {
        await flushCatchUpCheckIns('u1');
        await clearCatchUpCheckIns('u1');
        expect(mockFlush).toHaveBeenCalledWith('u1');
        expect(mockClear).toHaveBeenCalledWith('u1');
    });
});

// ── The declared set reaches the calculation through the shared loader ───────────────────────────
// 22 June 2026 noon; pay cycle 25 May to 25 Jun; no spending at all, so every past day of the window
// is in the leading run and assumed spent.
const NOW = new Date(2026, 5, 22, 12, 0, 0);
const profile = {
    monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 25,
    next_payday: null, working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 5000, wallet_balance: 5000,
};

function makeClient() {
    const results: Record<string, { data: unknown; error: null }> = {
        profiles: { data: profile, error: null },
        subscriptions: { data: [], error: null },
        bank_accounts: { data: [], error: null },
        transactions: { data: [], error: null },
    };
    const from = jest.fn((table: string) => {
        const chain: any = {};
        for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or']) chain[m] = jest.fn(() => chain);
        chain.single = jest.fn(() => Promise.resolve(results[table] ?? { data: [], error: null }));
        chain.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }));
        chain.then = (res: any, rej: any) => Promise.resolve(results[table] ?? { data: [], error: null }).then(res, rej);
        return chain;
    });
    return { from };
}

async function loadWith(facts: CheckInFact[]) {
    mockLoadFacts.mockResolvedValue(facts);
    const inputs = await loadSafeToSpendInputs(makeClient() as any, 'user-1', { now: NOW });
    return { inputs, result: computeSafeToSpend(inputs, NOW) };
}

describe('declared no-spend day reaches the safe-to-spend calculation', () => {
    it('the loader hands the declared days to the engine, which assumes nothing for that exact date', async () => {
        const baseline = await loadWith([]);
        const declaredFact = fact({ kind: 'no_spend', targetDay: '2026-06-20', creditDay: '2026-06-22' });
        const withDeclared = await loadWith([declaredFact]);

        expect(withDeclared.inputs.declaredNoSpendDays).toEqual(new Set([dayNumberFromKey('2026-06-20')]));
        // The loader asked for the window it fetched: from the cycle start to today.
        expect(mockLoadFacts).toHaveBeenLastCalledWith('user-1', { fromDay: '2026-05-25', toDay: '2026-06-22' });

        const before = baseline.result.unloggedDayNumbers ?? [];
        const after = withDeclared.result.unloggedDayNumbers ?? [];
        const declared = dayNumberFromKey('2026-06-20') as number;
        expect(before).toContain(declared);
        expect(after).not.toContain(declared);
        expect(after).toEqual(before.filter((d) => d !== declared));
    });

    it('a declaration cancelled by undo (or a failed read) leaves the baseline output untouched', async () => {
        const baseline = await loadWith([]);
        const undone = await loadWith([fact({ kind: 'no_spend', targetDay: '2026-06-20', undoneAt: '2026-06-22T08:00:00.000Z' })]);
        expect(undone.result).toEqual(baseline.result);
        mockLoadFacts.mockRejectedValue(new Error('offline'));
        const inputs = await loadSafeToSpendInputs(makeClient() as any, 'user-1', { now: NOW });
        expect(computeSafeToSpend(inputs, NOW)).toEqual(baseline.result);
    });

    it('flag off: the result equals the declared-day-free baseline even if facts exist', async () => {
        const baseline = await loadWith([]);
        mockFlag.on = false;
        const off = await loadWith([fact({ kind: 'no_spend', targetDay: '2026-06-20' })]);
        expect(off.result).toEqual(baseline.result);
    });
});
