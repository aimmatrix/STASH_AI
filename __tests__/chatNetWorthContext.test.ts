/**
 * Regression guard for the Atlas net-worth system-context block.
 *
 * These amounts are handed to an LLM that the very next lines instruct to
 * "GROUND the answer in net_worth above. Do not guess and do not invent a
 * number." So a wrong figure here is not a cosmetic bug — Atlas will state it
 * to the user as fact.
 *
 * Two defects this locks down:
 *  1. The block used to format server minor units with the PROFILE symbol, so
 *     a EUR-denominated total printed as "£1,234.56".
 *  2. It divided by a hardcoded 100, which is wrong for 3dp currencies (OMR).
 * Plus the fx_converted contract: when the server could not FX-convert, the
 * total is a raw sum across different currencies and must be withheld.
 */
// useChatContext imports AuthContext -> expo-apple-authentication, which
// explodes on expo-modules-core's NativeModulesProxy under jest. buildSystemPrompt
// itself is pure, so stub the native-pulling edges only. `lib/banking/trueLayer`
// is deliberately NOT mocked — formatBalance is the thing under test.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
// lib/wallet transitively pulls offlineQueue -> analytics -> expo-constants.
// Only the hook uses it; buildSystemPrompt never touches it.
jest.mock('../lib/wallet', () => ({ manualWalletFromProfile: jest.fn(() => 0) }));
// Same edge-stubs __tests__/formatBalance.test.ts uses to load trueLayer for real.
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() }, from: jest.fn() } }));

import { buildSystemPrompt } from '../hooks/useChatContext';

type Ctx = Parameters<typeof buildSystemPrompt>[0];

/** Minimal context — only the fields the net-worth block reads matter here. */
function makeContext(overrides: Partial<Ctx>): Ctx {
    return {
        safeToSpend: 0,
        pots: [],
        goals: [],
        region: 'GB',
        currencySymbol: '£',
        currencyCode: 'GBP',
        monthlyIncome: 0,
        totalSpentThisMonth: 0,
        loading: false,
        isIrregularIncome: false,
        hasIncomeEstimate: false,
        stretchHorizonDays: 30,
        totalCreditLimitMinor: 0,
        totalCreditUsedMinor: 0,
        cardsWithPaymentDueSoon: 0,
        nextCardPaymentDate: null,
        nextCardPaymentMinor: null,
        cardSpend30dMinor: 0,
        topCardCategory30d: null,
        activeCardAlerts: [],
        cycleExpensesMinor: 0,
        cycleIncomeMinor: 0,
        cycleDaysRemaining: 0,
        topGrowingCategory: null,
        topGrowingCategoryDeltaPct: null,
        netWorthMinor: null,
        netWorthLiquidMinor: null,
        netWorthDebtMinor: null,
        netWorthChange30dMinor: null,
        netWorthChange30dPct: null,
        netWorthCurrency: null,
        netWorthFxConverted: null,
        ...overrides,
    } as Ctx;
}

function netWorthLine(prompt: string): string {
    return prompt.split('\n').find((l) => l.startsWith('Net Worth:')) ?? '';
}

