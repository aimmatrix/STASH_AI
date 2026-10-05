/**
 * How many monthly payments the swipe (six-habit) plan reserves for a rent, bills
 * or subscriptions "yes" when it never asks the day of the month.
 *
 * It reserves the most that could really fall inside the plan window for ANY due
 * day, never fewer. The window is (today, payday]: a payment due today has already
 * left the balance typed as "in your bank right now", and the payday itself is
 * reserved (computePlan reserves everything due up to it). That is not days/31
 * (30 Jan to 1 Mar holds two due dates of a bill due on the 31st) and it is not
 * the number of calendar months the window touches (25 Oct to 23 Nov touches two
 * months but holds at most ONE due date of any monthly bill: counting both would
 * reserve two months of rent for the most ordinary pay cycle there is).
 *
 * No zone is pinned: it runs in the zone jest was launched in
 * (`TZ=Europe/London|America/New_York|Asia/Dubai|UTC`), and 25 Oct is the UK clock
 * change; the arithmetic is on calendar keys and must not care.
 */
import type { PlanDraft, PlanPayment } from '../components/onboarding/plan/types';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, computePlan } from '../lib/plan/planMath';
import { datesForwardFrom } from '../lib/plan/swipeCards';
import { HABIT_CARDS, habitDueMonths, habitPaymentCount, habitRows, habitWindowMonths, offsetsHabitEstimate, syncHabitPayments } from '../lib/plan/swipeV3';

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The due dates of a bill due on day `day` of every month (clamped in short months) inside (start, end]. */
function occurrences(day: number, start: string, end: string): string[] {
    const out: string[] = [];
    for (const month of habitWindowMonths(start, end)) {
        const [y, m] = month.split('-').map(Number);
        const due = `${month}-${pad(Math.min(day, lastDay(y, m)))}`;
        if (due > start && due <= end) out.push(due);
    }
    return out;
}
const worstCase = (start: string, end: string) =>
    Math.max(1, ...Array.from({ length: 31 }, (_, i) => occurrences(i + 1, start, end).length));

const WINDOWS: [string, string, number, string][] = [
    // start, end, reserved payments, why
    ['2026-10-25', '2026-11-23', 1, 'a month-long pay cycle across a month boundary (and the UK clock change): one rent'],
    ['2026-10-03', '2026-11-03', 1, 'onboarding on payday: the rent due today has already left the balance, the next is reserved'],
    ['2026-01-01', '2026-02-01', 1, '1 Jan to 1 Feb: today is out, so the 1st is reserved once'],
    ['2026-01-30', '2026-03-01', 2, 'the 31st (clamped to 28 Feb) falls twice in 30 days'],
    ['2027-02-28', '2027-03-27', 1, '28 Feb to 27 Mar, non-leap year'],
    ['2028-02-28', '2028-03-27', 1, '28 Feb to 27 Mar, leap year'],
    ['2026-10-03', '2026-10-30', 1, 'wholly inside one month'],
    ['2026-10-03', '2026-12-20', 3, 'spanning three months'],
    ['2026-10-05', '2026-11-02', 1, 'the default 28-day plan'],
    ['2026-10-31', '2026-11-30', 1, 'starting on the last day of a month: only November can hold a due date'],
    ['2026-10-03', '2026-10-03', 1, 'a payday that is not after today is the one-day period computePlan uses: one payment, never fewer'],
];

