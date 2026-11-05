/**
 * Money Stretch host glue (lib/moneyStretch/evaluate.ts): the dashboard-shaped inputs
 * that feed the engine, the numbers the sheet prints, the balance-freshness rule, the
 * budget push gating and the analytics properties (no money, no merchants).
 */
process.env.TZ = 'Europe/London';

import { buildStretchPreview } from '../lib/moneyStretch/preview';
import fs from 'fs';
import path from 'path';
import {
    buildOfferSheetModel,
    budgetWarningsToSend,
    evaluateMoneyStretch,
    isCashFresh,
    offerAnalyticsProps,
    offerStillLoading,
    runwayStartingAmount,
    sameOfferNumbers,
    withoutUnstartablePlan,
    type PlanSheetModel,
    type EvaluationBill,
    type PaceTransaction,
} from '../lib/moneyStretch';

// Thursday 5 November 2026. Money arrives Thursday 19 November: covered days 5-18 Nov = 14.
const NOW = new Date(2026, 10, 5, 12, 0);
const ARRIVES = '2026-11-19';

function dayAgo(n: number, hour = 13): string {
    return new Date(2026, 10, 5 - n, hour, 0).toISOString();
}

/** One £14 supermarket shop on each of the last 14 complete days (pace £14/day). */
function steadySpend(): PaceTransaction[] {
    return Array.from({ length: 14 }, (_, i) => ({
        id: `s${i}`, amount: -14, category: 'Food', created_at: dayAgo(i + 1), merchant: 'Tesco',
    }));
}
/** Four £14 takeaways in the 14 days before that (inside the 28-day adjustment window). */
function takeaways(): PaceTransaction[] {
    return [15, 18, 22, 26].map((n, i) => ({
        id: `t${i}`, amount: -14, category: 'Food', created_at: dayAgo(n), merchant: 'Deliveroo',
    }));
}

const rent: EvaluationBill = { due: '2026-11-06', amount: 60 };

const base = {
    now: NOW,
    currencyCode: 'GBP',
    cash: 240,
    bills: [rent],
    keptAside: 40,
    transactions: [...steadySpend(), ...takeaways()],
    moneyArrives: ARRIVES,
    cashFresh: true,
    categoryBudgets: [],
};

describe('evaluateMoneyStretch: the plan fixture', () => {
    it('£240 - £60 bills - £40 kept aside over 14 days is £10 a day', () => {
        const ev = evaluateMoneyStretch(base);
        expect(ev.preview).toMatchObject({ kind: 'plan', available: 240, bills: 60, keptAside: 40, spendable: 140, perDay: 10, days: 14 });
        expect(ev.periodKey).toBe('cash:2026-11-19');
    });

    it('at a £14/day pace the money covers about 10 days, and one partial adjustment is offered', () => {
        const ev = evaluateMoneyStretch(base);
        expect(ev.cashRisk.kind).toBe('at_risk');
        const model = buildOfferSheetModel(ev);
        expect(model).toMatchObject({ kind: 'plan', perDay: 10, spendable: 140, days: 14, confidence: 'high' });
        expect(model?.kind === 'plan' && model.pace).toEqual({ perDay: 14, coveredDays: 10 });
        // A £4/day shortfall is £28 a week; one £14 takeaway a week is a PARTIAL answer, never "everything".
        expect(ev.gapPerWeek).toBe(28);
        expect(model?.kind === 'plan' && model.adjustment).toMatchObject({ group: 'eating_out', typicalAmount: 14, covers: 'partial', coveredAmount: 14 });
    });

    it('the last covered day is the day BEFORE the money arrives (the runway end date is inclusive)', () => {
        const model = buildOfferSheetModel(evaluateMoneyStretch(base));
        expect(model?.lastCoveredDayKey).toBe('2026-11-18');
        expect(model?.lastCoveredDay.getDate()).toBe(18);
    });

    it('a bill due on the day the money arrives is paid from the new money, not this period', () => {
        const ev = evaluateMoneyStretch({ ...base, bills: [rent, { due: ARRIVES, amount: 500 }] });
        expect(ev.preview).toMatchObject({ kind: 'plan', bills: 60, perDay: 10 });
    });

    it('unknown pace but fresh cash still gives an amount-to-date plan, with no pace line and medium confidence', () => {
        const ev = evaluateMoneyStretch({ ...base, transactions: [] });
        expect(ev.cashRisk.kind).toBe('unknown');
        const model = buildOfferSheetModel(ev);
        expect(model).toMatchObject({ kind: 'plan', perDay: 10, pace: null, adjustment: null, confidence: 'medium' });
    });

    it('stale cash, no date or unknown cash offers nothing', () => {
        expect(buildOfferSheetModel(evaluateMoneyStretch({ ...base, cashFresh: false }))).toBeNull();
        expect(buildOfferSheetModel(evaluateMoneyStretch({ ...base, moneyArrives: null }))).toBeNull();
        expect(buildOfferSheetModel(evaluateMoneyStretch({ ...base, cash: null }))).toBeNull();
    });
});

