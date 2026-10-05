/**
 * Overdraft cost maths.
 *
 * The load-bearing assertion here is the FORMULA, not the plumbing: overdrafts
 * quote EAR (already compounded), so the monthly-equivalent rate is the twelfth
 * ROOT, (1 + EAR/100)^(1/12) − 1 — never the APR/12 that lib/debtProjection.ts
 * uses for cards and loans. At 39.9% those two differ by ~17%, so a regression
 * that "simplified" this to a division would quietly overstate every user's
 * overdraft cost. The 39.9% → 2.8375%/mo pin below is the guard.
 */

import {
    monthlyEquivalentRate,
    overdraftMonthlyCostMinor,
    overdraftTarget,
    overdraftTargetHref,
    summarizeOverdrafts,
    type OverdraftCostSummary,
} from '../lib/overdraftCost';

const account = (
    balance_minor: number,
    apr: number | null,
    currency = 'GBP',
    overdraft_minor: number | null = null,
) => ({ balance_minor, apr, currency, overdraft_minor });

describe('monthlyEquivalentRate', () => {
    it('compounds an EAR down to a monthly rate (39.9% EAR -> 2.8375%/mo)', () => {
        const rate = monthlyEquivalentRate(39.9);
        // 4dp on the fraction: 0.0284 (i.e. 2.837%/month).
        expect(rate).toBeCloseTo(0.0284, 4);
        expect(Number((rate * 100).toFixed(3))).toBe(2.837);
    });

    it('is NOT the nominal APR/12 used by lib/debtProjection.ts', () => {
        const compounded = monthlyEquivalentRate(39.9);
        const nominal = 39.9 / 100 / 12; // 0.033250
        expect(nominal).toBeCloseTo(0.03325, 5);
        expect(compounded).toBeLessThan(nominal);
        // Dividing instead of rooting overstates the monthly cost by ~17%.
        expect(nominal / compounded).toBeCloseTo(1.1718, 3);
    });

    it('round-trips: (1 + monthlyRate)^12 - 1 == the original EAR', () => {
        const ear = 19.9;
        const annualised = (Math.pow(1 + monthlyEquivalentRate(ear), 12) - 1) * 100;
        expect(annualised).toBeCloseTo(ear, 10);
    });

    it('returns 0 for zero, negative, and non-finite rates', () => {
        expect(monthlyEquivalentRate(0)).toBe(0);
        expect(monthlyEquivalentRate(-5)).toBe(0);
        expect(monthlyEquivalentRate(Number.NaN)).toBe(0);
    });
});

describe('overdraftMonthlyCostMinor', () => {
    it('charges interest on the overdrawn amount', () => {
        // £10.00 overdrawn at 39.9% EAR -> 1000 * 0.0283749... = 28.37 -> 28p.
        expect(overdraftMonthlyCostMinor(-1000, 39.9)).toBe(28);
        // £250.00 at 19.9% EAR -> 25000 * 0.0152389... = 380.97 -> 381p.
        expect(overdraftMonthlyCostMinor(-25000, 19.9)).toBe(381);
        // £500.00 at 35% EAR -> 50000 * 0.0253240... = 1266.2 -> 1266p.
        expect(overdraftMonthlyCostMinor(-50000, 35)).toBe(1266);
    });

    it('returns an integer number of minor units (never fractional pence)', () => {
        const cost = overdraftMonthlyCostMinor(-133_37, 27.3);
        expect(cost).not.toBeNull();
        expect(Number.isInteger(cost as number)).toBe(true);
    });

    it('rounds half-up at the minor-unit boundary', () => {
        // Chosen so the raw product lands just above/below a .5 boundary.
        expect(overdraftMonthlyCostMinor(-1000, 39.9)).toBe(28); // 28.374 -> 28
        expect(overdraftMonthlyCostMinor(-2000, 39.9)).toBe(57); // 56.749 -> 57
    });

    it('is null when the account is in credit', () => {
        expect(overdraftMonthlyCostMinor(1000, 39.9)).toBeNull();
        expect(overdraftMonthlyCostMinor(0, 39.9)).toBeNull();
    });

    it('is null when no rate is known', () => {
        expect(overdraftMonthlyCostMinor(-5000, null)).toBeNull();
    });

    it('is null for a zero or negative rate (a free overdraft has no cost row)', () => {
        expect(overdraftMonthlyCostMinor(-5000, 0)).toBeNull();
        expect(overdraftMonthlyCostMinor(-5000, -3)).toBeNull();
    });

    it('is null for non-finite input rather than NaN money', () => {
        expect(overdraftMonthlyCostMinor(Number.NaN, 39.9)).toBeNull();
        expect(overdraftMonthlyCostMinor(-5000, Number.NaN)).toBeNull();
    });
});

