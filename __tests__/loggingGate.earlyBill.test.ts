/**
 * Logging-habit pre-pilot GATE 1: "a bill paid early is never counted twice".
 * (docs/strategy/logging-habit-plan-2026-11-03.md s11 + s12G; docs/reddit-feedback-action-plan-2026-11-04.md s2.)
 *
 * CHARACTERIZATION tests against origin/main 810cd4a3 behaviour. They change nothing in production.
 * A "double count" means: the same £ is BOTH already in spend (a posted transaction) AND still held back as an
 * upcoming bill, so the daily figure is lower than the money really allows.
 *
 *   `it(...)`          = behaviour is correct (pinned so it cannot regress).
 *   `defect(...)`  = KNOWN DEFECT still open: the assertion states the CORRECT outcome and currently fails, which is
 *                        what makes the suite green. When the defect is fixed jest turns the test red ("expected to
 *                        fail"), and the author must flip it to a plain `it`.
 *
 * 4 Nov 2026 FIXES: a typed / scanned / queued charge now settles a tracked subscription by merchant + amount since the
 * previous occurrence (lib/subscriptionReconcile.ts chargeSettlesOccurrence), in safe-to-spend, the runway and the date
 * mover. Those cases are plain `it` below. Still open (`defect`): planned once-off / Obligations bills paid by a typed
 * expense (needs a product decision about linking) and an early payment whose row already moved on (read as spend).

 * To see the raw failures behind every known defect:  LOGGING_GATE_SHOW_DEFECTS=1 npx jest __tests__/loggingGate.earlyBill.test.ts
 *
 * Findings are written up in docs/verification/logging-habit/gate-report.md.
 */
import fs from 'fs';
import path from 'path';
import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendSubscription, type SafeToSpendTxn } from '../lib/safeToSpend';
import { reconcileCommitments, type CommitmentSources, type ObligationRow } from '../lib/commitmentInventory';
import { reserveBills, type BillSchedule } from '../lib/billReserves';
import { computeRunwayState, type RunwayRecord, type RunwayTxn } from '../lib/runway';
import { billingDateMatches } from '../lib/subscriptionReconcile';
import type { PlannedCashflow } from '../lib/plannedCashflows';
import { advanceSubscriptionIfMatch } from '../lib/subscriptionBilling';
import { __resetBillSettlementsForTests } from '../lib/billSettlements';
import AsyncStorage from '@react-native-async-storage/async-storage';

// paydayLogic (via lib/safeToSpend -> utils/payCycle) loads expo-calendar at import.
jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn(),
    createEventAsync: jest.fn(),
    requestCalendarPermissionsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

/** A known defect: green while it still fails; red ("expected to fail") once fixed, so the author flips it to `it`. */
const defect: typeof it = process.env.LOGGING_GATE_SHOW_DEFECTS ? it : (it.failing as unknown as typeof it);

// ─── advanceSubscriptionIfMatch: the only thing that moves a bill's date when a typed / scanned expense pays it ──────────
// Mocked supabase records the one UPDATE the function may make. The heavy collaborators are stubbed; the date rules are real.
const mockSubsRows: { current: Record<string, unknown>[] } = { current: [] };
const mockUpdates: Record<string, unknown>[] = [];
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn() },
        from: jest.fn(() => {
            const chain: any = {};
            chain.select = () => chain;
            chain.eq = () => chain;
            chain.update = (patch: Record<string, unknown>) => { mockUpdates.push(patch); return chain; };
            chain.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
                Promise.resolve({ data: mockSubsRows.current, error: null }).then(res, rej);
            return chain;
        }),
        rpc: jest.fn(),
    },
}));
jest.mock('../lib/access/accessGateRegistry', () => ({ accessBlocks: () => false }));
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));
jest.mock('../lib/subscriptionDetector', () => ({ hydrateSubscriptionSource: (x: unknown) => x, SUBSCRIPTION_WITH_SOURCE_SELECT: '*' }));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleSubscriptionReminder: jest.fn() }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/plan/planMath', () => ({ todayIso: () => '2026-10-21' }));
jest.mock('../lib/bnpl', () => ({ applyBnplPayment: jest.fn(), catchUpBnpl: jest.fn() }));

