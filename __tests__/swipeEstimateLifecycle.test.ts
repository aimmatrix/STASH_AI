/**
 * What the six-habit (swipe) onboarding saves for "do you pay rent / bills /
 * subscriptions?", and what every reader does with it once the plan window is over.
 *
 * The flow never asks a due day, so what it saves are ESTIMATES for the plan window.
 * The Questions flow saves one-off commitments with dates the person confirmed
 * (planned_cashflows has no recurrence, estimate or expiry column, and a live CHECK
 * restricts status and source), and an unpaid overdue one keeps being reserved until it
 * is recorded or cancelled. An estimate must not do that: it was a guess for one window.
 * So an estimate is dated at the payday, says so in its origin_key, and
 * pendingCashflows (the one filter behind the Home plan number, the runway reserve and
 * the forecast) stops counting it after that date.
 *
 * Pinned here: the saved rows; the reveal number equal to Home's right after save; no
 * estimate reserved on payday + 1 or a cycle later, while a confirmed Questions-style
 * commitment still is; a new window not inheriting the old estimates; Questions
 * persistence unchanged; an edited estimate becoming an ordinary commitment.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

/* ------------------------------------------------------------------ one mock database */

type Row = Record<string, unknown>;
const db = { profile: {} as Row, planned: [] as Row[], seq: 0 };

jest.mock('../lib/supabase', () => {
    const builder = (table: string): Record<string, unknown> => {
        const eqs: Row = {};
        let like: string | null = null;
        let ids: unknown[] | null = null;
        let op: 'select' | 'update' | 'delete' = 'select';
        let payload: Row = {};
        const matches = (row: Row) => Object.entries(eqs).every(([k, v]) => !(k in row) || row[k] === v)
            && (like === null || String(row.origin_key ?? '').startsWith(like.replace('%', '')))
            && (ids === null || ids.includes(row.id));
        const settle = () => {
            if (table === 'planned_cashflows') {
                if (op === 'delete') { db.planned = db.planned.filter(row => !matches(row)); return { data: null, error: null }; }
                return { data: db.planned.filter(matches).map(row => ({ ...row })), error: null };
            }
            if (table === 'profiles' && op === 'update') { Object.assign(db.profile, payload); return { data: null, error: null }; }
            if (table === 'recurring_payments') return { data: [], error: null };
            return { data: [], error: null };
        };
        const b: Record<string, unknown> = {
            select: () => b,
            eq: (k: string, v: unknown) => { eqs[k] = v; return b; },
            like: (_k: string, pattern: string) => { like = pattern; return b; },
            in: (_k: string, values: unknown[]) => { ids = values; return b; },
            order: () => b,
            limit: () => b,
            delete: () => { op = 'delete'; return b; },
            update: (values: Row) => { op = 'update'; payload = values; return b; },
            insert: async () => ({ error: null }),
            upsert: async (rows: Row | Row[]) => {
                if (table === 'planned_cashflows') {
                    for (const row of Array.isArray(rows) ? rows : [rows]) {
                        const at = db.planned.findIndex(r => r.origin_key === row.origin_key && r.user_id === row.user_id);
                        if (at >= 0) db.planned[at] = { ...db.planned[at], ...row };
                        else db.planned.push({ id: `pc-${String(++db.seq)}`, ...row });
                    }
                }
                return { error: null };
            },
            maybeSingle: async () => {
                if (table === 'profiles') return { data: db.profile.has_completed_onboarding ? { ...db.profile } : { has_completed_onboarding: false }, error: null };
                return { data: null, error: null };
            },
            then: (resolve: (value: unknown) => void) => resolve(settle()),
        };
        return b;
    };
    return { supabase: { from: (table: string) => builder(table) } };
});

const mockMarker: { value: unknown } = { value: null };
jest.mock('../lib/plan/planRecovery', () => ({
    recoverPlanHome: jest.fn(async () => mockMarker.value),
    savePlanHomeToServer: jest.fn(async (marker: unknown) => { mockMarker.value = marker; }),
}));