describe('evaluateMoneyStretch: shortfall', () => {
    it('bills above the cash is a shortfall with a gap and no daily figure', () => {
        const ev = evaluateMoneyStretch({ ...base, cash: 30, keptAside: 0, transactions: [] });
        const model = buildOfferSheetModel(ev);
        expect(model).toMatchObject({ kind: 'shortfall', gap: 30, keptAsideCausesGap: false, available: 30, bills: 60 });
        expect(model).not.toHaveProperty('perDay');
    });

    it('when only the kept-aside money causes the gap, it says so', () => {
        const ev = evaluateMoneyStretch({ ...base, cash: 120, keptAside: 100, transactions: [] });
        const model = buildOfferSheetModel(ev);
        expect(model).toMatchObject({ kind: 'shortfall', keptAsideCausesGap: true });
    });

    it('stale cash hides even a shortfall (no confident claim from an old balance)', () => {
        expect(buildOfferSheetModel(evaluateMoneyStretch({ ...base, cash: 30, cashFresh: false }))).toBeNull();
    });
});

describe('sameOfferNumbers', () => {
    it('is true for identical plans and false once the daily figure, the days or the kind changes', () => {
        const a = buildOfferSheetModel(evaluateMoneyStretch(base));
        const b = buildOfferSheetModel(evaluateMoneyStretch(base));
        expect(sameOfferNumbers(a, b)).toBe(true);
        expect(sameOfferNumbers(a, buildOfferSheetModel(evaluateMoneyStretch({ ...base, cash: 300 })))).toBe(false);
        expect(sameOfferNumbers(a, buildOfferSheetModel(evaluateMoneyStretch({ ...base, moneyArrives: '2026-11-20' })))).toBe(false);
        expect(sameOfferNumbers(a, buildOfferSheetModel(evaluateMoneyStretch({ ...base, cash: 30, transactions: [] })))).toBe(false);
        expect(sameOfferNumbers(a, null)).toBe(false);
    });
});

describe('isCashFresh', () => {
    const iso = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * 3600_000).toISOString();
    const days = (n: number) => iso(n * 24);

    it('nothing at all is not fresh', () => {
        expect(isCashFresh({ now: NOW })).toBe(false);
    });
    it('a balance check-in within 24 hours', () => {
        expect(isCashFresh({ now: NOW, checkInAt: iso(5) })).toBe(true);
        expect(isCashFresh({ now: NOW, checkInAt: iso(30) })).toBe(false);
    });
    it('a manual account balance within 24 hours', () => {
        expect(isCashFresh({ now: NOW, manualBalanceAts: [iso(48), iso(2)] })).toBe(true);
        expect(isCashFresh({ now: NOW, manualBalanceAts: [iso(48), null] })).toBe(false);
    });
    it('a linked connection that synced without an error; an error voids it however recent', () => {
        expect(isCashFresh({ now: NOW, linkedConnections: [{ lastSyncedAt: iso(1), lastError: null }] })).toBe(true);
        expect(isCashFresh({ now: NOW, linkedConnections: [{ lastSyncedAt: iso(1), lastError: 'consent_expired' }] })).toBe(false);
        expect(isCashFresh({ now: NOW, linkedConnections: [{ lastSyncedAt: iso(26), lastError: null }] })).toBe(false);
    });

    describe('one manual expense on its own proves nothing about an old balance', () => {
        it('a manual expense today with NO balance confirmation is not fresh', () => {
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(3) })).toBe(false);
        });
        it('a months-old wallet balance plus an expense today is not fresh', () => {
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(3), checkInAt: days(60), manualBalanceAts: [days(90)], openingBalanceAt: days(45) })).toBe(false);
        });
        it('a check-in older than 24h but within 7 days AND an expense in the last 24h is fresh (people who log every day)', () => {
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(3), checkInAt: days(5) })).toBe(true);
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(23), manualBalanceAts: [days(6)] })).toBe(true);
        });
        it('the same confirmation with the expense older than 24h is not fresh', () => {
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(30), checkInAt: days(5) })).toBe(false);
        });
        it('a confirmation just past 7 days does not carry the expense', () => {
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(3), checkInAt: days(8) })).toBe(false);
        });
        it('the plan\'s opening balance counts as a confirmation for the 7-day tier only', () => {
            expect(isCashFresh({ now: NOW, lastManualTxnAt: iso(3), openingBalanceAt: days(4) })).toBe(true);
            expect(isCashFresh({ now: NOW, openingBalanceAt: iso(2) })).toBe(false); // on its own it never makes cash fresh
        });
    });
    it('an unreadable timestamp is not fresh and never throws', () => {
        expect(isCashFresh({ now: NOW, checkInAt: 'soon', lastManualTxnAt: '' })).toBe(false);
    });
});

