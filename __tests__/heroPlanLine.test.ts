/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The one plan line under the hero number (lib/heroPlanLine.ts, 2026-10-01): every
// branch, the priority order between them, and a few cases built from the REAL engine
// so the line can never drift from what deriveSafeToSpend + buildPlanState produce.
// Europe/London is pinned: the day labels are calendar days, and one test crosses the
// 25 Oct 2026 clock change.

import { stripIsolates } from '../lib/currencyBidi';
import {
    comebackOfferAvailable,
    comebackOverState,
    heroPlanLine,
    isMeaningfulComebackOffer,
    type HeroPlanDetail,
    type HeroPlanLineInput,
} from '../lib/heroPlanLine';
import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { buildPlanState, plannedDaysFromRows, type ComebackProgress, type SpendPlanRow } from '../lib/spendPlans';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const NOW = new Date(2026, 8, 17, 12);   // Thu 17 Sep 2026
const key = (offset: number) => dayKeyFromNumber(localDayNumber(NOW) + offset);

const detail = (over: Partial<HeroPlanDetail> = {}): HeroPlanDetail => ({
    supported: true,
    plannedToday: null,
    plansAhead: [],
    planAdjustment: 0,
    planShortfall: 0,
    comebackProgress: null,
    yesterdayBigDayResult: null,
    comebackOffer: null,
    ...over,
});

const progress = (over: Partial<ComebackProgress> = {}): ComebackProgress => ({
    started: true, dayIndex: 3, totalDays: 13, kept: 2, missed: 0, dots: [], finished: false, finishedYesterday: false, ...over,
});

const line = (over: Partial<HeroPlanLineInput> = {}) => {
    const out = heroPlanLine({ planDetail: detail(), currencyCode: 'GBP', now: NOW, ...over });
    return out ? { ...out, text: stripIsolates(out.text) } : null;
};

const OFFER = { over: 15, unplannedDaily: 8.85, normalDaily: 10 };
const COMEBACK = { id: 'cb1', daily_amount: 8.85 };

describe('heroPlanLine: nothing to say', () => {
    it('is null with no plan detail, for an unsupported user, and when nothing applies', () => {
        expect(line({ planDetail: null })).toBeNull();
        expect(line({ planDetail: undefined })).toBeNull();
        expect(line({ planDetail: detail({ supported: false, plannedToday: { date: key(0), amount: 30, id: 'p' } }) })).toBeNull();
        expect(line()).toBeNull();
    });
});

// Stress F: a label the user typed is theirs, even when it looks like one of our {tokens}.
describe('heroPlanLine: a label that looks like a token is shown verbatim', () => {
    it('planned today, the day after, and a single plan ahead keep "{amount}" / "{count}" / "$&" as typed', () => {
        const today = line({ planDetail: detail({ plannedToday: { date: key(0), amount: 30, label: '{amount}', id: 'p' } }) });
        expect(today?.text).toBe('{amount}: £30 planned for today');
        const ahead = line({ planDetail: detail({ plansAhead: [{ date: key(3), amount: 30, label: '{count} $&', id: 'p' }], planAdjustment: -1.54 }) });
        expect(ahead?.text).toBe('Saving £1.54 a day for Sun: {count} $&');
        const after = line({
            planDetail: detail({ yesterdayBigDayResult: { kind: 'under', spent: 26, diff: 4 } }),
            yesterdayBigDay: { id: 'y', label: '{diff}', amount: 30 },
        });
        expect(after?.text).toBe('{diff}: £26 of £30. £4 went back into your days.');
    });
});