import { renderHook, waitFor } from '@testing-library/react-native';
import { emptyDraft } from '../lib/plan/planDraft';
import { reserveBills } from '../lib/billReserves';
import { usePlanWeek } from '../hooks/usePlanWeek';
import { ESTIMATE_ORIGIN_PREFIX, isEstimatedCashflow, isExpiredEstimate, originKeyAfterEdit, pendingCashflows, plannedCashflowMarks, plannedObligations, type PlannedCashflow } from '../lib/plannedCashflows';
import { addDaysIso, computePlan, todayIso } from '../lib/plan/planMath';
import { savePlan } from '../lib/plan/planPersist';
import { HABIT_CARDS, syncHabitPayments } from '../lib/plan/swipeV3';
import type { PlanDraft, PlanPayment } from '../components/onboarding/plan/types';

const USER = 'user-1';
const NO_HABITS = Object.fromEntries(HABIT_CARDS.map(card => [card.id, { yes: false }]));

/** A six-habit draft as the flow holds it at the end: answers made, payments synced. */
function habitDraft(today: string, end: string, extra: Partial<PlanDraft> = {}): PlanDraft {
    const draft: PlanDraft = {
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today }),
        variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: today, screen: 'save',
        balanceText: '2000', endDate: end, dateMode: 'date', paymentsMode: 'added',
        swipeAnswers: { ...NO_HABITS, rent: { yes: true, amount: 700 }, bills: { yes: true, amount: 84 } },
        ...extra,
    };
    return { ...draft, payments: syncHabitPayments(draft, today) };
}

beforeEach(() => {
    db.profile = {}; db.planned = []; db.seq = 0;
    mockMarker.value = null;
});

/** The rows as every reader gets them (lib/plannedCashflowStore.fetchPlannedCashflows). */
const saved = (): PlannedCashflow[] => db.planned.map(row => ({ ...row, amount: Number(row.amount) })) as unknown as PlannedCashflow[];
const total = (rows: { amount?: number | null }[]) => Math.round(rows.reduce((sum, r) => sum + Number(r.amount) * 100, 0)) / 100;

describe('what is saved', () => {
    it('estimates are dated at the payday and say so in their key; nothing is invented', async () => {
        const draft = habitDraft('2026-10-05', '2026-11-02');
        expect(await savePlan(USER, draft, { today: '2026-10-05' })).toBe(true);
        const rows = saved();
        expect(rows).toHaveLength(2);
        for (const row of rows) {
            expect(row.origin_key!.startsWith(ESTIMATE_ORIGIN_PREFIX)).toBe(true);
            expect(isEstimatedCashflow(row)).toBe(true);
            // The payday ends the window the estimate was made for.
            expect(row.due_date).toBe('2026-11-02');
            // Only values the live table allows: status planned, source a kind it lists, a positive amount.
            expect(row.status).toBe('planned');
            expect(['rent', 'bill', 'other']).toContain(row.source);
            expect(row.direction).toBe('expense');
            expect(row.amount).toBeGreaterThan(0);
        }
        expect(rows.map(r => r.origin_key).sort()).toEqual([`${ESTIMATE_ORIGIN_PREFIX}swipe-bills-0`, `${ESTIMATE_ORIGIN_PREFIX}swipe-rent-0`]);
        expect(total(rows)).toBe(784);
    });

    it('a statement row in a swipe plan is a dated commitment, saved as before', async () => {
        const stmt: PlanPayment = { id: 'stmt-scan-0-netflix', name: 'Netflix', amount: 10.99, due: '2026-10-20', kind: 'other', source: 'statement' };
        const draft = habitDraft('2026-10-05', '2026-11-02', { payments: [stmt] });
        await savePlan(USER, { ...draft, payments: syncHabitPayments({ ...draft, payments: [stmt] }, '2026-10-05') }, { today: '2026-10-05' });
        const row = saved().find(r => r.origin_key === 'weekly-plan:stmt-scan-0-netflix')!;
        expect(row).toMatchObject({ due_date: '2026-10-20', status: 'planned' });
        expect(isEstimatedCashflow(row)).toBe(false);
    });

    it('the Questions flow saves exactly what it did: the keys and the dates the person confirmed', async () => {
        const manual: PlanPayment[] = [
            { id: 'manual-1', name: 'Rent', amount: 700, due: '2026-10-28', kind: 'rent', source: 'manual' },
            { id: 'stmt-1', name: 'O2', amount: 30, due: '2026-10-15', kind: 'bill', source: 'statement' },
        ];
        const draft: PlanDraft = {
            ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: '2026-10-05' }),
            screen: 'save', balanceText: '2000', endDate: '2026-11-02', dateMode: 'date', paymentsMode: 'added', payments: manual, spends: [],
        };
        expect(await savePlan(USER, draft, { today: '2026-10-05' })).toBe(true);
        expect(saved().map(r => [r.origin_key, r.due_date, r.amount, r.source])).toEqual([
            ['weekly-plan:manual-1', '2026-10-28', 700, 'rent'],
            ['weekly-plan:stmt-1', '2026-10-15', 30, 'bill'],
        ]);
        expect(saved().some(isEstimatedCashflow)).toBe(false);
    });
});

