/**
 * lib/plan/swipeCards.ts — the dormant swipe variant's pure rules: the five
 * cards, the two lab formulas (paymentCount, defaultPence), the series of
 * payment rows a YES makes (default dates, a chosen first date, forward month
 * stepping), and how a statement's real rows change the ESTIMATES. The rows
 * are derived (syncSwipePayments) from the answers and the current statement
 * rows, so a rescan that finds less puts an estimate back.
 */
// jest runs in UTC, where the clock change never happens. The day counts and
// month steps below must hold across the UK's 25 October 2026 change too.
process.env.TZ = 'Europe/London';

import type { PlanDraft, PlanPayment } from '../components/onboarding/plan/types';
import {
    SWIPE_CARDS,
    answerCard,
    answeredCount,
    datesForwardFrom,
    defaultPence,
    editSeries,
    extrasLines,
    isSwipeRow,
    isSwipeStale,
    monthsAfterIso,
    monthsBeforeIso,
    paymentCount,
    pendingCards,
    periodDays,
    prorate,
    removePayment,
    sanitizeSwipeAnswers,
    setCardAmount,
    statementNotes,
    swipeCardById,
    swipeCardOfPayment,
    swipeCategoryBudget,
    syncSwipePayments,
    undoLastCard,
} from '../lib/plan/swipeCards';
import { computePlan } from '../lib/plan/planMath';

const TODAY = '2026-09-07';
const rent = swipeCardById('rent')!;
const bills = swipeCardById('bills')!;
const groceries = swipeCardById('groceries')!;
const transport = swipeCardById('transport')!;
const goingOut = swipeCardById('going_out')!;

type D = Pick<PlanDraft, 'payments' | 'swipeAnswers' | 'swipeFor' | 'endDate' | 'currencyCode'>;
const draft = (over: Partial<D> = {}): D => ({
    payments: [], swipeAnswers: undefined, swipeFor: undefined, endDate: '2026-10-05', currencyCode: 'GBP', ...over,
});
/** Applies changes the way the flow's patch does: merge, then rebuild the swipe rows. */
const apply = (d: D, changes: Partial<PlanDraft>): D => {
    const next = { ...d, ...changes } as D;
    return { ...next, payments: syncSwipePayments(next, TODAY) };
};
/** A payment card's YES comes with the first due date the student confirms (the end date unless given). */
const swipe = (d: D, card: typeof rent, yes: boolean, first?: string) =>
    apply(d, answerCard(d, card, yes, { today: TODAY, first: card.kind === 'payment' ? (first ?? d.endDate) : undefined }));
const answerAll = (d: D, yesFor: Record<string, boolean>) =>
    SWIPE_CARDS.reduce((acc, card) => swipe(acc, card, yesFor[card.id] ?? false), d);

const stmt = (id: string, kind: PlanPayment['kind'], amount = 500, due = '2026-09-28'): PlanPayment => ({
    id: `stmt-${id}`, name: id, amount, due, kind, source: 'statement',
});
const dues = (d: D, cardId: string) => d.payments.filter(p => isSwipeRow(p, cardId)).map(p => [p.due, p.amount]);
/** The reveal's number for these payments, the way the flow computes it. */
const reveal = (d: D, balance = 1000) =>
    computePlan({ today: TODAY, balance, endDate: d.endDate, dateMode: 'date', payments: d.payments, paymentsMode: 'added' });

describe('the five cards', () => {
    it('are the agreed five, in order, with the agreed typical amounts', () => {
        expect(SWIPE_CARDS.map(c => [c.id, c.emoji, c.pence, c.kind])).toEqual([
            ['rent', '🏠', 52900, 'payment'],
            ['bills', '💡', 8400, 'payment'],
            ['groceries', '🛒', 14600, 'spending'],
            ['transport', '🚌', 6700, 'spending'],
            ['going_out', '🎉', 11000, 'spending'],
        ]);
        expect(SWIPE_CARDS.map(c => c.title)).toEqual([
            'Rent', 'Bills & phone', 'Food shopping', 'Getting around', 'Eating out & nights out',
        ]);
    });

    it('feed the app\'s real budget lines and payment kinds', () => {
        expect(SWIPE_CARDS.map(c => c.category ?? c.paymentKind)).toEqual(['rent', 'bill', 'Food', 'Transport', 'Entertainment']);
    });
});

