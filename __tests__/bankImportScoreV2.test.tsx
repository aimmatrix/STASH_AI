/**
 * __tests__/bankImportScoreV2.test.tsx
 *
 * Stash Score v2 on the Money Scan screen, real render (docs/score/
 * stash-score-v2-spec.md). The server sends `score_v2`; the screen only shows it.
 *
 *  - eligible: the number and band, then the pillar card with points / max and the
 *    evidence lines, caps first. Free: nothing here is behind a gate.
 *  - not eligible: no number at all, the reason, and the one action that restarts
 *    the picker.
 *  - the first-score baseline for v2 lives under its own key, so a v1 baseline is
 *    never compared with a v2 score (a fake drop).
 *  - `score_v2` absent or malformed: v1 renders exactly as before.
 *  - the profile's income is never used by v2.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/* ------------------------------------------------------------------ fakes */

jest.mock('@gorhom/bottom-sheet', () => {
    const R = require('react');
    const { View } = require('react-native');
    const BottomSheet = R.forwardRef(({ children }: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        R.useImperativeHandle(ref, () => ({ expand: () => undefined, close: () => undefined }));
        return R.createElement(View, null, children);
    });
    const Passthrough = ({ children }: { children?: React.ReactNode }) => R.createElement(View, null, children);
    return {
        __esModule: true,
        default: BottomSheet,
        BottomSheetModalProvider: Passthrough,
        BottomSheetScrollView: Passthrough,
    };
});
jest.mock('lottie-react-native', () => () => null);
// The score components reach RevenueCat through ProBadge/ProStatusContext, which cannot load under jest.
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));

const mockUser = { id: 'u-real', is_anonymous: false };
// A token refresh re-issues the user OBJECT (same id); a test swaps it to do the same.
const mockAuth: { user: { id: string; is_anonymous: boolean } } = { user: mockUser };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockAuth.user }) }));
jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP', loading: false }),
}));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn(async () => ({ isPro: true })) }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleAllSubscriptionReminders: jest.fn(async () => undefined) }));
jest.mock('../lib/reviewPrompt', () => ({ maybeRequestReview: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/walletName', () => ({
    getWalletDisplayName: (name: string | null | undefined) => name || 'Main account',
    useWalletDisplayName: () => null,
}));
jest.mock('../lib/freeTries', () => ({
    useFreeTries: () => ({ tries: null, loading: false, refresh: async () => null, markSpent: () => undefined }),
}));
jest.mock('../components/ProUpsellSheet', () => ({
    useProUpsellSheet: () => ({ open: jest.fn(), close: jest.fn(), visible: false, element: null }),
}));
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('../components/StatementAccountPicker', () => ({ StatementAccountPicker: () => null }));
jest.mock('../components/BankNameSheet', () => ({ BankNameSheet: () => null }));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: { webAudit: jest.fn(), proGateViewed: jest.fn() } }));

const mockPick = jest.fn();
jest.mock('../lib/scanTransactions', () => ({
    MAX_SCAN_SCREENSHOTS: 6,
    pickTransactionScreenshots: (...args: unknown[]) => mockPick(...args),
    deletePickerCacheCopies: jest.fn(async () => undefined),
}));

const mockInvoke = jest.fn();
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: (...args: unknown[]) => mockInvoke(...args) }));

// The screen's own reads (bank_accounts, subscriptions) answer empty; the profile
// read is the one await inside the shared processing, so it is the one a test can hold.
const mockProfile = jest.fn();
jest.mock('../lib/supabase', () => {
    const builder = (table: string) => {
        const chain: Record<string, unknown> = {};
        const self = () => chain;
        for (const method of ['select', 'eq', 'order', 'in', 'gte', 'lte', 'update', 'upsert', 'insert', 'delete', 'limit']) chain[method] = self;
        chain.single = () => (table === 'profiles' ? mockProfile() : Promise.resolve({ data: null, error: null }));
        chain.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
        return chain;
    };
    return {
        supabase: {
            from: (table: string) => builder(table),
            rpc: jest.fn(async () => ({ data: null, error: null })),
            auth: { getSession: jest.fn(async () => ({ data: { session: { user: { id: 'u-real', is_anonymous: false } } } })) },
        },
    };
});

import { Alert } from 'react-native';
import { BankImportScreen } from '../components/BankImportScreen';
import { lastScanKey, saveLastScan } from '../lib/statementScanStore';

/* ---------------------------------------------------------------- helpers */

