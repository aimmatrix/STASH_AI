/**
 * 2026-10-06: each current account's weekly allowance is sized from its OWN spend this
 * week (lib/accountPagerPages.ts weekSpendByAccount → lib/weeklySafeToSpend.ts
 * accountWeekFigure). Pins: the week's start, before-today vs today, rows with no
 * account belonging to the main account, and only countable spend.
 */
import { MAIN_ACCOUNT_PAGE_ID, weekSpendByAccount } from '../lib/accountPagerPages';

const at = (d: number, h = 12) => new Date(2026, 9, d, h).toISOString();
// Thursday 8 Oct 2026; the week began Monday 5 Oct.
const NOW = new Date(2026, 9, 8, 18);
const MONDAY = new Date(2026, 9, 5);

describe('weekSpendByAccount', () => {
    const rows = [
        { amount: -20, created_at: at(8), bank_account_id: 'revolut', category: 'Food' },
        { amount: -60, created_at: at(6), bank_account_id: 'revolut', category: 'Shopping' },
        { amount: -15, created_at: at(4), bank_account_id: 'revolut', category: 'Food' }, // last week
        { amount: 1500, created_at: at(6), bank_account_id: 'revolut', category: 'Income' }, // not spend
        { amount: -300, created_at: at(7), bank_account_id: 'revolut', category: 'Goal' }, // moved into a goal, not spent
        { amount: -12.5, created_at: at(8, 9), bank_account_id: null, category: 'Food' },
        { amount: -7.5, created_at: at(5, 9), category: 'Transport' },
        { amount: -40, created_at: at(7), bank_account_id: 'monzo', category: 'Bills' },
    ];
    const spend = weekSpendByAccount(rows, MONDAY, NOW);

    it('splits each account\'s spend this week into before today and today', () => {
        expect(spend.get('revolut')).toEqual({ before: 60, today: 20 });
        expect(spend.get('monzo')).toEqual({ before: 40, today: 0 });
    });

    it('rows with no account are the main account\'s', () => {
        expect(spend.get(MAIN_ACCOUNT_PAGE_ID)).toEqual({ before: 7.5, today: 12.5 });
    });

    it('a week cut at a mid-week cycle start only counts from that day', () => {
        const fromWed = weekSpendByAccount(rows, new Date(2026, 9, 7), NOW);
        expect(fromWed.get('revolut')).toEqual({ before: 0, today: 20 });
        expect(fromWed.get(MAIN_ACCOUNT_PAGE_ID)).toEqual({ before: 0, today: 12.5 });
    });
});
