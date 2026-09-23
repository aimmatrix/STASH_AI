import { CATEGORY_NAMES } from '../constants/Categories';
import { inferCategoryFromMerchant } from '../lib/transactionEmoji';
import { guessEbCategory } from '../supabase/functions/_shared/ebTransactionImport';
import { MERCHANT_CATEGORY_RULES, inferMerchantCategory } from '../supabase/functions/_shared/merchantCategoryRules';

// The 2026-09-22 logging audit's two sets (ai-map/logging_ai.md §3), unchanged:
// before these rules the app got 9 of 53 Nigerian spends and 40 of 48 UK ones.
const NIGERIA: Record<string, string> = {
    Shoprite: 'Food', 'Chicken Republic': 'Food', Bolt: 'Transport', Uber: 'Transport', keke: 'Transport', okada: 'Transport',
    danfo: 'Transport', 'bus fare': 'Transport', MTN: 'Bills', Airtel: 'Bills', Glo: 'Bills', '9mobile': 'Bills', data: 'Bills',
    airtime: 'Bills', DSTV: 'Subscriptions', GOtv: 'Subscriptions', Showmax: 'Subscriptions', Netflix: 'Subscriptions',
    Spotify: 'Subscriptions', Jumia: 'Shopping', Konga: 'Shopping', Chowdeck: 'Food', Glovo: 'Food', suya: 'Food',
    shawarma: 'Food', 'pure water': 'Food', provisions: 'Food', printing: 'Other', handout: 'Other', hostel: 'Housing',
    laundry: 'Other', fuel: 'Transport', 'NEPA light': 'Bills', PHCN: 'Bills', Kilimanjaro: 'Food', "Domino's": 'Food',
    'Cold Stone': 'Food', Tantalizers: 'Food', 'Mr Biggs': 'Food', Spar: 'Food', Justrite: 'Food', market: 'Food',
    pharmacy: 'Health', 'POS charge': 'Other', Amala: 'Food', jollof: 'Food', indomie: 'Food', bread: 'Food', rice: 'Food',
    gym: 'Health', church: 'Other', Opay: 'Other', Palmpay: 'Other',
};
const UK: Record<string, string> = {
    Greggs: 'Food', Tesco: 'Food', Pret: 'Food', Costa: 'Food', 'Meal deal': 'Food', Lidl: 'Food', Aldi: 'Food', 'Co-op': 'Food',
    Sainsburys: 'Food', Nandos: 'Food', McDonalds: 'Food', Deliveroo: 'Food', 'Uber Eats': 'Food', Uber: 'Transport',
    TfL: 'Transport', Trainline: 'Transport', Primark: 'Shopping', Amazon: 'Shopping', ASOS: 'Shopping', Boots: 'Health',
    Superdrug: 'Health', Spotify: 'Subscriptions', Netflix: 'Subscriptions', Wetherspoons: 'Entertainment',
    Odeon: 'Entertainment', PureGym: 'Health', Rent: 'Housing', Vodafone: 'Bills', giffgaff: 'Bills', Lebara: 'Bills',
    Starbucks: 'Food', KFC: 'Food', Subway: 'Food', 'Five Guys': 'Food', Wagamama: 'Food', Waterstones: 'Shopping',
    'JD Sports': 'Shopping', Steam: 'Entertainment', Laundry: 'Other', Haircut: 'Other', Printing: 'Other', Coffee: 'Food',
    Pub: 'Entertainment', Club: 'Entertainment', Taxi: 'Transport', Bus: 'Transport',
};

describe('merchant category rules', () => {
    it.each(Object.entries(NIGERIA))('files the Nigerian spend %s under %s', (name, category) => {
        expect(inferCategoryFromMerchant(name)).toBe(category);
    });

    it.each(Object.entries(UK))('files the UK spend %s under %s', (name, category) => {
        expect(inferCategoryFromMerchant(name)).toBe(category);
    });

    it.each([
        ['Chowdeck order', 'Food'], ['Bolt Food', 'Food'], ['Bolt ride', 'Transport'], ['transport to lekki', 'Transport'],
        ['MTN data', 'Bills'], ['airtel airtime', 'Bills'], ['light bill', 'Bills'], ['NEPA', 'Bills'],
        ['IKEDC token', 'Bills'], ['school fees', 'Bills'], ['hostel fees', 'Housing'], ['house rent', 'Housing'],
        ['DSTV subscription', 'Subscriptions'], ['Jumia order', 'Shopping'], ['sachet water', 'Food'], ['malaria drugs', 'Health'],
        ['Bet9ja', 'Entertainment'], ['Sky Bet', 'Entertainment'], ['Amazon Prime', 'Subscriptions'], ['Three', 'Bills'],
    ])('reads %s as %s', (name, category) => {
        expect(inferCategoryFromMerchant(name)).toBe(category);
    });

    // Short tokens used to match inside other words: Glovo was a Bills "ovo",
    // a whisky bar was "sky", a parent was "rent".
    it.each([
        'Whisky bar', 'Pantheon', 'Three Kings', 'parent', 'current account', 'next door', 'Revue', 'cabbage',
        'interpreter', 'Bolton', 'Napoleon', 'Glory', 'Globe', 'Dataflow',
    ])('does not guess from a token inside another word: %s', (name) => {
        expect(inferCategoryFromMerchant(name)).toBeNull();
    });

    it('only names the canonical categories, and never Savings', () => {
        const allowed = CATEGORY_NAMES.filter((name) => name !== 'Savings');
        for (const rule of MERCHANT_CATEGORY_RULES) expect(allowed).toContain(rule.category);
    });

    it('gives the bank import the same answer as the app', () => {
        for (const name of [...Object.keys(NIGERIA), ...Object.keys(UK), 'Some Local Shop XYZ', 'Whisky bar']) {
            expect(guessEbCategory(name, null)).toBe(inferMerchantCategory(name));
            expect(inferMerchantCategory(name)).toBe(inferCategoryFromMerchant(name));
        }
    });

    it('keeps income out of the shared expense rules', () => {
        expect(inferMerchantCategory('Salary from Acme')).toBeNull();
        expect(inferCategoryFromMerchant('Salary from Acme')).toBe('Income');
    });
});