describe('habitPaymentCount', () => {
    it.each(WINDOWS)('%s to %s reserves %i (%s)', (start, end, count) => {
        expect(habitPaymentCount(start, end)).toBe(count);
    });

    it('is the most any due day can put inside the window, for every window of a year and a half', () => {
        for (let offset = 0; offset < 550; offset += 2) {
            const start = addDaysIso('2026-01-01', offset);
            for (const span of [1, 7, 27, 28, 29, 30, 31, 32, 45, 59, 60, 61, 62, 90, 120, 182]) {
                const end = addDaysIso(start, span);
                const count = habitPaymentCount(start, end);
                expect({ start, end, count }).toEqual({ start, end, count: worstCase(start, end) });
                // Never fewer than any due day really has, never more than one per calendar month.
                for (let day = 1; day <= 31; day++) expect(occurrences(day, start, end).length).toBeLessThanOrEqual(count);
                expect(count).toBeLessThanOrEqual(habitDueMonths(start, end).length);
                expect(count).toBeGreaterThanOrEqual(1);
            }
        }
    });

    it('lists the calendar months a window touches', () => {
        expect(habitWindowMonths('2026-10-25', '2026-11-23')).toEqual(['2026-10', '2026-11']);
        expect(habitWindowMonths('2026-12-20', '2027-02-02')).toEqual(['2026-12', '2027-01', '2027-02']);
        expect(habitWindowMonths('2026-10-03', '2026-10-30')).toEqual(['2026-10']);
        expect(habitWindowMonths('2026-10-03', '2026-10-01')).toEqual(['2026-10']);
    });

    it('lists the months a due date can fall in: today is out, the payday is in', () => {
        expect(habitDueMonths('2026-10-31', '2026-11-30')).toEqual(['2026-11']);
        expect(habitDueMonths('2026-10-30', '2026-11-30')).toEqual(['2026-10', '2026-11']);
        expect(habitDueMonths('2026-10-25', '2026-11-01')).toEqual(['2026-10', '2026-11']);
        expect(habitDueMonths('2026-10-25', '2026-10-25')).toEqual(['2026-10']);
    });
});

const draft = (start: string, end: string, changes: Partial<PlanDraft> = {}): PlanDraft => ({
    ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: start }),
    variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: start,
    balanceText: '5000', endDate: end, dateMode: 'date', paymentsMode: 'added',
    swipeAnswers: Object.fromEntries(HABIT_CARDS.map(card => [card.id, { yes: false }])),
    ...changes,
});
const rentOnly = (start: string, end: string, changes: Partial<PlanDraft> = {}) =>
    draft(start, end, { swipeAnswers: { ...draft(start, end).swipeAnswers, rent: { yes: true, amount: 700 } }, ...changes });

describe('the reserved rows', () => {
    it.each(WINDOWS)('%s to %s: one dated row per reserved payment, each inside the window, one per month', (start, end, count) => {
        const rows = syncHabitPayments(rentOnly(start, end), start).filter(p => p.id.startsWith('swipe-rent'));
        expect(rows).toHaveLength(count);
        for (const row of rows) {
            // Inside (today, payday], except the one-day minimum of a payday that is not after today.
            expect(row.due <= end && (end <= start || row.due > start)).toBe(true);
            expect(row.amount).toBe(700);
        }
        expect(new Set(rows.map(row => row.due.slice(0, 7))).size).toBe(count);
        expect(habitRows(rentOnly(start, end), start).find(row => row.card.id === 'rent')).toMatchObject({ count, total: 700 * count });
    });

    it('the daily allowance is what is left after the reserve, over the days of the window', () => {
        const d = rentOnly('2026-01-30', '2026-03-01');
        const plan = computePlan({ today: '2026-01-30', balance: 5000, endDate: d.endDate, dateMode: 'date', payments: syncHabitPayments(d, '2026-01-30'), paymentsMode: 'added' });
        expect(plan.dueCounted).toBe(1400);
        expect(plan.daily).toBe(Math.floor((5000 - 1400) * 100 / 30) / 100);
    });
});

