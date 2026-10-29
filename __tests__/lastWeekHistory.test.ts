/**
 * Review 2026-10-28 P2, the loader side: on the first Monday after a month start a stretch
 * user's last week begins before the dashboard's transaction read. loadLastWeekResult reads
 * the missing days so the Monday line is said over the whole week, and stays quiet if that
 * read fails. The reviewer's scenario: £50 a day 26–31 Oct, £10 on 1 Nov, £500 cash,
 * Monday 2 Nov. With the whole week it is "£121 over"; with 1 Nov onward it read "£109 kept".
 */
process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));

import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { loadLastWeekResult } from '../lib/safeToSpendInputs';
import { deriveLastWeekResult, deriveYesterday } from '../lib/safeToSpendTrend';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const row = (when: Date, spend: number): SafeToSpendTxn =>
    ({ amount: -spend, created_at: when.toISOString(), category: 'Food' } as SafeToSpendTxn);

const profile: SafeToSpendProfile = { monthly_budget: 0, monthly_income: 0, pay_frequency: 'irregular', stretch_horizon_days: 30 };
// Newest first, like every transactions read.
const all = [
    row(at(2026, 11, 1, 13), 10),
    ...Array.from({ length: 6 }, (_, i) => row(at(2026, 10, 31 - i, 13), 50)),
];
const now = at(2026, 11, 2, 9);
const windowStart = at(2026, 11, 1, 0);

const inputsOver = (txns: SafeToSpendTxn[]): SafeToSpendInputs => ({
    profile, transactions: txns, totalLocked: 0, walletBalance: 500, liquidCash: 500, homeCurrency: 'GBP', now,
});

/** A transactions read that answers from `rows` within [gte, lt), or fails. */
function client(rows: SafeToSpendTxn[], fail = false) {
    const reads: { gte?: string; lt?: string }[] = [];
    return {
        reads,
        from: jest.fn(() => {
            const read: { gte?: string; lt?: string } = {};
            reads.push(read);
            const chain: any = {
                select: () => chain,
                eq: () => chain,
                order: () => chain,
                gte: (_c: string, v: string) => { read.gte = v; return chain; },
                lt: (c: string, v: string) => { if (c === 'created_at') read.lt = v; return chain; },
                then: (res: any, rej: any) => Promise.resolve(fail
                    ? { data: null, error: { message: 'offline' } }
                    : {
                        data: rows.filter(t => t.created_at >= read.gte! && (!read.lt || t.created_at < read.lt)),
                        error: null,
                    }).then(res, rej),
            };
            return chain;
        }),
    };
}

describe('loadLastWeekResult (review 2026-10-28 P2)', () => {
    const windowed = inputsOver(all.filter(t => new Date(t.created_at) >= windowStart));
    const today = deriveSafeToSpend(windowed);
    const yesterday = deriveYesterday(windowed, today, now);
    // The week's allowance as this device showed it on Sunday, with the whole week read
    // (lib/weekAllowanceRecord.ts); without one there is no line at all (review R4).
    const whole0 = inputsOver(all);
    const wholeToday0 = deriveSafeToSpend(whole0);
    const recordedTotal = deriveYesterday(whole0, wholeToday0, now)!.weekly!.total;

    it('reads last Monday to the window start and says the week was over', async () => {
        const c = client(all);
        const result = await loadLastWeekResult(c, 'u', { inputs: windowed, today, now, yesterday, windowStart, recordedTotal });
        expect(c.reads).toHaveLength(1);
        expect(c.reads[0]).toEqual({ gte: at(2026, 10, 26, 0).toISOString(), lt: windowStart.toISOString() });
        expect(result?.status).toBe('over');
        expect(result?.amount).toBeCloseTo(121, 0);

        // Same answer as deriving over the whole history from the start.
        const whole = inputsOver(all);
        const wholeToday = deriveSafeToSpend(whole);
        const expected = deriveLastWeekResult(whole, wholeToday, now, deriveYesterday(whole, wholeToday, now), at(2026, 10, 26, 0), recordedTotal);
        expect(result).toEqual(expected);
    });

    it('without the older days the recorded allowance alone would read money kept', async () => {
        // Same record, spending from 1 Nov only: the guard that makes the read matter.
        const short = deriveLastWeekResult(windowed, today, now, yesterday, null, recordedTotal);
        expect(short?.status).toBe('kept');
    });

    it('stays quiet when that read fails, rather than calling it money kept', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const result = await loadLastWeekResult(client(all, true), 'u', { inputs: windowed, today, now, yesterday, windowStart, recordedTotal });
        expect(result).toBeNull();
        warn.mockRestore();
    });

    it('reads nothing extra when last week is already inside the window', async () => {
        const c = client(all);
        const from = at(2026, 10, 1, 0);
        const inputs = inputsOver(all);
        const t = deriveSafeToSpend(inputs);
        const result = await loadLastWeekResult(c, 'u', { inputs, today: t, now, yesterday: deriveYesterday(inputs, t, now), windowStart: from, recordedTotal });
        expect(c.reads).toHaveLength(0);
        expect(result?.status).toBe('over');
    });

    it('reads nothing on any other day of the week', async () => {
        const c = client(all);
        const tuesday = at(2026, 11, 3, 9);
        const inputs = { ...windowed, now: tuesday };
        const t = deriveSafeToSpend(inputs);
        const result = await loadLastWeekResult(c, 'u', { inputs, today: t, now: tuesday, yesterday: deriveYesterday(inputs, t, tuesday), windowStart });
        expect(c.reads).toHaveLength(0);
        expect(result).toBeNull();
    });
});
