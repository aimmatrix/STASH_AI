// 2026-09-29 — the unlogged-day rework of the "non-logger" pacing, pinned with
// exact numbers (lib/safeToSpend.ts header, lib/unloggedDays.ts).
//
// Owner decision: people who don't log must not see their whole remaining budget
// as "today". Verification found the first implementation (a flat steady pace
// while NOTHING countable was logged, plus a lead-in before the first log) flipped
// to plain maths — and ballooned — whenever a tracked charge stopped being
// recognised, or after logging once. These are those repros, plus the cash side
// (manual-wallet users), budgetless users, the runway's twin, the goal-hold cap
// basis, currency epsilons and the trend arrow.
//
// Cycle 1 Sep → 1 Oct 2026 (30 days), £900 budget. Dates are local Y/M/D parts.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    deriveSafeToSpend,
    hasLiveLinkedCash,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import type { ReservableGoal } from '../lib/goalReserve';
import { allowanceTrend } from '../lib/allowanceTrend';
import { deriveYesterdayAllowance } from '../lib/safeToSpendTrend';
import { buildSafeToSpendBreakdown, breakdownPerDay, displayBreakdown, heroZeroState } from '../lib/safeToSpendBreakdown';
import { unloggedDayNumbers } from '../lib/unloggedDays';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

/** Local time on 1 Sep 2026 + k days. */
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);

function derive(k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12) {
    return deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0,
        homeCurrency: 'GBP', now: day(k, hour), ...over,
    });
}

const sub = (over: Partial<SafeToSpendSubscription> = {}): SafeToSpendSubscription => ({
    merchant: 'Netflix', amount: 60, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-10-20',
    is_active: true, ...over,
});
const marker = (merchant: string, amount: number, k: number): SafeToSpendTxn => ({
    amount: -amount, merchant, category: 'Subscriptions',
    description: `${merchant} – auto-billed subscription`, created_at: day(k, 8),
});
const linked = (merchant: string, amount: number, k: number): SafeToSpendTxn => ({
    amount: -amount, merchant, category: 'Subscriptions', bank_account_id: 'acc', created_at: day(k, 8),
});
const coffee = (k: number, amount: number, hour = 10): SafeToSpendTxn => ({
    amount: -amount, category: 'Food', merchant: 'Pret', created_at: day(k, hour),
});
const dailyCoffees = (from: number, to: number, amount: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => coffee(from + i, amount));

/** What the pre-rework engine (and any plain remaining ÷ days-left maths) showed once it
 *  flipped to normal: (budget − posted bills) ÷ days left. */
const plainNormal = (k: number, posted: number) => (900 - posted) / derive(k).payCycle.daysRemaining;

describe('lib/unloggedDays — the rule itself', () => {
    const set = (...d: number[]) => new Set(d);
    it('leading run of ANY length, then only runs of 3+', () => {
        // 0..5 window [0,10): first logged day 2, then 4 logged; quiet 5..9 (5 days)
        expect(unloggedDayNumbers({ loggedDays: set(2, 4), startDay: 0, viewDay: 10 })).toEqual([0, 1, 5, 6, 7, 8, 9]);
        // Single/double zero-spend days between logged days are NOT assumed.
        expect(unloggedDayNumbers({ loggedDays: set(0, 3, 6), startDay: 0, viewDay: 8 })).toEqual([]);
        // Three in a row are.
        expect(unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5 })).toEqual([1, 2, 3]);
        // Nothing logged: every past day (today, viewDay, is not past).
        expect(unloggedDayNumbers({ loggedDays: set(), startDay: 5, viewDay: 9 })).toEqual([5, 6, 7, 8]);
        // First log TODAY: all earlier days are the leading run.
        expect(unloggedDayNumbers({ loggedDays: set(9), startDay: 5, viewDay: 9 })).toEqual([5, 6, 7, 8]);
        // Forced days (trend like-for-like) are unioned in, only inside the window and never over a logged day.
        expect(unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5, forcedUnlogged: [0, 2, 4, 9] })).toEqual([1, 2, 3]);
        expect(unloggedDayNumbers({ loggedDays: set(0, 1, 2), startDay: 0, viewDay: 5, forcedUnlogged: [1, 3] })).toEqual([3]);
    });
});

