/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

/**
 * A stored next_payday one day BEFORE pay_day's intended day (real prod user:
 * monthly, pay_day 11, next_payday 10 Oct 2026) is accepted by getPayCycle as
 * "the 11th, a day early" while it is still ahead. Once today WAS the anchor, the
 * lapsed-disagreeing-anchor rule used a DIFFERENT predicate (exact agreement) and
 * cut a 1-day cycle 10 -> 11 Oct whose headline was the whole wallet. Both rules
 * now use the same predicate (matchedNominalMonth). Server copy in lockstep.
 *
 * Also pins the write side of the same-month pay_day edit
 * (resolveNextPaydayForSave with a marker) and the cycle's view of it.
 */

import fs from 'fs';
import path from 'path';
import { transformSync } from '@babel/core';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { getPayCycle, resolveNextPaydayForSave, parseStoredDate } from '../utils/payCycle';

const SERVER_PATH = path.join(__dirname, '..', 'supabase', 'functions', 'cashflow-summary', 'index.ts');
function loadServer() {
    const source = fs
        .readFileSync(SERVER_PATH, 'utf8')
        .replace(/import\s*\{[^}]*\}\s*from\s*'\.\.\/_shared\/auth\.ts';/, 'const AuthError = class {}; const authErrorResponse = () => null; const requireAuthenticatedUser = () => null;');
    const compiled = transformSync(source, {
        filename: 'cashflow-summary.ts',
        presets: [[require.resolve('@babel/preset-typescript'), { onlyRemoveTypeImports: false }]],
        plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
        configFile: false,
        babelrc: false,
    })!.code!;
    return new Function('Deno', 'exports', `${compiled}\nreturn { getPayCycle };`)(
        { serve: () => undefined, env: { get: () => undefined } }, {},
    ) as { getPayCycle: (p: Record<string, unknown>, now: Date) => { cycleStart: Date; nextPayday: Date; daysRemaining: number } };
}
const server = loadServer();

const iso = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const noon = (m: number, day: number) => new Date(2026, m - 1, day, 12);

const both = (profile: Record<string, unknown>, now: Date) => {
    const c = getPayCycle(profile, now);
    const s = server.getPayCycle(profile, now);
    expect([iso(s.cycleStart), iso(s.nextPayday), s.daysRemaining]).toEqual([iso(c.cycleStart), iso(c.nextPayday), c.daysRemaining]);
    return c;
};

describe('pay_day 11, stored next_payday 10 Oct 2026 (a day early)', () => {
    const profile = { pay_day: 11, next_payday: '2026-10-10', pay_frequency: 'monthly', working_days_only: false, timezone: null };

    it('10 Oct stays in the 11 Sep -> 11 Oct cycle (1 day left); 11 Oct opens 11 Oct -> 11 Nov', () => {
        const before = both(profile, noon(10, 10));
        expect([iso(before.cycleStart), iso(before.nextPayday), before.daysRemaining]).toEqual(['2026-09-11', '2026-10-11', 1]);
        const on = both(profile, noon(10, 11));
        expect([iso(on.cycleStart), iso(on.nextPayday)]).toEqual(['2026-10-11', '2026-11-11']);
    });

    it('never produces a 1-day cycle on any day around it', () => {
        for (let day = 1; day <= 20; day++) {
            const c = both(profile, noon(10, day));
            const length = Math.round((c.nextPayday.getTime() - c.cycleStart.getTime()) / 86400000);
            expect(length).toBeGreaterThanOrEqual(20);
        }
    });

    it('a genuinely disagreeing lapsed anchor (15 Jun for pay_day 25) still starts the cycle at that payday', () => {
        const stale = { pay_day: 25, next_payday: '2026-06-15', pay_frequency: 'monthly', working_days_only: false, timezone: null };
        const c = both(stale, noon(6, 20));
        expect(iso(c.cycleStart)).toBe('2026-06-15');
    });
});

describe('pay_day moved later inside the month already paid (marker present)', () => {
    it('the save resolver starts at October, not the later day of the paid month', () => {
        const next = resolveNextPaydayForSave({
            payDay: 28,
            workingDaysOnly: false,
            today: new Date(2026, 8, 26),
            stored: {
                nextPayday: new Date(2026, 9, 25),
                payDay: 25,
                lastProcessedDate: new Date(2026, 8, 25),
                lastCreditedPayday: parseStoredDate('2026-09-25'),
                frequency: 'monthly',
            },
        });
        expect(iso(next)).toBe('2026-10-28');
    });

    it('without a marker the resolver is unchanged (28 Sep, only the run-day proxy applies)', () => {
        const next = resolveNextPaydayForSave({
            payDay: 28,
            workingDaysOnly: false,
            today: new Date(2026, 8, 26),
            stored: { nextPayday: new Date(2026, 9, 25), payDay: 25, lastProcessedDate: new Date(2026, 8, 25), frequency: 'monthly' },
        });
        expect(iso(next)).toBe('2026-09-28');
    });

    it('the cycle skips the paid month too (client and server agree): 26 Sep shows 28 Oct next', () => {
        const profile = {
            pay_day: 28, next_payday: '2026-09-28', pay_frequency: 'monthly', working_days_only: false, timezone: null,
            last_credited_payday: '2026-09-25',
        };
        const c = both(profile, noon(9, 26));
        expect(iso(c.nextPayday)).toBe('2026-10-28');
        // Without the marker the schedule alone says 28 Sep.
        expect(iso(both({ ...profile, last_credited_payday: null }, noon(9, 26)).nextPayday)).toBe('2026-09-28');
    });

    it('a working-days shift across the boundary keeps both nominal months payable (1 Oct, then Fri 30 Oct for Sun 1 Nov)', () => {
        const profile = {
            pay_day: 1, next_payday: '2026-10-30', pay_frequency: 'monthly', working_days_only: true, timezone: null,
            last_credited_payday: '2026-10-01',
        };
        const c = both(profile, noon(10, 15));
        expect(iso(c.nextPayday)).toBe('2026-10-30');
    });
});
