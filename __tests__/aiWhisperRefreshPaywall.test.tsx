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
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';

const mockGetStatus = jest.fn();
const mockAdvice = jest.fn();

jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/chat/ReplyFeedback', () => ({ ReplyFeedback: () => null }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => false }));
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

beforeEach(() => {
    jest.clearAllMocks();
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
