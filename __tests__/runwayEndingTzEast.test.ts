/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Pacific/Kiritimati"}
 */
// End-date boundaries in the user's LOCAL calendar, far EAST of Greenwich.
// Jest runs in UTC, so this file sets its own zone (tzJestEnvironment) (the Math.ceil / UTC-parse
// class of bug only shows when local and UTC dates differ).

import { computeRunwayState, hasBalanceConfirmationNearEnd, type RunwayRecord, type RunwayTxn } from '../lib/runway';

const runway: RunwayRecord = {
    id: 'rw-east', user_id: 'u', starting_amount: 100, currency: 'GBP',
    start_date: '2026-07-05', end_date: '2026-07-09', status: 'active', outcome: null, topups: [],
};
const at = (y: number, m1: number, d: number, h = 12, min = 0) => new Date(y, m1 - 1, d, h, min, 0, 0);
const everyDay = (): RunwayTxn[] =>
    [5, 6, 7, 8, 9].map(d => ({ id: `t${d}`, amount: -10, category: 'Food', created_at: at(2026, 7, d).toISOString() }));

describe('end-date boundary, UTC+14', () => {
    it('really runs in a zone whose local date differs from UTC', () => {
        const lateOnEndDate = at(2026, 7, 9, 23, 30);
        expect(lateOnEndDate.getTimezoneOffset()).toBe(-840);
        const afterMidnight = at(2026, 7, 10, 0, 30);
        // 00:30 on the 10th local is still the 9th in UTC: a UTC-based check would count it.
        expect(afterMidnight.toISOString().slice(0, 10)).toBe('2026-07-09');
    });

    it('counts a check-in at 23:30 local on the end date', () => {
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 9, 23, 30)])).toBe(true);
    });

    it('counts a check-in at 00:30 local the day AFTER the end date (window is end+3)', () => {
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 10, 0, 30)])).toBe(true);
    });

    it('window edges are local days: 23:30 on end+3 counts, 00:30 on end+4 does not', () => {
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 12, 23, 30)])).toBe(true);
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 13, 0, 30)])).toBe(false);
    });

    it('window start is a local day too: 00:30 the day before counts, 23:30 two days before does not', () => {
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 8, 0, 30)])).toBe(true);
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 7, 23, 30)])).toBe(false);
    });

    it('is not expired on the end date, expired the next local day', () => {
        const onEnd = computeRunwayState({ runway, transactions: everyDay(), now: at(2026, 7, 9, 23, 30) });
        expect(onEnd.isExpired).toBe(false);
        expect(onEnd.pendingOutcome).toBeNull();
        const next = computeRunwayState({
            runway, transactions: everyDay(), now: at(2026, 7, 10, 0, 30),
            balanceCheckIns: [at(2026, 7, 9, 23, 30)],
        });
        expect(next.isExpired).toBe(true);
        expect(next.pendingOutcome).toBe('made_it');
    });
});