describe('paymentCount (ported from the lab)', () => {
    it.each([
        [1, 1], [28, 1], [31, 1], [32, 2], [62, 2], [63, 3], [93, 3], [94, 4],
    ])('%i days -> %i payment(s)', (days, count) => {
        expect(paymentCount(days)).toBe(count);
    });
    it('is never below one, even for a nonsense period', () => {
        expect(paymentCount(0)).toBe(1);
        expect(paymentCount(-5)).toBe(1);
    });
});

describe('prorate / defaultPence (ported from the lab)', () => {
    it('pro-rates a spend to whole pounds, ties up, never below £1', () => {
        expect(prorate(14600, 30)).toBe(14600);
        expect(prorate(14600, 28)).toBe(13600);
        expect(prorate(6700, 28)).toBe(6300);
        expect(prorate(11000, 7)).toBe(2600);
        expect(prorate(100, 1)).toBe(100);
        expect(prorate(14600, 60)).toBe(29200);
    });

    it('counts a payment in full for every month the period spans, and a spend pro-rated', () => {
        expect(defaultPence(rent, 28)).toBe(52900);
        expect(defaultPence(rent, 45)).toBe(105800);
        expect(defaultPence(bills, 90)).toBe(8400 * 3);
        expect(defaultPence(groceries, 28)).toBe(13600);
        expect(defaultPence(groceries, 60)).toBe(29200);
    });
});

describe('month stepping', () => {
    it('steps whole calendar months either way, clamping to a shorter month', () => {
        expect(monthsBeforeIso('2026-10-28', 1)).toBe('2026-09-28');
        expect(monthsBeforeIso('2026-01-15', 2)).toBe('2025-11-15');
        expect(monthsBeforeIso('2026-03-31', 1)).toBe('2026-02-28');
        expect(monthsBeforeIso('2028-03-31', 1)).toBe('2028-02-29');
        expect(monthsAfterIso('2026-01-31', 1)).toBe('2026-02-28');
        expect(monthsAfterIso('2026-01-31', 2)).toBe('2026-03-31'); // from the original day, no drift
        expect(monthsAfterIso('2026-11-30', 3)).toBe('2027-02-28');
        expect(monthsAfterIso('2026-12-15', 1)).toBe('2027-01-15');
    });
    it('is stable across the October clock change (local calendar dates, not milliseconds)', () => {
        expect(monthsBeforeIso('2026-11-01', 1)).toBe('2026-10-01');
        expect(monthsAfterIso('2026-09-26', 1)).toBe('2026-10-26');
        expect(monthsAfterIso('2026-10-25', 0)).toBe('2026-10-25');
    });
});

describe('periodDays across the October clock change', () => {
    it('counts calendar days, not milliseconds', () => {
        expect(new Date(2026, 9, 26).getTimezoneOffset()).toBe(0);
        expect(new Date(2026, 9, 20).getTimezoneOffset()).toBe(-60);
        expect(periodDays('2026-10-20', '2026-11-03')).toBe(14);
        expect(periodDays('2026-10-25', '2026-10-26')).toBe(1);
        expect(periodDays('2026-09-07', '2026-09-07')).toBe(1);
        expect(paymentCount(periodDays('2026-10-10', '2026-11-07'))).toBe(1);
    });
});