describe('P1-A — a tracked charge that stops being recognised no longer flips a non-logger to normal maths', () => {
    it('sub cancelled/deleted on day 10 after it charged on day 5: flat £28 every day (was £42 → £84 → £840)', () => {
        const charge = marker('Netflix', 60, 5);
        for (const k of [5, 9, 10, 15, 20, 29]) {
            // Before the cancel the sub is in the list (advanced to next month); from day 10 it is deleted.
            const r = derive(k, { transactions: [charge], subscriptions: k >= 10 ? [] : [sub()] });
            expect(r.pacingMode).toBe('no_logging');
            expect(r.dailyAllowance).toBeCloseTo((900 - 60) / 30, 8);            // £28.00
            expect(r.safeToSpend).toBeCloseTo(28, 8);
        }
        // The old figure: the un-matched charge read as logging → remaining ÷ days left.
        expect(plainNormal(9, 60)).toBeCloseTo(840 / 21, 8);
        expect(plainNormal(29, 60)).toBeCloseTo(840, 8);
    });

    it('a £10.00 debit against a tracked £9.99 is the bill, not logging (was £89 on day 20)', () => {
        const s = sub({ merchant: 'Spotify', amount: 9.99 });
        const r = derive(20, { transactions: [linked('Spotify', 10, 19)], subscriptions: [s] });
        expect(r.pacingMode).toBe('no_logging');
        expect(r.dailyAllowance).toBeCloseTo((900 - 10) / 30, 8);                // £29.67
        expect(plainNormal(20, 10)).toBeCloseTo(89, 8);
        // A £4 surplus on a £60 sub (within 10%) is absorbed too; a £10 one is logging.
        expect(derive(20, { transactions: [linked('Netflix', 64, 19)], subscriptions: [sub()] }).pacingMode).toBe('no_logging');
        expect(derive(20, { transactions: [linked('Netflix', 70, 19)], subscriptions: [sub()] }).pacingMode).toBe('partial');
    });

    it('a finished BNPL plan whose final charge lands after its 2-day grace does not flip (was £85 on day 20)', () => {
        const klarna = sub({
            merchant: 'Klarna', amount: 50, billing_day: 10, next_billing_date: '2026-09-10', is_bnpl: true,
            bnpl_installment_count: 3, bnpl_installments_paid: 3, is_active: false,
        });
        // Still in the fetched list: absorbed regardless of the grace window.
        const inList = derive(20, { transactions: [linked('Klarna', 50, 9)], subscriptions: [klarna] });
        expect(inList.pacingMode).toBe('no_logging');
        expect(inList.dailyAllowance).toBeCloseTo((900 - 50) / 30, 8);
        expect(plainNormal(20, 50)).toBeCloseTo(85, 8);
        // Gone from the list but written by our own biller: still not logging.
        const marked = derive(20, { transactions: [marker('Klarna', 50, 9)], subscriptions: [] });
        expect(marked.pacingMode).toBe('no_logging');
        expect(marked.dailyAllowance).toBeCloseTo(850 / 30, 8);
    });
});