describe('Atlas net-worth system context', () => {
    it('denominates the total in the SERVER currency, not the profile symbol', () => {
        // Profile is GBP but the server returned a EUR-denominated total —
        // exactly what the pre-FX net-worth deployment does for a user whose
        // only live linked accounts are in euros.
        const line = netWorthLine(
            buildSystemPrompt(
                makeContext({
                    currencySymbol: '£',
                    currencyCode: 'GBP',
                    netWorthMinor: 123456,
                    netWorthLiquidMinor: 200000,
                    netWorthDebtMinor: 76544,
                    netWorthCurrency: 'EUR',
                    netWorthFxConverted: true,
                }),
            ),
        );

        expect(line).toContain('1,234.56');
        expect(line).not.toContain('£');
        // And Atlas must be told the currency disagrees with the display one.
        expect(line).toContain('denominated in EUR');
        expect(line).toContain('GBP');
    });

    it('scales by the ISO minor unit, not a hardcoded /100 (OMR is 3dp)', () => {
        const line = netWorthLine(
            buildSystemPrompt(
                makeContext({
                    currencySymbol: 'ر.ع.',
                    currencyCode: 'OMR',
                    netWorthMinor: 1234567, // 1,234.567 OMR — /100 would say 12,345.67
                    netWorthLiquidMinor: 1234567,
                    netWorthDebtMinor: 0,
                    netWorthCurrency: 'OMR',
                    netWorthFxConverted: true,
                }),
            ),
        );

        expect(line).toContain('1,234.567');
        expect(line).not.toContain('12,345.67');
    });

    it('withholds the figure entirely when the server could not FX-convert', () => {
        const line = netWorthLine(
            buildSystemPrompt(
                makeContext({
                    netWorthMinor: 150000, // a raw GBP+EUR minor-unit sum — meaningless
                    netWorthLiquidMinor: 150000,
                    netWorthDebtMinor: 0,
                    netWorthCurrency: 'EUR',
                    netWorthFxConverted: false,
                }),
            ),
        );

        expect(line).toContain('not reliably available');
        // The mixed-unit number must not appear anywhere Atlas could quote it,
        // in any of the renderings the old and new code paths could produce.
        expect(line).not.toContain('1,500');
        expect(line).not.toContain('1500');
        expect(line).not.toContain('150000');
    });

    it('still reports normally when fx_converted is absent (pre-FX deployment)', () => {
        // `undefined`/null makes no claim either way — the single-currency
        // majority must not get a scary "unavailable" regression.
        const line = netWorthLine(
            buildSystemPrompt(
                makeContext({
                    netWorthMinor: 500000,
                    netWorthLiquidMinor: 500000,
                    netWorthDebtMinor: 0,
                    netWorthCurrency: 'GBP',
                    netWorthFxConverted: null,
                }),
            ),
        );

        expect(line).toContain('5,000.00');
        expect(line).not.toContain('not reliably available');
        // Server currency matches the profile, so no disambiguation note.
        expect(line).not.toContain('denominated in');
    });

    it('says so honestly when there is no net-worth data at all', () => {
        const line = netWorthLine(buildSystemPrompt(makeContext({ netWorthMinor: null })));
        expect(line).toBe('Net Worth: not available yet');
    });
});

// Weekly safe-to-spend review R2: when a bill could not be read or converted, the hook
// withholds the figure (safeToSpend null, no week) instead of computing it without that
// bill. The prompt must then say it is unavailable, never quote a number.
describe('Atlas safe-to-spend line when bills are unavailable', () => {
    const stsLine = (prompt: string) => prompt.split('\n').find((l) => l.startsWith('Safe-to-Spend Today:')) ?? '';

    it('quotes the figure when it is known', () => {
        expect(stsLine(buildSystemPrompt(makeContext({ safeToSpend: 12.5 })))).toBe('Safe-to-Spend Today: £12.50');
    });

    it('says unavailable, with no amount, when the hook withheld it', () => {
        const prompt = buildSystemPrompt(makeContext({ safeToSpend: null, safeWeek: null }));
        expect(stsLine(prompt)).toMatch(/^Safe-to-Spend Today: unavailable/);
        expect(stsLine(prompt)).not.toMatch(/£|\d/);
        expect(prompt).not.toContain('Safe-to-Spend This Week');
    });

    it('the hook computes no figure from a failed or incomplete bill inventory', () => {
        const src = require('fs').readFileSync(require('path').join(__dirname, '../hooks/useChatContext.ts'), 'utf8');
        expect(src).toMatch(/const derivedSafe = commitments && deriveSafeToSpend\(/);
        expect(src).toMatch(/setSafeToSpend\(derivedSafe \? derivedSafe\.safeToSpend : null\)/);
    });
});