describe('the number right after save', () => {
    it('Home shows the number the reveal showed (the estimates are reserved for the window)', async () => {
        const today = todayIso();
        const end = addDaysIso(today, 28);
        const draft = habitDraft(today, end);
        const reveal = computePlan({ today, balance: 2000, endDate: end, dateMode: 'date', payments: draft.payments, paymentsMode: 'added' });
        expect(reveal.dueCounted).toBe(784);

        expect(await savePlan(USER, draft, { today })).toBe(true);
        const hook = renderHook(() => usePlanWeek(USER));
        await waitFor(() => expect(hook.result.current.status).toBe('ready'));
        expect(hook.result.current.daily).toBe(reveal.daily);
        expect(hook.result.current.daily).toBeLessThan(Math.floor(2000 * 100 / 28) / 100);
    });
});

describe('after the plan window', () => {
    const SAVE = '2026-10-05';
    const PAYDAY = '2026-11-02';
    const at = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
    const reserve = (rows: PlannedCashflow[], now: Date) =>
        reserveBills({ subscriptions: [], obligations: [], planned: rows }, 'GBP', new Date(now.getFullYear(), now.getMonth(), now.getDate() + 28), now).reserved;

    it('is reserved through the payday, and not after it: the day after, and a full cycle later', async () => {
        await savePlan(USER, habitDraft(SAVE, PAYDAY), { today: SAVE });
        const rows = saved();
        expect(reserve(rows, at('2026-10-20'))).toBe(784);
        expect(reserve(rows, at(PAYDAY))).toBe(784);
        // Payday + 1: nothing is reserved, not even as an overdue obligation moved to today.
        expect(reserve(rows, at('2026-11-03'))).toBe(0);
        expect(reserve(rows, at('2026-12-01'))).toBe(0);
        expect(reserve(rows, at('2026-12-31'))).toBe(0);
        expect(pendingCashflows(rows, 'GBP', at('2026-11-03'))).toEqual([]);
        expect(plannedObligations(rows, 'GBP', at('2026-11-03'))).toEqual([]);
    });

    it('a commitment the person dated (the Questions flow) is still reserved once it is overdue, as designed', async () => {
        const confirmed: PlannedCashflow = {
            id: 'pc-q', label: 'Rent', direction: 'expense', source: 'rent', amount: 700, currency_code: 'GBP',
            due_date: PAYDAY, status: 'planned', origin_key: 'weekly-plan:manual-1',
        };
        await savePlan(USER, habitDraft(SAVE, PAYDAY), { today: SAVE });
        // The estimates drop out after payday; the dated rent stays, moved to today, until it is recorded or cancelled.
        expect(reserve([...saved(), confirmed], at('2026-11-03'))).toBe(700);
        expect(reserve([...saved(), confirmed], at('2026-12-31'))).toBe(700);
    });

    it('a recorded or cancelled estimate never counts either way', async () => {
        await savePlan(USER, habitDraft(SAVE, PAYDAY), { today: SAVE });
        const rows = saved().map((row, i) => ({ ...row, status: (i === 0 ? 'cancelled' : 'recorded') as PlannedCashflow['status'], transaction_id: i === 0 ? null : 'tx-1' }));
        expect(reserve(rows, at('2026-10-20'))).toBe(0);
    });

    it('a new window (the person sets a new date) does not inherit the old estimates', async () => {
        // Saved in the past; the window ended 12 days ago; the person has since set a new date.
        const today = todayIso();
        const oldSave = addDaysIso(today, -40);
        const oldEnd = addDaysIso(today, -12);
        const draft = habitDraft(oldSave, oldEnd);
        expect(await savePlan(USER, draft, { today: oldSave })).toBe(true);
        expect(saved()).toHaveLength(2);

        const newEnd = addDaysIso(today, 28);
        db.profile.next_payday = newEnd;
        mockMarker.value = { ...(mockMarker.value as object), endDate: newEnd, savedAt: new Date().toISOString() };
        const hook = renderHook(() => usePlanWeek(USER));
        await waitFor(() => expect(hook.result.current.status).toBe('ready'));
        // No estimate reserved: the new window's number is the whole balance over its days.
        expect(hook.result.current.daily).toBe(Math.floor(2000 * 100 / 28) / 100);
        expect(hook.result.current.nextPayment).toBeNull();
    });

    it('while the old plan still has days left, an estimate whose guessed date passed earlier is not lost: they are all dated at the payday', async () => {
        await savePlan(USER, habitDraft('2026-10-25', '2026-11-23'), { today: '2026-10-25' });
        // Mid-window, after the month end the estimate used to be dated at.
        expect(reserve(saved(), at('2026-11-05'))).toBe(784);
        expect(reserve(saved(), at('2026-11-23'))).toBe(784);
        expect(reserve(saved(), at('2026-11-24'))).toBe(0);
    });
});