describe('the swipe flow reserves the same as the equivalent answers given to the Questions flow', () => {
    // A student on the Questions flow enters their rent on every date it falls due. The swipe flow
    // is not told the day, so it must reserve what the WORST day would have: exactly the largest
    // Questions reserve over every possible due day, and never less than any of them.
    const questions = (start: string, end: string, dates: string[]): PlanDraft => ({
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: start }),
        balanceText: '5000', endDate: end, dateMode: 'date', paymentsMode: 'added',
        payments: dates.map((due, i): PlanPayment => ({ id: `manual-${String(i)}`, name: 'Rent', amount: 700, due, kind: 'rent', source: 'manual' })),
    });
    const reserve = (d: PlanDraft, start: string, payments: PlanPayment[]) =>
        computePlan({ today: start, balance: 5000, endDate: d.endDate, dateMode: d.dateMode, payments, paymentsMode: d.paymentsMode }).dueCounted;

    it.each(WINDOWS)('%s to %s', (start, end) => {
        const swipe = reserve(rentOnly(start, end), start, syncHabitPayments(rentOnly(start, end), start));
        const perDay = Array.from({ length: 31 }, (_, i) => {
            const dates = occurrences(i + 1, start, end);
            // The same dates the swipe flow's earlier five-card version steps through from a first due date.
            if (dates[0]) expect(datesForwardFrom(dates[0], end).filter(due => due > start)).toEqual(dates);
            return reserve(questions(start, end, dates), start, questions(start, end, dates).payments);
        });
        for (const questionsReserve of perDay) expect(swipe).toBeGreaterThanOrEqual(questionsReserve);
        expect(swipe).toBe(Math.max(700, ...perDay));
    });
});

describe('a payment the statement already shows is not reserved twice, whichever month it falls in', () => {
    const statementRent = (due: string, amount: number): PlanPayment => ({ id: 'stmt-rent', name: 'Landlord', amount, due, kind: 'rent', source: 'statement' });

    it('25 Oct to 23 Nov with the rent due 5 Nov: the one reserve sits in November, under the statement row', () => {
        const d = rentOnly('2026-10-25', '2026-11-23', { payments: [statementRent('2026-11-05', 650)] });
        const rows = syncHabitPayments(d, '2026-10-25').filter(p => p.kind === 'rent');
        // 700 estimate - 650 on the statement = 50 left in November; the statement keeps its own row.
        expect(rows.map(p => [p.source, p.due.slice(0, 7), p.amount]).sort()).toEqual([['manual', '2026-11', 50], ['statement', '2026-11', 650]]);
        expect(rows.reduce((sum, p) => sum + p.amount, 0)).toBe(700);
    });

    it('is the same with the rent due in the first month, and re-syncing changes nothing', () => {
        const d = rentOnly('2026-10-25', '2026-11-23', { payments: [statementRent('2026-10-28', 650)] });
        const once = syncHabitPayments(d, '2026-10-25');
        expect(once.filter(p => p.kind === 'rent').reduce((sum, p) => sum + p.amount, 0)).toBe(700);
        expect(syncHabitPayments({ ...d, payments: once }, '2026-10-25')).toEqual(once);
    });

    it('a statement row bigger than the estimate leaves no estimate and no second reserve', () => {
        const d = rentOnly('2026-10-25', '2026-11-23', { payments: [statementRent('2026-11-05', 900)] });
        const rows = syncHabitPayments(d, '2026-10-25').filter(p => p.kind === 'rent');
        expect(rows.map(p => p.source)).toEqual(['statement']);
    });

    it('with no statement the estimates start in the earliest months, as before', () => {
        const rows = syncHabitPayments(rentOnly('2026-01-30', '2026-03-01'), '2026-01-30').filter(p => p.kind === 'rent');
        expect(rows.map(p => p.due)).toEqual(['2026-01-31', '2026-02-28']);
    });
});