const USER = 'u-real';
const COUNT_KEY = `@stashai:statement_scans:${USER}`;
const FIRST_KEY = `@stashai:first_statement_score:${USER}`;
const FIRST_V2_KEY = `@stashai:first_statement_score_v2:${USER}`;
const PROFILE = { monthly_income: 2400, income_sources: ['salary'], living_situation: 'Renting' };

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}

function payload(extra: Record<string, unknown> = {}, top: Record<string, unknown> = {}) {
    return {
        analysis: {
            subscriptions: [{ name: 'Netflix', amount: 10.99, frequency: 'monthly' }],
            suggested_budget: {
                needs: { total: 1200, categories: { Housing: 900, Food: 300 } },
                wants: { total: 500, categories: { Entertainment: 200, Shopping: 300 } },
                savings: { total: 300, categories: { Savings: 300 } },
            },
            observed_spending: [
                { category: 'Housing', monthly_average: 900 },
                { category: 'Food', monthly_average: 340 },
                { category: 'Entertainment', monthly_average: 180 },
                { category: 'Shopping', monthly_average: 260 },
            ],
            itemized_transactions: [],
            insights: [],
            warnings: [],
            monthly_income_estimate: 2300,
            months_covered: 2.5,
            transaction_count: 214,
            ...extra,
        },
        ...top,
    };
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function mountScreen() {
    const ui = render(<BankImportScreen />);
    await waitFor(() => expect(ui.queryByText('Add statement')).toBeTruthy());
    await flush();
    return ui;
}

async function startUpload(ui: ReturnType<typeof render>) {
    mockPick.mockResolvedValueOnce([{ uri: 'file:///shot.png', base64: 'AAAA', mimeType: 'image/png' }]);
    fireEvent.press(ui.getByText('Add statement'));
    fireEvent.press(ui.getByTestId('statement-source-photos'));
    await waitFor(() => expect(ui.queryByText('Read my statement')).toBeTruthy());
    fireEvent.press(ui.getByText('Read my statement'));
}

/** The plan's bucket amounts as rendered ("£1160" ...), in order: the budget the user sees. */
const planAmounts = (ui: ReturnType<typeof render>) =>
    ui.queryAllByText(/^£\d+$/).map((n) => String(n.props.children).replace(/,/g, ''));

const realConsoleError = console.error;
const consoleErrors: string[] = [];
beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        const first = typeof args[0] === 'string' ? args[0] : '';
        if (first.includes('not wrapped in act') || first.startsWith('Edge Function Error') || first.startsWith('Analysis Error')) return;
        consoleErrors.push(first);
        realConsoleError(...args);
    });
});

beforeEach(async () => {
    jest.clearAllMocks();
    consoleErrors.length = 0;
    mockAuth.user = mockUser;
    await AsyncStorage.clear();
    mockProfile.mockImplementation(async () => ({ data: PROFILE, error: null }));
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});


/* ------------------------------------------------------------------ tests */

const scoreV2 = (overrides: Record<string, unknown> = {}) => ({
    version: 'stash-score-v2',
    eligible: true,
    daysCovered: 31,
    score: 44,
    uncappedScore: 61,
    band: 'rebuild',
    pillars: [
        { key: 'means', points: 10, max: 35, evidence: [{ kind: 'kept_of_income', amount: 312, amount2: 1980, pct: 16 }] },
        { key: 'buffer', points: 25, max: 25, evidence: [{ kind: 'lowest_balance', amount: 120 }] },
        { key: 'risk', points: 0, max: 20, evidence: [{ kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 }] },
        { key: 'balance', points: 12, max: 20, evidence: [{ kind: 'wants_share', pct: 35 }] },
    ],
    caps: [
        { kind: 'gambling', cap: 44, evidence: { kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 } },
    ],
    figures: {},
    ...overrides,
});

const ineligible = (reason: string) => ({ version: 'stash-score-v2', eligible: false, ineligibleReason: reason, daysCovered: 16 });

/** Run one upload whose response carries `score_v2` (or not) and wait for the score section. */
async function scanWith(top: Record<string, unknown>, ui?: ReturnType<typeof render>) {
    const screen = ui ?? (await mountScreen());
    mockInvoke.mockResolvedValueOnce({ data: payload({}, top), error: null });
    await startUpload(screen);
    await waitFor(() => expect(screen.queryByText('Your Spending Score')).toBeTruthy());
    await flush();
    return screen;
}

