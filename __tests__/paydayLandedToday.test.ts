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
 * paid on the preceding working day; either that day or the nominal one counts,
 * so toggling the setting on payday cannot hide the credit. Local calendar days
 * throughout, in Europe/London so the October clock change is exercised.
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

    it('a marker of yesterday or a later working day: no', () => {
        expect(creditedPaydayLandedToday(row('2026-09-24'), at(2026, 9, 25))).toBe(false); // Thu, seen on Fri
        expect(creditedPaydayLandedToday(row('2026-09-28'), at(2026, 9, 25))).toBe(false); // Mon, seen on the Fri before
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

describe('a payday paid on its nominal day or the working day before, whatever working_days_only says now', () => {
    // Sat 24 Oct 2026 is the nominal payday (what the marker stores). Under
    // working_days_only it is paid on Fri 23 Oct. The credit stamps the run day.
    const fri = '2026-10-23T08:00:00.000Z'; // a Friday run
    const sat = '2026-10-24T09:00:00.000Z'; // a Saturday run (BST)
    const credited = (marker: string, ranAt: string, wdo?: boolean) =>
        row(marker, { last_income_processed_at: ranAt, ...(wdo === undefined ? {} : { working_days_only: wdo }) });

    it.each([true, false, undefined])(
        'credited on the Friday (nominal Saturday): landed on the Friday, with working_days_only %p now',
        (wdo) => {
            expect(creditedPaydayLandedToday(credited('2026-10-24', fri, wdo), at(2026, 10, 23, 10))).toBe(true);
        },
    );

    it.each([true, false, undefined])(
        'the day after, the Saturday (nominal date, run day Friday): not landed today, with working_days_only %p',
        (wdo) => {
            expect(creditedPaydayLandedToday(credited('2026-10-24', fri, wdo), at(2026, 10, 24, 10))).toBe(false);
        },
    );

    it.each([true, false, undefined])(
        'credited on the Saturday itself (setting off then, on now): landed on the Saturday, with working_days_only %p',
        (wdo) => {
            expect(creditedPaydayLandedToday(credited('2026-10-24', sat, wdo), at(2026, 10, 24, 10))).toBe(true);
        },
    );

    it('a Sunday payday credited on the Friday: landed on the Friday, not on the Sunday', () => {
        expect(creditedPaydayLandedToday(credited('2026-10-25', fri), at(2026, 10, 23, 10))).toBe(true);
        expect(creditedPaydayLandedToday(credited('2026-10-25', fri), at(2026, 10, 25, 10))).toBe(false);
    });

    it('a day with no matching credit shows nothing: before it, after it, a weekday later', () => {
        for (const day of [21, 22, 26, 27, 30]) {
            expect(creditedPaydayLandedToday(credited('2026-10-24', fri), at(2026, 10, day, 10))).toBe(false);
            expect(creditedPaydayLandedToday(credited('2026-10-24', sat), at(2026, 10, day, 10))).toBe(false);
        }
    });

    it('a weekday payday is unchanged by the setting', () => {
        expect(creditedPaydayLandedToday(credited('2026-10-23', fri, true), at(2026, 10, 23, 10))).toBe(true);
        expect(creditedPaydayLandedToday(credited('2026-10-23', fri, false), at(2026, 10, 23, 10))).toBe(true);
        expect(creditedPaydayLandedToday(credited('2026-10-23', fri), at(2026, 10, 24, 10))).toBe(false);
    });

    it('the run day is a local day (a Friday-night run that is already Saturday in UTC is still Friday)', () => {
        // 23:30 BST on Fri 23 Oct is 22:30Z, the same day; 00:30 BST on Sat 24 Oct is 23:30Z on the 23rd.
        expect(creditedPaydayLandedToday(credited('2026-10-24', '2026-10-24T23:30:00.000Z'), at(2026, 10, 25, 10))).toBe(false);
        expect(creditedPaydayLandedToday(credited('2026-10-24', '2026-10-23T23:30:00.000Z'), at(2026, 10, 24, 10))).toBe(true);
    });

    it('no run day on the row: the nominal / shifted rule stands alone', () => {
        expect(creditedPaydayLandedToday(row('2026-10-24'), at(2026, 10, 23, 10))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-10-24'), at(2026, 10, 24, 10))).toBe(true);
        expect(creditedPaydayLandedToday(row('2026-10-24'), at(2026, 10, 26, 10))).toBe(false);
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
