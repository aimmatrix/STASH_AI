/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

/**
 * CLIENT / SERVER PARITY for the pay cycle.
 *
 * utils/payCycle.ts (client) and supabase/functions/cashflow-summary/index.ts
 * (edge function, cannot import app code) implement getPayCycle twice. The
 * server's port had drifted: its nominalMonthOf only looked at [own, following]
 * month and had no legacy forward-Monday matching, so 506 of 9,272 stress cases
 * disagreed with the client. This test compiles the server's OWN source (the
 * whole file, Deno.serve stubbed) and runs a grid of profiles through both
 * implementations — any drift fails here, not in production.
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

import { anchorPaidDate, getPayCycle, nominalMonthOf, parseStoredDate } from '../utils/payCycle';

const SERVER_PATH = path.join(__dirname, '..', 'supabase', 'functions', 'cashflow-summary', 'index.ts');

interface ServerModule {
    getPayCycle: (profile: Record<string, unknown>, now: Date) => {
        cycleStart: Date; nextPayday: Date; daysRemaining: number; cadence: string;
    };
    nominalMonthOf: (d: Date, payDay: number, wdo: boolean) => { year: number; month: number };
    anchorPaidDate: (d: Date, payDay: number, wdo: boolean) => Date;
    parseStoredDate: (v: string | Date | null, tz: string | null) => Date | null;
}

function loadServer(): ServerModule {
    const source = fs
        .readFileSync(SERVER_PATH, 'utf8')
        // The edge function's only imports are Deno-runtime auth helpers.
        .replace(/import\s*\{[^}]*\}\s*from\s*'\.\.\/_shared\/auth\.ts';/, 'const AuthError = class {}; const authErrorResponse = () => null; const requireAuthenticatedUser = () => null;');
    const compiled = transformSync(source, {
        filename: 'cashflow-summary.ts',
        presets: [[require.resolve('@babel/preset-typescript'), { onlyRemoveTypeImports: false }]],
        plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
        configFile: false,
        babelrc: false,
    })!.code!;
    return new Function(
        'Deno',
        'exports',
        `${compiled}\nreturn { getPayCycle, nominalMonthOf, anchorPaidDate, parseStoredDate };`,
    )({ serve: () => undefined, env: { get: () => undefined } }, {}) as ServerModule;
}

const server = loadServer();

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const iso = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;

function legacyMonday(x: Date): Date {
    const r = new Date(x);
    while (r.getDay() === 0 || r.getDay() === 6) r.setDate(r.getDate() + 1);
    return r;
}
function paydayFor(intended: Date, wdo: boolean): Date {
    return wdo ? friday(intended) : intended;
}
function friday(x: Date): Date {
    const r = new Date(x);
    while (r.getDay() === 0 || r.getDay() === 6) r.setDate(r.getDate() - 1);
    return r;
}

describe('parity grid: server getPayCycle === client getPayCycle', () => {
    it('agrees on every monthly case, including legacy forward-Monday and holiday-shifted stored dates', () => {
        const disagreements: string[] = [];
        let cases = 0;
        let legacyCases = 0;

        for (let todayOffset = 0; todayOffset < 400; todayOffset += 9) {
            const today = d(2026, 6, 1 + todayOffset);
            const now = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
            for (let payDay = 1; payDay <= 31; payDay++) {
                for (const wdo of [true, false]) {
                    const stored: (string | null)[] = [null, '2026-06-15', '2030-01-01'];
                    for (let off = -1; off <= 2; off++) {
                        const m = new Date(today.getFullYear(), today.getMonth() + off, 1);
                        const intended = new Date(m.getFullYear(), m.getMonth(), Math.min(payDay, new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()));
                        const variants = [
                            intended,
                            friday(intended),
                            legacyMonday(intended),
                            new Date(intended.getFullYear(), intended.getMonth(), intended.getDate() - 1),
                            new Date(intended.getFullYear(), intended.getMonth(), intended.getDate() - 2),
                        ];
                        for (const v of variants) stored.push(iso(v));
                        if (legacyMonday(intended).getTime() !== intended.getTime()) legacyCases++;
                    }
                    for (const next_payday of stored) {
                        for (const pay_day of [payDay, null as number | null]) {
                            const profile = { pay_day, next_payday, working_days_only: wdo, pay_frequency: 'monthly', timezone: null };
                            const client = getPayCycle(profile, now);
                            const srv = server.getPayCycle(profile, now);
                            cases++;
                            if (
                                client.cycleStart.getTime() !== srv.cycleStart.getTime() ||
                                client.nextPayday.getTime() !== srv.nextPayday.getTime() ||
                                client.daysRemaining !== srv.daysRemaining ||
                                client.cadence !== srv.cadence
                            ) {
                                disagreements.push(
                                    `${JSON.stringify(profile)} @ ${iso(today)}: client ${iso(client.cycleStart)}→${iso(client.nextPayday)} server ${iso(srv.cycleStart)}→${iso(srv.nextPayday)}`,
                                );
                            }
                        }
                    }
                }
            }
        }
        expect(cases).toBeGreaterThan(50_000);
        expect(legacyCases).toBeGreaterThan(300);
        expect(disagreements.slice(0, 10)).toEqual([]);
        expect(disagreements).toHaveLength(0);
    });

    it('agrees on every monthly case WITH a last_credited_payday marker (null, previous payday, current nominal payday incl. Friday-credited weekends)', () => {
        const disagreements: string[] = [];
        let cases = 0;
        let skippedFutureCredited = 0;

        for (let todayOffset = 0; todayOffset < 400; todayOffset += 5) {
            const today = d(2026, 6, 1 + todayOffset);
            const now = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
            for (let payDay = 1; payDay <= 31; payDay++) {
                const nominal = (off: number) => {
                    const m = new Date(today.getFullYear(), today.getMonth() + off, 1);
                    return new Date(m.getFullYear(), m.getMonth(), Math.min(payDay, new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()));
                };
                // Markers are NOMINAL dates (what the processor stores): the payday
                // before this month's, this month's, next month's (a Friday credit
                // for a weekend payday that is still ahead), and a stale older one.
                const markers: (string | null)[] = [null, iso(nominal(-2)), iso(nominal(-1)), iso(nominal(0)), iso(nominal(1))];
                for (const wdo of [true, false]) {
                    const stored: (string | null)[] = [null, iso(paydayFor(nominal(0), wdo)), iso(paydayFor(nominal(1), wdo)), iso(nominal(1))];
                    for (const last_credited_payday of markers) {
                        for (const next_payday of stored) {
                            for (const pay_day of [payDay, null as number | null]) {
                                const profile = { pay_day, next_payday, working_days_only: wdo, pay_frequency: 'monthly', timezone: null, last_credited_payday };
                                const client = getPayCycle(profile, now);
                                const srv = server.getPayCycle(profile, now);
                                cases++;
                                if (last_credited_payday) {
                                    const bare = getPayCycle({ ...profile, last_credited_payday: null }, now);
                                    if (bare.nextPayday.getTime() !== client.nextPayday.getTime()) skippedFutureCredited++;
                                }
                                if (
                                    client.cycleStart.getTime() !== srv.cycleStart.getTime() ||
                                    client.nextPayday.getTime() !== srv.nextPayday.getTime() ||
                                    client.daysRemaining !== srv.daysRemaining ||
                                    client.cadence !== srv.cadence
                                ) {
                                    disagreements.push(
                                        `${JSON.stringify(profile)} @ ${iso(today)}: client ${iso(client.cycleStart)}→${iso(client.nextPayday)} server ${iso(srv.cycleStart)}→${iso(srv.nextPayday)}`,
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }
        expect(cases).toBeGreaterThan(50_000);
        // The marker really changes cycles in the grid (the test is not vacuous).
        expect(skippedFutureCredited).toBeGreaterThan(100);
        expect(disagreements.slice(0, 10)).toEqual([]);
        expect(disagreements).toHaveLength(0);
    });

    it('the reported repro: pay_day 1, credited Fri 30 Oct (nominal Sun 1 Nov), working days then turned OFF on Sat 31 Oct -> next payday 1 Dec on both sides', () => {
        const now = d(2026, 10, 31);
        const off = { pay_day: 1, next_payday: '2026-12-01', working_days_only: false, pay_frequency: 'monthly', timezone: null };
        const withMarker = { ...off, last_credited_payday: '2026-11-01' };
        for (const impl of [
            (p: Record<string, unknown>) => getPayCycle(p, now),
            (p: Record<string, unknown>) => server.getPayCycle(p, now),
        ]) {
            expect(iso(impl(withMarker).nextPayday)).toBe('2026-12-01');
            expect(iso(impl(withMarker).cycleStart)).toBe('2026-10-30');
            // Without the marker the schedule alone says Sun 1 Nov: the double credit.
            expect(iso(impl({ ...withMarker, last_credited_payday: null }).nextPayday)).toBe('2026-11-01');
        }
    });

    it('agrees on weekly / bi-weekly anchors, working days on and off', () => {
        let cases = 0;
        for (let todayOffset = 0; todayOffset < 200; todayOffset++) {
            const now = new Date(2026, 8, 1 + todayOffset, 12);
            for (const pay_frequency of ['weekly', 'bi_weekly']) {
                for (const wdo of [true, false, null]) {
                    for (let anchorOffset = -30; anchorOffset <= 30; anchorOffset += 3) {
                        const a = new Date(2026, 8, 1 + todayOffset + anchorOffset);
                        const profile = { pay_day: null, next_payday: iso(a), working_days_only: wdo, pay_frequency, timezone: null };
                        const c = getPayCycle(profile, now);
                        const sv = server.getPayCycle(profile, now);
                        cases++;
                        expect([iso(sv.cycleStart), iso(sv.nextPayday), sv.daysRemaining, sv.cadence])
                            .toEqual([iso(c.cycleStart), iso(c.nextPayday), c.daysRemaining, c.cadence]);
                    }
                }
            }
        }
        expect(cases).toBeGreaterThan(5_000);
    });

    it('nominalMonthOf and anchorPaidDate agree on their own', () => {
        for (let payDay = 1; payDay <= 31; payDay++) {
            for (const wdo of [true, false]) {
                for (let n = 0; n < 500; n += 1) {
                    const date = new Date(2026, 5, 1 + n);
                    expect(server.nominalMonthOf(date, payDay, wdo)).toEqual(nominalMonthOf(date, payDay, wdo));
                    expect(iso(server.anchorPaidDate(date, payDay, wdo))).toBe(iso(anchorPaidDate(date, payDay, wdo)));
                }
            }
        }
    });

    it('B2: pay_day null / empty falls back to next_payday\'s day on both sides (was the 1st)', () => {
        for (const pay_day of [null, '', undefined]) {
            const profile = { pay_day, next_payday: '2026-10-20', working_days_only: false, pay_frequency: 'monthly', timezone: null };
            const now = d(2026, 10, 5);
            const c = getPayCycle(profile as never, now);
            const sv = server.getPayCycle(profile, now);
            expect(iso(c.nextPayday)).toBe('2026-10-20');
            expect(iso(sv.nextPayday)).toBe('2026-10-20');
        }
    });
});

describe('the reported disagreement: legacy Monday next_payday', () => {
    it('pay_day 31 wdo, stored Mon 2 Nov: both sides turn the cycle over on Fri 30 Oct', () => {
        const profile = { pay_day: 31, next_payday: '2026-11-02', working_days_only: true, pay_frequency: 'monthly', timezone: null };
        for (const now of [d(2026, 10, 29), d(2026, 10, 30), d(2026, 11, 2), d(2026, 11, 3)]) {
            const c = getPayCycle(profile, now);
            const sv = server.getPayCycle(profile, now);
            expect([iso(sv.cycleStart), iso(sv.nextPayday)]).toEqual([iso(c.cycleStart), iso(c.nextPayday)]);
        }
        expect(iso(getPayCycle(profile, d(2026, 10, 30)).cycleStart)).toBe('2026-10-30');
        expect(iso(getPayCycle(profile, d(2026, 10, 29)).nextPayday)).toBe('2026-10-30');
    });
});

describe('timestamptz next_payday: server resolves the day in the profile timezone', () => {
    it('client (Europe/London) and server (timezone=Europe/London) both read 2026-07-19T23:00Z as Mon 20 Jul', () => {
        expect(new Date(2026, 6, 20).getTimezoneOffset()).toBe(-60); // the zone really is London
        const stored = '2026-07-19T23:00:00+00:00';
        expect(iso(parseStoredDate(stored)!)).toBe('2026-07-20');
        expect(iso(server.parseStoredDate(stored, 'Europe/London')!)).toBe('2026-07-20');
        const profile = { pay_day: null, next_payday: stored, working_days_only: true, pay_frequency: 'weekly', timezone: 'Europe/London' };
        const now = d(2026, 7, 15);
        const c = getPayCycle(profile, now);
        const sv = server.getPayCycle(profile, now);
        // Monday 20 Jul is a working day: no Friday shift.
        expect(iso(c.nextPayday)).toBe('2026-07-20');
        expect(iso(sv.nextPayday)).toBe('2026-07-20');
    });

    it('without a timezone the server keeps the leading date (documented limitation)', () => {
        expect(iso(server.parseStoredDate('2026-07-19T23:00:00+00:00', null)!)).toBe('2026-07-19');
    });
});