// The ring's numeral is hidden from accessibility (the ring itself carries the value).
const HIDDEN = { includeHiddenElements: true } as const;
/** The number the ring shows (its numeral counts up, so read the value it carries). */
const ringValue = (ui: ReturnType<typeof render>) =>
    ui.queryByRole('progressbar', HIDDEN)?.props.accessibilityValue?.now ?? null;
const text = (ui: ReturnType<typeof render>) => JSON.stringify(ui.toJSON());

describe('score v2 is eligible', () => {
    it('shows the number, its band, the caps first, and every pillar with its points and evidence', async () => {
        const ui = await scanWith({ score_v2: scoreV2() });

        expect(ringValue(ui)).toBe(44);
        expect(ui.queryByText('Under pressure')).toBeTruthy();
        expect(ui.queryByText('Based on 31 days of statement')).toBeTruthy();

        // The card, free: no gate, no lock.
        expect(ui.queryByText('WHAT WENT INTO IT')).toBeTruthy();
        for (const label of ['Living within your means', 'Buffer & bills', 'Risky money', 'Spending balance']) {
            expect(ui.queryByText(label)).toBeTruthy();
        }
        const t = text(ui);
        for (const points of ['10/35', '25/25', '0/20', '12/20']) expect(t).toContain(points);
        expect(ui.queryByText(/Kept .*312.* of .*1,980.* coming in \(16%\) · target 20%/)).toBeTruthy();
        expect(ui.queryByText(/Lowest balance .*120/)).toBeTruthy();
        expect(ui.queryByText('Wants are 35% of income · guideline 30%')).toBeTruthy();

        // The cap is the first thing in the card, once (not repeated under Risky money).
        expect(ui.queryByText(`Why it can't go higher`)).toBeTruthy();
        const gambling = ui.queryAllByText(/on gambling \(bet365 biggest\) · 18% of income/);
        expect(gambling).toHaveLength(1);
        expect(ui.queryByText(/this caps the score at 44$/)).toBeTruthy();
        expect(t.indexOf(`Why it can't go higher`)).toBeLessThan(t.indexOf('Living within your means'));

        // Eligible leaves the rest of the sheet as it was: plan, bills and Apply.
        expect(ui.queryByText('Your monthly plan')).toBeTruthy();
        expect(ui.queryByText('Netflix')).toBeTruthy();
        expect(ui.queryByText('Add this to my plan')).toBeTruthy();

        // v1's own pillars and breakdown are gone: one story on screen.
        expect(ui.queryByText('Savings rate')).toBeNull();
        expect(ui.queryByText('Subscriptions')).toBeNull();
    });

    it('seeds its own baseline key and never touches the v1 key', async () => {
        await scanWith({ score_v2: scoreV2() });
        await waitFor(async () => expect(await AsyncStorage.getItem(FIRST_V2_KEY)).toBe('44'));
        expect(await AsyncStorage.getItem(FIRST_KEY)).toBeNull();
    });

    it('does not compare a v2 score with a v1 baseline (no fake drop)', async () => {
        await AsyncStorage.setItem(COUNT_KEY, '1');
        await AsyncStorage.setItem(FIRST_KEY, '80');
        const ui = await scanWith({ score_v2: scoreV2() });
        expect(text(ui)).not.toMatch(/since your first scan/);
        expect(await AsyncStorage.getItem(FIRST_KEY)).toBe('80');
        await waitFor(async () => expect(await AsyncStorage.getItem(FIRST_V2_KEY)).toBe('44'));
    });

    it('compares a v2 score with the v2 baseline', async () => {
        await AsyncStorage.setItem(COUNT_KEY, '1');
        await AsyncStorage.setItem(FIRST_V2_KEY, '50');
        const ui = await scanWith({ score_v2: scoreV2() });
        expect(ui.queryByText('Down 6 since your first scan')).toBeTruthy();
    });

    it('is the same score and evidence whatever income the profile holds', async () => {
        // The plan below the score is still built from the profile; the score is not.
        const scoreCard = (ui: ReturnType<typeof render>) => ({
            ring: ringValue(ui),
            lines: ui.queryAllByText(/Kept |Lowest balance|Wants are|on gambling|Spent |\d+\/\d+/).map((n) => JSON.stringify(n.props.children)),
        });
        const low = await scanWith({ score_v2: scoreV2() });
        const before = scoreCard(low);
        low.unmount();
        await AsyncStorage.clear();
        mockProfile.mockImplementation(async () => ({ data: { ...PROFILE, monthly_income: 90000 }, error: null }));
        const high = await scanWith({ score_v2: scoreV2() });
        expect(before.ring).toBe(44);
        expect(before.lines.length).toBeGreaterThan(3);
        expect(scoreCard(high)).toEqual(before);
    });

    it('comes back from the saved scan as the same v2 result', async () => {
        await saveLastScan(USER, { data: payload({}, { score_v2: scoreV2() }) as any, profile: PROFILE, currencyCode: 'GBP', seen: true });
        const ui = await mountScreen();
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());
        expect(ringValue(ui)).toBe(44);
        expect(ui.queryByText('Living within your means')).toBeTruthy();
    });
});

