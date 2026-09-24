/**
 * __tests__/aiWhisperRefreshPaywall.test.tsx
 *
 * A refresh is never a sales moment. Home calls fetchAIWhisper(true) from the
 * realtime transactions listener (every INSERT/UPDATE) and from
 * pull-to-refresh. It used to open ProPaywallModal for a free user unless the
 * caller passed `silent`, and the realtime caller didn't, so a free account's
 * first "Add a spend" from the day-0 plan card popped the paywall.
 *
 * Contract: a forced refresh regenerates the insight for Pro and returns
 * quietly for everyone else. Only the "Upgrade to Pro" tap opens the paywall.
 *
 * Quiet first days (D5): the focus effect re-runs on every Home focus and
 * every logged spend. Once a free account has had today's insight, that run
 * used to swap the insight for the "That's today's read" upsell and an
 * "Upgrade to Pro" button, so a day-0 student's first "Add a spend" turned into
 * a sales prompt. In the first 72h they keep the insight.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockGetStatus = jest.fn();
const mockAdvice = jest.fn();
// The focus effect only runs in the tests that ask for it; the refresh tests
// count status reads and want the imperative handle alone.
const mockFocus = { run: false };
const mockFirstDays = { value: false };

jest.mock('@react-navigation/native', () => {
    const { useEffect } = jest.requireActual('react');
    return {
        useFocusEffect: (cb: () => void) => useEffect(() => { if (mockFocus.run) cb(); }, [cb]),
    };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/chat/ReplyFeedback', () => ({ ReplyFeedback: () => null }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => mockFirstDays.value }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/demoData', () => ({ DEMO_AI_INSIGHT: '', USE_DEMO_DATA: false }));
jest.mock('../lib/featureNudges', () => ({
    hasSeenNudge: jest.fn(async () => true),
    markNudgeSeen: jest.fn(async () => undefined),
    NUDGE_KEYS: { askAtlasInsight: 'ask_atlas_insight' },
}));
jest.mock('../lib/gemini_v2', () => ({
    getFinancialAdvice: (...args: unknown[]) => mockAdvice(...args),
    isGeminiClientErrorText: () => false,
}));
jest.mock('../lib/api/geminiWrapper', () => ({ scrubAtlasReply: (s: string) => s }));
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: (opts: unknown) => mockGetStatus(opts),
    ensureStashProSync: jest.fn(async () => undefined),
}));
jest.mock('../context/LanguageContext', () => ({ useLanguage: () => ({ language: 'en' }) }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../components/ProPaywallModal', () => {
    const { Text } = jest.requireActual('react-native');
    return {
        ProPaywallModal: ({ visible }: { visible: boolean }) => (visible ? <Text testID="whisper-paywall">paywall</Text> : null),
    };
});

import { AIWhisper, type AIWhisperRef } from '../components/AIWhisper';

async function renderWhisper() {
    const ref = React.createRef<AIWhisperRef>();
    const screen = render(
        <AIWhisper
            ref={ref}
            safeToSpend={12}
            totalLocked={0}
            recentTransactions={[{ description: 'Coffee', amount: -3 }]}
            currencySymbol="£"
            currencyCode="GBP"
            monthlyBudget={400}
            weeklySpending={3}
            categoryBudgets={[]}
            userId="user-1"
        />,
    );
    await act(async () => { await Promise.resolve(); });
    return { screen, ref };
}

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockFocus.run = false;
    mockFirstDays.value = false;
    mockAdvice.mockResolvedValue('Keep it up.');
});

describe('AIWhisper forced refresh (realtime INSERT/UPDATE, pull-to-refresh)', () => {
    it('never opens the paywall for a free user', async () => {
        mockGetStatus.mockResolvedValue({ isPro: false });
        const { screen, ref } = await renderWhisper();
        await act(async () => { await ref.current?.fetchAIWhisper(true); });
        await act(async () => { await ref.current?.fetchAIWhisper(); });
        expect(screen.queryByTestId('whisper-paywall')).toBeNull();
        // Returned before any generation: one status read per refresh, no model call.
        expect(mockGetStatus).toHaveBeenCalledTimes(2);
        expect(mockGetStatus).toHaveBeenCalledWith({ forceSync: true });
        expect(mockAdvice).not.toHaveBeenCalled();
    });

    it('never opens the paywall and never rejects when the status read fails', async () => {
        mockGetStatus.mockRejectedValue(new Error('offline'));
        const { screen, ref } = await renderWhisper();
        await act(async () => {
            await expect(ref.current?.fetchAIWhisper(true)).resolves.toBeUndefined();
        });
        expect(screen.queryByTestId('whisper-paywall')).toBeNull();
        expect(mockAdvice).not.toHaveBeenCalled();
    });

    it('goes on to regenerate the insight for a Pro user, still without a paywall', async () => {
        // fetchInsight races the model call against a 15s timeout it never
        // clears; fake timers keep that from holding the test run open.
        jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
        try {
            mockGetStatus.mockResolvedValue({ isPro: true });
            const { screen, ref } = await renderWhisper();
            await act(async () => { await ref.current?.fetchAIWhisper(true); });
            for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); });
            // The refresh's own check plus fetchInsight's read.
            expect(mockGetStatus.mock.calls.length).toBeGreaterThanOrEqual(2);
            expect(screen.queryByTestId('whisper-paywall')).toBeNull();
            screen.unmount();
        } finally {
            jest.clearAllTimers();
            jest.useRealTimers();
        }
    });
});

describe('AIWhisper free daily cap on focus (logging a spend, coming back to Home)', () => {
    const UPSELL = "That's today's read — Pro gets you a fresh one whenever your numbers move.";
    const FIRST_READ = 'Coffee is your biggest spend this week.';

    async function seedTodaysFreeRead() {
        const today = new Date().toDateString();
        await AsyncStorage.setItem(`@stashai:whisper_free_lastFetch:user-1:en:${today}`, '1');
        await AsyncStorage.setItem(`budget_insight_cache_v2_user-1_en_GBP_free_${today}`, FIRST_READ);
    }

    function whisper(txCount: number) {
        const txs = Array.from({ length: txCount }, (_, i) => ({ description: `Spend ${i}`, amount: -3 }));
        return (
            <AIWhisper
                safeToSpend={12}
                totalLocked={0}
                recentTransactions={txs}
                currencySymbol="£"
                currencyCode="GBP"
                monthlyBudget={400}
                weeklySpending={3}
                categoryBudgets={[]}
                userId="user-1"
            />
        );
    }

    async function flush() {
        for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
    }

    beforeEach(async () => {
        mockFocus.run = true;
        mockGetStatus.mockResolvedValue({ isPro: false });
        await seedTodaysFreeRead();
    });

    it('keeps the insight, with no upsell, when a day-0 student logs a spend', async () => {
        mockFirstDays.value = true;
        const screen = render(whisper(1));
        await flush();
        expect(screen.getByText(FIRST_READ)).toBeTruthy();

        // "Add a spend": one more transaction re-runs the focus effect.
        screen.rerender(whisper(2));
        await flush();
        expect(screen.getByText(FIRST_READ)).toBeTruthy();
        expect(screen.queryByText(UPSELL, { exact: false })).toBeNull();
        expect(screen.queryByText('Upgrade to Pro')).toBeNull();
        expect(screen.queryByTestId('whisper-paywall')).toBeNull();
        expect(mockAdvice).not.toHaveBeenCalled();
    });

    it('after the first days the capped card offers Pro, still without opening the paywall', async () => {
        const screen = render(whisper(1));
        await flush();
        screen.rerender(whisper(2));
        await flush();
        // AI brain v2: the read stays on screen and the upsell is a quiet line
        // under it ("… move. Upgrade to Pro"), never a replacement.
        expect(screen.getByText(FIRST_READ)).toBeTruthy();
        expect(screen.getByText(UPSELL, { exact: false })).toBeTruthy();
        expect(screen.getByText('Upgrade to Pro')).toBeTruthy();
        expect(screen.queryByTestId('whisper-paywall')).toBeNull();
        expect(mockAdvice).not.toHaveBeenCalled();
    });
});