describe('summarizeOverdrafts', () => {
    it('returns null when nothing is overdrawn', () => {
        expect(
            summarizeOverdrafts([account(12_000, 39.9), account(0, 39.9)], 'GBP'),
        ).toBeNull();
        expect(summarizeOverdrafts([], 'GBP')).toBeNull();
    });

    it('sums overdrawn balances and their monthly cost', () => {
        const summary = summarizeOverdrafts(
            [account(-1000, 39.9), account(-25000, 19.9), account(50_000, 39.9)],
            'GBP',
        );
        expect(summary).not.toBeNull();
        expect(summary!.overdrawnCount).toBe(2);
        expect(summary!.totalOverdrawnMinor).toBe(26_000);
        expect(summary!.totalMonthlyCostMinor).toBe(28 + 381);
        expect(summary!.hasUnknownRate).toBe(false);
        expect(summary!.skippedForeignCurrency).toBe(false);
        expect(summary!.currency).toBe('GBP');
    });

    it('flags an overdrawn account with no rate, and still counts the balance', () => {
        const summary = summarizeOverdrafts(
            [account(-25000, 19.9), account(-40_000, null)],
            'GBP',
        );
        expect(summary!.overdrawnCount).toBe(2);
        expect(summary!.totalOverdrawnMinor).toBe(65_000);
        expect(summary!.totalMonthlyCostMinor).toBe(381); // only the known-rate account
        expect(summary!.hasUnknownRate).toBe(true);
    });

    it('treats a 0% overdraft as a KNOWN free rate — never "rate not set" (review fix)', () => {
        // 0% arranged overdrafts are the norm on UK student accounts. The rate
        // IS set; it just costs nothing. hasUnknownRate is reserved for apr null.
        const summary = summarizeOverdrafts([account(-10_000, 0)], 'GBP');
        expect(summary!.totalMonthlyCostMinor).toBe(0);
        expect(summary!.hasUnknownRate).toBe(false);
    });

    it('flags hasUnknownRate only for an ABSENT rate', () => {
        const summary = summarizeOverdrafts(
            [account(-10_000, 0), account(-5_000, null)],
            'GBP',
        );
        expect(summary!.hasUnknownRate).toBe(true);
        expect(summary!.totalMonthlyCostMinor).toBe(0);
        expect(summary!.overdrawnCount).toBe(2);
    });

    it('skips foreign-currency accounts when no converter is supplied', () => {
        const summary = summarizeOverdrafts(
            [account(-25000, 19.9, 'GBP'), account(-90_000, 39.9, 'EUR')],
            'GBP',
        );
        expect(summary!.overdrawnCount).toBe(1);
        expect(summary!.totalOverdrawnMinor).toBe(25_000);
        expect(summary!.totalMonthlyCostMinor).toBe(381);
        expect(summary!.skippedForeignCurrency).toBe(true);
        // Crucially it does NOT sum EUR minor units into a GBP total at 1:1.
        expect(summary!.totalOverdrawnMinor).not.toBe(115_000);
    });

    it('matches currency codes case-insensitively', () => {
        const summary = summarizeOverdrafts([account(-25000, 19.9, 'gbp')], 'GBP');
        expect(summary!.skippedForeignCurrency).toBe(false);
        expect(summary!.totalOverdrawnMinor).toBe(25_000);
    });

    it('returns null when every overdrawn account had to be skipped', () => {
        expect(summarizeOverdrafts([account(-90_000, 39.9, 'EUR')], 'GBP')).toBeNull();
    });

    it('uses a converter when one is supplied', () => {
        const convert = (minor: number, from: string, to: string) =>
            from === 'EUR' && to === 'GBP' ? minor * 0.85 : null;
        const summary = summarizeOverdrafts(
            [account(-25000, 19.9, 'GBP'), account(-100_000, 19.9, 'EUR')],
            'GBP',
            convert,
        );
        expect(summary!.overdrawnCount).toBe(2);
        // 25000 GBP + (100000 EUR * 0.85) = 110000
        expect(summary!.totalOverdrawnMinor).toBe(110_000);
        // 381p GBP + round(1524p * 0.85) = 381 + 1295
        expect(summary!.totalMonthlyCostMinor).toBe(381 + 1295);
        expect(summary!.skippedForeignCurrency).toBe(false);
    });

    it('falls back to skipping when the converter has no rate', () => {
        const convert = () => null;
        const summary = summarizeOverdrafts(
            [account(-25000, 19.9, 'GBP'), account(-100_000, 19.9, 'JPY')],
            'GBP',
            convert,
        );
        expect(summary!.overdrawnCount).toBe(1);
        expect(summary!.skippedForeignCurrency).toBe(true);
    });

    it('ignores overdraft_minor — cost is charged on what is borrowed, not the limit', () => {
        const withLimit = summarizeOverdrafts([account(-25000, 19.9, 'GBP', 150_000)], 'GBP');
        const withoutLimit = summarizeOverdrafts([account(-25000, 19.9, 'GBP', null)], 'GBP');
        expect(withLimit!.totalMonthlyCostMinor).toBe(withoutLimit!.totalMonthlyCostMinor);
    });
});

