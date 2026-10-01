/**
 * __tests__/auditScreen.test.tsx
 *
 * The Strategic Audit screen (app/(tabs)/audit.tsx), by user state:
 *   - Pro: words cached per month/currency, auto-generated once, refresh at most
 *     once a day (and it says so), errors show a real "Try again";
 *   - Free with the ONE free audit: an offer, a confirmation, then it is spent
 *     (use_free_audit:true is sent) and saved for good; nothing is offered when
 *     there is too little data or the server cannot say;
 *   - Free without it: an honest upgrade card whose one button opens the paywall;
 *   - the score is always the app's own (facts.score), whatever the server says;
 *   - a currency change while mounted re-keys everything (no stale closure).
 */
import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

// ── Mutable mock state ───────────────────────────────────────────────────────
const mockUser: { current: { id: string } | null } = { current: { id: 'u1' } };
const mockCurrency = { currencySymbol: '£', currencyCode: 'GBP' };
const mockPro = { viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() };
const mockTriesState: { tries: { nearby: number; statementScan: number; audit: number } | null; loading: boolean } = {
    tries: null,
    loading: false,
};
const mockMarkSpent = jest.fn();
const mockRefreshTries = jest.fn().mockResolvedValue(null);
let mockRows: any[] = [];
let mockProfile: any = { monthly_income: 2000, next_payday: null, last_income_processed_at: null };
// The payday banner's profile read: every column list it asked for, and (when set)
// the error code a read that includes the credited-payday marker fails with.
let mockProfileSelects: string[] = [];
let mockMarkerReadError: string | null = null;
// How many profile reads fail first with an error that names no column (a network blip).
let mockProfileTransientFailures = 0;

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('@react-navigation/native', () => {
    const React = require('react');
    return { useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) };
});
jest.mock('lucide-react-native', () => ({
    ArrowLeft: () => null,
    FileText: () => null,
    PartyPopper: () => null,
    RefreshCw: () => null,
}));
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: ({ children }: any) => <View>{children}</View> };
});
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
jest.mock('../utils/paydayLogic', () => ({ parseLocalDate: (s: string) => new Date(s) }));
jest.mock('../components/MerchantNudgeCard', () => ({ MerchantNudgeCard: () => null }));
jest.mock('../components/animations/MonthlyAuditScan', () => ({ MonthlyAuditScan: () => null }));
jest.mock('../components/SubscriptionAuditCard', () => ({ SubscriptionAuditCard: () => null }));
jest.mock('../components/WealthGrowthChart', () => ({ WealthGrowthChart: () => null }));
jest.mock('../components/ScoreRing', () => {
    const { Text } = require('react-native');
    return { ScoreRing: ({ score }: { score: number }) => <Text testID="score-ring">{String(score)}</Text> };
});
jest.mock('../hooks/useInsightAction', () => ({ useInsightAction: () => jest.fn() }));
jest.mock('../hooks/useMerchantNudge', () => ({
    useMerchantNudge: () => ({ candidate: null, loading: false, dismiss: jest.fn(), optOut: jest.fn() }),
}));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ hidePaydayFeatures: false }) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser.current }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => mockCurrency }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../lib/freeTries', () => ({
    useFreeTries: () => ({
        tries: mockTriesState.tries,
        loading: mockTriesState.loading,
        refresh: mockRefreshTries,
        markSpent: mockMarkSpent,
    }),
}));
jest.mock('../lib/subscription', () => ({ ensureStashProSync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
jest.mock('../lib/gemini_v2', () => ({ generateAIInsights: jest.fn(), fetchStoredFreeAudit: jest.fn() }));
jest.mock('../lib/runwayStore', () => ({ loadActiveRunwayState: jest.fn() }));
jest.mock('../lib/safeToSpendInputs', () => ({
    loadSafeToSpendInputs: jest.fn(),
    computeSafeToSpend: jest.fn(),
}));
jest.mock('../lib/supabase', () => {
    const builder = (table: string) => {
        const b: any = {};
        b.select = (cols: string) => {
            if (table === 'profiles') mockProfileSelects.push(String(cols));
            b.cols = String(cols);
            return b;
        };
        b.eq = () => b;
        b.gte = () => b;
        b.order = () => Promise.resolve({ data: mockRows, error: null });
        b.single = () => {
            if (table !== 'profiles') return Promise.resolve({ data: null, error: null });
            const withMarker = String(b.cols).includes('last_credited_payday');
            if (mockProfileTransientFailures > 0) {
                mockProfileTransientFailures -= 1;
                return Promise.resolve({ data: null, error: { code: '08006', message: 'network connection lost' } });
            }
            if (withMarker && mockMarkerReadError) {
                return Promise.resolve({ data: null, error: { code: mockMarkerReadError, message: 'column profiles.last_credited_payday does not exist' } });
            }
            // A read without the marker column never has the key (like the real table).
            const data = { ...mockProfile };
            if (!withMarker) delete data.last_credited_payday;
            return Promise.resolve({ data, error: null });
        };
        return b;
    };
    return { supabase: { from: jest.fn((t: string) => builder(t)) } };
});

import AuditScreen from '../app/(tabs)/audit';
import { fetchStoredFreeAudit, generateAIInsights } from '../lib/gemini_v2';
import { ensureStashProSync } from '../lib/subscription';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { computeSafeToSpend, loadSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { loadActiveRunwayState } from '../lib/runwayStore';
import { toLocalYmd } from '../lib/auditFacts';
import { monthKeyOf, freeAuditKey, auditRefreshKey, proAuditCacheKey } from '../lib/auditStorage';

const generate = generateAIInsights as jest.Mock;
const fetchStored = fetchStoredFreeAudit as jest.Mock;
const loadInputs = loadSafeToSpendInputs as jest.Mock;
const compute = computeSafeToSpend as jest.Mock;
const loadRunway = loadActiveRunwayState as jest.Mock;

// ── Fixtures ─────────────────────────────────────────────────────────────────
function daysAgo(n: number, hour = 10): string {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, hour, 0, 0).toISOString();
}
function enoughRows(n = 12): any[] {
    return Array.from({ length: n }, (_, i) => ({
        id: `t${i}`, amount: -20, category: 'Food', merchant: 'Tesco', description: null,
        created_at: daysAgo(i % 6), currency_code: 'GBP', bank_account_id: null, is_sample: false,
    }));
}
const TODAY = () => toLocalYmd(new Date());
const MONTH = () => monthKeyOf(new Date());

const WORDS = {
    headline: 'Food is your biggest leak',
    insights: [
        { id: 'insight_1', icon: '🍔', title: 'Top spend', metric: '£240', summary: 'Food took most of your spending.', severity: 'watch', action: 'Review your food spending' },
    ],
};
const okAudit = (over: Record<string, unknown> = {}) => ({ ok: true, audit: { score: 3, grade: 'At Risk', ...WORDS, ...over } });

function stsStub() {
    const now = new Date();
    return {
        safeToSpend: 14, dailyAllowance: 20, upcomingBillsReserve: 0, goalReservePerDay: 0, limitingConstraint: 'budget',
        monthlyBudget: 1000, cycleBudget: 1000, cycleSpent: 400,
        payCycle: {
            cycleStart: new Date(now.getFullYear(), now.getMonth(), 1),
            nextPayday: new Date(now.getFullYear(), now.getMonth() + 1, 1),
            daysRemaining: 10,
            cadence: 'monthly',
        },
    };
}

/** The score the screen must show for the default fixtures: read it off what generate was given. */
function scoreSentToServer(): number {
    return generate.mock.calls[0][0].facts.score.total;
}

let alertSpy: jest.SpyInstance;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockUser.current = { id: 'u1' };
    mockCurrency.currencyCode = 'GBP';
    mockCurrency.currencySymbol = '£';
    mockPro.viewerIsPro = true;
    mockPro.proStatusLoading = false;
    mockTriesState.tries = null;
    mockTriesState.loading = false;
    mockRows = enoughRows();
    mockProfile = { monthly_income: 2000, next_payday: null, last_income_processed_at: null };
    mockProfileSelects = [];
    mockMarkerReadError = null;
    mockProfileTransientFailures = 0;
    loadInputs.mockResolvedValue({ profile: { monthly_income: 2000 }, homeCurrency: 'GBP', subscriptions: [], goals: [], liquidCash: 500, transactions: [] });
    compute.mockImplementation(() => stsStub());
    loadRunway.mockResolvedValue(null);
    generate.mockResolvedValue(okAudit());
    fetchStored.mockResolvedValue({ status: 'none' });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
    alertSpy.mockRestore();
});

/** Presses "Use it" on the most recent confirmation Alert. */
async function confirmLatestAlert() {
    const calls = alertSpy.mock.calls;
    const buttons = calls[calls.length - 1][2];
    expect(buttons.map((b: any) => b.text)).toEqual(['Cancel', 'Use it']);
    await act(async () => { buttons[1].onPress(); });
}

/** Mounts the screen and lets its first async loads settle inside act. */
async function renderScreen() {
    const utils = render(<AuditScreen />);
    await act(async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    return utils;
}

// ── Pro ──────────────────────────────────────────────────────────────────────
describe('Pro', () => {
    it('writes this month\'s audit once, with the facts, caches it per month and currency, and never sends use_free_audit', async () => {
        const { findByText, getByTestId } = await renderScreen();

        await findByText('Top spend');
        expect(generate).toHaveBeenCalledTimes(1);
        const input = generate.mock.calls[0][0];
        expect(input.useFreeAudit).toBe(false);
        expect(input.currencyCode).toBe('GBP');
        expect(input.currentBalance).toBe(500); // liquid cash, not the manual wallet
        expect(input.facts.version).toBe(1);
        expect(input.facts.currency).toBe('GBP');
        expect(input.transactions.length).toBe(12);
        expect(input.transactions[0]).toEqual(expect.objectContaining({ date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));

        // The cache key is per user, month and currency, not per last transaction.
        const key = `strategic_audit_v5_u1_${MONTH()}_GBP`;
        expect(key).toBe(proAuditCacheKey('u1', MONTH(), 'GBP'));
        const stored = JSON.parse((await AsyncStorage.getItem(key)) as string);
        expect(stored.headline).toBe('Food is your biggest leak');
        expect(stored.insights).toHaveLength(1);
        // Only the words are stored, never a score.
        expect(stored.score).toBeUndefined();
        expect(await AsyncStorage.getItem(auditRefreshKey('u1'))).toBe(TODAY());

        // The score on screen is the app's own.
        expect(getByTestId('score-ring').props.children).toBe(String(scoreSentToServer()));
    });

    it('audit review: an active Runway is what the facts quote (the dashboard\'s figure), not the budget number', async () => {
        loadRunway.mockResolvedValue({ todaySafeToSpend: 4, dailyAllowance: 4, tomorrowAllowance: 4, reservedForBills: 0 });
        compute.mockImplementation(() => ({ ...stsStub(), safeToSpend: 98.8, dailyAllowance: 98.8 }));
        const { findByText } = await renderScreen();
        await findByText('Top spend');
        const facts = generate.mock.calls[0][0].facts;
        expect(loadRunway).toHaveBeenCalledWith('u1', true);
        expect(facts.safeToSpend.today).toBe(4);
        expect(facts.safeToSpend.dailyAllowance).toBe(4);
    });

    it('audit review: a failed Runway read sends NO safe-to-spend figure (unknown), and the audit still runs', async () => {
        loadRunway.mockRejectedValue(new Error('offline'));
        compute.mockImplementation(() => ({ ...stsStub(), safeToSpend: 98.8, dailyAllowance: 98.8 }));
        const { findByText } = await renderScreen();
        await findByText('Top spend');
        expect(generate.mock.calls[0][0].facts.safeToSpend).toBeNull();
    });

    it('shows the four parts of the score with their notes', async () => {
        const { findByText, getAllByText } = await renderScreen();
        await findByText('Top spend');
        for (const label of ['Savings', 'Budget', 'Cash runway', 'Subscriptions']) expect(getAllByText(label).length).toBeGreaterThan(0);
        const facts = generate.mock.calls[0][0].facts;
        for (const c of facts.score.components) expect(getAllByText(`${c.points}/${c.max}`).length).toBeGreaterThan(0);
        expect(getAllByText(/of your income|to see this|budget pace/).length).toBeGreaterThan(0);
    });

    it('uses the cached words and does not call the server again', async () => {
        await AsyncStorage.setItem(
            proAuditCacheKey('u1', MONTH(), 'GBP'),
            JSON.stringify({ ...WORDS, savedAt: new Date().toISOString() }),
        );
        const { findByText } = await renderScreen();
        await findByText('Top spend');
        expect(generate).not.toHaveBeenCalled();
    });

    it('the score is recomputed locally even when the words are cached (a new expense moves it)', async () => {
        await AsyncStorage.setItem(
            proAuditCacheKey('u1', MONTH(), 'GBP'),
            JSON.stringify({ ...WORDS, savedAt: new Date().toISOString() }),
        );
        const first = await renderScreen();
        await first.findByText('Top spend');
        const before = first.getByTestId('score-ring').props.children;
        first.unmount();

        mockRows = [...enoughRows(), ...Array.from({ length: 6 }, (_, i) => ({ ...enoughRows()[0], id: `big${i}`, amount: -400, created_at: daysAgo(i) }))];
        const second = await renderScreen();
        await second.findByText('Top spend');
        expect(second.getByTestId('score-ring').props.children).not.toBe(before);
        expect(generate).not.toHaveBeenCalled();
    });

    it('a server score that differs is ignored: the ring shows the facts score', async () => {
        generate.mockResolvedValue(okAudit({ score: 3, grade: 'At Risk', headline: 'Fine' }));
        const { findByText, getByTestId, queryByText } = await renderScreen();
        await findByText('Top spend');
        const facts = generate.mock.calls[0][0].facts;
        expect(getByTestId('score-ring').props.children).toBe(String(facts.score.total));
        expect(facts.score.total).not.toBe(3);
        // and the grade word is the facts' grade, not the server's
        expect(queryByText(facts.score.grade === 'At Risk' ? 'zzz' : 'At Risk')).toBeNull();
    });

    it('a headline that quotes a score is not shown next to the live score', async () => {
        generate.mockResolvedValue(okAudit({ headline: 'Your money score is 62/100: Steady.' }));
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend');
        expect(queryByText(/62\/100/)).toBeNull();
        expect(queryByText('Your financial health for the last 30 days.')).not.toBeNull();
    });

    it('refresh: once a day. On the same day it explains instead of doing nothing', async () => {
        const { findByText, getByLabelText } = await renderScreen();
        await findByText('Top spend');
        expect(generate).toHaveBeenCalledTimes(1);

        fireEvent.press(getByLabelText('Refresh strategic audit'));
        expect(alertSpy).toHaveBeenCalledWith('Already refreshed today', 'You can refresh again tomorrow');
        expect(generate).toHaveBeenCalledTimes(1);
    });

    it('refresh: allowed again the next day, and regenerates', async () => {
        await AsyncStorage.setItem(proAuditCacheKey('u1', MONTH(), 'GBP'), JSON.stringify({ ...WORDS, savedAt: new Date().toISOString() }));
        await AsyncStorage.setItem(auditRefreshKey('u1'), '2000-01-01');
        generate.mockResolvedValue(okAudit({ headline: 'Fresh words', insights: [{ ...WORDS.insights[0], id: 'insight_9', title: 'Fresh card' }] }));
        const { findByText, getByLabelText } = await renderScreen();
        await findByText('Top spend');

        fireEvent.press(getByLabelText('Refresh strategic audit'));
        await findByText('Fresh card');
        expect(generate).toHaveBeenCalledTimes(1);
        expect(alertSpy).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(auditRefreshKey('u1'))).toBe(TODAY());
    });

    it('does not offer a free audit or an upgrade card', async () => {
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend');
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(queryByText('Try Pro free')).toBeNull();
    });

    it('waits while entitlement is unresolved: no upgrade card, no call', async () => {
        mockPro.viewerIsPro = false;
        mockPro.proStatusLoading = true;
        const { queryByText } = await renderScreen();
        await act(async () => { await Promise.resolve(); });
        expect(queryByText('Try Pro free')).toBeNull();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(generate).not.toHaveBeenCalled();
    });

    it('stale entitlement: a 402 for a Pro viewer syncs once and asks again', async () => {
        generate
            .mockResolvedValueOnce({ ok: false, error: 'pro_required', message: 'This feature requires Stash Pro.' })
            .mockResolvedValueOnce(okAudit());
        const { findByText } = await renderScreen();
        await findByText('Top spend');
        expect(ensureStashProSync).toHaveBeenCalledTimes(1);
        expect(generate).toHaveBeenCalledTimes(2);
    });
});

// ── Errors ───────────────────────────────────────────────────────────────────
describe('errors', () => {
    it('shows the error with a real Try again, never the thinking card, and caches nothing', async () => {
        generate.mockResolvedValueOnce({ ok: false, error: 'failed', message: 'Too many requests — please wait a moment and try again.' });
        const { findByText, getByText, queryByText } = await renderScreen();

        await findByText('Too many requests — please wait a moment and try again.');
        expect(queryByText('Thinking…')).toBeNull();
        expect(queryByText('Atlas is analyzing your data.')).toBeNull();
        expect(queryByText('Analysing Financial Data…')).toBeNull();
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'GBP'))).toBeNull();
        expect(await AsyncStorage.getItem(auditRefreshKey('u1'))).toBeNull();
        // The score is still shown: it never needed the server.
        expect(queryByText('Cash runway')).not.toBeNull();

        generate.mockResolvedValueOnce(okAudit());
        fireEvent.press(getByText('Try again'));
        await findByText('Top spend');
        expect(generate).toHaveBeenCalledTimes(2);
        expect(queryByText('Try again')).toBeNull();
    });

    it('a failed automatic attempt does not retry by itself on the next render', async () => {
        generate.mockResolvedValue({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        const { findByText, rerender } = await renderScreen();
        await findByText('Something went wrong. Please try again.');
        rerender(<AuditScreen />);
        await act(async () => { await Promise.resolve(); });
        expect(generate).toHaveBeenCalledTimes(1);
    });

    it('a failed load of the money data is an error with Try again, not a score built from zeros', async () => {
        loadInputs.mockRejectedValueOnce(new Error('safe-to-spend transactions read failed'));
        const { findByText, queryByTestId, getByText } = await renderScreen();
        await findByText('Something went wrong. Please try again.');
        expect(queryByTestId('score-ring')).toBeNull();
        expect(generate).not.toHaveBeenCalled();

        loadInputs.mockResolvedValue({ profile: { monthly_income: 2000 }, homeCurrency: 'GBP', subscriptions: [], goals: [], liquidCash: 500, transactions: [] });
        fireEvent.press(getByText('Try again'));
        await findByText('Top spend');
    });
});

// ── Free ─────────────────────────────────────────────────────────────────────
describe('free, with the one free audit', () => {
    beforeEach(() => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
    });

    it('offers it, shows the live score, and calls nothing yet', async () => {
        const { findByText, getByTestId } = await renderScreen();
        await findByText('Get your free Strategic Audit');
        await findByText("It's a one-time free audit.");
        expect(getByTestId('score-ring')).toBeTruthy();
        expect(generate).not.toHaveBeenCalled();
    });

    it('asks first: Cancel does nothing', async () => {
        const { findByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));

        expect(alertSpy).toHaveBeenCalledTimes(1);
        const [title, , buttons] = alertSpy.mock.calls[0];
        expect(title).toBe('Are you sure you want to use your free audit now?');
        expect(buttons.map((b: any) => b.text)).toEqual(['Cancel', 'Use it']);
        await act(async () => { buttons[0].onPress?.(); });
        expect(generate).not.toHaveBeenCalled();
        expect(markSpentCalls()).toBe(0);
    });

    it('Use it: sends use_free_audit, spends the try, saves the audit for good and shows it', async () => {
        const { findByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        const buttons = alertSpy.mock.calls[0][2];
        await act(async () => { buttons[1].onPress(); });

        await findByText('Top spend');
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate.mock.calls[0][0].useFreeAudit).toBe(true);
        expect(mockMarkSpent).toHaveBeenCalledWith('audit');
        expect(mockRefreshTries).toHaveBeenCalled();

        const saved = JSON.parse((await AsyncStorage.getItem(freeAuditKey('u1'))) as string);
        expect(saved.insights).toHaveLength(1);
        expect(freeAuditKey('u1')).toBe('strategic_audit_free_u1');
        // A free audit is not a Pro month cache and does not start the refresh cooldown.
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'GBP'))).toBeNull();
        expect(await AsyncStorage.getItem(auditRefreshKey('u1'))).toBeNull();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
    });

    it('the server says it is already used (402 free_audit_used): stop offering, show the upgrade card, no error', async () => {
        generate.mockResolvedValue({ ok: false, error: 'free_audit_used', message: 'This feature requires Stash Pro.' });
        const { findByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await act(async () => { alertSpy.mock.calls[0][2][1].onPress(); });

        await waitFor(() => expect(mockMarkSpent).toHaveBeenCalledWith('audit'));
        expect(mockRefreshTries).toHaveBeenCalled();
        expect(queryByText('Try again')).toBeNull();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
    });

    it('a failure shows ONE green button (Try again), not the offer too; the try is still there afterwards', async () => {
        generate.mockResolvedValueOnce({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        const { findByText, getByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await act(async () => { alertSpy.mock.calls[0][2][1].onPress(); });

        await findByText('Something went wrong. Please try again.');
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(getByText('Try again')).toBeTruthy();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();

        // Try again is a NEW spend of the (refunded) try, so it asks first, exactly like the offer did.
        generate.mockResolvedValueOnce(okAudit());
        alertSpy.mockClear();
        await act(async () => { fireEvent.press(getByText('Try again')); });
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(generate).toHaveBeenCalledTimes(1);
        await confirmLatestAlert();
        await findByText('Top spend');
        expect(generate).toHaveBeenCalledTimes(2);
        expect(generate.mock.calls[1][0].useFreeAudit).toBe(true);
        expect(mockMarkSpent).toHaveBeenCalledWith('audit');
    });

    it('review finding A: another request is still writing it (409): "still being written", Try again, nothing spent or saved', async () => {
        generate.mockResolvedValueOnce({
            ok: false,
            error: 'in_progress',
            message: 'Your audit is still being written. Try again in a moment.',
        });
        const { findByText, getByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await act(async () => { alertSpy.mock.calls[0][2][1].onPress(); });

        await findByText('Your audit is still being written. Try again in a moment.');
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(getByText('Try again')).toBeTruthy();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();

        // Try again asks first (a spend), then sends the same free request; the server now replays the stored audit as a normal success.
        generate.mockResolvedValueOnce(okAudit());
        alertSpy.mockClear();
        await act(async () => { fireEvent.press(getByText('Try again')); });
        await confirmLatestAlert();
        await findByText('Top spend');
        expect(generate.mock.calls[1][0].useFreeAudit).toBe(true);
        expect(mockMarkSpent).toHaveBeenCalledWith('audit');
        expect(JSON.parse((await AsyncStorage.getItem(freeAuditKey('u1'))) as string).insights).toHaveLength(1);
    });

    it('review finding C: a generation the server refunded (502) is an error card with Try again: nothing saved, the offer survives the retry', async () => {
        // lib/gemini_v2 maps 502 audit_generation_failed to { ok:false, error:'failed' }
        generate.mockResolvedValueOnce({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        const { findByText, getByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await act(async () => { alertSpy.mock.calls[0][2][1].onPress(); });

        await findByText('Something went wrong. Please try again.');
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(mockRefreshTries).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(getByText('Try again')).toBeTruthy();
        // never asks the restore endpoint while a try is still available
        expect(fetchStored).not.toHaveBeenCalled();
    });

    it('is NOT offered (and nothing is spent) when there is too little data', async () => {
        mockRows = enoughRows(9);
        const { findByText, queryByText } = await renderScreen();
        await findByText('Log a few more days of spending and your audit will be ready');
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(generate).not.toHaveBeenCalled();
    });
});

describe('free, audit already used', () => {
    beforeEach(() => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 0 };
    });

    it('with a saved audit: shows it with its date and one Try Pro free button; calls nothing', async () => {
        await AsyncStorage.setItem(freeAuditKey('u1'), JSON.stringify({ ...WORDS, savedAt: new Date(2026, 8, 20).toISOString() }));
        const { findByText, getByText, queryByText } = await renderScreen();

        await findByText('Top spend');
        expect(getByText(/^Your free audit from /)).toBeTruthy();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        fireEvent.press(getByText('Try Pro free'));
        expect(mockPro.openPaywall).toHaveBeenCalledTimes(1);
        expect(generate).not.toHaveBeenCalled();
    });

    it('the saved audit keeps the LIVE score, not the one it was written under', async () => {
        await AsyncStorage.setItem(freeAuditKey('u1'), JSON.stringify({ ...WORDS, savedAt: new Date().toISOString() }));
        const { findByText, getByTestId } = await renderScreen();
        await findByText('Top spend');
        const shown = Number(getByTestId('score-ring').props.children);
        expect(shown).toBeGreaterThan(0);
        expect(shown).toBeLessThanOrEqual(100);
    });

    it('review finding A: nothing saved on this phone but the server has the audit: restored, saved, dated; no try spent, no generation', async () => {
        fetchStored.mockResolvedValue({ status: 'done', audit: WORDS });
        const { findByText, getByText, queryByText } = await renderScreen();

        await findByText('Top spend');
        expect(fetchStored).toHaveBeenCalledTimes(1);
        expect(generate).not.toHaveBeenCalled();
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(getByText(/^Your free audit from /)).toBeTruthy();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        const saved = JSON.parse((await AsyncStorage.getItem(freeAuditKey('u1'))) as string);
        expect(saved.headline).toBe('Food is your biggest leak');
        expect(saved.insights).toHaveLength(1);
    });

    it('a restored free audit keeps the day it was ORIGINALLY written (not the restore day)', async () => {
        const original = new Date(2026, 7, 14, 9, 30).toISOString();
        fetchStored.mockResolvedValue({ status: 'done', audit: WORDS, savedAt: original });
        const { findByText, getByText } = await renderScreen();

        await findByText('Top spend');
        const expected = new Date(original).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
        const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
        expect(expected).not.toBe(today);
        expect(getByText(`Your free audit from ${expected}`)).toBeTruthy();
        const saved = JSON.parse((await AsyncStorage.getItem(freeAuditKey('u1'))) as string);
        expect(saved.savedAt).toBe(original);
    });

    it('a REPLAYED free audit (use_free_audit answered from the stored copy) keeps its original day too; a fresh one is dated now', async () => {
        const original = new Date(2026, 7, 14, 9, 30).toISOString();
        generate.mockResolvedValueOnce({ ...okAudit(), savedAt: original });
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        mockPro.viewerIsPro = false;
        const { findByText, getByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await act(async () => { alertSpy.mock.calls[0][2][1].onPress(); });
        await findByText('Top spend');
        const expected = new Date(original).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
        expect(getByText(`Your free audit from ${expected}`)).toBeTruthy();
        expect(JSON.parse((await AsyncStorage.getItem(freeAuditKey('u1'))) as string).savedAt).toBe(original);
    });

    it('nothing on the server either: the upgrade card, asked once, nothing saved', async () => {
        const { findByText } = await renderScreen();
        await findByText('Full audit with Stash Pro');
        expect(fetchStored).toHaveBeenCalledTimes(1);
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
    });

    it('audit review: the server holds an UNFINISHED audit (pending): "Your free audit didn\'t finish" with ONE button, no upgrade card', async () => {
        fetchStored.mockResolvedValue({ status: 'pending', stale: true });
        const { findByText, getByText, queryByText, getAllByText } = await renderScreen();

        await findByText("Your free audit didn't finish");
        expect(getByText('Finish my free audit')).toBeTruthy();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(getAllByText('Finish my free audit')).toHaveLength(1);
        expect(generate).not.toHaveBeenCalled();
    });

    it('Finish my free audit: sends use_free_audit:true with NO "are you sure" (the try is spent), saves the audit for good and clears the card', async () => {
        fetchStored.mockResolvedValue({ status: 'pending', stale: true });
        const { findByText, queryByText } = await renderScreen();
        await act(async () => { fireEvent.press(await findByText('Finish my free audit')); });

        await findByText('Top spend');
        expect(alertSpy).not.toHaveBeenCalled();
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate.mock.calls[0][0].useFreeAudit).toBe(true);
        expect(mockMarkSpent).toHaveBeenCalledWith('audit');
        expect(JSON.parse((await AsyncStorage.getItem(freeAuditKey('u1'))) as string).insights).toHaveLength(1);
        expect(queryByText("Your free audit didn't finish")).toBeNull();
        expect(queryByText('Finish my free audit')).toBeNull();
    });

    it('a pending audit that is still fresh (409 in progress): "still being written" with Try again, then finishes', async () => {
        fetchStored.mockResolvedValue({ status: 'pending', stale: false });
        generate.mockResolvedValueOnce({
            ok: false,
            error: 'in_progress',
            message: 'Your audit is still being written. Try again in a moment.',
        });
        const { findByText, getByText, queryByText } = await renderScreen();
        await act(async () => { fireEvent.press(await findByText('Finish my free audit')); });

        await findByText('Your audit is still being written. Try again in a moment.');
        expect(mockMarkSpent).not.toHaveBeenCalled();
        // ONE green button: the error's Try again, not the finish card as well.
        expect(queryByText('Finish my free audit')).toBeNull();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        generate.mockResolvedValueOnce(okAudit());
        // "Finish my free audit" itself asks nothing (its try is spent), but its FAILURE hands the try
        // back, so the retry behind the error card is a new spend and asks like any other.
        await act(async () => { fireEvent.press(getByText('Try again')); });
        expect(alertSpy).toHaveBeenCalledTimes(1);
        await confirmLatestAlert();
        await findByText('Top spend');
        expect(generate.mock.calls[1][0].useFreeAudit).toBe(true);
    });

    it('audit review: the restore check itself fails (offline): a retry card, NOT the upgrade card; retry asks again and restores', async () => {
        fetchStored.mockResolvedValueOnce({ status: 'error' });
        const { findByText, getByText, queryByText } = await renderScreen();

        await findByText("We couldn't reach Stash AI. Check your internet and try again.");
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        expect(getByText('Try again')).toBeTruthy();
        expect(fetchStored).toHaveBeenCalledTimes(1);

        fetchStored.mockResolvedValueOnce({ status: 'done', audit: WORDS });
        await act(async () => { fireEvent.press(getByText('Try again')); });
        await findByText('Top spend');
        expect(fetchStored).toHaveBeenCalledTimes(2);
        expect(generate).not.toHaveBeenCalled();
        expect(queryByText("We couldn't reach Stash AI. Check your internet and try again.")).toBeNull();
    });

    it('a retry that finds nothing stored settles on the upgrade card', async () => {
        fetchStored.mockResolvedValueOnce({ status: 'error' });
        const { findByText, getByText } = await renderScreen();
        await findByText("We couldn't reach Stash AI. Check your internet and try again.");
        fetchStored.mockResolvedValueOnce({ status: 'none' });
        await act(async () => { fireEvent.press(getByText('Try again')); });
        await findByText('Full audit with Stash Pro');
    });

    it('audit review: a save that failed on the server (not_saved) is an error card with Try again; nothing saved or marked spent', async () => {
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        generate.mockResolvedValueOnce({ ok: false, error: 'not_saved', message: 'x' });
        const { findByText, getByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await act(async () => { alertSpy.mock.calls[0][2][1].onPress(); });

        await findByText("We couldn't save your audit. Try again.");
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(getByText('Try again')).toBeTruthy();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
    });

    it('never asks the server to restore when a local copy exists, for Pro, or while a try is left', async () => {
        await AsyncStorage.setItem(freeAuditKey('u1'), JSON.stringify({ ...WORDS, savedAt: new Date().toISOString() }));
        const a = await renderScreen();
        await a.findByText('Top spend');
        expect(fetchStored).not.toHaveBeenCalled();
        a.unmount();

        await AsyncStorage.clear();
        mockPro.viewerIsPro = true;
        const b = await renderScreen();
        await b.findByText('Top spend');
        expect(fetchStored).not.toHaveBeenCalled();
        b.unmount();

        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        const c = await renderScreen();
        await c.findByText('Get your free Strategic Audit');
        expect(fetchStored).not.toHaveBeenCalled();
    });

    it('nothing saved (a reinstall): an honest upgrade card with ONE button, opening the paywall; no false monthly promise', async () => {
        const { findByText, getByText, queryByText, getAllByText } = await renderScreen();
        await findByText('Full audit with Stash Pro');
        expect(queryByText(/monthly/i)).toBeNull();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(getAllByText('Try Pro free')).toHaveLength(1);
        fireEvent.press(getByText('Try Pro free'));
        expect(mockPro.openPaywall).toHaveBeenCalledWith('insights');
        expect(generate).not.toHaveBeenCalled();
    });

    it('the live score is still shown to a free user', async () => {
        const { findByText, getByTestId } = await renderScreen();
        await findByText('Full audit with Stash Pro');
        expect(getByTestId('score-ring')).toBeTruthy();
    });
});

describe('free, tries unknown', () => {
    it('never offers a try the server may refuse: upgrade card instead', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = null; // RPC missing / failed
        const { findByText, queryByText } = await renderScreen();
        await findByText('Full audit with Stash Pro');
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
        expect(generate).not.toHaveBeenCalled();
    });

    it('waits while the tries are loading instead of flashing the upgrade card', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = null;
        mockTriesState.loading = true;
        const { queryByText } = await renderScreen();
        await act(async () => { await Promise.resolve(); });
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        expect(queryByText('Get your free Strategic Audit')).toBeNull();
    });
});

// ── Not enough data ──────────────────────────────────────────────────────────
describe('not enough data', () => {
    it('Pro: a friendly empty state with one button that opens the expense sheet; no score, no call', async () => {
        mockRows = enoughRows(9);
        const { findByText, queryByTestId, getByText } = await renderScreen();
        await findByText('Log a few more days of spending and your audit will be ready');
        expect(queryByTestId('score-ring')).toBeNull();
        expect(generate).not.toHaveBeenCalled();
        fireEvent.press(getByText('Add an expense'));
        expect(requestQuickExpenseOpen).toHaveBeenCalledWith({ entry: 'audit' });
    });

    it('free with a SAVED audit but now too little data: still shows the saved audit, dated, with one Try Pro free', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 0 };
        mockRows = enoughRows(9);
        await AsyncStorage.setItem(freeAuditKey('u1'), JSON.stringify({ ...WORDS, savedAt: new Date(2026, 8, 20).toISOString() }));
        const { findByText, getByText, queryByText, queryByTestId, getAllByText } = await renderScreen();
        await findByText('Top spend');
        expect(getByText(/^Your free audit from /)).toBeTruthy();
        expect(getAllByText('Try Pro free')).toHaveLength(1);
        // No "log more days" empty state, no live score (it needs the data).
        expect(queryByText('Log a few more days of spending and your audit will be ready')).toBeNull();
        expect(queryByTestId('score-ring')).toBeNull();
        fireEvent.press(getByText('Try Pro free'));
        expect(mockPro.openPaywall).toHaveBeenCalledWith('insights');
        expect(generate).not.toHaveBeenCalled();
    });

    it('free with NO saved audit and too little data: still the empty state', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        mockRows = enoughRows(9);
        const { findByText, queryByText } = await renderScreen();
        await findByText('Log a few more days of spending and your audit will be ready');
        expect(queryByText(/^Your free audit from /)).toBeNull();
    });

    it('fewer than 5 active days is also too little', async () => {
        mockRows = Array.from({ length: 20 }, (_, i) => ({ ...enoughRows()[0], id: `d${i}`, created_at: daysAgo(i % 4) }));
        const { findByText } = await renderScreen();
        await findByText('Log a few more days of spending and your audit will be ready');
        expect(generate).not.toHaveBeenCalled();
    });
});

