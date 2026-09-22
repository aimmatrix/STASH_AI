import { getNextCycleDate } from '../lib/subscriptionCycle';
import { nextSiriSubscription, spokenMoney, subscriptionReply, type SiriSubscription } from '../lib/siriSubscriptions';
import { SiriInputError } from '../lib/siriExpense';
const now = new Date(2026, 8, 14, 16);
const sub = (overrides: Partial<SiriSubscription> = {}): SiriSubscription => ({ merchant: 'Netflix', amount: 10.99, next_billing_date: '2026-09-15', is_active: true, cycle: 'monthly', billing_day: 15, ...overrides });

describe('Siri next subscription', () => {
    it('includes today even late in the day, ignores inactive, sample, and BNPL rows', () => {
        const rows = [sub({ is_active: false }), sub({ is_sample: true }), sub({ is_bnpl: true }), sub({ merchant: 'Spotify', next_billing_date: '2026-09-14' })];
        expect(subscriptionReply(rows, 'GBP', now)).toBe('Your next subscription is Spotify, 10.99 British pounds, due today.');
    });
    it('keeps source currency and accepts a zero-cost trial', () => {
        expect(subscriptionReply([sub({ currency_code: 'EUR', amount: 0 })], 'GBP', now)).toContain('0.00 euros, due tomorrow');
    });
    it('uses trial end date and merchant name fallback', () => {
        const result = nextSiriSubscription([sub({ merchant: '', name: 'Trial', is_free_trial: true, trial_end_date: '2026-09-14T00:00:00Z' })], now);
        expect(result?.merchant).toBe('Trial');
        expect(result?.date.getDate()).toBe(14);
    });
    it('advances a stale monthly date, clamping the month end', () => {
        const result = nextSiriSubscription([sub({ next_billing_date: '2026-01-31', billing_day: 31 })], new Date(2026, 1, 1));
        expect(result?.date).toEqual(new Date(2026, 1, 28));
    });
    it('advances weekly dates instead of announcing a past date as next', () => {
        expect(nextSiriSubscription([sub({ next_billing_date: '2026-09-01', cycle: 'weekly' })], now)?.date).toEqual(new Date(2026, 8, 15));
    });
    it('does not turn missing, invalid, or unknown schedules into a date', () => {
        expect(nextSiriSubscription([sub({ next_billing_date: null }), sub({ next_billing_date: '2026-02-31' }), sub({ next_billing_date: '2026-01-01', cycle: 'unknown' })], now)).toBeNull();
        expect(subscriptionReply([], 'GBP', now)).toContain('could not find');
    });
    it('clamps leap-day yearly renewals to February in non-leap years', () => {
        expect(getNextCycleDate(new Date(2024, 1, 29), 'yearly', 29)).toEqual(new Date(2025, 1, 28));
        expect(nextSiriSubscription([sub({ next_billing_date: '2024-02-29', cycle: 'yearly', billing_day: 29 })], new Date(2025, 1, 1))?.date).toEqual(new Date(2025, 1, 28));
    });
    it('fails closed rather than relabeling a malformed currency as the wallet currency', () => {
        expect(() => subscriptionReply([sub({ currency_code: 'bad' })], 'GBP', now)).toThrow(SiriInputError);
        expect(() => spokenMoney(10, '')).toThrow(SiriInputError);
    });
    it('excludes runtime-invalid amount values rather than treating blank values as free subscriptions', () => {
        expect(nextSiriSubscription([sub({ amount: '' })], now)).toBeNull();
    });
});