describe('P1-B — repeated charges of one subscription in a cycle are each absorbed', () => {
    it('a weekly £15 gym charged four Saturdays in a row is not logging (was £83 on day 28)', () => {
        // 5, 12, 19, 26 Sep 2026 are Saturdays. Linked (no marker) so only the sub match can absorb them.
        const gym = sub({ merchant: 'Gym Plus', amount: 15, cycle: 'weekly', billing_day: 26, next_billing_date: '2026-10-03' });
        const charges = [4, 11, 18, 25].map(k => linked('Gym Plus', 15, k));
        const r = derive(28, { transactions: charges, subscriptions: [gym] });
        expect(r.pacingMode).toBe('no_logging');
        expect(r.cycleSpent).toBe(60);
        expect(r.dailyAllowance).toBeCloseTo((900 - 60) / 30, 8);                // £28 flat
        expect(plainNormal(28, 60)).toBeCloseTo(840 / 2, 8);                     // £420
        // …and the cap-bound-hold basis counts all four posted charges (billsThisCycle).
        expect(r.billsThisCycle).toBeCloseTo(60, 8);
    });

    it('biweekly too', () => {
        const gym = sub({ merchant: 'Gym Plus', amount: 20, cycle: 'biweekly', billing_day: 12, next_billing_date: '2026-10-10' });
        const charges = [4, 18].map(k => linked('Gym Plus', 20, k));
        const r = derive(25, { transactions: charges, subscriptions: [gym] });
        expect(r.pacingMode).toBe('no_logging');
        expect(r.dailyAllowance).toBeCloseTo((900 - 40) / 30, 8);
    });

    it('a purchase at the same merchant that is NOT the sub charge still counts as logging', () => {
        const gym = sub({ merchant: 'Gym Plus', amount: 15, cycle: 'weekly', billing_day: 26, next_billing_date: '2026-10-03' });
        // Two rows on the SAME day: only one is absorbed; the £40 one is the user's.
        const rows = [linked('Gym Plus', 15, 25), { ...linked('Gym Plus', 40, 25), created_at: day(25, 15) }];
        expect(derive(28, { transactions: rows, subscriptions: [gym] }).pacingMode).toBe('partial');
    });
});

describe('P2-D — log once, then nothing: back to the steady pace after the 3-day grace (no balloon)', () => {
    it('£5 on day 2, nothing since: £55 on the last day, not £895', () => {
        const txns = [coffee(2, 5)];
        const last = derive(29, { transactions: txns });
        expect(last.payCycle.daysRemaining).toBe(1);
        // 28 unlogged days × £30 = £840 assumed; (900 − 5 − 840) ÷ 1.
        expect(last.assumedUnloggedSpend).toBeCloseTo(840, 8);
        expect(last.pacingMode).toBe('partial');
        expect(last.dailyAllowance).toBeCloseTo(55, 8);
        expect(plainNormal(29, 5)).toBeCloseTo(895, 8);
        // The steady £30 plus only the £25 unspent on the one logged day, spread over the days left.
        const d20 = derive(20, { transactions: txns });
        expect(d20.dailyAllowance).toBeCloseTo(30 + 25 / d20.payCycle.daysRemaining, 8);
        // Two quiet days after the log are still a genuine frugal stretch: rollover, not assumed.
        const d4 = derive(4, { transactions: txns });
        expect(d4.assumedUnloggedSpend).toBeCloseTo(2 * 30, 8);                  // only the 2 leading days
        // The third quiet day tips them in.
        const d6 = derive(6, { transactions: txns });
        expect(d6.assumedUnloggedSpend).toBeCloseTo(5 * 30, 8);
    });

    it('the trend arrow does not flip when the 3rd quiet day is reached (yesterday assumes the same days)', () => {
        const txns = [coffee(2, 30)];                                            // spent exactly the steady pace
        const now = day(6, 20);
        const inputs: SafeToSpendInputs = {
            profile, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now,
        };
        const today = deriveSafeToSpend(inputs);
        expect(today.assumedUnloggedSpend).toBeCloseTo(5 * 30, 8);
        expect(today.unloggedDayNumbers).toHaveLength(5);
        const yesterday = deriveYesterdayAllowance(inputs, today, now) as number;
        expect(allowanceTrend(today.dailyAllowance, yesterday)).toBe('flat');
        // A yesterday that had NOT seen the third quiet day would read £32.40 → an arrow "down" from a threshold alone.
        const naive = deriveYesterdayAllowance(inputs, { ...today, unloggedDayNumbers: [] }, now) as number;
        expect(naive).toBeCloseTo((900 - 30 - 2 * 30) / 25, 8);
        expect(allowanceTrend(today.dailyAllowance, naive)).toBe('down');
    });

    it('tomorrow\'s projection follows the rule: it is what tomorrow will really show', () => {
        const txns = [coffee(2, 30)];
        const k5 = derive(5, { transactions: txns });                            // 2 quiet days so far: not assumed
        expect(k5.dailyAllowance).toBeCloseTo((900 - 30 - 2 * 30) / 25, 8);       // £32.40
        const k6 = derive(6, { transactions: txns });                            // tomorrow: the run reaches 3
        expect(k5.projectedTomorrowAllowance).toBeCloseTo(k6.dailyAllowance, 8);
        expect(k6.dailyAllowance).toBeCloseTo(30, 8);
    });
});

