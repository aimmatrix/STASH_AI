import {
    assessBudgetPace,
    assessCashRisk,
    buildStretchPreview,
    decideOffer,
    periodKeyFor,
    type BudgetPaceAssessment,
    type CashRisk,
    type OfferHistoryRecord,
    type OfferState,
} from '../lib/moneyStretch';

const today = new Date(2026, 10, 5, 12, 0);
const DAY = 24 * 60 * 60 * 1000;
const NOW = today.getTime();
const KEY_A = 'cash:2026-11-19';
const KEY_B = 'cash:2026-12-03';

const pace = { known: true as const, perDay: 14, perDayMinor: 1400, coveredDays: 14, windowDays: 14, longestCoveredRun: 14, totalSpent: 196 };
const mk = (cash: number, bills: number, kept: number, p: Parameters<typeof assessCashRisk>[0]['pace'] = pace): CashRisk => {
    const preview = buildStretchPreview({ cash, billsBeforeEnd: bills, keptAside: kept, today, moneyArrives: '2026-11-19', currencyCode: 'GBP' });
    return assessCashRisk({ preview, pace: p, cashFresh: true, today, moneyArrives: '2026-11-19', bills: [{ date: '2026-11-07', amount: bills }] });
};
const AT_RISK = mk(240, 60, 40);
const SHORTFALL = mk(50, 60, 40);
const UNKNOWN_WITH_PLAN = mk(240, 60, 40, { known: false, reason: 'not_enough_coverage', coveredDays: 2, longestCoveredRun: 2 });
const OK: CashRisk = { kind: 'ok' };
const BUDGET: BudgetPaceAssessment = assessBudgetPace(
    [{ category: 'Food', weeklyLimit: 50, weeklySpent: 40 }], new Date(2026, 10, 4, 12));

const base = (over: Partial<OfferState> = {}): OfferState => ({
    cashRisk: AT_RISK, budgetPace: null, activeStretch: false, comebackActive: false, isOnline: true,
    isLoading: false, figureUnavailable: false, anotherSheetOpen: false, periodKey: KEY_A, now: NOW, history: [], ...over,
});
const rec = (type: OfferHistoryRecord['type'], at: number, periodKey = KEY_A, surface?: OfferHistoryRecord['surface']): OfferHistoryRecord =>
    ({ type, at, periodKey, ...(surface ? { surface } : {}) });

describe('fixtures sanity', () => {
    it('are the kinds the tests name', () => {
        expect(AT_RISK.kind).toBe('at_risk');
        expect(SHORTFALL.kind).toBe('shortfall');
        expect(UNKNOWN_WITH_PLAN).toMatchObject({ kind: 'unknown', reason: 'pace_unknown' });
        expect(BUDGET.top?.kind).toBe('ahead_of_pace');
    });
});

describe('decideOffer: what shows', () => {
    it('an at_risk cash position gets the automatic sheet', () => {
        expect(decideOffer(base())).toMatchObject({ show: 'sheet', reason: 'cash_at_risk', periodKey: KEY_A });
    });

    it('a shortfall gets the sheet when allowed', () => {
        expect(decideOffer(base({ cashRisk: SHORTFALL }))).toMatchObject({ show: 'sheet', reason: 'cash_shortfall' });
    });

    it('ok cash and no budget flag shows nothing', () => {
        expect(decideOffer(base({ cashRisk: OK }))).toEqual({ show: 'none', suppressedBy: 'nothing_to_offer' });
    });

    it('a budget flag is a quiet row, never a sheet', () => {
        expect(decideOffer(base({ cashRisk: OK, budgetPace: BUDGET, budgetPeriodKey: 'budget:week:2026-11-02' })))
            .toMatchObject({ show: 'row', reason: 'budget_ahead_of_pace' });
    });

    it('unknown pace with a preview is a quiet "plan to date" row', () => {
        expect(decideOffer(base({ cashRisk: UNKNOWN_WITH_PLAN }))).toMatchObject({ show: 'row', reason: 'plan_to_date' });
        expect(decideOffer(base({ cashRisk: { kind: 'unknown', reason: 'stale_cash' } })))
            .toEqual({ show: 'none', suppressedBy: 'nothing_to_offer' });
    });

    it('simultaneous reasons merge into ONE sheet', () => {
        const d = decideOffer(base({ budgetPace: BUDGET, budgetPeriodKey: 'budget:week:2026-11-02' }));
        expect(d).toMatchObject({ show: 'sheet', reason: 'cash_at_risk' });
        if (d.show === 'sheet') expect(d.merged).toEqual(['cash_at_risk', 'budget_ahead_of_pace']);
    });

    it('a dismissed budget row stays dismissed for its period', () => {
        const key = 'budget:week:2026-11-02';
        const d = decideOffer(base({ cashRisk: OK, budgetPace: BUDGET, budgetPeriodKey: key, history: [rec('dismissed', NOW - 1000, key, 'row')] }));
        expect(d).toEqual({ show: 'none', suppressedBy: 'nothing_to_offer' });
        const next = decideOffer(base({ cashRisk: OK, budgetPace: BUDGET, budgetPeriodKey: 'budget:week:2026-11-09', history: [rec('dismissed', NOW - 1000, key, 'row')] }));
        expect(next.show).toBe('row');
    });
});