describe('score v2 is not eligible', () => {
    it.each([
        ['short_history', 'Upload at least one full month', 'We need 28+ days of statement to give a fair score.'],
        ['no_income', `We couldn't see your income`, 'Upload the account your pay goes into.'],
        ['no_rows', `We couldn't read this statement clearly`, 'Try the PDF from your banking app.'],
    ])('%s: no number, the reason and one action', async (reason, title, body) => {
        const ui = await scanWith({ score_v2: ineligible(reason) });

        expect(ui.queryByText(title)).toBeTruthy();
        expect(ui.queryByText(body)).toBeTruthy();
        expect(ui.queryByText('Upload another statement')).toBeTruthy();
        // No number, no band word, no pillars, no v1 fallback.
        expect(ui.queryByText('OUT OF 100', HIDDEN)).toBeNull();
        expect(ui.queryByRole('progressbar', HIDDEN)).toBeNull();
        for (const word of ['Excellent', 'Solid', 'Needs attention', 'Under pressure']) expect(ui.queryByText(word)).toBeNull();
        expect(ui.queryByText('WHAT WENT INTO IT')).toBeNull();
        expect(ui.queryByText('Savings rate')).toBeNull();
        // The only action is the upload: no plan, no bills, no Apply.
        expect(ui.queryByText('Your monthly plan')).toBeNull();
        expect(ui.queryByText('Netflix')).toBeNull();
        expect(ui.queryByText('Add this to my plan')).toBeNull();
        expect(ui.queryByText('Personalised Insights')).toBeNull();
        expect(ui.queryByText('Spending Warnings')).toBeNull();
        // Nothing to compare a later score with: no baseline of either kind.
        expect(await AsyncStorage.getItem(FIRST_V2_KEY)).toBeNull();
        expect(await AsyncStorage.getItem(FIRST_KEY)).toBeNull();
    });

    it('"Upload another statement" restarts the picker', async () => {
        const ui = await scanWith({ score_v2: ineligible('short_history') });
        fireEvent.press(ui.getByText('Upload another statement'));
        await flush();
        expect(ui.queryByText('Your Spending Score')).toBeNull();
        expect(ui.queryByText('Upload another statement')).toBeNull();
        expect(ui.queryByText('Add statement')).toBeTruthy();
    });

    it('the first eligible scan afterwards becomes the baseline', async () => {
        const ui = await scanWith({ score_v2: ineligible('short_history') });
        fireEvent.press(ui.getByText('Upload another statement'));
        await flush();
        await scanWith({ score_v2: scoreV2({ score: 71, band: 'solid', caps: [] }) }, ui);
        await waitFor(async () => expect(await AsyncStorage.getItem(FIRST_V2_KEY)).toBe('71'));
    });
});

describe('score v2 is absent or unusable: v1 is unchanged', () => {
    it('absent: the v1 hero, pillars and baseline', async () => {
        const ui = await scanWith({});
        expect(ui.queryByText('Savings rate')).toBeTruthy();
        expect(ui.queryByText('WHAT WENT INTO IT')).toBeTruthy();
        expect(ui.queryByText(`Why it can't go higher`)).toBeNull();
        await waitFor(async () => expect(await AsyncStorage.getItem(FIRST_KEY)).not.toBeNull());
        expect(await AsyncStorage.getItem(FIRST_V2_KEY)).toBeNull();
    });

    it.each([
        ['another version', { version: 'stash-score-v9', eligible: true, score: 40, pillars: [] }],
        ['a string', 'nope'],
        ['an eligible result with no number', { version: 'stash-score-v2', eligible: true, pillars: [] }],
    ])('malformed (%s): v1 shows', async (_name, bad) => {
        const ui = await scanWith({ score_v2: bad });
        expect(ui.queryByText('Savings rate')).toBeTruthy();
        expect(ui.queryByText('Upload another statement')).toBeNull();
        expect(await AsyncStorage.getItem(FIRST_V2_KEY)).toBeNull();
    });
});