describe('cash side — manual-wallet users (no linked TRANSACTION account)', () => {
    it('cash-limited, nothing logged: flat £10 every day (was 300 ÷ days left → the whole £300 on the last day)', () => {
        for (let k = 0; k < 30; k++) {
            const r = derive(k, { liquidCash: 300, hasLinkedCashAccount: false });
            expect(r.pacingMode).toBe('no_logging');
            expect(r.limitingConstraint).toBe('cash');
            expect(r.dailyAllowance).toBeCloseTo(10, 8);
            expect(r.cashAssumedUnlogged).toBeCloseTo(10 * k, 8);
            if (k < 29) expect(r.projectedTomorrowAllowance).toBeCloseTo(10, 8);
        }
        const old = derive(29, { liquidCash: 300 });                             // flag omitted = legacy
        expect(old.dailyAllowance).toBeCloseTo(30, 8);                            // min(budget £30, cash £300 ÷ 1)
        expect(old.cashAssumedUnlogged).toBe(0);
    });

    it('a wallet roomy enough for the budget pace still gets the budget pace (cash is not the limit)', () => {
        const r = derive(9, { liquidCash: 5000, hasLinkedCashAccount: false });
        expect(r.limitingConstraint).toBe('budget');
        expect(r.dailyAllowance).toBeCloseTo(30, 8);
        expect(r.cashAssumedUnlogged).toBeCloseTo(270, 8);                        // taken off the wallet too, harmlessly
    });

    it('a linked account means LIVE cash: nothing is subtracted from it', () => {
        const live = derive(9, { liquidCash: 300, hasLinkedCashAccount: true });
        expect(live.cashAssumedUnlogged).toBe(0);
        expect(live.dailyAllowance).toBeCloseTo(300 / 21, 8);                     // £14.29 — the balance is real
        const manual = derive(9, { liquidCash: 300, hasLinkedCashAccount: false });
        expect(manual.dailyAllowance).toBeCloseTo(10, 8);
    });

    it('hasLiveLinkedCash: home-currency TRANSACTION only', () => {
        expect(hasLiveLinkedCash([], 'GBP')).toBe(false);
        expect(hasLiveLinkedCash([{ account_type: 'SAVINGS', currency: 'GBP' }], 'GBP')).toBe(false);
        expect(hasLiveLinkedCash([{ account_type: 'TRANSACTION', currency: 'EUR' }], 'GBP')).toBe(false);
        expect(hasLiveLinkedCash([{ account_type: 'TRANSACTION', currency: 'GBP' }], 'GBP')).toBe(true);
        expect(hasLiveLinkedCash([{ account_type: 'transaction' }], 'GBP')).toBe(true);
        expect(hasLiveLinkedCash([{ account_type: 'TRANSACTION', currency: 'GBP' }], null)).toBe(false);
    });

    it('budgetless, manual cash: paces from the wallet — flat £10 (was £300 on the last day); linked or unknown cash is unchanged', () => {
        const noBudget = { ...profile, monthly_budget: 0 };
        for (const k of [0, 9, 20, 29]) {
            const r = derive(k, { profile: noBudget, liquidCash: 300, hasLinkedCashAccount: false });
            expect(r.pacingMode).toBe('no_logging');
            expect(r.dailyAllowance).toBeCloseTo(10, 8);
        }
        // One logged £60 on day 0: cycle-start cash ≈ liquid + logged spend = £360, so the pace is
        // £360 ÷ 30 = £12/day, and the 8 quiet days that follow (a run of 3+) are assumed at it.
        const logged = derive(9, { profile: noBudget, liquidCash: 300, hasLinkedCashAccount: false, transactions: [coffee(0, 60)] });
        expect(logged.pacingMode).toBe('partial');
        expect(logged.limitingConstraint).toBe('cash');
        expect(logged.assumedUnloggedSpend).toBeCloseTo(12 * 8, 8);
        // Linked live cash / unknown cash: legacy behaviour, no assumption.
        const live = derive(29, { profile: noBudget, liquidCash: 300, hasLinkedCashAccount: true });
        expect(live.pacingMode).toBe('normal');
        expect(live.dailyAllowance).toBeCloseTo(300, 8);
        expect(derive(29, { profile: noBudget, liquidCash: 300 }).pacingMode).toBe('normal');
    });
});