describe('an estimate the person edits', () => {
    const KEY = `${ESTIMATE_ORIGIN_PREFIX}swipe-rent-0`;
    const estimate = (over: Partial<PlannedCashflow> = {}): PlannedCashflow => ({
        id: 'pc-1', label: 'Rent (Estimate)', direction: 'expense', source: 'rent', amount: 700, currency_code: 'GBP',
        due_date: '2026-11-02', status: 'planned', origin_key: KEY, ...over,
    });
    /** What Your money dates saves for an edit: the same row with the typed fields and the key the rule gives. */
    const edited = (row: PlannedCashflow, change: Partial<PlannedCashflow>): PlannedCashflow =>
        ({ ...row, ...change, origin_key: originKeyAfterEdit(row, change.due_date ?? row.due_date) });
    const after = new Date(2026, 10, 20); // 18 days after the payday

    it('choosing a different DATE confirms it: the row stops being an estimate and is reserved when overdue', () => {
        const row = edited(estimate(), { due_date: '2026-11-10' });
        expect(row.origin_key).toBeNull();
        expect(isEstimatedCashflow(row)).toBe(false);
        expect(pendingCashflows([row], 'GBP', after)).toHaveLength(1);
        expect(pendingCashflows([row], 'GBP', new Date(2026, 11, 31))).toHaveLength(1);
    });

    it('changing only the AMOUNT or the NAME confirms nothing: it is still an estimate and still dropped after the payday', () => {
        for (const change of [{ amount: 650 }, { label: 'Rent, shared house' }, { amount: 650, label: 'Rent' }]) {
            const row = edited(estimate(), change);
            expect(row.origin_key).toBe(KEY);
            expect(row).toMatchObject(change);
            expect(pendingCashflows([row], 'GBP', new Date(2026, 10, 2))).toHaveLength(1);
            expect(pendingCashflows([row], 'GBP', after)).toHaveLength(0);
        }
    });

    it('opening an already-expired estimate and saving it with its old date does not revive it', () => {
        const expired = estimate({ due_date: '2026-10-20' });
        const row = edited(expired, { amount: 700 });
        expect(row.origin_key).toBe(KEY);
        expect(isExpiredEstimate(row, after)).toBe(true);
        expect(pendingCashflows([row], 'GBP', after)).toHaveLength(0);
    });

    it('rows that were never estimates keep their key whatever is edited', () => {
        const dated = estimate({ origin_key: 'weekly-plan:manual-1' });
        expect(originKeyAfterEdit(dated, '2026-12-01')).toBe('weekly-plan:manual-1');
        expect(originKeyAfterEdit(estimate({ origin_key: null }), '2026-12-01')).toBeNull();
        expect(originKeyAfterEdit(estimate({ origin_key: undefined }), '2026-12-01')).toBeUndefined();
    });

    it('the money-plan screen saves an edit through that rule, with the date it will save', () => {
        const screen = readFileSync(join(__dirname, '../app/money-plan.tsx'), 'utf8');
        expect(screen).toMatch(/origin_key: existing \? originKeyAfterEdit\(existing, toIso\(draft\.due\)\) : undefined/);
        expect(screen).not.toContain('confirmedOriginKey');
    });
});