// ── Currency ─────────────────────────────────────────────────────────────────
describe('currency change while mounted (no remount)', () => {
    it('reloads with the new currency and keys the cache and the call by it', async () => {
        const { findByText, rerender } = await renderScreen();
        await findByText('Top spend');
        expect(generate.mock.calls[0][0].currencyCode).toBe('GBP');

        generate.mockResolvedValue(okAudit({ insights: [{ ...WORDS.insights[0], id: 'insight_2', title: 'Dollar card' }] }));
        mockCurrency.currencyCode = 'USD';
        mockCurrency.currencySymbol = '$';
        loadInputs.mockResolvedValue({ profile: { monthly_income: 2000 }, homeCurrency: 'USD', subscriptions: [], goals: [], liquidCash: 500, transactions: [] });
        mockRows = enoughRows().map(r => ({ ...r, currency_code: 'USD' }));
        rerender(<AuditScreen />);

        await findByText('Dollar card');
        expect(generate).toHaveBeenCalledTimes(2);
        const second = generate.mock.calls[1][0];
        expect(second.currencyCode).toBe('USD');
        expect(second.facts.currency).toBe('USD');
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'USD'))).not.toBeNull();
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'GBP'))).toBeNull(); // this month's GBP key is pruned
    });
});

describe('P1-6: a currency switch while a request is in flight (no remount)', () => {
    const wordsOf = (title: string) => okAudit({ insights: [{ ...WORDS.insights[0], id: 'insight_x', title }] });
    const switchToUsd = async (utils: ReturnType<typeof render>) => {
        mockCurrency.currencyCode = 'USD';
        mockCurrency.currencySymbol = '$';
        loadInputs.mockResolvedValue({ profile: { monthly_income: 2000 }, homeCurrency: 'USD', subscriptions: [], goals: [], liquidCash: 500, transactions: [] });
        mockRows = enoughRows().map((r) => ({ ...r, currency_code: 'USD' }));
        await act(async () => { utils.rerender(<AuditScreen />); });
        await act(async () => { await new Promise<void>((resolve) => setTimeout(resolve, 0)); });
    };

    it('Pro: the old-currency words are dropped, and the new currency is generated once the old request lands', async () => {
        let landGbp: (v: unknown) => void = () => {};
        generate.mockImplementationOnce(() => new Promise((resolve) => { landGbp = resolve; }));
        generate.mockResolvedValue(wordsOf('Dollar card'));
        const utils = await renderScreen();
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate.mock.calls[0][0].currencyCode).toBe('GBP');

        // The currency changes while the GBP request is still in flight. The new facts load, but generate
        // bails on the in-flight flag: that attempt must not be consumed.
        await switchToUsd(utils);
        expect(generate).toHaveBeenCalledTimes(1);
        expect(utils.queryByText('Pound card')).toBeNull();

        // The GBP request lands: its words quote pounds and are dropped, never shown under the USD facts...
        await act(async () => { landGbp(wordsOf('Pound card')); });
        await utils.findByText('Dollar card');
        expect(utils.queryByText('Pound card')).toBeNull();
        // ...and the USD audit was requested, exactly once, for the currency on screen.
        expect(generate).toHaveBeenCalledTimes(2);
        expect(generate.mock.calls[1][0].currencyCode).toBe('USD');
        expect(generate.mock.calls[1][0].facts.currency).toBe('USD');
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'GBP'))).toBeNull();
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'USD'))).not.toBeNull();
        expect(utils.getByTestId('score-ring')).toBeTruthy();
    });

    it('Pro: a switch back to the first currency before it lands keeps its words (nothing was stale)', async () => {
        let landGbp: (v: unknown) => void = () => {};
        generate.mockImplementationOnce(() => new Promise((resolve) => { landGbp = resolve; }));
        const utils = await renderScreen();
        await switchToUsd(utils);
        mockCurrency.currencyCode = 'GBP';
        mockCurrency.currencySymbol = '£';
        loadInputs.mockResolvedValue({ profile: { monthly_income: 2000 }, homeCurrency: 'GBP', subscriptions: [], goals: [], liquidCash: 500, transactions: [] });
        mockRows = enoughRows();
        await act(async () => { utils.rerender(<AuditScreen />); });
        await act(async () => { landGbp(wordsOf('Pound card')); });
        await utils.findByText('Pound card');
        expect(generate).toHaveBeenCalledTimes(1);
    });

    it('free: the audit the server stored is never written under the new currency, no second spend, and the restore path takes over', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        let landGbp: (v: unknown) => void = () => {};
        generate.mockImplementationOnce(() => new Promise((resolve) => { landGbp = resolve; }));
        const utils = await renderScreen();
        fireEvent.press(await utils.findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate.mock.calls[0][0].useFreeAudit).toBe(true);

        await switchToUsd(utils);
        await act(async () => { landGbp(wordsOf('Pound card')); });

        // The pound words are not shown or saved locally; the server has them (replay restores them).
        expect(utils.queryByText('Pound card')).toBeNull();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(mockMarkSpent).toHaveBeenCalledWith('audit');
        expect(mockRefreshTries).toHaveBeenCalled();
        expect(generate).toHaveBeenCalledTimes(1); // never a second free spend
    });
});