// ─── Shared fixtures ──────────────────────────────────────────────────────────
// A £100 monthly "Rent" subscription, billing day 26 of October 2026. Stretch mode with a 10-day horizon keeps the
// arithmetic readable: allowance = (wallet after the payment, minus anything still reserved) / 10.
const D = (day: number, hour = 12) => new Date(2026, 9, day, hour);        // 2026-10-<day> local
const stretch: SafeToSpendProfile = { pay_frequency: 'ondemand', monthly_income: 0, stretch_horizon_days: 10 };
const monthly: SafeToSpendProfile = { pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-11-01', monthly_income: 1000, monthly_budget: 600 } as SafeToSpendProfile;
const rent = (next: string): SafeToSpendSubscription[] => [
    { amount: 100, cycle: 'monthly', billing_day: 26, next_billing_date: next, merchant: 'Rent' },
];
/** A posted, hand-typed / scanned £100 Rent expense (no auto-billed marker). */
const typedRent = (day: number): SafeToSpendTxn => ({ amount: -100, merchant: 'Rent', category: 'Bills', created_at: D(day, 9) });
/** The row our own biller writes (supabase bill_subscription). */
const autoBilledRent = (day: number): SafeToSpendTxn => ({
    amount: -100, merchant: 'Rent', category: 'Subscriptions', description: 'Rent – auto-billed subscription', created_at: D(day, 6),
});

const WALLET_BEFORE = 400;
const WALLET_AFTER = 300; // after the £100 left the wallet
/**
 * The money signal is `projectedTomorrowAllowance` (what tomorrow shows if nothing else moves): it is not distorted by how
 * today's own spend is classified (see the runway characterization below). Single count: £300 over the 10-day horizon.
 * A double count holds the bill again: £200 / 10.
 * (The stretch horizon rolls, so tomorrow also spreads over 10 days.)
 */
const ONCE_T = 30;
const TWICE_T = 20;

function stsStretch(args: { now: Date; txns: SafeToSpendTxn[]; subs: SafeToSpendSubscription[]; wallet: number; commitments?: ReturnType<typeof reconcileCommitments> }) {
    return deriveSafeToSpend({
        profile: stretch, transactions: args.txns, totalLocked: 0, walletBalance: args.wallet,
        now: args.now, subscriptions: args.subs, ...(args.commitments ? { commitments: args.commitments } : {}),
    });
}

describe('GATE 1 / safe-to-spend (stretch): subscription bill paid at different times', () => {
    it('control: unpaid bill due in 3 days is reserved once (£400 - £100 = £300 over 10 days)', () => {
        const r = stsStretch({ now: D(23), txns: [], subs: rent('2026-10-26'), wallet: WALLET_BEFORE });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
    });

    describe('(a) paid by auto-billing', () => {
        it('on the due date: ledger row carries the auto-billed marker and the row advanced -> counted once', () => {
            const r = stsStretch({ now: D(26), txns: [autoBilledRent(26)], subs: rent('2026-11-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });

        it('on the due date but the row is not advanced yet (marker proves origin) -> still counted once', () => {
            const r = stsStretch({ now: D(26), txns: [autoBilledRent(26)], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });

        it('auto-billing never fires early: processSubscriptionBilling only selects rows with next_billing_date <= end of today, and bill_subscription refuses next_billing_date > today (source pins)', () => {
            const billing = fs.readFileSync(path.join(__dirname, '../lib/subscriptionBilling.ts'), 'utf8');
            expect(billing).toMatch(/\.lte\('next_billing_date', endOfToday\.toISOString\(\)\)/);
            const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20260908140000_atomic_subscription_billing.sql'), 'utf8');
            expect(sql).toMatch(/v_sub\.next_billing_date>p_today/);
            // so an early payment is never an auto-bill: it is always a typed / scanned row (case b).
        });
    });

    describe('(b) paid by a hand-typed / scanned expense with the same merchant and amount', () => {
        it('on the due date, bill row not yet advanced -> reserve released once (the 23 Oct M04 fix)', () => {
            const r = stsStretch({ now: D(26), txns: [typedRent(26)], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });

        it('2 days early (inside the +-2 day posting tolerance), row not yet advanced -> counted once', () => {
            const r = stsStretch({ now: D(24), txns: [typedRent(24)], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });

        it('any early payment once the row HAS advanced to the next cycle -> counted once', () => {
            const r = stsStretch({ now: D(21), txns: [typedRent(21)], subs: rent('2026-11-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });

        it('3+ days early and the row did NOT advance -> released by merchant + amount since the previous occurrence: counted once (tomorrow £30)', () => {
            // The row may not have advanced (e.g. the date mover failed or a queued row has not synced): the reserve must not depend on it.
            const r = stsStretch({ now: D(21), txns: [typedRent(21)], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });

        it('NEGATIVE CONTROL: last cycle\'s rent (26 Sep) does not pay October: the reserve stays and tomorrow reads £20', () => {
            const lastMonth = { ...typedRent(26), created_at: new Date(2026, 8, 26, 9) };
            const r = stsStretch({ now: D(21), txns: [lastMonth], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(TWICE_T, 6);
        });

        it('NEGATIVE CONTROL: a late payment of LAST cycle (27 Sep) does not pay October either (the half-cycle window)', () => {
            const lateLastMonth = { ...typedRent(27), created_at: new Date(2026, 8, 27, 9) };
            const r = stsStretch({ now: D(21), txns: [lateLastMonth], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        });

        it('NEGATIVE CONTROL: a £5 "Rent" purchase is not the £100 rent: the reserve stays', () => {
            const small = { ...typedRent(21), amount: -5 };
            const r = stsStretch({ now: D(21), txns: [small], subs: rent('2026-10-26'), wallet: 395 });
            expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        });

        it('one charge pays ONE occurrence: a single £100 payment does not release two weekly bills', () => {
            const weekly = [{ amount: 100, cycle: 'weekly', billing_day: 1, next_billing_date: '2026-10-26', merchant: 'Rent' }];
            const r = stsStretch({ now: D(25), txns: [typedRent(24)], subs: weekly, wallet: WALLET_AFTER });
            // 26 Oct is paid by the 24 Oct charge; 2 Nov (inside the 10-day horizon) is still to come.
            expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        });

        it('payment posted on an EARLIER day than today, row not advanced -> released (no longer limited to charges posted today)', () => {
            // Same £100 paid 2 days early (on 24 Oct), viewed on 25 Oct.
            const r = stsStretch({ now: D(25), txns: [typedRent(24)], subs: rent('2026-10-26'), wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });
    });

    describe('overdue, then paid', () => {
        it('overdue + unpaid subscription row reserves nothing in safe-to-spend (the biller posts it at next app open)', () => {
            const r = stsStretch({ now: D(26), txns: [], subs: [{ ...rent('2026-10-24')[0], billing_day: 24 }], wallet: WALLET_BEFORE });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        });

        it('overdue, then paid by hand today (within +-2 days of the billing day) -> counted once, never reserved', () => {
            const sub = [{ ...rent('2026-10-24')[0], billing_day: 24 }];
            const r = stsStretch({ now: D(26), txns: [typedRent(26)], subs: sub, wallet: WALLET_AFTER });
            expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
        });
    });

    describe('an ordinary unrelated expense', () => {
        it('£20 at Tesco does not release or double the rent reserve', () => {
            const r = stsStretch({ now: D(23), txns: [{ amount: -20, merchant: 'Tesco', category: 'Food', created_at: D(23, 9) }], subs: rent('2026-10-26'), wallet: 380 });
            expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
            expect(r.projectedTomorrowAllowance).toBeCloseTo((380 - 100) / 10, 6);
        });

        it('a £20 Rent-named purchase on a day that is not the billing day is not mistaken for the bill', () => {
            const r = stsStretch({ now: D(21), txns: [{ amount: -20, merchant: 'Rent', category: 'Bills', created_at: D(21, 9) }], subs: rent('2026-10-26'), wallet: 380 });
            expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        });
    });
});

describe('GATE 1 / safe-to-spend (budget mode): billsThisCycle is reserve + already-posted, so a double hold reads £200', () => {
    const subs = rent('2026-10-26');
    it('paid on the due date, row not advanced: bills for the cycle = £100, not £200', () => {
        const r = deriveSafeToSpend({ profile: monthly, transactions: [typedRent(26)], totalLocked: 0, walletBalance: 500, now: D(26), subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        expect(r.billsThisCycle).toBeCloseTo(100, 6);
    });
    it('auto-billed on the due date: bills for the cycle = £100', () => {
        const r = deriveSafeToSpend({ profile: monthly, transactions: [autoBilledRent(26)], totalLocked: 0, walletBalance: 500, now: D(26), subscriptions: rent('2026-11-26') });
        expect(r.billsThisCycle).toBeCloseTo(100, 6);
    });
    it('5 days early, row not advanced: the reserve is 0 once it is paid (budget mode)', () => {
        const r = deriveSafeToSpend({ profile: monthly, transactions: [typedRent(21)], totalLocked: 0, walletBalance: 500, now: D(21), subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
    });

    // The same £100 paid on 21 Oct. In `recognised` the bill falls on the 21st, so the payment is "the bill". In `early` the
    // bill is the 26th (row already advanced to November), so the payment is 5 days off the schedule and reads as ordinary spending.
    const sub21 = [{ ...rent('2026-11-21')[0], billing_day: 21 }];
    const budgetFor = (subscriptions: SafeToSpendSubscription[]) =>
        deriveSafeToSpend({ profile: monthly, transactions: [typedRent(21)], totalLocked: 0, walletBalance: 500, now: D(21), subscriptions });
    it('payment recognised as the bill: it is a bill for the cycle and does not drain today', () => {
        const r = budgetFor(sub21);
        expect(r.billsThisCycle).toBeCloseTo(100, 6);
        expect(r.safeToSpend).toBeGreaterThan(0);
    });
    defect('KNOWN DEFECT: early payment (row advanced, so NO reserve double) is still not recognised as the bill: hero drops to £0 today, and the unlogged-day pace is not net of it (assumed spend £387 vs £323)', () => {
        const recognised = budgetFor(sub21);
        const early = budgetFor(rent('2026-11-26'));
        expect(early.billsThisCycle).toBeCloseTo(recognised.billsThisCycle, 6);
        expect(early.assumedUnloggedSpend).toBeCloseTo(recognised.assumedUnloggedSpend, 6);
        expect(early.projectedTomorrowAllowance).toBeCloseTo(recognised.projectedTomorrowAllowance as number, 6);
    });
});

// ─── Planned once-off bills and the user's own obligations ────────────────────
const plannedRow = (over: Partial<PlannedCashflow> = {}): PlannedCashflow => ({
    id: 'p1', label: 'Rent', direction: 'expense', source: 'rent', amount: 100, currency_code: 'GBP',
    due_date: '2026-10-26', status: 'planned', transaction_id: null, origin_key: null, ...over,
});
const sourcesWith = (planned: PlannedCashflow[], obligations: ObligationRow[] = []): CommitmentSources => ({ recurring: [], obligations, pots: [], planned });
const inventory = (s: CommitmentSources) => reconcileCommitments(s, [], { homeCurrency: 'GBP', now: D(26) });

describe('GATE 1 / planned once-off bill (planned_cashflows) in safe-to-spend', () => {
    it('unpaid: reserved once', () => {
        const r = stsStretch({ now: D(23), txns: [], subs: [], wallet: WALLET_BEFORE, commitments: inventory(sourcesWith([plannedRow()])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
    });

    it('MARKED RECORDED (linked to its transaction on Money plan > Find match): released, counted once', () => {
        const rec = plannedRow({ status: 'recorded', transaction_id: 'tx-rent' });
        const r = stsStretch({ now: D(26), txns: [typedRent(26)], subs: [], wallet: WALLET_AFTER, commitments: inventory(sourcesWith([rec])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
    });

    defect('KNOWN DEFECT: paid by a typed / scanned expense but never linked: the planned bill stays reserved AND the expense is spend (tomorrow £20, should be £30)', () => {
        // Nothing on the save paths (QuickExpenseModal, scan-expenses, offline replay) calls savePlannedCashflow.
        // The only writer of status "recorded" is the manual "Find match" on app/money-plan.tsx.
        const r = stsStretch({ now: D(26), txns: [typedRent(26)], subs: [], wallet: WALLET_AFTER, commitments: inventory(sourcesWith([plannedRow()])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
    });

    it('an unrelated £20 expense does not release the planned bill', () => {
        const r = stsStretch({ now: D(23), txns: [{ amount: -20, merchant: 'Tesco', category: 'Food', created_at: D(23, 9) }], subs: [], wallet: 380, commitments: inventory(sourcesWith([plannedRow()])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
    });
});

describe('GATE 1 / obligation (the Obligations screen: rent, insurance, council tax) in safe-to-spend', () => {
    const rentObligation: ObligationRow = { id: 'o1', name: 'Rent', total_amount: 100, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-10-26', is_active: true, associated_pot_id: null };

    it('unpaid: reserved once', () => {
        const r = stsStretch({ now: D(23), txns: [], subs: [], wallet: WALLET_BEFORE, commitments: inventory(sourcesWith([], [rentObligation])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
    });

    defect('KNOWN DEFECT: paid on the due day by a typed / scanned expense: obligation is still reserved (nothing advances it on payment)', () => {
        const r = stsStretch({ now: D(26), txns: [typedRent(26)], subs: [], wallet: WALLET_AFTER, commitments: inventory(sourcesWith([], [rentObligation])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(ONCE_T, 6);
    });

    defect('KNOWN DEFECT: paid 5 days EARLY by a typed / scanned expense: still reserved for the 26th and counted as spend', () => {
        const r = stsStretch({ now: D(21), txns: [typedRent(21)], subs: [], wallet: WALLET_AFTER, commitments: inventory(sourcesWith([], [rentObligation])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
    });

    it('documented intent (lib/commitmentInventory.ts header): an OVERDUE obligation stays held on today until the user moves its date', () => {
        const overdue = { ...rentObligation, next_due_date: '2026-10-24' };
        const r = stsStretch({ now: D(26), txns: [], subs: [], wallet: WALLET_BEFORE, commitments: inventory(sourcesWith([], [overdue])) });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
    });
});

// ─── Runway (a separate engine: lib/runway.ts + lib/billReserves.ts) ───────────
const runway: RunwayRecord = {
    id: 'r1', starting_amount: 400, currency: 'GBP', start_date: '2026-10-20', end_date: '2026-10-30', status: 'active', topups: [],
    created_at: '2026-10-20T08:00:00.000Z',
};
const END = new Date(2026, 9, 30);
const sched = (over: Partial<BillSchedule> = {}): BillSchedule => ({ subscriptions: [], obligations: [], planned: [], ...over });
let txnId = 0;
const rt = (t: SafeToSpendTxn): RunwayTxn => ({ id: `t${++txnId}`, ...t } as RunwayTxn);

/** £400 start, £100 spent => single count leaves £300 spendable. A double count leaves £200. */
function runwayState(now: Date, txns: RunwayTxn[], schedule: BillSchedule) {
    const billReserve = reserveBills(schedule, 'GBP', END, now, txns);
    return { billReserve, state: computeRunwayState({ runway, transactions: txns, now, billReserve }) };
}
const SUB_ADV = (next: string) => [{ merchant: 'Rent', amount: 100, cycle: 'monthly', billing_day: 26, next_billing_date: next, is_active: true }];

describe('GATE 1 / runway: bill paid at different times', () => {
    it('control: unpaid bill due in 3 days is reserved once', () => {
        const { state } = runwayState(D(23), [], sched({ subscriptions: SUB_ADV('2026-10-26') }));
        expect(state.reservedForBills).toBeCloseTo(100, 6);
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
    });

    it('(a) auto-billed on the due date, row advanced: counted once, and the day is not charged for it', () => {
        const { state } = runwayState(D(26), [rt(autoBilledRent(26))], sched({ subscriptions: SUB_ADV('2026-11-26') }));
        expect(state.reservedForBills).toBeCloseTo(0, 6);
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
        expect(state.everydaySpentToday).toBeCloseTo(0, 6);
    });

    it('(b) typed / scanned on the due date, row ADVANCED by the save: counted once', () => {
        const { state } = runwayState(D(26), [rt(typedRent(26))], sched({ subscriptions: SUB_ADV('2026-11-26') }));
        expect(state.reservedForBills).toBeCloseTo(0, 6);
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
    });

    it('characterization: ...but that typed bill is then treated as everyday spend today (paidToday only knows auto-billed / planned-recorded rows), so today reads £0 left', () => {
        const { state } = runwayState(D(26), [rt(typedRent(26))], sched({ subscriptions: SUB_ADV('2026-11-26') }));
        expect(state.everydaySpentToday).toBeCloseTo(100, 6);
    });

    it('(b) typed / scanned on the due date, row NOT yet advanced: runway releases the reserve and counts it as a bill payment', () => {
        const { state } = runwayState(D(26), [rt(typedRent(26))], sched({ subscriptions: SUB_ADV('2026-10-26') }));
        expect(state.reservedForBills).toBeCloseTo(0, 6);
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
    });

    it('(b) 5 days early, row not advanced: runway counts it once', () => {
        const { state } = runwayState(D(21), [rt(typedRent(21))], sched({ subscriptions: SUB_ADV('2026-10-26') }));
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
    });

    it('overdue and unpaid: runway holds the occurrence on today (unlike safe-to-spend, which leaves it to the biller)', () => {
        const { state } = runwayState(D(26), [], sched({ subscriptions: SUB_ADV('2026-10-24') }));
        expect(state.reservedForBills).toBeCloseTo(100, 6);
    });

    it('overdue, then paid by hand, row not advanced: runway counts it once', () => {
        const { state } = runwayState(D(26), [rt(typedRent(26))], sched({ subscriptions: SUB_ADV('2026-10-24') }));
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
    });

    it('planned once-off marked RECORDED with its transaction: not reserved, and not charged to today (paidToday)', () => {
        const tx = rt(typedRent(26));
        const rec = plannedRow({ status: 'recorded', transaction_id: tx.id });
        const { state, billReserve } = runwayState(D(26), [tx], sched({ planned: [rec] }));
        expect(billReserve.reserved).toBeCloseTo(0, 6);
        expect(billReserve.paidToday).toBeCloseTo(100, 6);
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
        expect(state.everydaySpentToday).toBeCloseTo(0, 6);
    });

    defect('KNOWN DEFECT: planned once-off paid by a typed / scanned expense but never linked: reserved AND spent', () => {
        const { state } = runwayState(D(26), [rt(typedRent(26))], sched({ planned: [plannedRow()] }));
        expect(state.spendableRemaining).toBeCloseTo(300, 6);
    });

    it('an ordinary unrelated £20 expense does not touch the reserve', () => {
        const { state } = runwayState(D(23), [rt({ amount: -20, merchant: 'Tesco', category: 'Food', created_at: D(23, 9) })], sched({ subscriptions: SUB_ADV('2026-10-26') }));
        expect(state.reservedForBills).toBeCloseTo(100, 6);
        expect(state.spendableRemaining).toBeCloseTo(280, 6);
    });
});

// ─── The matching rule that decides all of the above ──────────────────────────
describe('GATE 1 / billingDateMatches: the tolerance that decides whether a typed payment "is" the bill', () => {
    const sub = { id: 's', merchant: 'Rent', amount: 100, billing_day: 26, cycle: 'monthly' as const, next_billing_date: '2026-10-26' };
    it.each([
        ['26 Oct (due day)', '2026-10-26', true],
        ['24 Oct (2 days early)', '2026-10-24', true],
        ['23 Oct (3 days early)', '2026-10-23', false],
        ['21 Oct (5 days early)', '2026-10-21', false],
        ['28 Oct (2 days late)', '2026-10-28', true],
    ])('%s -> matches the schedule: %s', (_label, iso, expected) => {
        expect(billingDateMatches(sub, iso)).toBe(expected);
    });
});

describe('GATE 1 / advanceSubscriptionIfMatch: does a typed / scanned payment move the bill date?', () => {
    const NOW = new Date(2026, 9, 21, 12);
    const row = (next: string) => ({ id: 'sub-rent', merchant: 'Rent', amount: 100, cycle: 'monthly', billing_day: 26, next_billing_date: next, is_active: true });
    beforeEach(async () => {
        jest.useFakeTimers({ now: NOW, doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime'] });
        mockUpdates.length = 0;
        // the settled-charge memory (lib/billSettlements.ts) is per launch + persisted: every case starts without it
        __resetBillSettlementsForTests();
        await AsyncStorage.clear();
    });
    afterEach(() => jest.useRealTimers());

    it.each([
        ['due today', '2026-10-21', true],
        ['due in 2 days', '2026-10-23', true],
        // 3 days sits exactly on the grace edge: new Date('YYYY-MM-DD') is UTC midnight, so the edge flips with the device timezone.
        ['due in 5 days', '2026-10-26', false],
        ['due in 10 days', '2026-10-31', false],
        ['overdue by 4 days', '2026-10-17', true],
    ])('same-merchant payment today, bill %s -> date advanced: %s', async (_label, next, advances) => {
        mockSubsRows.current = [row(next)];
        await advanceSubscriptionIfMatch('u1', 'Rent');
        expect(mockUpdates.length).toBe(advances ? 1 : 0);
    });

    it('LEGACY (no amount passed): merchant only, so a £5 "Rent" purchase 2 days before the bill still moves it; every current caller passes the amount', async () => {
        mockSubsRows.current = [row('2026-10-23')];
        await advanceSubscriptionIfMatch('u1', 'Rent');
        expect(mockUpdates.length).toBe(1);
    });

    it('FIX: with the amount, a £5 "Rent" purchase 5 days before the bill does NOT move the £100 bill (the widened early window needs the amount)', async () => {
        mockSubsRows.current = [row('2026-10-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-21', 5);
        expect(mockUpdates.length).toBe(0);
    });

    it('NEAR the due date the merchant match is enough, whatever the amount (origin/main behaviour; a lower payment such as £9.99 on a £10.99 bill must advance)', async () => {
        mockSubsRows.current = [row('2026-10-23')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-21', 5);
        expect(mockUpdates.length).toBe(1);
    });

    it.each([
        ['due today', '2026-10-21'],
        ['due in 5 days (outside the old 3-day grace)', '2026-10-26'],
        ['due in 10 days', '2026-10-31'],
        ['overdue by 4 days', '2026-10-17'],
    ])('FIX: the £100 rent paid today moves the date on, bill %s', async (_label, next) => {
        mockSubsRows.current = [row(next)];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-21', 100);
        expect(mockUpdates.length).toBe(1);
    });

    it('FIX: the new date is the NEXT cycle after the saved due date, as a calendar day that reads the same in every timezone (12:00 UTC)', async () => {
        mockSubsRows.current = [row('2026-10-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-21', 100);
        const next = String(mockUpdates[0].next_billing_date);
        expect(next.slice(0, 10)).toBe('2026-11-26');
        expect(new Date(next).getUTCHours()).toBe(12);
    });

    it('FIX: a price rise within the absorb tolerance (£104 against £100) still pays the bill', async () => {
        mockSubsRows.current = [row('2026-10-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-21', 104);
        expect(mockUpdates.length).toBe(1);
    });

    it('FIX: refuses a charge dated before the previous occurrence (last month\'s rent), in any timezone', async () => {
        jest.setSystemTime(new Date(2026, 9, 25, 12));
        mockSubsRows.current = [row('2026-10-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-09-26', 100);
        expect(mockUpdates.length).toBe(0);
    });

    it('FIX: refuses a LATE payment of last cycle too (27 Sep): the window is half a cycle before the due date', async () => {
        jest.setSystemTime(new Date(2026, 9, 25, 12));
        mockSubsRows.current = [row('2026-10-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-09-27', 100);
        expect(mockUpdates.length).toBe(0);
    });

    it('FIX: idempotent per charge: once the date has moved on, the same charge replayed (offline flush after a live save) changes nothing', async () => {
        mockSubsRows.current = [row('2026-11-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-21', 100);
        expect(mockUpdates.length).toBe(0);
    });

    it('LEGACY (no amount passed): last month\'s rent (26 Sep) scanned on 25 Oct, October bill still unpaid -> shouldSkipAdvanceForCharge does not stop it. No current caller takes this path: the amount path refuses it (FIX test above)', async () => {
        jest.setSystemTime(new Date(2026, 9, 25, 12));
        mockSubsRows.current = [row('2026-10-26')];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-09-26');
        // shouldSkipAdvanceForCharge compares a UTC-midnight date with a local-noon one, so devices more than 12h east of UTC
        // (NZ) happen to skip it; every UK / EU / US device advances.
        const eastOfUtcMinutes = -new Date(2026, 9, 26, 12).getTimezoneOffset();
        expect(mockUpdates.length).toBe(eastOfUtcMinutes > 12 * 60 ? 0 : 1);
    });

    it('FIX (source pin): the offline queue calls advanceSubscriptionIfMatch with the charge day AND amount after a successful flush insert, on both the fresh and the already-on-server path', () => {
        const queue = fs.readFileSync(path.join(__dirname, '../lib/offlineQueue.ts'), 'utf8');
        expect(queue).toMatch(/advanceSubscriptionIfMatch\(txn\.user_id, txn\.merchant, day, Math\.abs\(Number\(txn\.amount\)\)\)/);
        expect(queue.match(/advanceBillAfterSync\(txn, derivedType\);/g)?.length).toBe(2);
        const scan = fs.readFileSync(path.join(__dirname, '../lib/scanTransactions.ts'), 'utf8');
        // the live scan save still advances at once, with the amount, and only for expense rows
        expect(scan).toMatch(/if \(isExpense\) advancedRows\.push\(\{ merchant: row\.merchant, dateISO: row\.dateISO, amount: row\.amount \}\)/);
        expect(scan).toMatch(/advanceSubscriptionIfMatch\(userId, merchant, dateISO, amount\)/);
    });

    it('FIX (source pin): QuickExpense passes the charge day and amount to the date mover', () => {
        const qe = fs.readFileSync(path.join(__dirname, '../components/QuickExpenseModal.tsx'), 'utf8');
        expect(qe).toMatch(/advanceSubscriptionIfMatch\(user\.id, expenseSnapshot\.merchant, localDayOf\(expenseSnapshot\.createdAt\), amountValue\)/);
    });

    it('FIX (source pin): the auto-biller looks back to the start of the occurrence\'s settle window, not just today (behaviour: __tests__/subscriptionBillerEarlyPayment.test.ts)', () => {
        const billing = fs.readFileSync(path.join(__dirname, '../lib/subscriptionBilling.ts'), 'utf8');
        expect(billing).toMatch(/settleWindowStart\(dueDay, sub\.cycle, billingDay\)/);
        expect(billing).not.toMatch(/\.gte\('created_at', todayStart\.toISOString\(\)\)/);
    });
});
