/**
 * components/AIWhisper.tsx, the three client fixes from brain v2 (task C1):
 *   1. From 1 Oct a free user's own saves must never pop the paywall. A
 *      forced refresh returns quietly for a free user whoever calls it (the
 *      old `silent` option is gone: merged with the UK activation fix,
 *      __tests__/aiWhisperRefreshPaywall.test.tsx), so the card keeps today's
 *      read without a paywall.
 *   2. A free user who has had today's read keeps SEEING it. The upsell is a
 *      quiet line under the insight, never a replacement for it.
 *   3. whisper.v2: the card asks for it, reads {text, action}, and renders the
 *      one action button (log_expense opens Quick Expense with the prefill).
 */

import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
        getAllKeys: jest.fn(async () => [...mockStore.keys()]),
        multiRemove: jest.fn(async (keys: string[]) => { keys.forEach((k) => mockStore.delete(k)); }),
    },
}));
jest.mock('@react-navigation/native', () => {
    const { useEffect } = jest.requireActual('react');
    return { useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/chat/ReplyFeedback', () => ({ ReplyFeedback: () => null }));
jest.mock('../components/ProPaywallModal', () => {
    const { Text } = jest.requireActual('react-native');
    return { ProPaywallModal: ({ visible }: { visible: boolean }) => (visible ? <Text>PAYWALL</Text> : null) };
});
jest.mock('../context/LanguageContext', () => ({ useLanguage: () => ({ language: 'en' }) }));
// Past the quiet first days (D5), so the upgrade line and every button can show.
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => false }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/demoData', () => ({ USE_DEMO_DATA: false, DEMO_AI_INSIGHT: '' }));
jest.mock('../lib/featureNudges', () => ({
    hasSeenNudge: jest.fn(async () => true),
    markNudgeSeen: jest.fn(),
    NUDGE_KEYS: { askAtlasInsight: 'ask_atlas_insight' },
}));
jest.mock('../lib/goalPriority', () => ({ sortGoalsByPriority: (g: unknown[]) => g }));
jest.mock('../lib/api/geminiWrapper', () => ({ scrubAtlasReply: (s: string) => s.trim() }));
jest.mock('../lib/dashboardEvents', () => ({ requestBudgetModalOpen: jest.fn() }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: jest.fn(),
    ensureStashProSync: jest.fn(),
}));
jest.mock('../lib/gemini_v2', () => ({
    getFinancialAdvice: jest.fn(),
    isGeminiClientErrorText: () => false,
    WHISPER_CLIENT_CAPS: ['whisper.v2'],
}));

import { AIWhisper, type AIWhisperRef } from '../components/AIWhisper';
import { getFinancialAdvice } from '../lib/gemini_v2';
import { getSubscriptionStatus } from '../lib/subscription';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { takeQuickExpensePrefill } from '../lib/quickExpensePrefill';

const adviceMock = getFinancialAdvice as jest.Mock;
const statusMock = getSubscriptionStatus as jest.Mock;

const USER = 'u1';
const today = () => new Date().toDateString();
const freeCacheKey = () => `budget_insight_cache_v2_${USER}_en_GBP_free_${today()}`;
const freeMarkerKey = () => `@stashai:whisper_free_lastFetch:${USER}:en:${today()}`;

const INSIGHT = "You've spent £40 of £90 this week — Tesco is most of it.";
const V2_REPLY = JSON.stringify({
    text: INSIGHT,
    action: { kind: 'log_expense', label: 'Log Tesco', prefill: { amount: 12.5, description: 'Tesco', category: 'Food' } },
});

function renderCard(ref?: React.Ref<AIWhisperRef>, extra: { quietLogNudge?: boolean } = {}) {
    return render(
        <AIWhisper
            ref={ref}
            {...extra}
            safeToSpend={20}
            totalLocked={0}
            recentTransactions={[{ description: 'Tesco', amount: -12 }, { description: 'Bus', amount: -3 }]}
            currencySymbol="£"
            currencyCode="GBP"
            monthlyBudget={400}
            weeklySpending={40}
            categoryBudgets={[]}
            userId={USER}
            onPress={() => {}}
        />,
    );
}

beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    takeQuickExpensePrefill();
});