describe('heroPlanLine: each line', () => {
    it('0. plans over the pool: say so, open the nearest plan', () => {
        const out = line({ planDetail: detail({ planShortfall: 12, plansAhead: [{ date: key(3), amount: 400, id: 'far' }] }) });
        expect(out).toMatchObject({
            kind: 'shortfall', target: 'plan', planId: 'far',
            text: 'Your plans are more than you have left. Tap to change them',
        });
        // Today's plan outranks the ones ahead as the one to open.
        const today = line({ planDetail: detail({
            planShortfall: 12, plannedToday: { date: key(0), amount: 400, id: 'today' },
            plansAhead: [{ date: key(3), amount: 400, id: 'far' }],
        }) });
        expect(today?.planId).toBe('today');
    });

    it('1. a comeback started today begins tomorrow, at its deal', () => {
        const out = line({
            planDetail: detail({ comebackProgress: progress({ started: false, dayIndex: 0 }), comebackOffer: OFFER }),
            activeComeback: COMEBACK,
        });
        expect(out).toMatchObject({ kind: 'comeback_pending', target: 'comeback', view: 'tracker', text: 'Comeback starts tomorrow: £8.85 a day' });
    });

    it('2. over today with no plan: the offer, with the overspend as the user would say it', () => {
        expect(line({ planDetail: detail({ comebackOffer: OFFER }) })).toMatchObject({
            kind: 'comeback_offer', target: 'comeback', view: 'offer', text: '£15 over today. See your comeback plan',
        });
        // Not whole: keeps its pence.
        expect(line({ planDetail: detail({ comebackOffer: { ...OFFER, over: 14.5 } }) })?.text).toBe('£14.50 over today. See your comeback plan');
    });

    it('2. is not offered for a few pence, nor while the plans themselves are the problem', () => {
        // £0.04 over a £10 day spread over 13 days changes nothing a day reads.
        expect(line({ planDetail: detail({ comebackOffer: { over: 0.04, unplannedDaily: 9.997, normalDaily: 10 } }) })).toBeNull();
        expect(isMeaningfulComebackOffer({ unplannedDaily: 9.997, normalDaily: 10 }, 0, 'GBP')).toBe(false);
        expect(isMeaningfulComebackOffer({ unplannedDaily: 8.85, normalDaily: 10 }, 0, 'GBP')).toBe(true);
        // Nothing left to spread is a zero state, not a deal.
        expect(isMeaningfulComebackOffer({ unplannedDaily: 0, normalDaily: 10 }, 0, 'GBP')).toBe(false);
        expect(isMeaningfulComebackOffer({ unplannedDaily: 8.85, normalDaily: 10 }, 5, 'GBP')).toBe(false);
        expect(isMeaningfulComebackOffer(null, 0, 'GBP')).toBe(false);
    });

    it('2. while a comeback is RUNNING, going over again never offers a second one: it names the day and opens the tracker', () => {
        const out = line({
            planDetail: detail({ comebackOffer: OFFER, comebackProgress: progress({ dayIndex: 3, totalDays: 13 }) }),
            activeComeback: COMEBACK,
        });
        expect(out).toMatchObject({
            kind: 'comeback_over', target: 'comeback', view: 'tracker', text: '£15 over today · Comeback: day 3 of 13',
        });
        // Keeps its pence like the offer line does.
        expect(line({
            planDetail: detail({ comebackOffer: { ...OFFER, over: 14.5 }, comebackProgress: progress({ dayIndex: 13, totalDays: 13 }) }),
            activeComeback: COMEBACK,
        })?.text).toBe('£14.50 over today · Comeback: day 13 of 13');
        // The tally withheld changes nothing here: this line never carries one.
        expect(line({
            planDetail: detail({ comebackOffer: OFFER, comebackProgress: progress({ tallyKnown: false }) }),
            activeComeback: COMEBACK,
        })?.text).toBe('£15 over today · Comeback: day 3 of 13');
    });

    it('2. a comeback that is FINISHED (not yet closed) or none at all still gets the offer; a few pence over says nothing even mid-comeback', () => {
        expect(line({ planDetail: detail({ comebackOffer: OFFER, comebackProgress: progress({ finished: true, finishedYesterday: false }) }), activeComeback: COMEBACK })?.kind)
            .toBe('comeback_offer');
        expect(line({ planDetail: detail({ comebackOffer: OFFER }), activeComeback: null })?.kind).toBe('comeback_offer');
        expect(line({
            planDetail: detail({ comebackOffer: { over: 0.04, unplannedDaily: 9.997, normalDaily: 10 }, comebackProgress: progress() }),
            activeComeback: COMEBACK,
        })?.kind).toBe('comeback_active');
    });

    it('3. a planned day: its label, its amount, opens the plan', () => {
        expect(line({ planDetail: detail({ plannedToday: { date: key(0), amount: 30, label: 'Night out', id: 'p1' } }) }))
            .toMatchObject({ kind: 'planned_today', target: 'plan', planId: 'p1', text: 'Night out: £30 planned for today' });
        expect(line({ planDetail: detail({ plannedToday: { date: key(0), amount: 32.5, label: null, id: 'p1' } }) })?.text)
            .toBe('£32.50 planned for today');
        // Blank label counts as none.
        expect(line({ planDetail: detail({ plannedToday: { date: key(0), amount: 30, label: '   ', id: 'p1' } }) })?.text)
            .toBe('£30 planned for today');
    });

    it('3. a plan with no row id (hand-built) is a statement, not a button', () => {
        expect(line({ planDetail: detail({ plannedToday: { date: key(0), amount: 30, label: 'x' } }) })).toMatchObject({ target: null });
    });

    it('4. the day after: under, over and exact read as a result, not a button', () => {
        const row = { id: 'y1', label: 'Night out', amount: 30 };
        expect(line({ yesterdayBigDay: row, planDetail: detail({ yesterdayBigDayResult: { kind: 'under', spent: 26, diff: 4 } }) }))
            .toMatchObject({ kind: 'day_after_result', target: null, text: 'Night out: £26 of £30. £4 went back into your days.' });
        expect(line({ yesterdayBigDay: row, planDetail: detail({ yesterdayBigDayResult: { kind: 'over', spent: 38, diff: 8 } }) })?.text)
            .toBe('Night out: £38, £8 over. Your other days cover it.');
        expect(line({ yesterdayBigDay: row, planDetail: detail({ yesterdayBigDayResult: { kind: 'exact', spent: 30, diff: 0 } }) })?.text)
            .toBe('Night out: £30 of £30. Right on plan.');
        // No label: "Yesterday" stands in.
        expect(line({ yesterdayBigDay: { ...row, label: null }, planDetail: detail({ yesterdayBigDayResult: { kind: 'under', spent: 26, diff: 4 } }) })?.text)
            .toBe('Yesterday: £26 of £30. £4 went back into your days.');
    });

    it('4. a manual user with nothing logged is asked, and the check-in opens with the plan\'s words', () => {
        expect(line({
            yesterdayBigDay: { id: 'y1', label: 'Night out', amount: 30 },
            planDetail: detail({ yesterdayBigDayResult: { kind: 'ask', spent: 0, diff: 0 } }),
        })).toMatchObject({ kind: 'day_after_ask', target: 'checkin', planId: 'y1', label: 'Night out', text: 'Night out: how much did it cost?' });
        expect(line({
            yesterdayBigDay: { id: 'y1', label: null, amount: 30 },
            planDetail: detail({ yesterdayBigDayResult: { kind: 'ask', spent: 0, diff: 0 } }),
        })).toMatchObject({ target: 'checkin', label: null, text: 'Yesterday: how much did it cost?' });
    });

    it('4. no row or no result for yesterday: no line', () => {
        expect(line({ planDetail: detail({ yesterdayBigDayResult: { kind: 'under', spent: 26, diff: 4 } }) })).toBeNull();
        expect(line({ yesterdayBigDay: { id: 'y1', label: null, amount: 30 } })).toBeNull();
    });

    it('5. a running comeback: day, total and the days kept once one has passed', () => {
        expect(line({ planDetail: detail({ comebackProgress: progress() }), activeComeback: COMEBACK }))
            .toMatchObject({ kind: 'comeback_active', target: 'comeback', view: 'tracker', text: 'Comeback: day 3 of 13 · 2 kept' });
        // Day one: "0 kept" would read as a failure before anything has happened.
        expect(line({ planDetail: detail({ comebackProgress: progress({ dayIndex: 1, kept: 0, missed: 0 }) }), activeComeback: COMEBACK })?.text)
            .toBe('Comeback: day 1 of 13');
        // A missed day counts as a day that passed.
        expect(line({ planDetail: detail({ comebackProgress: progress({ dayIndex: 2, kept: 0, missed: 1 }) }), activeComeback: COMEBACK })?.text)
            .toBe('Comeback: day 2 of 13 · 0 kept');
    });

    it('5. a tally the replay could not back is never printed: the day count only, and no "done" tally', () => {
        expect(line({ planDetail: detail({ comebackProgress: progress({ tallyKnown: false, kept: 0, missed: 0 }) }), activeComeback: COMEBACK })?.text)
            .toBe('Comeback: day 3 of 13');
        // Even when days "passed": the counts are withheld (0 / 0), and the text must not say "0 kept".
        expect(line({ planDetail: detail({ comebackProgress: progress({ tallyKnown: false, dayIndex: 5, kept: 0, missed: 0 }) }), activeComeback: COMEBACK })?.text)
            .toBe('Comeback: day 5 of 13');
        expect(line({ planDetail: detail({ comebackProgress: progress({ tallyKnown: false, finished: true, finishedYesterday: true, kept: 0, missed: 0, dayIndex: 13 }) }), activeComeback: COMEBACK })).toBeNull();
    });

    it('5. the morning after it ends says how it went; later it says nothing', () => {
        expect(line({ planDetail: detail({ comebackProgress: progress({ finished: true, finishedYesterday: true, kept: 11, missed: 2, dayIndex: 13 }) }), activeComeback: COMEBACK }))
            .toMatchObject({ kind: 'comeback_done', target: null, text: 'Comeback done: 11 of 13 days kept.' });
        expect(line({ planDetail: detail({ comebackProgress: progress({ finished: true, finishedYesterday: false, kept: 11, dayIndex: 13 }) }), activeComeback: COMEBACK })).toBeNull();
    });

    it('6. a coming plan: what each other day gives up, named by weekday and label', () => {
        // key(1) is Fri 18 Sep.
        expect(line({ planDetail: detail({ planAdjustment: -1.54, plansAhead: [{ date: key(1), amount: 60, label: 'Night out', id: 'p9' }] }) }))
            .toMatchObject({ kind: 'saving_for', target: 'plan', planId: 'p9', text: 'Saving £1.54 a day for Fri: Night out' });
        expect(line({ planDetail: detail({ planAdjustment: -1.5, plansAhead: [{ date: key(1), amount: 60, label: null, id: 'p9' }] }) })?.text)
            .toBe('Saving £1.50 a day for Fri');
        // More than one: a count, and the nearest plan opens.
        expect(line({ planDetail: detail({ planAdjustment: -3, plansAhead: [
            { date: key(1), amount: 60, label: 'Night out', id: 'a' }, { date: key(5), amount: 40, label: 'Trip', id: 'b' },
        ] }) })).toMatchObject({ text: 'Saving £3 a day for 2 planned days', planId: 'a' });
        // Far enough away that a weekday would be ambiguous: the date.
        // (ICU spells September "Sep" or "Sept" depending on the engine's data.)
        expect(line({ planDetail: detail({ planAdjustment: -1, plansAhead: [{ date: key(11), amount: 60, label: null, id: 'p9' }] }) })?.text)
            .toMatch(/^Saving £1 a day for 28 Sept?$/);
    });

    it('6. a plan smaller than the usual day gives the other days money: no "saving" line', () => {
        expect(line({ planDetail: detail({ planAdjustment: 0.8, plansAhead: [{ date: key(2), amount: 5, id: 'p9' }] }) })).toBeNull();
        expect(line({ planDetail: detail({ planAdjustment: 0, plansAhead: [{ date: key(2), amount: 10, id: 'p9' }] }) })).toBeNull();
    });
});