describe('the dates of a series', () => {
    it('a chosen date is the FIRST occurrence and the series runs forward from it to the end date', () => {
        expect(datesForwardFrom('2026-09-20', '2026-12-06')).toEqual(['2026-09-20', '2026-10-20', '2026-11-20']);
        expect(datesForwardFrom('2026-01-31', '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
        // chosen after the end date: kept as the one row, not dropped
        expect(datesForwardFrom('2026-12-20', '2026-12-06')).toEqual(['2026-12-20']);
    });

    it('for any first date and period the dates are distinct, in order, inside [first, end], and counted by stepping', () => {
        for (let span = 0; span <= 400; span += 7) {
            for (const dayOffset of [0, 1, 13, 27, 30]) {
                const start = new Date(2026, 8, 7 + dayOffset);
                const end = new Date(2026, 8, 7 + span);
                const f = (d: Date) => `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                const out = datesForwardFrom(f(start), f(end));
                expect(new Set(out).size).toBe(out.length);
                expect([...out].sort()).toEqual(out);
                expect(out[0]).toBe(f(start));
                if (f(start) <= f(end)) expect(out.every(d => d >= f(start) && d <= f(end))).toBe(true);
            }
        }
    });

    it('1 Sep to 2 Oct: rent due on the 2nd has two dues, rent due on the 15th has one', () => {
        const base = { payments: [] as PlanPayment[], endDate: '2026-10-02' };
        const rows = (first: string) => syncSwipePayments({ ...base, swipeAnswers: { rent: { yes: true, amount: 529, first } } }, '2026-09-01');
        expect(rows('2026-09-02').map(p => [p.due, p.amount])).toEqual([['2026-09-02', 529], ['2026-10-02', 529]]);
        expect(rows('2026-09-15').map(p => [p.due, p.amount])).toEqual([['2026-09-15', 529]]);
        // The same period, counted both ways the old guess could not: a 31-day period is not "one payment".
        expect(paymentCount(periodDays('2026-09-01', '2026-10-02'))).toBe(1);
    });

    it('a YES with no date makes no rows (the date is asked, never guessed)', () => {
        const rows = syncSwipePayments({ payments: [], endDate: '2026-10-02', swipeAnswers: { rent: { yes: true, amount: 529 } } }, '2026-09-01');
        expect(rows).toEqual([]);
    });
});

describe('answering a card', () => {
    it('a NO records the no and makes nothing', () => {
        const d = swipe(draft(), rent, false);
        expect(d.swipeAnswers).toEqual({ rent: { yes: false } });
        expect(d.payments).toEqual([]);
        expect(d.swipeFor).toEqual({ endDate: '2026-10-05', currencyCode: 'GBP' });
    });

    it('a payment YES makes its row (source manual, id swipe-<card>-<n>) and records the monthly amount', () => {
        const d = swipe(draft(), rent, true);
        expect(d.swipeAnswers).toEqual({ rent: { yes: true, amount: 529, first: '2026-10-05' } });
        expect(d.payments).toEqual([{ id: 'swipe-rent-0', name: 'Rent', amount: 529, due: '2026-10-05', kind: 'rent', source: 'manual' }]);
    });

    it('a spending YES records the pro-rated period amount and makes no payment', () => {
        const d = swipe(draft(), groceries, true);
        expect(d.swipeAnswers).toEqual({ groceries: { yes: true, amount: 136 } });
        expect(d.payments).toEqual([]);
    });

    it('a multi-month period: a row per month of the whole monthly amount, and the reveal subtracts all of them', () => {
        const long = draft({ endDate: '2026-12-06' }); // 90 days
        const d = swipe(swipe(long, rent, true, '2026-10-06'), groceries, true);
        expect(dues(d, 'rent')).toEqual([['2026-10-06', 529], ['2026-11-06', 529], ['2026-12-06', 529]]);
        expect(d.swipeAnswers?.groceries.amount).toBe(438);
        const r = reveal(d);
        expect(r.dueCounted).toBe(1587);
        expect(r.left).toBe(-587);
        expect(r.kind).toBe('shortfall');
    });

    it('a non-GBP YES starts with no amount: nothing is invented and no row is made', () => {
        const eur = draft({ currencyCode: 'EUR' });
        const b = swipe(swipe(eur, rent, true), groceries, true);
        expect(b.swipeAnswers).toEqual({ rent: { yes: true }, groceries: { yes: true } });
        expect(b.payments).toEqual([]);
        expect(pendingCards(b).map(c => c.id)).toEqual(['rent', 'groceries']);
    });

    it('answering the same card again replaces its rows instead of doubling them', () => {
        let d = swipe(draft(), rent, true);
        d = swipe(d, rent, true);
        expect(d.payments).toHaveLength(1);
        d = swipe(d, rent, false);
        expect(d.payments).toHaveLength(0);
    });

    it('leaves rows that are not a swipe estimate alone', () => {
        const manual: PlanPayment = { id: 'manual-1', name: 'Gym', amount: 20, due: '2026-09-20', kind: 'other', source: 'manual' };
        const d = swipe(draft({ payments: [manual] }), rent, true);
        expect(d.payments.map(p => p.id).sort()).toEqual(['manual-1', 'swipe-rent-0']);
    });
});

describe('a date the student chose', () => {
    it('20 Sep with today 7 Sep and the end on 6 Dec: 20 Sep, 20 Oct, 20 Nov (the first is the first)', () => {
        let d = swipe(draft({ endDate: '2026-12-06' }), rent, true);
        d = apply(d, editSeries(d, rent, { amount: 529, due: '2026-09-20', name: 'Rent' }));
        expect(dues(d, 'rent')).toEqual([['2026-09-20', 529], ['2026-10-20', 529], ['2026-11-20', 529]]);
        expect(d.swipeAnswers?.rent).toEqual({ yes: true, amount: 529, first: '2026-09-20' });
        // all distinct, all inside [today, end date]
        const list = d.payments.map(p => p.due);
        expect(new Set(list).size).toBe(3);
        expect(list.every(x => x >= TODAY && x <= '2026-12-06')).toBe(true);
        // the reveal counts all three
        expect(reveal(d).dueCounted).toBe(1587);
    });

    it('changing the date again regenerates the series from the new date', () => {
        let d = swipe(draft({ endDate: '2026-12-06' }), rent, true);
        d = apply(d, editSeries(d, rent, { amount: 500, due: '2026-09-20', name: 'Rent' }));
        d = apply(d, editSeries(d, rent, { amount: 500, due: '2026-10-31', name: 'Rent' }));
        expect(dues(d, 'rent')).toEqual([['2026-10-31', 500], ['2026-11-30', 500]]);
    });

    it('the confirmed date is the permanent anchor: a name the student gave is kept, the card\'s own name is not stored', () => {
        let d = swipe(draft({ endDate: '2026-10-20' }), rent, true);
        d = apply(d, editSeries(d, rent, { amount: 529, due: '2026-10-01', name: 'Halls fee' }));
        expect(d.payments.map(p => [p.name, p.due])).toEqual([['Halls fee', '2026-10-01']]);
        d = apply(d, editSeries(d, rent, { amount: 529, due: '2026-10-01', name: 'Rent' }));
        expect(d.swipeAnswers?.rent.name).toBeUndefined();
    });

    it('a typed amount completes a non-GBP card the same way', () => {
        let d = swipe(draft({ currencyCode: 'EUR', endDate: '2026-12-06' }), rent, true);
        d = apply(d, editSeries(d, rent, { amount: 450, due: '2026-09-20', name: 'Rent' }));
        expect(dues(d, 'rent')).toEqual([['2026-09-20', 450], ['2026-10-20', 450], ['2026-11-20', 450]]);
        expect(pendingCards(d)).toEqual([]);
    });
});

describe('a statement and the rent estimate', () => {
    // 90 days, rent due on the 10th: 10 Sep, 10 Oct, 10 Nov (windows ending on those dates).
    const long = () => draft({ endDate: '2026-12-06' });
    const withRent = () => swipe(long(), rent, true, '2026-09-10');
    const all = (d: D) => d.payments.filter(p => isSwipeRow(p)).map(p => [p.id, p.due, p.amount]);

    it('a statement rent row (weekly-ish: £130) lowers only the occurrence it falls in, and is never projected', () => {
        let d = withRent();
        expect(all(d)).toEqual([['swipe-rent-0', '2026-09-10', 529], ['swipe-rent-1', '2026-10-10', 529], ['swipe-rent-2', '2026-11-10', 529]]);
        d = apply(d, { payments: [...d.payments, stmt('Weekly room', 'rent', 130, '2026-10-03')] });
        expect(all(d)).toEqual([['swipe-rent-0', '2026-09-10', 529], ['swipe-rent-1', '2026-10-10', 399], ['swipe-rent-2', '2026-11-10', 529]]);
        // the statement row itself is kept as it is, and nothing is added at any cadence
        expect(d.payments.filter(p => p.source === 'statement')).toEqual([stmt('Weekly room', 'rent', 130, '2026-10-03')]);
        expect(d.payments).toHaveLength(4);
        expect(d.payments.some(p => p.id.includes('-s'))).toBe(false);
        expect(reveal(d).dueCounted).toBe(529 + 399 + 130 + 529);
        expect(statementNotes(d, TODAY)).toEqual([{ card: 'rent', found: 130, left: 399, due: '2026-10-03' }]);
    });

    it('rent that covers a month leaves no estimate for it; several rows in a window add up', () => {
        let d = withRent();
        d = apply(d, { payments: [stmt('Unite', 'rent', 560, '2026-09-28'), stmt('Parking', 'rent', 40, '2026-10-05'), stmt('Garage', 'rent', 60, '2026-10-06')] });
        // 560 (28 Sep) + 40 + 60 all fall in the window ending 10 Oct: more than the estimate, so October has none.
        expect(all(d)).toEqual([['swipe-rent-0', '2026-09-10', 529], ['swipe-rent-2', '2026-11-10', 529]]);
        expect(statementNotes(d, TODAY)).toEqual([{ card: 'rent', found: 660, left: 0, due: '2026-09-28' }]);
        expect(reveal(d).dueCounted).toBe(529 + 529 + 660);
    });

    it('a rescan that no longer finds the rent puts the full estimate back, and the number goes back with it', () => {
        let d = withRent();
        const estimate = reveal(d);
        expect(estimate.dueCounted).toBe(1587);
        d = apply(d, { payments: [...d.payments, stmt('Weekly room', 'rent', 130, '2026-10-03')] });
        expect(reveal(d).dueCounted).toBe(1587);
        d = apply(d, { payments: [...d.payments.filter(p => p.source !== 'statement'), stmt('Netflix', 'other', 11, '2026-09-30')] });
        expect(all(d)).toEqual([['swipe-rent-0', '2026-09-10', 529], ['swipe-rent-1', '2026-10-10', 529], ['swipe-rent-2', '2026-11-10', 529]]);
        expect(statementNotes(d, TODAY)).toEqual([]);
        expect(reveal(d).dueCounted).toBe(1587 + 11);
    });

    it('a statement rent row outside [today, end date], or after the last occurrence, lowers nothing and says nothing', () => {
        const base = withRent();
        for (const due of ['2026-09-01', '2026-12-20', '2026-11-20']) {
            const d = apply(base, { payments: [...base.payments, stmt('Other', 'rent', 300, due)] });
            expect(all(d)).toEqual([['swipe-rent-0', '2026-09-10', 529], ['swipe-rent-1', '2026-10-10', 529], ['swipe-rent-2', '2026-11-10', 529]]);
            expect(statementNotes(d, TODAY)).toEqual([]);
        }
    });

    it('a non-GBP rent a statement mentions is still pending until the student types amount and date', () => {
        const d = swipe(draft({ currencyCode: 'EUR' }), rent, true);
        expect(pendingCards(apply(d, { payments: [stmt('Halls', 'rent')] }))).toHaveLength(1);
    });
});

describe('a confirmed date is a permanent anchor', () => {
    const anchored = (today: string) => {
        const d: D = draft({ endDate: '2026-10-08', swipeAnswers: { rent: { yes: true, amount: 529, first: '2026-09-08' } } });
        return { ...d, payments: syncSwipePayments(d, today) };
    };

    it('rebuilding on a later day keeps the payment that has passed as an overdue one: 8 Sep (overdue) and 8 Oct on 9 Sep', () => {
        for (const today of ['2026-09-07', '2026-09-08', '2026-09-09', '2026-10-01']) {
            expect(anchored(today).payments.map(p => [p.due, p.amount])).toEqual([['2026-09-08', 529], ['2026-10-08', 529]]);
        }
        const d = anchored('2026-09-09');
        // The reveal counts the overdue one too, as the live flow does for any unpaid entry.
        const r = computePlan({ today: '2026-09-09', balance: 2000, endDate: d.endDate, dateMode: 'date', payments: d.payments, paymentsMode: 'added' });
        expect(r.paymentsInPeriod.map(p => p.due)).toEqual(['2026-09-08', '2026-10-08']);
        expect(r.dueCounted).toBe(1058);
        expect(r.left).toBe(942);
    });

    it('a statement row is matched to the occurrence of its window as before; overdue occurrences are not special', () => {
        const d = anchored('2026-09-09');
        const withStmt = { ...d, payments: syncSwipePayments({ ...d, payments: [...d.payments, stmt('Rent', 'rent', 100, '2026-09-20')] }, '2026-09-09') };
        expect(withStmt.payments.filter(p => isSwipeRow(p)).map(p => [p.due, p.amount])).toEqual([['2026-09-08', 529], ['2026-10-08', 429]]);
    });
});

describe('a statement and the bills estimate', () => {
    // 90 days, bills due on the 14th: 14 Sep, 14 Oct, 14 Nov (windows ending on those dates).
    const long = () => draft({ endDate: '2026-12-06' });
    const withBills = () => swipe(long(), bills, true, '2026-09-14');

    it('a phone-only statement lowers only the occurrence it falls in: the reserved total is 54 + 30 + 84 + 84 = £252', () => {
        let d = withBills();
        expect(dues(d, 'bills')).toEqual([['2026-09-14', 84], ['2026-10-14', 84], ['2026-11-14', 84]]);
        d = apply(d, { payments: [...d.payments, stmt('O2', 'bill', 30, '2026-10-12')] });
        expect(d.payments.filter(p => isSwipeRow(p)).map(p => [p.due, p.amount, p.name])).toEqual([
            ['2026-09-14', 84, 'Bills & phone'],
            ['2026-10-14', 54, 'Other bills (estimate)'],
            ['2026-11-14', 84, 'Bills & phone'],
        ]);
        expect(d.payments.find(p => p.id === 'stmt-O2')?.amount).toBe(30);
        expect(reveal(d).dueCounted).toBe(252);
        expect(statementNotes({ ...d, endDate: '2026-12-06' }, TODAY)).toEqual([{ card: 'bills', found: 30, left: 54, due: '2026-10-12' }]);
    });

    it('a statement bill in the first window lowers the first occurrence; two in one window add up', () => {
        let d = withBills();
        d = apply(d, { payments: [stmt('Octopus', 'bill', 50, '2026-09-10'), stmt('O2', 'bill', 20, '2026-09-12')] });
        expect(dues(d, 'bills')).toEqual([['2026-09-14', 14], ['2026-10-14', 84], ['2026-11-14', 84]]);
        expect(reveal(d).dueCounted).toBe(14 + 70 + 84 + 84);
    });

    it('floors at 0 per occurrence: bills that cover that month leave no estimate for it, the others stay', () => {
        let d = withBills();
        d = apply(d, { payments: [stmt('Energy', 'bill', 120, '2026-10-01')] });
        expect(dues(d, 'bills')).toEqual([['2026-09-14', 84], ['2026-11-14', 84]]);
        expect(statementNotes(d, TODAY)).toEqual([{ card: 'bills', found: 120, left: 0, due: '2026-10-01' }]);
        expect(reveal(d).dueCounted).toBe(84 + 84 + 120);
    });

    it('a statement bill outside [today, end date], or after the last occurrence, changes nothing and says nothing', () => {
        const base = withBills();
        for (const due of ['2026-09-01', '2026-12-20', '2027-01-05']) {
            const d = apply(base, { payments: [...base.payments, stmt('Late', 'bill', 30, due)] });
            expect(dues(d, 'bills')).toEqual([['2026-09-14', 84], ['2026-10-14', 84], ['2026-11-14', 84]]);
            expect(statementNotes(d, TODAY)).toEqual([]);
        }
        // Due after the last occurrence (14 Nov) but before the end: no occurrence of ours covers it either.
        const after = apply(base, { payments: [...base.payments, stmt('Late', 'bill', 30, '2026-11-20')] });
        expect(dues(after, 'bills')).toEqual([['2026-09-14', 84], ['2026-10-14', 84], ['2026-11-14', 84]]);
        expect(statementNotes(after, TODAY)).toEqual([]);
    });

    it('a rescan without the bills restores every estimate at the full amount', () => {
        let d = withBills();
        d = apply(d, { payments: [...d.payments, stmt('O2', 'bill', 30, '2026-10-12')] });
        expect(reveal(d).dueCounted).toBe(252);
        d = apply(d, { payments: [...d.payments.filter(p => p.source !== 'statement'), stmt('Netflix', 'other', 11, '2026-09-30')] });
        expect(dues(d, 'bills')).toEqual([['2026-09-14', 84], ['2026-10-14', 84], ['2026-11-14', 84]]);
        expect(d.payments.filter(p => isSwipeRow(p)).every(p => p.name === 'Bills & phone')).toBe(true);
        expect(statementNotes(d, TODAY)).toEqual([]);
    });

    it('one occurrence in a one-month plan is lowered the same way', () => {
        let d = swipe(draft(), bills, true);
        d = apply(d, { payments: [...d.payments, stmt('O2', 'bill', 30, '2026-09-25')] });
        expect(d.payments.map(p => [p.id, p.name, p.amount, p.due])).toEqual([
            ['stmt-O2', 'O2', 30, '2026-09-25'],
            ['swipe-bills-0', 'Other bills (estimate)', 54, '2026-10-05'],
        ]);
        expect(reveal(d).dueCounted).toBe(84);
    });

    it('fixing the lowered occurrence in the sheet adds back what the statement found', () => {
        let d = swipe(draft(), bills, true);
        d = apply(d, { payments: [stmt('O2', 'bill', 30, '2026-09-25'), ...d.payments] });
        const lowered = d.payments.find(p => isSwipeRow(p))!;
        d = apply(d, editSeries(d, bills, { amount: 40, due: '2026-10-01', name: 'Other bills (estimate)' }, lowered));
        expect(d.swipeAnswers?.bills).toEqual({ yes: true, amount: 70, first: '2026-10-01' });
        expect(dues(d, 'bills')).toEqual([['2026-10-01', 40]]);
    });

    it('a statement rent row leaves the bills estimate alone', () => {
        let d = answerAll(draft(), { rent: true, bills: true });
        d = apply(d, { payments: [...d.payments, stmt('Halls', 'rent', 560, '2026-09-28')] });
        expect(dues(d, 'bills')).toEqual([['2026-10-05', 84]]);
    });
});

describe('what the answers do to the app\'s plan', () => {
    it('payment rows are what computePlan subtracts; spending cards never move the number', () => {
        const all = answerAll(draft(), { rent: true, bills: true, groceries: true, transport: true, going_out: true });
        const paymentsOnly = answerAll(draft(), { rent: true, bills: true });
        expect(reveal(all).dueCounted).toBe(613);
        expect(reveal(all).left).toBe(387);
        expect(reveal(all).daily).toBe(13.82);
        expect(reveal(all).daily).toBe(reveal(paymentsOnly).daily);
    });
});

describe('the category budget', () => {
    it('is the spending YESes on the app\'s lines, every other line 0', () => {
        const d = answerAll(draft(), { rent: true, bills: true, groceries: true, transport: false, going_out: true });
        expect(swipeCategoryBudget(d)).toEqual({ Food: 136, Transport: 0, Entertainment: 103, Other: 0 });
    });

    it('is all zeros when nothing was said yes to, and skips lines still without an amount', () => {
        expect(swipeCategoryBudget(draft())).toEqual({ Food: 0, Transport: 0, Entertainment: 0, Other: 0 });
        const eur = swipe(draft({ currencyCode: 'EUR' }), groceries, true);
        expect(swipeCategoryBudget(eur)).toEqual({ Food: 0, Transport: 0, Entertainment: 0, Other: 0 });
        expect(swipeCategoryBudget(apply(eur, setCardAmount(eur, groceries, 90.5)))).toEqual({ Food: 90.5, Transport: 0, Entertainment: 0, Other: 0 });
    });
});

describe('undo, removal and staleness', () => {
    it('undo takes back the last answer and the rows it made, and only those', () => {
        let d = swipe(swipe(draft(), rent, true), bills, true);
        d = apply(d, undoLastCard(d));
        expect(answeredCount(d.swipeAnswers)).toBe(1);
        expect(d.payments.map(p => p.id)).toEqual(['swipe-rent-0']);
        d = apply(d, undoLastCard(d));
        expect(d.swipeAnswers).toBeUndefined();
        expect(d.swipeFor).toBeUndefined();
        expect(d.payments).toEqual([]);
        expect(undoLastCard(d)).toEqual({});
    });

    it('removing a swipe row takes its whole estimate out, and the rebuild does not bring it back', () => {
        let d = swipe(draft({ endDate: '2026-12-06' }), rent, true);
        d = apply(d, removePayment(d, d.payments[0]));
        expect(d.payments).toEqual([]);
        expect(d.swipeAnswers?.rent).toEqual({ yes: false });
        d = apply(d, { payments: [...d.payments, stmt('Netflix', 'other', 11)] }); // any later change
        expect(d.payments.map(p => p.id)).toEqual(['stmt-Netflix']);
        expect(statementNotes({ ...d, endDate: d.endDate }, TODAY)).toEqual([]);
    });

    it('removing a hand-typed or statement row only leaves the list', () => {
        const manual: PlanPayment = { id: 'manual-1', name: 'Gym', amount: 20, due: '2026-09-20', kind: 'other', source: 'manual' };
        const d = swipe(draft({ payments: [manual] }), bills, true);
        expect(removePayment(d, manual).swipeAnswers).toBeUndefined();
        expect(removePayment(d, manual).payments).toHaveLength(1);
    });

    it('detects answers made for another end date or currency, never a fresh start', () => {
        const d = swipe(draft(), rent, true);
        expect(isSwipeStale(d)).toBe(false);
        expect(isSwipeStale({ ...d, endDate: '2026-10-12' })).toBe(true);
        expect(isSwipeStale({ ...d, currencyCode: 'EUR' })).toBe(true);
        expect(isSwipeStale(draft())).toBe(false);
    });

    it('knows a row belongs to a card, including a line still waiting for its amount', () => {
        expect(swipeCardOfPayment({ id: 'swipe-bills-1' })?.id).toBe('bills');
        expect(swipeCardOfPayment({ id: 'swipe-rent-s0-1' })?.id).toBe('rent');
        expect(swipeCardOfPayment({ id: 'pending-rent' })?.id).toBe('rent');
        expect(swipeCardOfPayment({ id: 'manual-1' })).toBeUndefined();
    });
});

describe('extras lines', () => {
    it('shows a card\'s estimate as ONE series line, with pending cards first and spending lines last', () => {
        let d = swipe(swipe(draft({ endDate: '2026-12-06' }), rent, true, '2026-10-06'), groceries, true);
        d = apply(d, { payments: [...d.payments, stmt('Netflix', 'other', 11, '2026-09-30')] });
        const lines = extrasLines(d);
        expect(lines.map(l => l.kind)).toEqual(['payment', 'series', 'budget']);
        const series = lines[1];
        if (series.kind !== 'series') throw new Error('expected a series');
        expect(series.rows.map(r => r.due)).toEqual(['2026-10-06', '2026-11-06', '2026-12-06']);
        expect(extrasLines(draft())).toEqual([]);
    });

    it('a statement row never changes how the estimate is listed: one series line, then the statement row', () => {
        let d = swipe(draft({ endDate: '2026-12-06' }), rent, true, '2026-09-10');
        d = apply(d, { payments: [stmt('Halls', 'rent', 560, '2026-09-28')] });
        const lines = extrasLines(d);
        expect(lines.map(l => l.kind)).toEqual(['series', 'payment']);
        expect(lines[0]).toMatchObject({ kind: 'series' });
        expect(lines[0]).not.toHaveProperty('anchored');
    });
});

describe('sanitizeSwipeAnswers', () => {
    it('keeps good answers, drops unknown cards and bad values, never throws', () => {
        expect(sanitizeSwipeAnswers({
            rent: { yes: true, amount: 529, first: '2026-09-20', name: ' Halls ' },
            bills: { yes: true, amount: -3, first: 'nope', name: '' },
            groceries: { yes: false, amount: 99 },
            transport: { yes: 'maybe' },
            nope: { yes: true },
        })).toEqual({ rent: { yes: true, amount: 529, first: '2026-09-20', name: 'Halls' }, bills: { yes: true }, groceries: { yes: false } });
        expect(sanitizeSwipeAnswers({ groceries: { yes: true, amount: 5, first: '2026-09-20' } })).toEqual({ groceries: { yes: true, amount: 5 } });
        expect(sanitizeSwipeAnswers(null)).toBeUndefined();
        expect(sanitizeSwipeAnswers([1, 2])).toBeUndefined();
        expect(sanitizeSwipeAnswers({})).toBeUndefined();
    });
});