describe('every automatic dashboard refresh is quiet', () => {
    it('no caller can ask a refresh to open the paywall', () => {
        const root = path.join(__dirname, '..');
        const callers = ['app/(tabs)/index.tsx'].map((f) => fs.readFileSync(path.join(root, f), 'utf8'));
        const calls = callers.flatMap((src) => src.match(/fetchAIWhisper\([^)]*\)/g) ?? []);
        // The realtime transaction handler and pull-to-refresh, today.
        expect(calls.length).toBeGreaterThanOrEqual(2);
        // One argument at most: there is no option left that changes the
        // free-user outcome.
        for (const call of calls) expect(call).toMatch(/^fetchAIWhisper\((true|false)?\)$/);
    });
});

describe('free user', () => {
    beforeEach(() => {
        statusMock.mockResolvedValue({ isPro: false });
    });

    it("keeps today's read on screen with a quiet upgrade line under it", async () => {
        mockStore.set(freeMarkerKey(), '1');
        mockStore.set(freeCacheKey(), V2_REPLY);

        const { findByText, getByText, queryByText } = renderCard();

        expect(await findByText(INSIGHT)).toBeTruthy();
        expect(getByText('Upgrade to Pro')).toBeTruthy();
        // The insight's own button survives the day cache.
        expect(getByText('Log Tesco')).toBeTruthy();
        expect(queryByText('PAYWALL')).toBeNull();
        expect(adviceMock).not.toHaveBeenCalled();
    });

    it('a realtime save never opens the paywall or spends a call', async () => {
        mockStore.set(freeMarkerKey(), '1');
        mockStore.set(freeCacheKey(), INSIGHT);
        const ref = React.createRef<AIWhisperRef>();
        const { findByText, queryByText } = renderCard(ref);
        await findByText(INSIGHT);

        await act(async () => { await ref.current?.fetchAIWhisper(true); });

        expect(queryByText('PAYWALL')).toBeNull();
        expect(queryByText(INSIGHT)).toBeTruthy();
        expect(adviceMock).not.toHaveBeenCalled();
    });
});

describe('whisper.v2 reply', () => {
    beforeEach(() => {
        statusMock.mockResolvedValue({ isPro: true });
    });

    it('asks for whisper.v2 and renders the one action button', async () => {
        adviceMock.mockResolvedValue(V2_REPLY);

        const { findByText } = renderCard();

        const button = await findByText('Log Tesco');
        expect(adviceMock).toHaveBeenCalledWith([], expect.any(String), expect.any(String), { clientCaps: ['whisper.v2'] });
        expect(await findByText(INSIGHT)).toBeTruthy();

        fireEvent.press(button);
        expect(requestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(takeQuickExpensePrefill()).toEqual({ amount: 12.5, description: 'Tesco', category: 'Food' });
    });

    it('after today\'s catch-up is done, a "log a spend" tip stays out of the way', async () => {
        adviceMock.mockResolvedValue(V2_REPLY);
        const quiet = renderCard(undefined, { quietLogNudge: true });
        await waitFor(() => expect(adviceMock).toHaveBeenCalled());
        await waitFor(() => expect(quiet.queryByText('Log Tesco')).toBeNull());
        expect(quiet.queryByText(INSIGHT)).toBeNull();
    });

    it('after today\'s catch-up is done, a tip with no log button still shows', async () => {
        adviceMock.mockResolvedValue(INSIGHT);
        const plain = renderCard(undefined, { quietLogNudge: true });
        expect(await plain.findByText(INSIGHT)).toBeTruthy();
    });

    it('shows a plain-text reply with no button', async () => {
        adviceMock.mockResolvedValue(INSIGHT);

        const { findByText, queryByText } = renderCard();

        expect(await findByText(INSIGHT)).toBeTruthy();
        await waitFor(() => expect(queryByText('Log Tesco')).toBeNull());
        expect(queryByText('Log a spend')).toBeNull();
    });
});