describe('comebackOfferAvailable (the rule the line, the sheet and the toast share)', () => {
    const snap = (over: Record<string, unknown> = {}, state: Record<string, unknown> = {}) => ({
        supported: true,
        currencyCode: 'GBP',
        state: {
            plannedToday: null, planShortfall: 0, comebackOffer: OFFER, activeComeback: null, comebackProgress: null, ...state,
        },
        ...over,
    });

    it('over today with money to spread and nothing in the way', () => {
        expect(comebackOfferAvailable(snap())).toBe(true);
    });

    it('not when plans are unavailable, there is no offer, or today is a planned day', () => {
        expect(comebackOfferAvailable(snap({ supported: false }))).toBe(false);
        expect(comebackOfferAvailable(snap({}, { comebackOffer: null }))).toBe(false);
        expect(comebackOfferAvailable(snap({}, { plannedToday: { date: key(0), amount: 30, id: 'p' } }))).toBe(false);
    });

    it('not for a few pence, nor while the plans themselves are the problem', () => {
        expect(comebackOfferAvailable(snap({}, { comebackOffer: { unplannedDaily: 9.997, normalDaily: 10 } }))).toBe(false);
        expect(comebackOfferAvailable(snap({}, { planShortfall: 5 }))).toBe(false);
    });

    it('not again once a comeback was started today (it begins tomorrow), nor while one is RUNNING; a finished one does not block a new offer', () => {
        expect(comebackOfferAvailable(snap({}, { activeComeback: COMEBACK, comebackProgress: { started: false, finished: false } }))).toBe(false);
        // Running: going over again must never offer a second comeback.
        expect(comebackOfferAvailable(snap({}, { activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }))).toBe(false);
        expect(comebackOfferAvailable(snap({}, { activeComeback: COMEBACK, comebackProgress: { started: true, finished: true } }))).toBe(true);
    });
});