describe('linked-account user with a genuine 3-day no-spend streak (conservative by design)', () => {
    it('the three quiet days are counted at the steady pace, so rollover is smaller than the raw data says', () => {
        // Spends exactly £30 a day (linked rows) on days 0–9, nothing on 10–12, then £30 on day 13.
        const rows = [...dailyCoffees(0, 9, 30).map(t => ({ ...t, bank_account_id: 'acc' })), { ...coffee(13, 30, 9), bank_account_id: 'acc' }];
        const r = derive(13, { transactions: rows, liquidCash: 5000, hasLinkedCashAccount: true }, 12);
        expect(r.assumedUnloggedSpend).toBeCloseTo(3 * 30, 8);
        // (900 − 300 − 90) ÷ 17 = £30.00 …
        expect(r.dailyAllowance).toBeCloseTo((900 - 300 - 90) / 17, 8);
        // … where the raw data alone (a genuine frugal streak) would have rolled over to £35.29.
        expect(plainNormal(13, 300)).toBeCloseTo(600 / 17, 8);
        expect(r.cashAssumedUnlogged).toBe(0);                                    // cash is live: untouched
        // Two quiet days are NOT enough to be assumed.
        const two = derive(12, { transactions: dailyCoffees(0, 9, 30).map(t => ({ ...t, bank_account_id: 'acc' })), liquidCash: 5000, hasLinkedCashAccount: true });
        expect(two.assumedUnloggedSpend).toBe(0);
    });
});

describe('P2-C — the goal-hold cap basis does not move when a bill posts', () => {
    const big: ReservableGoal = {
        id: 'g1', name: 'Deposit', target_amount: 100000, current_amount: 0,
        target_date: '2027-03-01', priority: 'high', is_shared: false,
    };
    it('cap = ½ × (budget − bills due − bills posted): £420 before AND after the £60 charge posts (was £420 → £450)', () => {
        // Same day (22 Sep). A: bill due on the 25th (reserved, not posted). B: posted on the 20th, row advanced.
        const before = derive(21, { goals: [big], subscriptions: [sub({ next_billing_date: '2026-09-25' })] });
        const after = derive(21, {
            goals: [big], subscriptions: [sub({ next_billing_date: '2026-10-20' })], transactions: [marker('Netflix', 60, 19)],
        });
        expect(before.goalReserve.capped).toBe(true);
        expect(before.goalReserve.appliedTotal).toBeCloseTo(420, 8);
        expect(after.goalReserve.appliedTotal).toBeCloseTo(420, 8);
        expect(before.upcomingBillsReserve).toBe(60);
        expect(after.upcomingBillsReserve).toBe(0);
        expect(after.billsThisCycle).toBeCloseTo(60, 8);
        expect(before.dailyAllowance).toBeCloseTo(after.dailyAllowance, 8);
    });
});

describe('epsilons scale with the currency minor unit', () => {
    const rowsIn = (amount: number) => [coffee(3, amount)];
    it('GBP: half a penny is noise, a whole penny is logging', () => {
        expect(derive(9, { transactions: rowsIn(0.004) }).pacingMode).toBe('no_logging');
        expect(derive(9, { transactions: rowsIn(0.006) }).pacingMode).toBe('partial');
    });
    it('OMR (3 dp): half a baisa is the threshold, not half a penny', () => {
        const omr = (amount: number) => derive(9, { homeCurrency: 'OMR', transactions: rowsIn(amount) }).pacingMode;
        expect(omr(0.0004)).toBe('no_logging');       // below half a baisa (0.0005): noise
        expect(omr(0.0006)).toBe('partial');           // logging (a fixed 0.005 threshold would have swallowed it)
    });
});