describe('summarizeOverdrafts accounts', () => {
    const withId = (
        id: string,
        balance_minor: number,
        apr: number | null,
        currency = 'GBP',
        name: string | null = null,
    ) => ({ id, name, balance_minor, apr, currency, overdraft_minor: null });

    it('lists the overdrawn accounts with their id, name and overdrawn amount', () => {
        const summary = summarizeOverdrafts(
            [withId('a', -25_000, 19.9, 'GBP', 'Monzo'), withId('b', 50_000, 39.9)],
            'GBP',
        );
        expect(summary!.accounts).toEqual([
            { id: 'a', name: 'Monzo', overdrawnMinor: 25_000, rateKnown: true },
        ]);
    });

    it('puts a rate-unknown account first, then the largest overdraft first', () => {
        const summary = summarizeOverdrafts(
            [
                withId('small-known', -1_000, 19.9),
                withId('big-known', -90_000, 19.9),
                withId('small-unknown', -2_000, null),
                withId('big-unknown', -40_000, null),
                withId('free-zero', -70_000, 0),
            ],
            'GBP',
        );
        expect(summary!.accounts!.map(a => a.id)).toEqual([
            'big-unknown',
            'small-unknown',
            'big-known',
            'free-zero',
            'small-known',
        ]);
        // A 0% EAR is a KNOWN rate.
        expect(summary!.accounts!.find(a => a.id === 'free-zero')!.rateKnown).toBe(true);
    });

    it('keeps the original order between equal accounts', () => {
        const summary = summarizeOverdrafts(
            [withId('first', -5_000, 19.9), withId('second', -5_000, 19.9), withId('third', -5_000, 19.9)],
            'GBP',
        );
        expect(summary!.accounts!.map(a => a.id)).toEqual(['first', 'second', 'third']);
    });

    it('leaves out skipped foreign-currency accounts, and reports converted ones in the display currency', () => {
        const skipped = summarizeOverdrafts(
            [withId('gbp', -25_000, 19.9), withId('eur', -90_000, 39.9, 'EUR')],
            'GBP',
        );
        expect(skipped!.accounts!.map(a => a.id)).toEqual(['gbp']);

        const convert = (minor: number, from: string, to: string) =>
            from === 'EUR' && to === 'GBP' ? minor * 0.85 : null;
        const converted = summarizeOverdrafts(
            [withId('gbp', -25_000, 19.9), withId('eur', -100_000, 19.9, 'EUR')],
            'GBP',
            convert,
        );
        // 100000 EUR at 0.85, NOT the raw 100000.
        expect(converted!.accounts!.find(a => a.id === 'eur')!.overdrawnMinor).toBe(85_000);
    });

    it('omits an overdrawn account that has no id, and is [] when none has one', () => {
        const noIds = summarizeOverdrafts([account(-25_000, 19.9)], 'GBP');
        expect(noIds!.accounts).toEqual([]);
        expect(noIds!.overdrawnCount).toBe(1);
        const mixed = summarizeOverdrafts([account(-25_000, 19.9), withId('a', -1_000, null)], 'GBP');
        expect(mixed!.accounts!.map(a => a.id)).toEqual(['a']);
    });

    it('does not change the cost maths', () => {
        const rows = [account(-25_000, 19.9), account(-40_000, null)];
        const plain = summarizeOverdrafts(rows, 'GBP')!;
        const identified = summarizeOverdrafts(
            rows.map((r, i) => ({ ...r, id: `id-${i}`, name: `n${i}` })),
            'GBP',
        )!;
        expect(identified.accounts).toHaveLength(2);
        expect({ ...identified, accounts: undefined }).toEqual({ ...plain, accounts: undefined });
    });
});

