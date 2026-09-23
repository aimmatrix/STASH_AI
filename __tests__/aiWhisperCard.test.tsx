/**
 * components/AIWhisper.tsx, the 2.2.6 hotfix for the end of the all-Pro promo
 * (1 Oct 2026):
 *   1. A free user's own saves must never pop the paywall. Every automatic
 *      dashboard refresh passes { silent: true }; the card then keeps today's
 *      read without a paywall.
 *   2. A free user who has had today's read keeps SEEING it. The upsell is a
 *      quiet line under the insight, never a replacement for it, and it opens
 *      the paywall only when tapped.
 */

import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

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
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: jest.fn(),
    ensureStashProSync: jest.fn(),
}));
jest.mock('../lib/gemini_v2', () => ({
    getFinancialAdvice: jest.fn(),
    isGeminiClientErrorText: () => false,
}));

import { AIWhisper, type AIWhisperRef } from '../components/AIWhisper';
import { getFinancialAdvice } from '../lib/gemini_v2';
import { getSubscriptionStatus } from '../lib/subscription';

const adviceMock = getFinancialAdvice as jest.Mock;
const statusMock = getSubscriptionStatus as jest.Mock;

const USER = 'u1';
const today = () => new Date().toDateString();
const freeCacheKey = () => `budget_insight_cache_v2_${USER}_en_GBP_free_${today()}`;
const freeMarkerKey = () => `@stashai:whisper_free_lastFetch:${USER}:en:${today()}`;

const INSIGHT = "You've spent £40 of £90 this week — Tesco is most of it.";
const UPSELL = "That's today's read — Pro gets you a fresh one whenever your numbers move.";

function renderCard(ref?: React.Ref<AIWhisperRef>) {
    return render(
        <AIWhisper
            ref={ref}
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

/** Every .ts/.tsx under the given roots, skipping node_modules. */
function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(full);
        return /\.tsx?$/.test(entry.name) ? [full] : [];
    });
}

beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
});

describe('every automatic dashboard refresh is silent', () => {
    it('passes { silent: true } at every fetchAIWhisper call outside the card', () => {
        const root = path.join(__dirname, '..');
        const card = path.join(root, 'components', 'AIWhisper.tsx');
        const files = ['app', 'components', 'lib', 'hooks', 'context']
            .map((d) => path.join(root, d))
            .filter((d) => fs.existsSync(d))
            .flatMap(sourceFiles)
            .filter((f) => f !== card);
        const calls = files.flatMap((f) => fs.readFileSync(f, 'utf8').match(/fetchAIWhisper\([^)]*\)/g) ?? []);
        // The realtime transaction handler and pull-to-refresh, today.
        expect(calls.length).toBeGreaterThanOrEqual(2);
        for (const call of calls) expect(call).toMatch(/silent:\s*true/);
    });

    it('the realtime transaction handler in particular is silent', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        const handler = src.match(/subscribeTransactionChanges\(\(payload\)[\s\S]*?\}\);/);
        expect(handler).not.toBeNull();
        expect(handler![0]).toMatch(/fetchAIWhisper\(true,\s*\{\s*silent:\s*true\s*\}\)/);
    });
});

describe('free user', () => {
    beforeEach(() => {
        statusMock.mockResolvedValue({ isPro: false });
    });

    it("keeps today's read on screen with a quiet upgrade line under it", async () => {
        mockStore.set(freeMarkerKey(), '1');
        mockStore.set(freeCacheKey(), INSIGHT);

        const { findByText, getByText, queryByText } = renderCard();

        expect(await findByText(INSIGHT)).toBeTruthy();
        expect(getByText('Upgrade to Pro')).toBeTruthy();
        expect(getByText(UPSELL, { exact: false })).toBeTruthy();
        expect(queryByText('PAYWALL')).toBeNull();
        expect(adviceMock).not.toHaveBeenCalled();
    });

    it('the upgrade line opens the paywall only when tapped', async () => {
        mockStore.set(freeMarkerKey(), '1');
        mockStore.set(freeCacheKey(), INSIGHT);

        const { findByText, getByText, queryByText } = renderCard();
        await findByText(INSIGHT);
        expect(queryByText('PAYWALL')).toBeNull();

        fireEvent.press(getByText('Upgrade to Pro'));

        expect(getByText('PAYWALL')).toBeTruthy();
        // The insight is still there behind it.
        expect(queryByText(INSIGHT)).toBeTruthy();
    });

    it('a realtime save (silent) never opens the paywall or spends a call', async () => {
        mockStore.set(freeMarkerKey(), '1');
        mockStore.set(freeCacheKey(), INSIGHT);
        const ref = React.createRef<AIWhisperRef>();
        const { findByText, queryByText } = renderCard(ref);
        await findByText(INSIGHT);

        await act(async () => { await ref.current?.fetchAIWhisper(true, { silent: true }); });
        await act(async () => { await ref.current?.fetchAIWhisper(true, { silent: true }); });

        expect(queryByText('PAYWALL')).toBeNull();
        expect(queryByText(INSIGHT)).toBeTruthy();
        expect(adviceMock).not.toHaveBeenCalled();
    });
});

describe('Pro user', () => {
    it('a realtime save (silent) still gets a fresh read', async () => {
        statusMock.mockResolvedValue({ isPro: true });
        adviceMock.mockResolvedValue(INSIGHT);
        const ref = React.createRef<AIWhisperRef>();
        const { findByText, queryByText } = renderCard(ref);
        await findByText(INSIGHT);
        adviceMock.mockClear();
        adviceMock.mockResolvedValue('A fresher read.');

        await act(async () => { await ref.current?.fetchAIWhisper(true, { silent: true }); });

        expect(await findByText('A fresher read.')).toBeTruthy();
        expect(adviceMock).toHaveBeenCalledTimes(1);
        expect(queryByText('PAYWALL')).toBeNull();
        expect(queryByText('Upgrade to Pro')).toBeNull();
    });
});