describe('decideOffer: caps', () => {
    it('Not now suppresses that period; a new period (after the 7-day cap) gets a sheet again', () => {
        const shown = NOW - 10 * DAY;
        const history = [rec('dismissed', shown + 1000), rec('shown', shown)];
        expect(decideOffer(base({ history }))).toEqual({ show: 'none', suppressedBy: 'dismissed_this_period' });
        expect(decideOffer(base({ history, periodKey: KEY_B }))).toMatchObject({ show: 'sheet', periodKey: KEY_B });
    });

    it('rolling 7-day cap: a sheet 6 days ago blocks a new period; 7 days ago does not', () => {
        const recent = [rec('shown', NOW - 6 * DAY, KEY_A), rec('dismissed', NOW - 6 * DAY + 1, KEY_A)];
        expect(decideOffer(base({ history: recent, periodKey: KEY_B }))).toEqual({ show: 'none', suppressedBy: 'weekly_cap' });
        const edge = [rec('shown', NOW - 7 * DAY, KEY_A), rec('dismissed', NOW - 7 * DAY + 1, KEY_A)];
        expect(decideOffer(base({ history: edge, periodKey: KEY_B })).show).toBe('sheet');
    });

    it('a date edit (new period key) cannot bypass the cap', () => {
        expect(decideOffer(base({ history: [rec('shown', NOW - DAY, KEY_A)], periodKey: KEY_B })))
            .toEqual({ show: 'none', suppressedBy: 'weekly_cap' });
    });

    it('one automatic sheet per period: shown once means not again', () => {
        expect(decideOffer(base({ history: [rec('shown', NOW - 20 * DAY)] }))).toEqual({ show: 'none', suppressedBy: 'already_shown_this_period' });
    });

    it('an accepted period stays quiet', () => {
        expect(decideOffer(base({ history: [rec('accepted', NOW - DAY)] }))).toEqual({ show: 'none', suppressedBy: 'accepted_this_period' });
    });

    it('row-surface events do not count toward the sheet cap', () => {
        expect(decideOffer(base({ history: [rec('shown', NOW - DAY, 'budget:week:2026-11-02', 'row')], periodKey: KEY_B })).show).toBe('sheet');
    });
});

describe('decideOffer: suppressors', () => {
    it.each([
        ['activeStretch', { activeStretch: true }, 'active_stretch'],
        ['comebackActive', { comebackActive: true }, 'comeback_active'],
        ['offline', { isOnline: false }, 'offline'],
        ['loading', { isLoading: true }, 'loading'],
        ['figureUnavailable', { figureUnavailable: true }, 'figure_unavailable'],
        ['history not loaded', { history: null }, 'history_unavailable'],
    ] as const)('%s shows nothing, not even a shortfall row', (_n, over, why) => {
        for (const cashRisk of [AT_RISK, SHORTFALL, UNKNOWN_WITH_PLAN]) {
            expect(decideOffer(base({ ...over, cashRisk, budgetPace: BUDGET }))).toEqual({ show: 'none', suppressedBy: why });
        }
    });

    it('another sheet open: shortfall stays a row, at_risk waits quietly', () => {
        expect(decideOffer(base({ anotherSheetOpen: true, cashRisk: SHORTFALL }))).toMatchObject({ show: 'row', reason: 'cash_shortfall' });
        expect(decideOffer(base({ anotherSheetOpen: true }))).toEqual({ show: 'none', suppressedBy: 'another_sheet_open' });
    });

    it('a shortfall whose sheet was dismissed or capped still shows a row', () => {
        expect(decideOffer(base({ cashRisk: SHORTFALL, history: [rec('shown', NOW - DAY), rec('dismissed', NOW - DAY)] })))
            .toMatchObject({ show: 'row', reason: 'cash_shortfall' });
        expect(decideOffer(base({ cashRisk: SHORTFALL, history: [rec('shown', NOW - DAY, KEY_B)] })))
            .toMatchObject({ show: 'row', reason: 'cash_shortfall' });
    });

    it('a suppressed at_risk sheet still lets a budget review row show', () => {
        const d = decideOffer(base({ budgetPace: BUDGET, budgetPeriodKey: 'budget:week:2026-11-02', history: [rec('shown', NOW - DAY)] }));
        expect(d).toMatchObject({ show: 'row', reason: 'budget_ahead_of_pace', merged: ['budget_ahead_of_pace'] });
    });

    it('no period key means no sheet', () => {
        expect(decideOffer(base({ periodKey: null }))).toEqual({ show: 'none', suppressedBy: 'no_period' });
    });
});

describe('periodKeyFor', () => {
    it('keys the cash period by money date', () => {
        expect(periodKeyFor({ kind: 'cash', moneyArrives: new Date(2026, 10, 19) })).toBe('cash:2026-11-19');
        expect(periodKeyFor({ kind: 'cash', moneyArrives: '2026-11-19' })).toBe('cash:2026-11-19');
        expect(periodKeyFor({ kind: 'cash', moneyArrives: 'junk' })).toBeNull();
    });

    it('keys the budget period by week (Monday) or month start', () => {
        expect(periodKeyFor({ kind: 'budget', period: 'week', today: new Date(2026, 10, 4, 12) })).toBe('budget:week:2026-11-02');
        expect(periodKeyFor({ kind: 'budget', period: 'week', today: new Date(2026, 10, 8, 23) })).toBe('budget:week:2026-11-02');
        expect(periodKeyFor({ kind: 'budget', period: 'month', today: new Date(2026, 10, 18) })).toBe('budget:month:2026-11-01');
    });
});