describe('heroZeroState sub-unit threshold follows the currency minor unit', () => {
    it('0.06 of cash over 21 days is 0.00286/day: dust in pence (a zero state), a real 2.86 baisa in OMR (not)', () => {
        const r = derive(9, { liquidCash: 0.06, hasLinkedCashAccount: true });
        expect(r.dailyAllowance).toBeCloseTo(0.06 / 21, 8);
        expect(heroZeroState(r)).toEqual({ kind: 'no_cash' });                    // default: 2-dp currency
        expect(heroZeroState(r, 1000)).toBeNull();                                // OMR: above half a baisa
    });
});

describe('the breakdown reconciles to the penny with assumed rows in every currency', () => {
    const cases: [string, number, number][] = [['GBP', 100, 900], ['JPY', 1, 90000], ['OMR', 1000, 400]];
    for (const [cur, factor, budget] of cases) {
        it(`${cur}: rows ${'→'} pool ${'→'} per day within one minor unit of the engine, and printed rows sum exactly`, () => {
            const p = { ...profile, monthly_budget: budget };
            for (const txns of [[], [coffee(3, budget / 900 * 12.345)]]) {
                const r = deriveSafeToSpend({
                    profile: p, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: cur, now: day(14),
                    subscriptions: [sub({ amount: budget / 15 })],
                });
                const b = buildSafeToSpendBreakdown(r);
                expect(b.rows.some(x => x.key === 'assumed')).toBe(true);
                expect(breakdownPerDay(b)).toBeCloseTo(r.dailyAllowance, 6);
                const shown = displayBreakdown(b, factor);
                const sumMinor = shown.rows.reduce((s, x) => s + Math.round(x.amount * factor), 0);
                expect(Math.round(shown.pool * factor)).toBe(sumMinor);          // printed rows add up EXACTLY
                // Printed pool ÷ days is within (rows × ½ unit) ÷ days of the engine's figure.
                expect(Math.abs(shown.pool / b.days - r.dailyAllowance)).toBeLessThanOrEqual((shown.rows.length * 0.5) / factor / b.days + 1e-9);
            }
        });
    }
});

describe('heroZeroState — bills more than the budget', () => {
    const rent = sub({ merchant: 'Rent', amount: 950, next_billing_date: '2026-09-25' });
    it('due bills ≥ the cycle budget: its own reason (not "budget used up")', () => {
        const r = derive(9, { subscriptions: [rent] });
        expect(r.dailyAllowance).toBe(0);
        expect(r.billsThisCycle).toBe(950);
        expect(heroZeroState(r)).toEqual({ kind: 'bills_over_budget' });
    });
    it('…also once the bill has posted', () => {
        const r = derive(20, { subscriptions: [{ ...rent, next_billing_date: '2026-10-25' }], transactions: [marker('Rent', 950, 18)] });
        expect(r.dailyAllowance).toBe(0);
        expect(r.billsThisCycle).toBe(950);
        expect(heroZeroState(r)).toEqual({ kind: 'bills_over_budget' });
    });
    it('spending the budget, or goals holding the rest, keeps the generic reason', () => {
        const spent = derive(9, { transactions: dailyCoffees(0, 8, 100) });
        expect(heroZeroState(spent)).toMatchObject({ kind: 'budget_used_up', heldByBillsAndGoals: false });
        const held = derive(9, { subscriptions: [sub({ amount: 400 })], goals: [{
            id: 'g', name: 'Trip', target_amount: 100000, target_date: '2027-03-01', current_amount: 0, priority: 'high', is_shared: false,
        }] });
        expect(held.dailyAllowance).toBeGreaterThanOrEqual(0);
        if (held.dailyAllowance < 0.005) expect(heroZeroState(held)).toMatchObject({ kind: 'budget_used_up' });
    });
});
