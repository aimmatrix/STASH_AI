/**
 * Shared cases for utils/payCycle.ts parseStoredDate, run once per time zone
 * (each zone is a separate test file pinned by tzJestEnvironment.js — a zone
 * cannot change inside one file). Expectations are the LOCAL calendar day of the
 * instant, except date-only strings and exact UTC midnight, which are the day
 * they spell in every zone.
 */
import { getPayCycle, parseStoredDate } from '../../utils/payCycle';

const iso = (x: Date | null) =>
    x
        ? `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
        : null;

export function registerParseStoredDateCases(zone: string, expected: {
    /** '2026-07-19T23:00:00+00:00' */
    julyBstMidnightUtcForm: string;
    /** '2026-07-20T00:00:00+01:00' */
    plusOneMidnightForm: string;
}) {
    describe(`parseStoredDate in ${zone}`, () => {
        it('the zone really is active (a test that silently runs in UTC proves nothing)', () => {
            expect(process.env.TZ).toBeDefined();
            const offsetJuly = new Date(2026, 6, 20, 12).getTimezoneOffset();
            const offsets: Record<string, number> = {
                'Europe/London': -60,
                'Africa/Lagos': -60,
                'America/New_York': 240,
                'Pacific/Auckland': -720,
            };
            expect(offsetJuly).toBe(offsets[zone]);
        });

        it('date-only strings are the day they spell', () => {
            expect(iso(parseStoredDate('2026-10-01'))).toBe('2026-10-01');
            expect(iso(parseStoredDate('2026-12-31'))).toBe('2026-12-31');
        });

        it('exact UTC midnight is the day it spells, in every zone', () => {
            for (const v of ['2026-10-01T00:00:00Z', '2026-10-01T00:00:00.000Z', '2026-10-01T00:00:00+00:00', '2026-10-01 00:00:00+00', '2026-10-01T00:00:00']) {
                expect(iso(parseStoredDate(v))).toBe('2026-10-01');
            }
        });

        it('a non-midnight timestamptz is the LOCAL day of that instant (a BST midnight stored as 23:00Z)', () => {
            expect(iso(parseStoredDate('2026-07-19T23:00:00+00:00'))).toBe(expected.julyBstMidnightUtcForm);
            expect(iso(parseStoredDate('2026-07-19 23:00:00+00'))).toBe(expected.julyBstMidnightUtcForm);
            expect(iso(parseStoredDate('2026-07-19T23:00:00Z'))).toBe(expected.julyBstMidnightUtcForm);
            expect(iso(parseStoredDate('2026-07-20T00:00:00+01:00'))).toBe(expected.plusOneMidnightForm);
        });

        it('invalid input is null, never an Invalid Date', () => {
            expect(parseStoredDate('not a date')).toBeNull();
            expect(parseStoredDate('')).toBeNull();
            expect(parseStoredDate(null)).toBeNull();
            expect(parseStoredDate(new Date(NaN))).toBeNull();
        });

        it('a weekly working-days user whose Monday anchor is stored as a local-midnight timestamptz is paid MONDAY, not the Friday before', () => {
            // Monday 5 Oct 2026 local midnight (BST) = 2026-10-04T23:00:00+00:00.
            const profile = { pay_frequency: 'weekly', working_days_only: true, next_payday: '2026-10-04T23:00:00+00:00' };
            const cycle = getPayCycle(profile, new Date(2026, 9, 1, 12));
            // Only zones where that instant IS Monday 5 Oct locally (London, Lagos).
            if (iso(parseStoredDate(profile.next_payday)) === '2026-10-05') {
                expect(iso(cycle.nextPayday)).toBe('2026-10-05');
                expect(cycle.daysRemaining).toBe(4);
            } else {
                expect(iso(parseStoredDate(profile.next_payday))).toBe('2026-10-04');
            }
        });
    });
}