describe('the budget ceiling', () => {
    const rich = { ...base, cash: 5000, bills: [], keptAside: 0, transactions: [], moneyArrives: '2026-11-25' }; // 20 covered days

    it('£5,000 over 20 days on a £360/month budget offers £11.83 a day, not £250', () => {
        const ceiling = (360 * 12) / 365;
        const ev = evaluateMoneyStretch({ ...rich, dailyCeiling: ceiling });
        expect(ev.preview).toMatchObject({ kind: 'plan', days: 20, perDay: 11.83, capped: true });
        const model = buildOfferSheetModel(ev);
        expect(model).toMatchObject({ kind: 'plan', perDay: 11.83, days: 20 });
    });

    it('no budget, or a budget bigger than the cash allows, leaves the cash figure alone', () => {
        expect(evaluateMoneyStretch(rich).preview).toMatchObject({ perDay: 250, capped: false });
        expect(evaluateMoneyStretch({ ...rich, dailyCeiling: 400 }).preview).toMatchObject({ perDay: 250, capped: false });
        expect(evaluateMoneyStretch({ ...rich, dailyCeiling: null }).preview).toMatchObject({ perDay: 250 });
    });

    it('the ceiling never turns a funded plan into a shortfall', () => {
        expect(evaluateMoneyStretch({ ...rich, dailyCeiling: 0.001 }).preview).toMatchObject({ kind: 'plan', perDay: 250 });
    });
});

describe('linked spend already taken out of a synced balance', () => {
    it('is added back to the cash the plan, the button and the Runway pot start from', () => {
        const ev = evaluateMoneyStretch({ ...base, linkedSpendToday: 20 });
        expect(ev.preview).toMatchObject({ kind: 'plan', available: 260, spendable: 160 });
        expect(buildOfferSheetModel(ev)).toMatchObject({ available: 260 });
    });
    it('ignores a missing, negative or non-finite amount', () => {
        for (const v of [undefined, -5, Number.NaN]) {
            expect(evaluateMoneyStretch({ ...base, linkedSpendToday: v as number }).preview).toMatchObject({ available: 240 });
        }
    });
});

describe('runwayStartingAmount: the Runway\'s own per-day equals the figure on the button', () => {
    // lib/runway.ts shows (starting_amount - bills it reserves) / days.
    const runwayPerDay = (start: number, reserve: number, days: number) => Math.floor(((start - reserve) / days) * 100) / 100;

    it('uncapped: pot = perDay x days + the runway\'s bills, so £10/day for 14 days', () => {
        const model = buildOfferSheetModel(evaluateMoneyStretch(base)) as PlanSheetModel;
        const start = runwayStartingAmount({ perDay: model.perDay, days: model.days, reserve: 60, available: model.available, keptAside: model.keptAside, currencyCode: 'GBP' });
        expect(start).toBe(200);
        expect(runwayPerDay(start, 60, model.days)).toBe(model.perDay);
    });

    it('capped: £5,000 over 20 days at £11.83 funds only £236.60, not the whole £5,000', () => {
        const ev = evaluateMoneyStretch({ ...base, cash: 5000, bills: [], keptAside: 0, transactions: [], moneyArrives: '2026-11-25', dailyCeiling: (360 * 12) / 365 });
        const model = buildOfferSheetModel(ev) as PlanSheetModel;
        const start = runwayStartingAmount({ perDay: model.perDay, days: model.days, reserve: 0, available: model.available, keptAside: 0, currencyCode: 'GBP' });
        expect(start).toBe(236.6);
        expect(runwayPerDay(start, 0, model.days)).toBe(11.83);
    });

    it('a runway that reserves more bills than the sheet counted gets a bigger pot so its per-day still matches', () => {
        const start = runwayStartingAmount({ perDay: 10, days: 14, reserve: 75, available: 300, keptAside: 40, currencyCode: 'GBP' });
        expect(start).toBe(215);
        expect(runwayPerDay(start, 75, 14)).toBe(10);
    });

    it('never invents cash: the pot is clamped to what is there less the kept-aside money', () => {
        expect(runwayStartingAmount({ perDay: 10, days: 14, reserve: 200, available: 240, keptAside: 40, currencyCode: 'GBP' })).toBe(200);
    });

    it('includes today\'s linked spend that the synced balance already lost', () => {
        const ev = evaluateMoneyStretch({ ...base, linkedSpendToday: 20 });
        const model = buildOfferSheetModel(ev) as PlanSheetModel;
        const start = runwayStartingAmount({ perDay: model.perDay, days: model.days, reserve: 60, available: model.available, keptAside: model.keptAside, currencyCode: 'GBP' });
        // The Runway takes all of today's spend (incl. the £20 linked) off its pot, so the pot starts ~£20 higher
        // than without it (£200): 11.42 x 14 + £60 of bills, the £0.12 remainder staying in the wallet.
        expect(model.perDay).toBe(11.42);
        expect(start).toBe(219.88);
        expect(runwayPerDay(start, 60, model.days)).toBe(11.42);
    });
});

