/**
 * lib/homeAllowanceMemo: the cheap precondition in front of the toast's plan
 * snapshot. It may only ever say "cannot take today over" when that is certain;
 * every doubt must read as "may", so the over-today case loads exactly as before.
 */
import {
    HOME_ALLOWANCE_NOTE_MAX_AGE_MS,
    loggedExpenseMayTakeTodayOver,
    rememberHomeAllowance,
    resetHomeAllowanceMemo,
    type HomeAllowanceNote,
} from '../lib/homeAllowanceMemo';

const NOON = new Date(2026, 9, 5, 12, 0, 0).getTime();
const MIN = 60_000;

const note = (over: Partial<HomeAllowanceNote> = {}): HomeAllowanceNote => ({
    userId: 'u1',
    startedAt: NOON - MIN,
    dailyAllowance: 20,
    todaySpending: 5,
    currencySymbol: '£',
    isStretchMode: false,
    ...over,
});

const ask = (over: Partial<Parameters<typeof loggedExpenseMayTakeTodayOver>[0]> = {}) =>
    loggedExpenseMayTakeTodayOver({ userId: 'u1', amount: 3, currencySymbol: '£', now: NOON, ...over });

beforeEach(() => resetHomeAllowanceMemo());

describe('loggedExpenseMayTakeTodayOver', () => {
    it('says it cannot when the spend still leaves today strictly under its allowance', () => {
        rememberHomeAllowance(note());
        expect(ask({ amount: 3 })).toBe(false); // 5 + 3 < 20
        resetHomeAllowanceMemo();
        rememberHomeAllowance(note());
        expect(ask({ amount: 14.99 })).toBe(false); // 19.99 < 20
    });

    it('says it may when the spend reaches or passes the allowance (the over-today case)', () => {
        rememberHomeAllowance(note());
        expect(ask({ amount: 15 })).toBe(true); // 20 is not strictly under 20
        resetHomeAllowanceMemo();
        rememberHomeAllowance(note({ todaySpending: 25 })); // already over
        expect(ask({ amount: 1 })).toBe(true);
        resetHomeAllowanceMemo();
        rememberHomeAllowance(note());
        expect(ask({ amount: 400 })).toBe(true);
    });

    it('says it may with no note at all (first log after launch)', () => {
        expect(ask()).toBe(true);
    });

    it('says it may for another account\'s note', () => {
        rememberHomeAllowance(note({ userId: 'u2' }));
        expect(ask()).toBe(true);
    });

    it('says it may for a note from another local day', () => {
        rememberHomeAllowance(note({ startedAt: new Date(2026, 9, 4, 23, 59, 0).getTime() }));
        expect(ask({ now: new Date(2026, 9, 5, 0, 1, 0).getTime() })).toBe(true);
    });

    it('says it may for an old note, and trusts one just inside the limit', () => {
        rememberHomeAllowance(note({ startedAt: NOON - HOME_ALLOWANCE_NOTE_MAX_AGE_MS - 1 }));
        expect(ask()).toBe(true);
        resetHomeAllowanceMemo();
        rememberHomeAllowance(note({ startedAt: NOON - HOME_ALLOWANCE_NOTE_MAX_AGE_MS }));
        expect(ask()).toBe(false);
    });

    it('says it may for a different currency (the amount is not comparable)', () => {
        rememberHomeAllowance(note({ currencySymbol: '$' }));
        expect(ask()).toBe(true);
    });

    it('says it may for non-finite figures', () => {
        rememberHomeAllowance(note({ dailyAllowance: NaN }));
        expect(ask()).toBe(true);
        resetHomeAllowanceMemo();
        rememberHomeAllowance(note());
        expect(ask({ amount: NaN })).toBe(true);
    });

    it('never offers a comeback in stretch mode, so it can skip however much is spent', () => {
        rememberHomeAllowance(note({ isStretchMode: true, dailyAllowance: 1, todaySpending: 50 }));
        expect(ask({ amount: 500 })).toBe(false);
    });

    describe('a second log before the dashboard re-read', () => {
        it('is not trusted: the note cannot include the first expense, so today\'s spend is short by it', () => {
            rememberHomeAllowance(note({ startedAt: NOON - MIN }));
            expect(ask({ now: NOON, amount: 3 })).toBe(false); // first log: fine
            // second log 5 s later; no fetch has started since the first one was announced
            expect(ask({ now: NOON + 5_000, amount: 3 })).toBe(true);
        });

        it('is trusted again once a fetch that started after the first log has been noted', () => {
            rememberHomeAllowance(note({ startedAt: NOON - MIN }));
            expect(ask({ now: NOON, amount: 3 })).toBe(false);
            rememberHomeAllowance(note({ startedAt: NOON + 2_000, todaySpending: 8 })); // includes the first
            expect(ask({ now: NOON + 5_000, amount: 3 })).toBe(false); // 8 + 3 < 20
            // ...and still says "may" once the second pushes it over
            rememberHomeAllowance(note({ startedAt: NOON + 6_000, todaySpending: 18 }));
            expect(ask({ now: NOON + 9_000, amount: 3 })).toBe(true);
        });
    });
});