describe('comebackOverState (offer, running or nothing: the toast reads which)', () => {
    const snap = (state: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => ({
        supported: true,
        currencyCode: 'GBP',
        state: {
            plannedToday: null, planShortfall: 0, comebackOffer: OFFER, activeComeback: null, comebackProgress: null, ...state,
        },
        ...over,
    });

    it('offer when nothing is in flight, running while a comeback runs, nothing for the rest', () => {
        expect(comebackOverState(snap())).toBe('offer');
        expect(comebackOverState(snap({ activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }))).toBe('running');
        expect(comebackOverState(snap({ activeComeback: COMEBACK, comebackProgress: { started: true, finished: true } }))).toBe('offer');
        // Started today (begins tomorrow): the hero says so, nothing re-offers it.
        expect(comebackOverState(snap({ activeComeback: COMEBACK, comebackProgress: { started: false, finished: false } }))).toBeNull();
        // The same gates as the offer: unsupported, a plan on today, plans over the pool, a few pence.
        expect(comebackOverState(snap({ activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }, { supported: false }))).toBeNull();
        expect(comebackOverState(snap({ plannedToday: { date: key(0), amount: 30, id: 'p' }, activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }))).toBeNull();
        expect(comebackOverState(snap({ planShortfall: 5, activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }))).toBeNull();
        expect(comebackOverState(snap({ comebackOffer: { unplannedDaily: 9.997, normalDaily: 10 }, activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }))).toBeNull();
        expect(comebackOverState(snap({ comebackOffer: null, activeComeback: COMEBACK, comebackProgress: { started: true, finished: false } }))).toBeNull();
    });
});

describe('heroPlanLine: priority', () => {
    const planned = { date: key(0), amount: 30, label: 'Night out', id: 'today' };
    const ahead = { date: key(3), amount: 40, label: 'Trip', id: 'ahead' };
    const everything = (over: Partial<HeroPlanDetail> = {}) => detail({
        plannedToday: planned, plansAhead: [ahead], planAdjustment: -1, comebackOffer: OFFER,
        comebackProgress: progress(), yesterdayBigDayResult: { kind: 'ask', spent: 0, diff: 0 }, ...over,
    });
    const rest = { activeComeback: COMEBACK, yesterdayBigDay: { id: 'y', label: null, amount: 30 } };

    it('walks the list top to bottom as each higher line drops out', () => {
        expect(line({ ...rest, planDetail: everything({ planShortfall: 9, comebackProgress: progress({ started: false }) }) })?.kind).toBe('shortfall');
        expect(line({ ...rest, planDetail: everything({ comebackProgress: progress({ started: false }) }) })?.kind).toBe('comeback_pending');
        // Started and over today, but today is a PLANNED day: the plan line wins (its sheet raises the amount).
        expect(line({ ...rest, planDetail: everything() })?.kind).toBe('planned_today');
        // No plan today and a comeback RUNNING: never a second offer, the tracker line wins over the day-after question.
        expect(line({ ...rest, planDetail: everything({ plannedToday: null }) })?.kind).toBe('comeback_over');
        // No plan today and no comeback running: the offer wins over the day-after question.
        expect(line({ ...rest, activeComeback: null, planDetail: everything({ plannedToday: null, comebackProgress: null }) })?.kind).toBe('comeback_offer');
        // Not over: the day-after question beats the tracker.
        expect(line({ ...rest, planDetail: everything({ plannedToday: null, comebackOffer: null }) })?.kind).toBe('day_after_ask');
        // Nothing from yesterday: the running comeback beats the plan ahead.
        expect(line({ ...rest, planDetail: everything({ plannedToday: null, comebackOffer: null, yesterdayBigDayResult: null }) })?.kind).toBe('comeback_active');
        // No comeback: the plan ahead.
        expect(line({ planDetail: everything({ plannedToday: null, comebackOffer: null, yesterdayBigDayResult: null, comebackProgress: null }) })?.kind).toBe('saving_for');
    });

    it('a finished comeback past its morning says nothing and does not hide the plan ahead', () => {
        const finishedOld = progress({ finished: true, finishedYesterday: false });
        expect(line({ activeComeback: COMEBACK, planDetail: detail({ comebackProgress: finishedOld }) })).toBeNull();
        expect(line({ activeComeback: COMEBACK, planDetail: detail({ comebackProgress: finishedOld, planAdjustment: -1, plansAhead: [ahead] }) })?.kind)
            .toBe('saving_for');
    });
});

describe('heroPlanLine: built from the real engine', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    };
    const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour);
    const dayKey = (k: number) => dayKeyFromNumber(localDayNumber(day(k)));
    const derive = (k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12) => deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(k, hour), ...over,
    });
    const row = (over: Partial<SpendPlanRow>): SpendPlanRow => ({
        id: 'r', kind: 'big_day', day: dayKey(17), ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
        label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...over,
    });
    const fromEngine = (k: number, rows: SpendPlanRow[], transactions: SafeToSpendTxn[] = [], hasLinkedCash = false, hour = 12) => {
        const result = derive(k, { transactions, plannedDays: plannedDaysFromRows(rows, 'GBP') }, hour);
        const state = buildPlanState({ result, rows, transactions, subscriptions: [], homeCurrency: 'GBP', hasLinkedCash, now: day(k, hour) });
        const { rows: _rows, activeComeback, yesterdayBigDay, ...planDetail } = state;
        return heroPlanLine({ planDetail, activeComeback, yesterdayBigDay, currencyCode: 'GBP', now: day(k, hour) });
    };

    it('a plan for today and a plan for later read as the spec says', () => {
        // 18 Sep, £30 a day, 13 days left (pool £390). Today £60.
        expect(stripIsolates(fromEngine(17, [row({ day: dayKey(17) })])?.text ?? '')).toBe('Night out: £60 planned for today');
        // From the day before: each of the 13 other days pays £2.50 towards it.
        const before = fromEngine(16, [row({ day: dayKey(19), amount: 60 })]);
        expect(before?.kind).toBe('saving_for');
        expect(stripIsolates(before?.text ?? '')).toMatch(/^Saving £2\.\d\d a day for \w{3}: Night out$/);
    });

    it('overspending a plain day offers the comeback; the same spend on a planned day shows the plan', () => {
        const spendFood = (k: number, amount: number, hour = 12): SafeToSpendTxn => ({ amount: -amount, category: 'Food', created_at: day(k, hour) });
        const over = fromEngine(17, [], [spendFood(17, 45)]);
        expect(over).toMatchObject({ kind: 'comeback_offer', target: 'comeback', view: 'offer' });
        expect(stripIsolates(over?.text ?? '')).toMatch(/^£\d+(\.\d\d)? over today\. See your comeback plan$/);
        expect(fromEngine(17, [row({ day: dayKey(17), amount: 40 })], [spendFood(17, 45)])?.kind).toBe('planned_today');
    });

    it('overspending again DURING a running comeback never offers a second one: the tracker line', () => {
        const spendFood = (k: number, amount: number, hour = 12): SafeToSpendTxn => ({ amount: -amount, category: 'Food', created_at: day(k, hour) });
        // The comeback started on day 17 (18 Sep) and runs to payday; the user is over on day 19.
        const comeback = row({ id: 'cb', kind: 'comeback', day: dayKey(17), ends_on: dayKey(29), amount: 15, daily_amount: 28, label: null });
        const out = fromEngine(19, [comeback], [spendFood(19, 70)]);
        expect(out).toMatchObject({ kind: 'comeback_over', target: 'comeback', view: 'tracker' });
        expect(stripIsolates(out?.text ?? '')).toMatch(/^£\d+(\.\d\d)? over today · Comeback: day 3 of 13$/);
    });

    it('the morning after: what went back, or the question for a manual user', () => {
        const rows = [row({ day: dayKey(16), amount: 40 })];
        const spend = (k: number, amount: number): SafeToSpendTxn => ({ amount: -amount, category: 'Food', created_at: day(k, 22) });
        expect(stripIsolates(fromEngine(17, rows, [spend(16, 31)], false, 9)?.text ?? '')).toBe('Night out: £31 of £40. £9 went back into your days.');
        expect(fromEngine(17, rows, [], false, 9)).toMatchObject({ kind: 'day_after_ask', target: 'checkin', planId: 'r' });
        // A linked bank account really did see £0 spent.
        expect(fromEngine(17, rows, [], true, 9)?.kind).toBe('day_after_result');
    });
});