describe('one covered day left', () => {
    const oneDay = { ...base, moneyArrives: '2026-11-06', bills: [], transactions: [] };

    it('a plan offer is withdrawn when no Runway could be created for it', () => {
        const ev = evaluateMoneyStretch(oneDay);
        expect(ev.cashRisk.kind).toBe('unknown');
        expect(buildOfferSheetModel(ev)).not.toBeNull(); // the engine would offer it...
        const guarded = withoutUnstartablePlan(ev);
        expect(buildOfferSheetModel(guarded)).toBeNull(); // ...the host does not
    });
    it('two covered days are fine, and a shortfall is still true with one', () => {
        const two = evaluateMoneyStretch({ ...oneDay, moneyArrives: '2026-11-07' });
        expect(buildOfferSheetModel(withoutUnstartablePlan(two))).not.toBeNull();
        const short = evaluateMoneyStretch({ ...oneDay, cash: 10, keptAside: 0, bills: [{ due: '2026-11-05', amount: 60 }] });
        expect(buildOfferSheetModel(withoutUnstartablePlan(short))).toMatchObject({ kind: 'shortfall' });
    });
});

describe('offerStillLoading', () => {
    it('is true until the dashboard, the Runway read and the plan are all known', () => {
        const ready = { dashboardLoading: false, runwayKnown: true, planStatus: 'none' };
        expect(offerStillLoading(ready)).toBe(false);
        expect(offerStillLoading({ ...ready, dashboardLoading: true })).toBe(true);
        expect(offerStillLoading({ ...ready, runwayKnown: false })).toBe(true);
        expect(offerStillLoading({ ...ready, planStatus: 'loading' })).toBe(true);
        for (const planStatus of ['none', 'ready', 'expired', 'error']) expect(offerStillLoading({ ...ready, planStatus })).toBe(false);
    });
    it('Home passes it as the hook\'s loading flag', () => {
        const home = fs.readFileSync(path.join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
        expect(home).toContain('dashboardLoading: moneyStretchLoading');
        expect(home).toMatch(/offerStillLoading\(\{[\s\S]*runwayKnown[\s\S]*planStatus: plan\.status/);
    });
});

describe('budgetWarningsToSend: the budget push only fires for a category running ahead of pace', () => {
    // Wednesday 4 November 2026 (3 of 7 days elapsed).
    const WED = new Date(2026, 10, 4, 12);
    // Saturday 7 November: only one day of the week is left, so a pace warning has no time to help.
    const SAT = new Date(2026, 10, 7, 12);

    it('£40 of a £50 weekly category by Wednesday warns (80% used vs 3/7 of the week)', () => {
        expect(budgetWarningsToSend([{ category: 'Food', limit: 50, spent: 40 }], WED)).toEqual([{ category: 'Food', pct: 80 }]);
    });

    it('80% used at the end of the week does not (the false alarm on the last days)', () => {
        expect(budgetWarningsToSend([{ category: 'Food', limit: 50, spent: 40 }], SAT)).toEqual([]);
    });

    it('over the limit with time left warns; rent and bills never do', () => {
        const out = budgetWarningsToSend([
            { category: 'Shopping', limit: 20, spent: 30 },
            { category: 'Housing', limit: 138, spent: 600 },
            { category: 'Bills', limit: 20, spent: 90 },
        ], WED);
        expect(out.map((w) => w.category)).toEqual(['Shopping']);
    });

    it('under 80% never warns', () => {
        expect(budgetWarningsToSend([{ category: 'Food', limit: 50, spent: 30 }], WED)).toEqual([]);
    });

    it('useDashboardData sends the generic 80% push only when the offer flag is OFF', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'hooks/useDashboardData.ts'), 'utf8');
        const gated = src.indexOf('if (moneyStretchOfferOn()) {');
        const flagged = src.indexOf('budgetWarningsToSend(categoryBudgets');
        const generic = src.indexOf('} else categoryBudgets.forEach');
        expect(gated).toBeGreaterThan(-1);
        expect(flagged).toBeGreaterThan(gated);
        expect(generic).toBeGreaterThan(flagged);
    });
});

