/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */
/**
 * lib/paydayMarker.ts creditedPaydayLandedToday: did a credited payday land
 * TODAY? Read off profiles.last_credited_payday, never off the day the income
 * processor happened to run (live, 1 Oct 2026: opening the app credited the
 * missed 25 Sep payday and the Audit tab said "landed today").
 *
 * The marker is the NOMINAL payday; a working-days-only payday on a weekend is
 * paid on the preceding working day, so the paid day is compared. Local calendar
 * days throughout, in Europe/London so the October clock change is exercised.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { CREDITED_MARKER_COLUMN, creditedPaydayLandedToday } from '../lib/paydayMarker';

const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min, 0);
const row = (marker: unknown, extra: Record<string, unknown> = {}) => ({ [CREDITED_MARKER_COLUMN]: marker, ...extra });

it('runs in London (the clock-change cases below mean something)', () => {
    expect((global as any).__TEST_TZ__).toBe('Europe/London');
    expect(at(2026, 10, 25, 12).getTimezoneOffset()).toBe(0);
    expect(at(2026, 10, 24, 12).getTimezoneOffset()).toBe(-60);
});

it('names the column the migration added', () => {
    expect(CREDITED_MARKER_COLUMN).toBe('last_credited_payday');
});

describe('landed today', () => {
    it("a marker of today's date: yes, whatever time it is", () => {
        expect(creditedPaydayLandedToday(row('2026-09-25'), at(2026, 9, 25, 0, 1))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-09-25'), at(2026, 9, 25, 23, 59))).toBe(true);
    });

    it("the owner's case: the 25 Sep payday seen on 1 Oct is not today's", () => {
        expect(creditedPaydayLandedToday(row('2026-09-25'), at(2026, 10, 1, 0, 36))).toBe(false);
    });

    it('a marker of yesterday or tomorrow: no', () => {
        expect(creditedPaydayLandedToday(row('2026-09-24'), at(2026, 9, 25))).toBe(false);
        expect(creditedPaydayLandedToday(row('2026-09-26'), at(2026, 9, 25))).toBe(false);
    });

    it('the clock-change day compares calendar days, not 24-hour spans', () => {
        // Sun 25 Oct 2026 is 25 hours long in London.
        expect(creditedPaydayLandedToday(row('2026-10-25'), at(2026, 10, 25, 0, 30))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-10-25'), at(2026, 10, 25, 23, 30))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-10-24'), at(2026, 10, 25, 0, 30))).toBe(false);
        expect(creditedPaydayLandedToday(row('2026-10-25'), at(2026, 10, 26, 0, 30))).toBe(false);
    });

    it('a marker stored as a timestamp resolves to its local day', () => {
        // 23:00Z on 24 Oct is 00:00 on the 25th (BST, one hour ahead).
        expect(creditedPaydayLandedToday(row('2026-10-24T23:00:00+00:00'), at(2026, 10, 25, 9))).toBe(true);
    });
});

describe('working days only: the PAID day is compared, not the nominal one', () => {
    // Sat 24 Oct 2026 is the nominal payday, paid on Fri 23 Oct.
    const wdo = (marker: string) => row(marker, { working_days_only: true });

    it('on the Friday it was paid: yes (the marker is the Saturday)', () => {
        expect(creditedPaydayLandedToday(wdo('2026-10-24'), at(2026, 10, 23, 9))).toBe(true);
    });

    it('on the Saturday it was nominally due: no, it was paid the day before', () => {
        expect(creditedPaydayLandedToday(wdo('2026-10-24'), at(2026, 10, 24, 9))).toBe(false);
    });

    it('a Sunday payday is paid on the Friday', () => {
        expect(creditedPaydayLandedToday(wdo('2026-10-25'), at(2026, 10, 23, 9))).toBe(true);
        expect(creditedPaydayLandedToday(wdo('2026-10-25'), at(2026, 10, 25, 9))).toBe(false);
    });

    it('a weekday payday is unchanged, and without the flag the nominal day is the paid day', () => {
        expect(creditedPaydayLandedToday(wdo('2026-10-23'), at(2026, 10, 23, 9))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-10-24', { working_days_only: false }), at(2026, 10, 24, 9))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-10-24', { working_days_only: false }), at(2026, 10, 23, 9))).toBe(false);
    });
});

describe('what the row does not say', () => {
    it('a row without the marker column: null, so the caller can use its own rule', () => {
        expect(creditedPaydayLandedToday({ next_payday: '2026-10-25' }, at(2026, 10, 25))).toBeNull();
        expect(creditedPaydayLandedToday(null, at(2026, 10, 25))).toBeNull();
        expect(creditedPaydayLandedToday(undefined, at(2026, 10, 25))).toBeNull();
    });

    it('a marker column that is empty (never credited since it existed): no payday landed', () => {
        expect(creditedPaydayLandedToday(row(null), at(2026, 10, 25))).toBe(false);
        expect(creditedPaydayLandedToday(row(''), at(2026, 10, 25))).toBe(false);
        expect(creditedPaydayLandedToday(row('not a date'), at(2026, 10, 25))).toBe(false);
    });
});