describe('overdraftTargetHref', () => {
    const base: OverdraftCostSummary = {
        currency: 'GBP',
        totalOverdrawnMinor: 25_000,
        totalMonthlyCostMinor: 381,
        overdrawnCount: 1,
        hasUnknownRate: false,
        skippedForeignCurrency: false,
    };
    const ref = (id: string, rateKnown: boolean) => ({ id, name: null, overdrawnMinor: 1_000, rateKnown });

    it('opens the account list when there is no summary at all', () => {
        expect(overdraftTargetHref(null)).toBe('/connected-accounts');
        expect(overdraftTargetHref(undefined)).toBe('/connected-accounts');
    });

    it('opens the account list for a stale cached summary with no accounts field', () => {
        // Snapshots written before `accounts` existed. Never a dead tap.
        expect(overdraftTargetHref(base)).toBe('/connected-accounts');
        expect(overdraftTargetHref({ ...base, accounts: [] })).toBe('/connected-accounts');
    });

    it('opens the overdraft editor of the account with no rate set', () => {
        expect(overdraftTargetHref({ ...base, accounts: [ref('acc-1', false)] })).toBe(
            '/bank-account/acc-1?edit=overdraft',
        );
        // The first rate-unknown account wins, even with several overdrawn.
        expect(
            overdraftTargetHref({
                ...base,
                overdrawnCount: 3,
                accounts: [ref('unknown-a', false), ref('unknown-b', false), ref('known', true)],
            }),
        ).toBe('/bank-account/unknown-a?edit=overdraft');
    });

    it('opens the account itself when exactly one is overdrawn and its rate is known', () => {
        expect(overdraftTargetHref({ ...base, accounts: [ref('acc-1', true)] })).toBe('/bank-account/acc-1');
    });

    it('opens the account list when several are overdrawn and every rate is known', () => {
        expect(
            overdraftTargetHref({ ...base, overdrawnCount: 2, accounts: [ref('a', true), ref('b', true)] }),
        ).toBe('/connected-accounts');
    });

    it('names what the tap opens', () => {
        expect(overdraftTarget(null).kind).toBe('accounts');
        expect(overdraftTarget({ ...base, accounts: [ref('a', false)] }).kind).toBe('rate');
        expect(overdraftTarget({ ...base, accounts: [ref('a', true)] }).kind).toBe('account');
        expect(overdraftTarget({ ...base, accounts: [ref('a', true), ref('b', true)] }).kind).toBe('accounts');
    });
});
