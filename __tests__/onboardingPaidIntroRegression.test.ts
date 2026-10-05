import { readFileSync } from 'fs';
import { join } from 'path';
import { loadOnboardingOffer } from '../lib/onboardingOffer';
import { freeTrialDays } from '../lib/trialEligibility';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
const mockOffering = jest.fn();
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) => Object.fromEntries(ids.map(id => [id, { status: 2 }])) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
}));
jest.mock('../lib/subscription', () => ({ getOfferingWithStudentPackages: () => mockOffering(), isLifetimePackage: () => false }));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: async () => ({ pricingEnabled: false }), isStudentPackage: (p: any) => p.product.identifier.includes('student') }));
const monthly = { packageType: 'MONTHLY', product: { identifier: 'monthly', price: 6.99, priceString: '£6.99', subscriptionPeriod: 'P1M', introPrice: { price: 3.99, priceString: '£3.99', periodUnit: 'MONTH', periodNumberOfUnits: 1, cycles: 1 } } };
const annual = { packageType: 'ANNUAL', product: { identifier: 'annual', price: 44.99, priceString: '£44.99', subscriptionPeriod: 'P1Y', introPrice: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } } };
it('a new non-referred iOS buyer gets the monthly paid intro, never the yearly or student trial', async () => {
    mockOffering.mockResolvedValue({ identifier: 'default', availablePackages: [annual, { ...monthly, product: { ...monthly.product, identifier: 'student', introPrice: annual.product.introPrice } }, monthly] });
    const loaded = await loadOnboardingOffer();
    expect(loaded?.student).toBeNull();
    expect(loaded?.regular).toMatchObject({ pkg: monthly, trialDays: null, paidIntro: { introPriceString: '£3.99', regularPriceString: '£6.99' } });
    expect(freeTrialDays(annual as never, new Set(['annual']))).toBe(7);
});
it('signup copy makes no unconditional trial promise before the store is read', () => {
    const source = readFileSync(join(__dirname, '../components/onboarding/plan/screens/SavePlanScreen.tsx'), 'utf8');
    expect(source).not.toMatch(/Then try Pro free|free for 7 days/);
    expect(source).toContain('Create an account to keep your plan.');
});
it.each(SUPPORTED_LANGUAGE_CODES.filter(l => l !== 'en'))('new copy is translated in %s', lang => {
    for (const key of ['Create an account to keep your plan.', 'Pro trial active', 'Pro trial · ends {date}']) {
        expect(AUTO_TRANSLATIONS[lang]?.[key]).toBeTruthy();
        expect(AUTO_TRANSLATIONS[lang]?.[key]).not.toBe(key);
    }
});
it('the welcome celebration makes no free-day promise for a monthly purchase', () => {
    for (const file of ['lib/proWelcome.ts', 'components/pro/ProWelcomeModal.tsx']) {
        expect(readFileSync(join(__dirname, '..', file), 'utf8')).not.toMatch(/free week|7 days|free trial|Try Pro free/i);
    }
});
it('the Strategic Audit screen makes no free-trial promise on its Pro buttons', () => {
    const source = readFileSync(join(__dirname, '../app/(tabs)/audit.tsx'), 'utf8');
    expect(source).not.toMatch(/Try Pro free|free trial|free week/i);
    expect(source).toContain("translateUiString('Go Pro')");
});
it.each(SUPPORTED_LANGUAGE_CODES.filter(l => l !== 'en'))('the audit Pro button label is translated in %s', lang => {
    expect(AUTO_TRANSLATIONS[lang]?.['Go Pro']).toBeTruthy();
    expect(AUTO_TRANSLATIONS[lang]?.['Go Pro']).not.toBe('Go Pro');
});