// ── The score for the trial push ─────────────────────────────────────────────
describe('last health score', () => {
    it('stores the deterministic score for the trial push and the widget', async () => {
        const { findByText } = await renderScreen();
        await findByText('Top spend');
        await waitFor(async () => {
            expect(await AsyncStorage.getItem('@stashai:last_health_score')).toBe(String(scoreSentToServer()));
        });
    });
});

function markSpentCalls(): number {
    return mockMarkSpent.mock.calls.length;
}

// ── Stress-test regressions (2026-09-29) ─────────────────────────────────────
describe('P1-5: Try again repeats the SAME kind of attempt', () => {
    it('a failed PRO generation followed by Pro lapsing never spends the lifetime free try', async () => {
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        generate.mockResolvedValueOnce({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        const utils = await renderScreen(); // Pro: the automatic generation fails
        await utils.findByText('Something went wrong. Please try again.');
        expect(generate).toHaveBeenCalledTimes(1);
        expect(generate.mock.calls[0][0].useFreeAudit).toBe(false);

        // Pro lapses (entitlement refreshed) while the error card is still up.
        mockPro.viewerIsPro = false;
        await act(async () => { utils.rerender(<AuditScreen />); });
        await act(async () => { fireEvent.press(utils.getByText('Try again')); });

        // No free spend, no Alert, no server call: the error clears and the normal free offer is back.
        expect(generate).toHaveBeenCalledTimes(1);
        expect(alertSpy).not.toHaveBeenCalled();
        expect(mockMarkSpent).not.toHaveBeenCalled();
        await utils.findByText('Get your free Strategic Audit');
        expect(utils.queryByText('Something went wrong. Please try again.')).toBeNull();
    });

    it('a failed FREE attempt: Try again asks first; Cancel spends nothing', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        generate.mockResolvedValueOnce({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        const { findByText, getByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();
        await findByText('Something went wrong. Please try again.');

        alertSpy.mockClear();
        await act(async () => { fireEvent.press(getByText('Try again')); });
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy.mock.calls[0][0]).toBe('Are you sure you want to use your free audit now?');
        await act(async () => { alertSpy.mock.calls[0][2][0].onPress?.(); }); // Cancel
        expect(generate).toHaveBeenCalledTimes(1);
        expect(mockMarkSpent).not.toHaveBeenCalled();
    });

    it('a Pro account that succeeded before still retries a failure without any Alert', async () => {
        generate.mockResolvedValueOnce({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        const { findByText, getByText } = await renderScreen();
        await findByText('Something went wrong. Please try again.');
        generate.mockResolvedValueOnce(okAudit());
        await act(async () => { fireEvent.press(getByText('Try again')); });
        await findByText('Top spend');
        expect(alertSpy).not.toHaveBeenCalled();
        expect(generate.mock.calls[1][0].useFreeAudit).toBe(false);
    });
});

describe('P1-6: a request never lands on another account', () => {
    it('a free audit in flight for u1 is dropped when u2 is on screen: nothing marked spent, saved or shown for u2', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        let resolve!: (v: unknown) => void;
        generate.mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
        const utils = await renderScreen();
        fireEvent.press(await utils.findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();
        await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));

        // The account changes (sign out / sign in as someone else) while the request is out.
        mockUser.current = { id: 'u2' };
        await act(async () => { utils.rerender(<AuditScreen />); });
        await act(async () => { resolve(okAudit()); });
        await act(async () => { await new Promise<void>((r) => setTimeout(r, 0)); });

        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(mockRefreshTries).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(await AsyncStorage.getItem(freeAuditKey('u2'))).toBeNull();
        // u2 sees their own untouched offer, not u1's audit, and is not stuck behind a spinner.
        await utils.findByText('Get your free Strategic Audit');
        expect(utils.queryByText('Top spend')).toBeNull();
    });

    it('u2 can start their own audit while u1\'s request is still in flight (the busy flag does not leak)', async () => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
        let resolveA!: (v: unknown) => void;
        generate.mockImplementationOnce(() => new Promise((r) => { resolveA = r; }));
        const utils = await renderScreen();
        fireEvent.press(await utils.findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();
        await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));

        mockUser.current = { id: 'u2' };
        await act(async () => { utils.rerender(<AuditScreen />); });
        generate.mockResolvedValueOnce(okAudit());
        alertSpy.mockClear();
        fireEvent.press(await utils.findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();
        await utils.findByText('Top spend');
        expect(generate).toHaveBeenCalledTimes(2);
        expect(mockMarkSpent).toHaveBeenCalledTimes(1);

        // u1's late answer must not clobber u2's audit or spend anything more.
        await act(async () => { resolveA(okAudit({ headline: 'u1 words', insights: [{ id: 'i', icon: 'x', title: 'From u1', summary: 's' }] })); });
        await act(async () => { await new Promise<void>((r) => setTimeout(r, 0)); });
        expect(utils.queryByText('From u1')).toBeNull();
        expect(mockMarkSpent).toHaveBeenCalledTimes(1);
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
    });

    it('a Pro generation in flight for u1 is dropped for u2 too (no cache written, no words shown)', async () => {
        let resolve!: (v: unknown) => void;
        generate.mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
        const utils = await renderScreen();
        await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
        mockUser.current = { id: 'u2' };
        generate.mockResolvedValueOnce(okAudit({ insights: [{ id: 'i', icon: 'x', title: 'For u2', summary: 's' }] }));
        await act(async () => { utils.rerender(<AuditScreen />); });
        await utils.findByText('For u2');
        await act(async () => { resolve(okAudit()); });
        await act(async () => { await new Promise<void>((r) => setTimeout(r, 0)); });
        expect(utils.queryByText('Top spend')).toBeNull();
        expect(await AsyncStorage.getItem(proAuditCacheKey('u1', MONTH(), 'GBP'))).toBeNull();
    });
});

describe('the audit call\'s edges', () => {
    beforeEach(() => {
        mockPro.viewerIsPro = false;
        mockTriesState.tries = { nearby: 1, statementScan: 1, audit: 1 };
    });

    it('rate limited (refused before anything was spent): a "try again later" card, the try NOT marked spent, no upgrade card', async () => {
        generate.mockResolvedValueOnce({ ok: false, error: 'rate_limited', message: 'x' });
        const { findByText, getByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();

        await findByText('Too many attempts. Try again later.');
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(mockRefreshTries).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(freeAuditKey('u1'))).toBeNull();
        expect(queryByText('Full audit with Stash Pro')).toBeNull();
        expect(getByText('Try again')).toBeTruthy();
        expect(fetchStored).not.toHaveBeenCalled();
    });

    it('an unexpected throw is a generic error card, never an unhandled rejection or a stuck spinner', async () => {
        generate.mockRejectedValueOnce(new Error('boom'));
        const { findByText, getByText, queryByText } = await renderScreen();
        fireEvent.press(await findByText('Get your free Strategic Audit'));
        await confirmLatestAlert();
        await findByText('Something went wrong. Please try again.');
        expect(queryByText('boom')).toBeNull();
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(getByText('Try again')).toBeTruthy();
    });
});

describe('the payday banner amount uses the app\'s money formatter, isolated', () => {
    const LRI = String.fromCodePoint(0x2066);
    const PDI = String.fromCodePoint(0x2069);
    beforeEach(() => {
        mockProfile = { monthly_income: 2400, next_payday: null, last_income_processed_at: new Date().toISOString(), income_pay_type: 'salary' };
    });

    it('GBP: "£2,400" inside an LTR isolate, not a bare symbol + toLocaleString()', async () => {
        const { findByText } = await renderScreen();
        const el = await findByText(/has landed in your account/);
        const text = String(el.props.children);
        expect(text).toContain(`${LRI}£2,400${PDI}`);
    });

    it('AED (Arabic-script symbol): the amount stays one isolated token, and no "£"', async () => {
        mockCurrency.currencyCode = 'AED';
        mockCurrency.currencySymbol = 'AED';
        const { findByText } = await renderScreen();
        const el = await findByText(/has landed in your account/);
        const text = String(el.props.children);
        expect(text).toContain(LRI);
        expect(text).toContain('2,400');
        expect(text).not.toContain('£');
        expect(text.indexOf(LRI)).toBeLessThan(text.indexOf('2,400'));
        expect(text.indexOf('2,400')).toBeLessThan(text.indexOf(PDI));
    });
});


// ── Payday banner: "landed" means the credited payday IS today ───────────────
// Live, 1 Oct 2026 at 00:36: opening the app credited the missed 25 Sep payday
// (dated 25 Sep) and this screen said "It's your payday! £800 has landed" because
// last_income_processed_at (the day the processor RAN) was today. The marker
// column (last_credited_payday) says which payday was credited.
describe('the payday banner says "landed" only when the credited payday is today', () => {
    const ymd = (offsetDays: number) => toLocalYmd(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + offsetDays));
    const noon = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.toISOString(); };
    const NOT_LANDED = /has landed in your account/;
    const ITS_PAYDAY = /It's your payday/;

    beforeEach(() => {
        mockProfile = {
            monthly_income: 800, income_pay_type: 'salary', working_days_only: false,
            next_payday: ymd(24), last_income_processed_at: new Date().toISOString(), last_credited_payday: ymd(-6),
        };
    });

    it('a CATCH-UP (processor ran today, credited payday was 6 days ago) shows no payday banner', async () => {
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend'); // the screen has finished loading
        expect(queryByText(NOT_LANDED)).toBeNull();
        expect(queryByText(ITS_PAYDAY)).toBeNull();
    });

    it("a payday credited TODAY shows \"landed\"", async () => {
        mockProfile.last_credited_payday = ymd(0);
        const { findByText } = await renderScreen();
        expect(await findByText(NOT_LANDED)).toBeTruthy();
        expect(await findByText(ITS_PAYDAY)).toBeTruthy();
    });

    it('yesterday\'s credited payday is not landed today either', async () => {
        mockProfile.last_credited_payday = ymd(-1);
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend');
        expect(queryByText(NOT_LANDED)).toBeNull();
    });

    it('a payday due today but not yet credited still says it is on the way (next_payday today)', async () => {
        mockProfile.next_payday = noon();
        mockProfile.last_income_processed_at = null;
        const { findByText, queryByText } = await renderScreen();
        expect(await findByText(/is on the way today/)).toBeTruthy();
        expect(queryByText(NOT_LANDED)).toBeNull();
    });

    it('an hourly payday is not celebrated on the calendar date alone (hourly exclusion kept)', async () => {
        mockProfile.income_pay_type = 'hourly';
        mockProfile.next_payday = noon();
        mockProfile.last_income_processed_at = null;
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend');
        expect(queryByText(ITS_PAYDAY)).toBeNull();
    });

    it('a profile that has never had a payday credited since the column existed shows none', async () => {
        mockProfile.last_credited_payday = null;
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend');
        expect(queryByText(NOT_LANDED)).toBeNull();
    });

    describe.each(['42703', 'PGRST204', '42501'])('a database without the marker column (read fails with %s)', (code) => {
        it('reads again without it and falls back to the run-day rule', async () => {
            mockMarkerReadError = code;
            const { findByText } = await renderScreen();
            // processed today -> "landed", exactly as before the marker existed
            expect(await findByText(NOT_LANDED)).toBeTruthy();
            expect(mockProfileSelects).toHaveLength(2);
            expect(mockProfileSelects[0]).toContain('last_credited_payday');
            expect(mockProfileSelects[1]).not.toContain('last_credited_payday');
        });

        it('and an old run day shows nothing', async () => {
            mockMarkerReadError = code;
            mockProfile.last_income_processed_at = new Date(Date.now() - 5 * 86400000).toISOString();
            const { findByText, queryByText } = await renderScreen();
            await findByText('Top spend');
            expect(queryByText(NOT_LANDED)).toBeNull();
        });
    });

    describe('a transient read failure retries the FULL projection', () => {
        it('a blip on the first read, then a good one with the marker today: the "landed" banner shows', async () => {
            mockProfileTransientFailures = 1;
            mockProfile.last_credited_payday = ymd(0);
            const { findByText } = await renderScreen();
            expect(await findByText(NOT_LANDED)).toBeTruthy();
            expect(mockProfileSelects).toHaveLength(2);
            expect(mockProfileSelects.every((cols) => cols.includes('last_credited_payday'))).toBe(true);
        });

        it('and the same blip with a catch-up marker still shows no banner', async () => {
            mockProfileTransientFailures = 1;
            const { findByText, queryByText } = await renderScreen();
            await findByText('Top spend');
            expect(queryByText(NOT_LANDED)).toBeNull();
            expect(mockProfileSelects).toHaveLength(2);
        });

        it('a blip, then a genuinely missing marker column: falls back after it, on the run-day rule', async () => {
            mockProfileTransientFailures = 1;
            mockMarkerReadError = '42703';
            const { findByText } = await renderScreen();
            expect(await findByText(NOT_LANDED)).toBeTruthy(); // processed today
            expect(mockProfileSelects).toHaveLength(3);
            expect(mockProfileSelects[0]).toContain('last_credited_payday');
            expect(mockProfileSelects[1]).toContain('last_credited_payday');
            expect(mockProfileSelects[2]).not.toContain('last_credited_payday');
        });

        it('a failure that persists shows no banner after exactly one more full read', async () => {
            mockProfileTransientFailures = 5;
            const { findByText, queryByText } = await renderScreen();
            await findByText('Top spend');
            expect(mockProfileSelects).toHaveLength(2);
            expect(mockProfileSelects.every((cols) => cols.includes('last_credited_payday'))).toBe(true);
            expect(queryByText(NOT_LANDED)).toBeNull();
        });
    });

    it('an unrelated read failure is never mistaken for a missing marker column', async () => {
        mockMarkerReadError = 'PGRST301';
        const { findByText, queryByText } = await renderScreen();
        await findByText('Top spend');
        // retried once as a transient failure, both times with the marker
        expect(mockProfileSelects).toHaveLength(2);
        expect(mockProfileSelects.every((cols) => cols.includes('last_credited_payday'))).toBe(true);
        expect(queryByText(NOT_LANDED)).toBeNull();
    });

    describe('a weekend payday credited on its working day, whatever working_days_only says now', () => {
        const FAKE_ALL_BUT_DATE = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
            'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
            'setTimeout', 'clearTimeout'] as any;
        // Sat 24 Oct 2026 is the nominal payday (what the marker stores); paid Fri 23 Oct.
        // `today` is the day the screen is opened, `ranOn` the day the credit was made.
        const pin = (today: [number, number, number], ranOn: [number, number, number], workingDaysOnly: boolean) => {
            jest.useFakeTimers({ doNotFake: FAKE_ALL_BUT_DATE, now: new Date(today[0], today[1] - 1, today[2], 10, 0, 0) });
            mockRows = enoughRows();
            mockProfile = {
                monthly_income: 800, income_pay_type: 'salary', working_days_only: workingDaysOnly, next_payday: '2026-11-24',
                last_income_processed_at: new Date(ranOn[0], ranOn[1] - 1, ranOn[2], 9, 0, 0).toISOString(),
                last_credited_payday: '2026-10-24',
            };
        };
        afterEach(() => jest.useRealTimers());

        it.each([true, false])('credited on the Friday: landed on the Friday, working_days_only %p', async (wdo) => {
            pin([2026, 10, 23], [2026, 10, 23], wdo);
            const { findByText } = await renderScreen();
            expect(await findByText(NOT_LANDED)).toBeTruthy();
        });

        it.each([true, false])('the setting toggled on payday does not hide a Saturday credit, working_days_only %p', async (wdo) => {
            pin([2026, 10, 24], [2026, 10, 24], wdo);
            const { findByText } = await renderScreen();
            expect(await findByText(NOT_LANDED)).toBeTruthy();
        });

        it.each([true, false])('the Saturday after a Friday credit: not landed today, working_days_only %p', async (wdo) => {
            pin([2026, 10, 24], [2026, 10, 23], wdo);
            const { findByText, queryByText } = await renderScreen();
            await findByText('Top spend');
            expect(queryByText(NOT_LANDED)).toBeNull();
        });

        it.each([[2026, 10, 22], [2026, 10, 26], [2026, 10, 30]])('a day with no matching credit (%p) shows nothing', async (...day) => {
            pin(day as [number, number, number], [2026, 10, 23], true);
            const { findByText, queryByText } = await renderScreen();
            await findByText('Top spend');
            expect(queryByText(NOT_LANDED)).toBeNull();
            expect(queryByText(ITS_PAYDAY)).toBeNull();
        });
    });
});
