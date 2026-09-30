/**
 * Pure helpers behind the subscription-detected banner and sheet: the
 * "Next payment" date (calendar arithmetic, clamped to short months) and the
 * cycle wording.
 */
process.env.TZ = 'Europe/London';

import fs from 'fs';
import path from 'path';
import { getNextBillingDate } from '../lib/nextBillingDate';
import {
    CYCLE_PHRASE_BY_CYCLE,
    formatDayMonth,
    SUBSCRIPTION_CYCLES,
    TOAST_TITLE_BY_CYCLE,
    TRIAL_PHRASE_BY_CYCLE,
} from '../lib/subscriptionPopup';

const fmt = (billingDay: number, now: Date) => formatDayMonth(getNextBillingDate(billingDay, 'monthly', now));

// The sheet previews exactly what the save stores, so these are the SAVE's rules:
// a date at or before `now` is advanced, hence the billing day itself rolls on.
describe('getNextBillingDate (monthly), as the sheet previews it', () => {
    it('later this month when the day is still ahead', () => {
        expect(fmt(14, new Date(2026, 9, 3))).toBe('14 Oct');
    });

    it('on the billing day itself the next payment is next month', () => {
        expect(fmt(14, new Date(2026, 9, 14, 10, 0))).toBe('14 Nov');
    });

    it('next month when the day has passed', () => {
        expect(fmt(14, new Date(2026, 9, 15))).toBe('14 Nov');
    });

    it('rolls over the year end', () => {
        const d = getNextBillingDate(5, 'monthly', new Date(2026, 11, 20));
        expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 0, 5]);
    });

    it('clamps the 31st to a 30-day month', () => {
        expect(fmt(31, new Date(2026, 3, 10))).toBe('30 Apr');
    });

    it('clamps to 28 Feb in a common year and 29 Feb in a leap year', () => {
        expect(fmt(30, new Date(2026, 1, 1))).toBe('28 Feb');
        expect(fmt(30, new Date(2028, 1, 1))).toBe('29 Feb');
    });

    it('a clamped date that has passed rolls to next month, clamped again', () => {
        expect(fmt(31, new Date(2026, 4, 31, 9))).toBe('30 Jun');
    });

    it('is unaffected by the October clock change', () => {
        expect(fmt(26, new Date(2026, 9, 25, 0, 30))).toBe('26 Oct');
    });

    it('the save path uses this same function', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'subscriptionDetector.ts'), 'utf8');
        expect(src).toMatch(/from '\.\/nextBillingDate'/);
        expect(src).toMatch(/getNextBillingDate\(billingDay, cycle\)/);
    });
});

describe('cycle wording', () => {
    it('has one entry per cycle, each keeping its tokens', () => {
        for (const c of SUBSCRIPTION_CYCLES) {
            expect(TOAST_TITLE_BY_CYCLE[c]).toContain('{merchant}');
            expect(TOAST_TITLE_BY_CYCLE[c]).toContain('{amount}');
            expect(TRIAL_PHRASE_BY_CYCLE[c]).toContain('{date}');
            expect(TRIAL_PHRASE_BY_CYCLE[c]).toContain('{amount}');
            expect(CYCLE_PHRASE_BY_CYCLE[c].length).toBeGreaterThan(0);
        }
    });

    it('matches the cycle: a week / every 2 weeks / a month / a year', () => {
        expect(TOAST_TITLE_BY_CYCLE.weekly).toMatch(/a week$/);
        expect(TOAST_TITLE_BY_CYCLE.biweekly).toMatch(/every 2 weeks$/);
        expect(TOAST_TITLE_BY_CYCLE.monthly).toMatch(/a month$/);
        expect(TOAST_TITLE_BY_CYCLE.yearly).toMatch(/a year$/);
    });
});
