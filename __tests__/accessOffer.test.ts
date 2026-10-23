/**
 * Pilot purchase terms (lib/access/accessOffer.ts): ACCEPTANCE B02–B04, B11, E04.
 * Store-derived terms only; these fixtures prove the UI wiring, not a real
 * charge (that needs store-sandbox evidence, VERIFICATION.md).
 */
import { accessTermsCopy, resolveAccessOffer, termsChanged } from '../lib/access/accessOffer';
import type { AccessExperiment } from '../lib/access/accessPolicy';

const intro = { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 };
const pkg = (identifier: string, opts: { intro?: boolean; type?: string; price?: string } = {}) => ({
    identifier: `$rc_${identifier}`,
    packageType: opts.type ?? 'MONTHLY',
    product: {
        identifier, price: 6.99, priceString: opts.price ?? '£6.99', currencyCode: 'GBP',
        subscriptionPeriod: opts.type === 'ANNUAL' ? 'P1Y' : 'P1M',
        introPrice: opts.intro ? intro : null,
    },
});
const annual = pkg('stash_ai_pro_annual', { type: 'ANNUAL', price: '£44.99' });
const monthlyIntro = pkg('stash_ai_pro_monthly', { intro: true });
const monthlyPlain = pkg('stash_ai_pro_monthly_standard');
const offering = { availablePackages: [annual, monthlyIntro, monthlyPlain], monthly: monthlyIntro } as never;
const exp = (arm: 'A' | 'B'): AccessExperiment => ({
    key: 'uk_first_month_price_v1', arm, offerConfigVersion: 'v1',
    products: { ios: 'stash_ai_pro_monthly', android: 'stash_ai_pro_monthly:monthly' },
});
const expB: AccessExperiment = { ...exp('B'), products: { ios: 'stash_ai_pro_monthly_standard' } };

describe('resolveAccessOffer', () => {
    test('B02 arm A, store-confirmed eligible: £3.99 first month then £6.99', () => {
        const r = resolveAccessOffer({ offering, experiment: exp('A'), platform: 'ios', introEligible: new Set(['stash_ai_pro_monthly']) });
        expect(r.status).toBe('ready');
        if (r.status !== 'ready') return;
        expect(r.terms).toMatchObject({ kind: 'intro', firstPriceString: '£3.99', renewalPriceString: '£6.99', arm: 'A', armMismatch: false });
        expect(accessTermsCopy(r.terms)).toEqual({
            template: '{first} for your first month, then {renewal} a month. Renews monthly until you cancel.',
            vars: { '{first}': '£3.99', '{renewal}': '£6.99' },
        });
    });

    test('B04 arm A but the store does not confirm eligibility: no £3.99 promise, regular terms', () => {
        const r = resolveAccessOffer({ offering, experiment: exp('A'), platform: 'ios', introEligible: new Set() });
        expect(r.status === 'ready' && r.terms).toMatchObject({ kind: 'regular', firstPriceString: '£6.99', arm: 'A' });
    });

    test('B03 arm B buys the plain monthly product at the regular price from month one', () => {
        const r = resolveAccessOffer({ offering, experiment: expB, platform: 'ios', introEligible: new Set(['stash_ai_pro_monthly', 'stash_ai_pro_monthly_standard']) });
        expect(r.status === 'ready' && r.terms).toMatchObject({ kind: 'regular', productId: 'stash_ai_pro_monthly_standard', firstPriceString: '£6.99', armMismatch: false });
    });

    test('B03 if the B product carries an intro the store would apply, the true terms show and the mismatch is flagged', () => {
        const badB: AccessExperiment = { ...expB, products: { ios: 'stash_ai_pro_monthly' } };
        const r = resolveAccessOffer({ offering, experiment: badB, platform: 'ios', introEligible: new Set(['stash_ai_pro_monthly']) });
        expect(r.status === 'ready' && r.terms).toMatchObject({ kind: 'intro', firstPriceString: '£3.99', armMismatch: true });
    });

    test('the arm product found in another offering (a paywall test serving a different current one) is used', () => {
        const onlyIntro = { availablePackages: [annual, monthlyIntro], monthly: monthlyIntro } as never;
        const r = resolveAccessOffer({ offering: onlyIntro, otherPackages: [monthlyPlain], experiment: expB, platform: 'ios', introEligible: new Set() });
        expect(r.status === 'ready' && r.terms).toMatchObject({ productId: 'stash_ai_pro_monthly_standard', kind: 'regular', armMismatch: false });
    });

    test('B04/H2 arm product missing everywhere: the default monthly with ITS true terms, mismatch reported, never a lockout', () => {
        const r = resolveAccessOffer({ offering, experiment: { ...exp('B'), products: { ios: 'not_in_store' } }, platform: 'ios', introEligible: new Set(['stash_ai_pro_monthly']) });
        expect(r.status === 'ready' && r.terms).toMatchObject({ productId: 'stash_ai_pro_monthly', kind: 'intro', firstPriceString: '£3.99', arm: 'B', armMismatch: true });
        const none = resolveAccessOffer({ offering, experiment: { ...exp('A'), products: {} }, platform: 'ios', introEligible: new Set() });
        expect(none.status === 'ready' && none.terms).toMatchObject({ productId: 'stash_ai_pro_monthly', kind: 'regular', armMismatch: true });
        expect(resolveAccessOffer({ offering: null, experiment: exp('A'), platform: 'ios', introEligible: new Set() })).toEqual({ status: 'unavailable', reason: 'no_offering' });
        const noMonthly = { availablePackages: [annual], monthly: null } as never;
        expect(resolveAccessOffer({ offering: noMonthly, experiment: exp('A'), platform: 'ios', introEligible: new Set() })).toEqual({ status: 'unavailable', reason: 'product_missing' });
    });

    test('E04 monthly only: an annual product configured for an arm is never sold; the monthly is offered instead', () => {
        const r = resolveAccessOffer({ offering, experiment: { ...exp('A'), products: { ios: 'stash_ai_pro_annual' } }, platform: 'ios', introEligible: new Set() });
        expect(r.status === 'ready' && r.terms).toMatchObject({ productId: 'stash_ai_pro_monthly', armMismatch: true });
    });

    test('no experiment: the default monthly package with its true terms', () => {
        const r = resolveAccessOffer({ offering, experiment: null, platform: 'ios', introEligible: new Set() });
        expect(r.status === 'ready' && r.terms).toMatchObject({ productId: 'stash_ai_pro_monthly', kind: 'regular', arm: null });
    });

    test('Android ids match "<product>:<base plan>" exactly when the arm names a base plan', () => {
        const android = { availablePackages: [pkg('stash_ai_pro_monthly:monthly'), pkg('stash_ai_pro_monthly:other')], monthly: null } as never;
        const r = resolveAccessOffer({ offering: android, experiment: exp('A'), platform: 'android', introEligible: new Set() });
        expect(r.status === 'ready' && r.terms.productId).toBe('stash_ai_pro_monthly:monthly');
    });
});

describe('termsChanged (S08 revalidation before checkout)', () => {
    const t = { kind: 'intro' as const, productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', currencyCode: 'GBP', arm: 'A' as const, armMismatch: false };
    test('a price or eligibility change requires a new deliberate tap', () => {
        expect(termsChanged(t, { ...t })).toBe(false);
        expect(termsChanged(t, { ...t, kind: 'regular', firstPriceString: '£6.99' })).toBe(true);
        expect(termsChanged(t, { ...t, renewalPriceString: '£7.99' })).toBe(true);
        expect(termsChanged(t, null)).toBe(true);
    });
});