describe('the calendar marks planned money without expired estimates', () => {
    const rows = (): PlannedCashflow[] => [
        { id: 'a', label: 'Rent (Estimate)', direction: 'expense', source: 'rent', amount: 700, currency_code: 'GBP', due_date: '2026-11-02', status: 'planned', origin_key: `${ESTIMATE_ORIGIN_PREFIX}swipe-rent-0` },
        { id: 'b', label: 'Rent', direction: 'expense', source: 'rent', amount: 700, currency_code: 'GBP', due_date: '2026-11-02', status: 'planned', origin_key: 'weekly-plan:manual-1' },
        { id: 'c', label: 'Loan', direction: 'income', source: 'student_finance', amount: 1500, currency_code: 'GBP', due_date: '2026-11-05', status: 'planned', origin_key: null },
        { id: 'd', label: 'Euro bill', direction: 'expense', source: 'bill', amount: 20, currency_code: 'EUR', due_date: '2026-11-03', status: 'planned', origin_key: null },
        { id: 'e', label: 'Paid', direction: 'expense', source: 'bill', amount: 20, currency_code: 'GBP', due_date: '2026-11-03', status: 'recorded', origin_key: null },
    ];

    it('through the payday the estimate is marked, like the dated rows', () => {
        expect(plannedCashflowMarks(rows(), 'GBP', new Date(2026, 10, 2))).toEqual([
            { date: '2026-11-02', kind: 'subscription' }, { date: '2026-11-02', kind: 'subscription' }, { date: '2026-11-05', kind: 'payday' },
        ]);
    });

    it('after the payday the estimate is not marked; a dated commitment and money in still are', () => {
        expect(plannedCashflowMarks(rows(), 'GBP', new Date(2026, 10, 3))).toEqual([
            { date: '2026-11-02', kind: 'subscription' }, { date: '2026-11-05', kind: 'payday' },
        ]);
        expect(plannedCashflowMarks(rows(), 'GBP', new Date(2026, 11, 31))).toHaveLength(2);
    });

    it('it is the same predicate the reserve uses, and the calendar draws its marks from this function', () => {
        const [estimate] = rows();
        for (const now of [new Date(2026, 10, 2), new Date(2026, 10, 3)]) {
            const marked = plannedCashflowMarks([estimate], 'GBP', now).length === 1;
            expect(marked).toBe(!isExpiredEstimate(estimate, now));
            expect(pendingCashflows([estimate], 'GBP', now).length === 1).toBe(marked);
        }
        const calendar = readFileSync(join(__dirname, '../app/(tabs)/calendar.tsx'), 'utf8');
        expect(calendar).toContain('plannedCashflowMarks(plannedCashflows, currencyCode)');
        expect(calendar).not.toMatch(/payment\.status === 'planned' && payment\.currency_code/);
    });
});