describe('analytics properties carry no money, merchant or category', () => {
    it('only trigger, kind, confidence and surface', () => {
        const model = buildOfferSheetModel(evaluateMoneyStretch(base));
        const props = offerAnalyticsProps({ trigger: 'cash_at_risk', surface: 'sheet', model });
        expect(props).toEqual({ trigger: 'cash_at_risk', kind: 'plan', confidence: 'high', surface: 'sheet' });
        expect(JSON.stringify(props)).not.toMatch(/\d{2,}|Deliveroo|Tesco|Food/);
    });
    it('shortfall, plan-to-date and budget rows map to closed kinds', () => {
        const shortfall = buildOfferSheetModel(evaluateMoneyStretch({ ...base, cash: 30, transactions: [] }));
        expect(offerAnalyticsProps({ trigger: 'cash_shortfall', surface: 'sheet', model: shortfall }).kind).toBe('shortfall');
        expect(offerAnalyticsProps({ trigger: 'plan_to_date', surface: 'row' })).toMatchObject({ kind: 'plan_to_date', confidence: 'medium' });
        expect(offerAnalyticsProps({ trigger: 'budget_over', surface: 'row', budgetKind: 'over' }).kind).toBe('budget_over');
        expect(offerAnalyticsProps({ trigger: 'budget_ahead_of_pace', surface: 'row', budgetKind: 'ahead_of_pace' }).kind).toBe('budget_ahead_of_pace');
    });
});

describe('the sheet agrees with the hero when goals hold money back', () => {
    it('offers no plan and reports no gap when goals take all the spare money', () => {
        const all = evaluateMoneyStretch({ ...base, goalHoldPerDay: 10 });
        expect(all.cashRisk).toEqual({ kind: 'unknown', reason: 'goals_hold_all' });
        expect(buildOfferSheetModel(all)).toBeNull();
    });

    it('offers no plan when goals use up the whole budget ceiling, even with cash to spare', () => {
        const all = evaluateMoneyStretch({ ...base, cash: 2000, dailyCeiling: 10, goalHoldPerDay: 10 });
        expect(all.cashRisk).toEqual({ kind: 'unknown', reason: 'goals_hold_all' });
    });

    it('treats a ceiling under a penny the way the preview does: as nothing left', () => {
        const all = evaluateMoneyStretch({ ...base, cash: 2000, dailyCeiling: 10, goalHoldPerDay: 9.994 });
        expect(all.cashRisk).toEqual({ kind: 'unknown', reason: 'goals_hold_all' });
    });

    it('still reports a real bills shortfall when there is a goal too', () => {
        const short = evaluateMoneyStretch({ ...base, cash: 30, keptAside: 0, goalHoldPerDay: 10 });
        expect(short.cashRisk).toMatchObject({ kind: 'shortfall', gap: 30 });
    });

    it('takes the goal hold off the daily figure and shows it, and it cannot cause a shortfall', () => {
        const preview = buildStretchPreview({
            cash: 1070.63, billsBeforeEnd: 541.47, keptAside: 0, goalHold: 4.41 * 23,
            today: new Date(2026, 10, 5), moneyArrives: '2026-11-28', currencyCode: 'GBP',
        });
        expect(preview).toMatchObject({ kind: 'plan', perDay: 18.59, goalHold: 101.43 });
        const tight = buildStretchPreview({
            cash: 100, billsBeforeEnd: 100, keptAside: 0, goalHold: 50,
            today: new Date(2026, 10, 5), moneyArrives: '2026-11-28', currencyCode: 'GBP',
        });
        expect(tight).toMatchObject({ goalHold: 0 });
    });
});