describe('only the same kind of payment lowers an estimate', () => {
    const START = '2026-10-05';
    const END = '2026-11-02';
    const statement = (name: string, kind: PlanPayment['kind'], amount: number, due: string): PlanPayment =>
        ({ id: `stmt-${name}`, name, amount, due, kind, source: 'statement' });
    const withAnswers = (answers: Record<string, { yes: boolean; amount?: number }>, payments: PlanPayment[]) =>
        draft(START, END, { swipeAnswers: { ...draft(START, END).swipeAnswers, ...answers }, payments });
    const rows = (d: PlanDraft) => syncHabitPayments(d, START);
    const total = (list: PlanPayment[]) => Math.round(list.reduce((sum, p) => sum + p.amount * 100, 0)) / 100;

    it('a loan repayment (the scan files every regular non-rent, non-bill payment as "other") does not erase the subscription reserve', () => {
        const loan = statement('Funding Circle Loan', 'other', 200, '2026-10-20');
        const d = withAnswers({ subscriptions: { yes: true, amount: 13 } }, [loan]);
        const list = rows(d);
        // The estimate stands in full AND the loan is its own commitment on top of it.
        expect(list.filter(p => p.id.startsWith('swipe-subscriptions')).map(p => p.amount)).toEqual([13]);
        expect(list.find(p => p.id === loan.id)).toMatchObject({ amount: 200, source: 'statement' });
        expect(total(list)).toBe(213);
    });

    it('a real subscription on the statement lowers the estimate by its own amount', () => {
        const d = withAnswers({ subscriptions: { yes: true, amount: 13 } }, [statement('Netflix', 'other', 10.99, '2026-10-20')]);
        const list = rows(d);
        expect(list.filter(p => p.id.startsWith('swipe-subscriptions')).map(p => p.amount)).toEqual([2.01]);
        expect(total(list)).toBe(13);
    });

    it('a subscription bigger than the estimate replaces it', () => {
        const d = withAnswers({ subscriptions: { yes: true, amount: 13 } }, [statement('Spotify', 'other', 20, '2026-10-20')]);
        const list = rows(d);
        expect(list.some(p => p.id.startsWith('swipe-subscriptions'))).toBe(false);
        expect(total(list)).toBe(20);
    });

    it('a loan and a subscription together: the subscription lowers the estimate, the loan is added', () => {
        const d = withAnswers({ subscriptions: { yes: true, amount: 13 } }, [
            statement('Funding Circle Loan', 'other', 200, '2026-10-20'), statement('Netflix', 'other', 10.99, '2026-10-21'),
        ]);
        expect(total(rows(d))).toBe(213);
    });

    it('rent and bills follow the same rule: only a row of that kind lowers its estimate', () => {
        const d = withAnswers({ rent: { yes: true, amount: 700 }, bills: { yes: true, amount: 84 } }, [
            statement('Landlord', 'rent', 650, '2026-10-20'),
            statement('Funding Circle Loan', 'other', 200, '2026-10-21'),
            statement('O2', 'bill', 30, '2026-10-22'),
        ]);
        const list = rows(d);
        expect(list.filter(p => p.id.startsWith('swipe-rent')).map(p => p.amount)).toEqual([50]);
        expect(list.filter(p => p.id.startsWith('swipe-bills')).map(p => p.amount)).toEqual([54]);
        // The loan lowers neither.
        expect(total(list)).toBe(700 + 84 + 200);
    });

    it('offsetsHabitEstimate: kind first, and the subscriptions card also needs a real subscription', () => {
        const cards = Object.fromEntries(HABIT_CARDS.map(card => [card.id, card]));
        expect(offsetsHabitEstimate(cards.rent, statement('Landlord', 'rent', 1, START))).toBe(true);
        expect(offsetsHabitEstimate(cards.rent, statement('Landlord', 'bill', 1, START))).toBe(false);
        expect(offsetsHabitEstimate(cards.bills, statement('EE', 'bill', 1, START))).toBe(true);
        expect(offsetsHabitEstimate(cards.subscriptions, statement('Netflix', 'other', 1, START))).toBe(true);
        expect(offsetsHabitEstimate(cards.subscriptions, statement('Funding Circle Loan', 'other', 1, START))).toBe(false);
        expect(offsetsHabitEstimate(cards.subscriptions, statement('Netflix', 'bill', 1, START))).toBe(false);
        // A typed row never offsets anything.
        expect(offsetsHabitEstimate(cards.rent, { ...statement('Landlord', 'rent', 1, START), source: 'manual' })).toBe(false);
    });
});
