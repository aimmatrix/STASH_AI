/**
 * Regression tests for app/assistant/[id].tsx (the Atlas chat screen).
 *
 * Two user-reported defects, both rooted in state that resolves LATE:
 *
 *  1. Pro lock flash — `isPro` was only set at the tail of fetchContext's long
 *     chain of Supabase reads, and the nearby-pin lock badge rendered on
 *     `isPro !== true`. A paying subscriber therefore saw a lock appear on open
 *     and silently vanish seconds later. The badge must render only once the
 *     entitlement is known to be free (`isPro === false`).
 *
 *  2. Send flicker / apparent double-send — when a send created the
 *     conversation, `setCurrentConversationId` was deferred to the `finally`
 *     block. That null → id transition ran the "conversation changed" reset,
 *     wiping the thread and refetching it from the DB, so the message the user
 *     had just sent visibly disappeared and came back. The send must adopt its
 *     own new conversation without triggering a wipe or a chat_history refetch.
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

// ---------- mutable mock state ----------
let mockIsPro = true;
/** Resolves getSubscriptionStatus manually so the "unresolved" window is testable. */
let releaseSubscription: (() => void) | null = null;
const chatHistorySelects: string[] = [];
const insertedChatRows: { role: string; content: string }[] = [];

// ---------- expo / navigation ----------
jest.mock('expo-router', () => ({
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn() },
    useLocalSearchParams: () => ({ id: 'atlas' }),
}));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (callback: () => void | (() => void)) => {
        const React = jest.requireActual('react');
        React.useEffect(() => callback(), [callback]);
    },
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn().mockResolvedValue(undefined),
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
// utils/paydayLogic (reached via lib/safeToSpend → utils/payCycle) imports
// expo-calendar, which explodes on load under the jest preset.
jest.mock('expo-calendar', () => ({
    getCalendarPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@gorhom/bottom-sheet', () => ({ __esModule: true, default: () => null }));

// ---------- auth ----------
// Stable identity — the screen's fetchContext/loadMessages callbacks key on the
// `user` object, so a fresh object per render would spin the effect loop.
const mockAuthValue = { user: { id: 'user-1' } };
jest.mock('../context/AuthContext', () => ({
    useAuth: () => mockAuthValue,
}));

// ---------- supabase ----------
// Generic chainable thenable: every builder method returns the same proxy, and
// awaiting it yields { data, error }. Per-table payloads keep the screen's
// context builder on its happy path.
jest.mock('../lib/supabase', () => {
    const listData: Record<string, unknown[]> = {
        conversations: [],
        chat_history: [],
    };
    const singleData: Record<string, unknown> = {
        profiles: {
            monthly_income: 2000,
            monthly_budget: 1000,
            manual_wallet_balance: 500,
            currency_symbol: '£',
            currency_code: 'GBP',
            full_name: 'Alex',
        },
    };
    const makeQuery = (table: string, op: 'select' | 'insert' | 'update') => {
        const settle = () => ({ data: listData[table] ?? [], error: null });
        const single = () => {
            if (op === 'insert') {
                if (table === 'conversations') return { data: { id: 'conv-new', title: 'x', persona: 'atlas' }, error: null };
                if (table === 'chat_history') {
                    const row = insertedChatRows[insertedChatRows.length - 1];
                    return { data: { id: `row-${insertedChatRows.length}`, created_at: new Date().toISOString(), ...row }, error: null };
                }
                return { data: {}, error: null };
            }
            return { data: singleData[table] ?? null, error: null };
        };
        const chain: Record<string, unknown> = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
                        Promise.resolve(settle()).then(res, rej);
                }
                if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve(single());
                return () => chain;
            },
        }) as Record<string, unknown>;
        return chain;
    };
    return {
        supabase: {
            from: (table: string) => ({
                select: (cols?: string) => {
                    if (table === 'chat_history') chatHistorySelects.push(cols ?? '*');
                    return makeQuery(table, 'select');
                },
                insert: (row: { role?: string; content?: string }) => {
                    if (table === 'chat_history') {
                        insertedChatRows.push({ role: row.role ?? '', content: row.content ?? '' });
                    }
                    return makeQuery(table, 'insert');
                },
                update: () => makeQuery(table, 'update'),
            }),
        },
    };
});

// ---------- subscription / entitlement ----------
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: jest.fn(() => new Promise((resolve) => {
        releaseSubscription = () => resolve({ isPro: mockIsPro, expiresAt: null, customerInfo: null, source: 'revenuecat' });
    })),
    canUseAtlas: jest.fn().mockResolvedValue({ allowed: true, limit: Infinity, used: 0, resetAt: null }),
    canUseSolonCall: jest.fn().mockResolvedValue({ allowed: false, isFreeCall: false }),
    canCreateNewConversation: jest.fn().mockResolvedValue({ allowed: true }),
    canCreateGoal: jest.fn().mockResolvedValue(true),
    canCreatePot: jest.fn().mockResolvedValue(true),
    ensureStashProSync: jest.fn().mockResolvedValue(undefined),
    formatTimeUntilReset: () => 'soon',
}));

// ---------- AI + side-effect libs ----------
jest.mock('../lib/gemini_v2', () => ({
    getAtlasResponse: jest.fn().mockResolvedValue({ type: 'advice', text_reply: 'Here is my advice.' }),
    isAtlasErrorReply: () => false,
}));
jest.mock('../lib/atlasActions', () => ({ executeAtlasActions: jest.fn().mockResolvedValue([]) }));
jest.mock('../lib/api/geminiWrapper', () => ({
    safeParseGeminiResponse: (v: unknown) => v,
    scrubAtlasReply: (v: unknown) => v,
}));
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: () => () => undefined }),
    markActivatedOnce: jest.fn(),
}));
jest.mock('../lib/firstWins', () => ({ markFirstReadDone: jest.fn() }));
jest.mock('../lib/featureNudges', () => ({
    hasSeenNudge: jest.fn().mockResolvedValue(true),
    markNudgeSeen: jest.fn(),
    NUDGE_KEYS: { valueMomentPaywall: 'k' },
}));
jest.mock('../lib/referral', () => ({ redeemPendingReferral: jest.fn() }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));
// lib/wallet → lib/offlineQueue → @react-native-community/netinfo (native module).
jest.mock('../lib/wallet', () => ({ manualWalletFromProfile: () => 0 }));
jest.mock('../lib/locationService', () => ({ getNearbyCoords: jest.fn().mockResolvedValue(null) }));
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
jest.mock('../lib/dashboardEvents', () => ({ requestBudgetModalOpen: jest.fn() }));
jest.mock('../lib/aiGoalsFetch', () => ({ fetchGoalsForAiContext: jest.fn().mockResolvedValue([]) }));
jest.mock('../lib/productSuggestions', () => ({ getProductSuggestions: jest.fn().mockResolvedValue([]) }));
jest.mock('../lib/affordability', () => ({ evaluateAffordability: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    translateChildren: (c: unknown) => c,
    subscribeActiveLanguage: () => () => {},
    getActiveTranslationLanguage: () => 'en',
}));

// ---------- child components with native deps ----------
jest.mock('../components/ConversationDrawer', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/GoalBottomSheet', () => ({ GoalBottomSheet: () => null }));
jest.mock('../components/PotBottomSheet', () => ({ PotBottomSheet: () => null }));
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('../components/AffordabilityCard', () => ({ AffordabilityCard: () => null }));
jest.mock('../components/CascadeCard', () => ({ CascadeCard: () => null }));
jest.mock('../components/ComplaintCard', () => ({ ComplaintCard: () => null }));
jest.mock('../components/SimulationCard', () => ({ SimulationCard: () => null }));
jest.mock('../components/PlacesCard', () => ({ PlacesCard: () => null }));
jest.mock('../components/KeyboardDoneBar', () => ({ KeyboardDoneBar: () => null }));
jest.mock('../components/VoicePlaybackButton', () => ({ VoicePlaybackButton: () => null }));
jest.mock('../components/VoiceInputButton', () => ({ VoiceInputButton: () => null }));
jest.mock('../components/animations/AiThinkingDots', () => ({ AiThinkingDots: () => null }));
jest.mock('../components/animations/AffordabilitySearching', () => ({ AffordabilitySearching: () => null }));

import AssistantScreen from '../app/assistant/[id]';

const flush = async () => {
    await act(async () => { await Promise.resolve(); });
};

/** Renders, then settles the entitlement promise the screen is awaiting. */
const settleEntitlement = async () => {
    await waitFor(() => expect(releaseSubscription).not.toBeNull());
    await act(async () => {
        releaseSubscription?.();
        await Promise.resolve();
    });
    await flush();
};

beforeEach(() => {
    mockIsPro = true;
    releaseSubscription = null;
    chatHistorySelects.length = 0;
    insertedChatRows.length = 0;
    jest.clearAllMocks();
});

describe('Atlas chat — Pro lock never flashes', () => {
    it('does not render the nearby lock badge while entitlement is unresolved', async () => {
        const { queryByTestId } = render(<AssistantScreen />);
        await flush();

        // getSubscriptionStatus has not resolved yet — isPro is null. A Pro user
        // must not see a lock in this window (that was the reported bug).
        expect(queryByTestId('atlas-nearby-lock')).toBeNull();
    });

    it('keeps the nearby pin unlocked for a Pro user once entitlement resolves', async () => {
        mockIsPro = true;
        const { queryByTestId } = render(<AssistantScreen />);
        await settleEntitlement();

        expect(queryByTestId('atlas-nearby-lock')).toBeNull();
    });

    it('renders the nearby lock badge once the user is known to be free', async () => {
        mockIsPro = false;
        const { queryByTestId } = render(<AssistantScreen />);
        await settleEntitlement();

        await waitFor(() => expect(queryByTestId('atlas-nearby-lock')).not.toBeNull());
    });
});

describe('Atlas chat — send does not wipe and refetch the thread', () => {
    it('keeps the sent message on screen and does not refetch chat_history after adopting the new conversation', async () => {
        const { getByLabelText, getByText } = render(<AssistantScreen />);
        await settleEntitlement();

        const input = getByLabelText('Type a message to Atlas');
        await act(async () => { fireEvent.changeText(input, 'How am I doing?'); });

        const selectsBeforeSend = chatHistorySelects.length;

        await act(async () => {
            fireEvent.press(getByLabelText('Send message'));
        });
        await settleEntitlement(); // sendMessage re-reads entitlement
        await flush();

        // The user's own bubble survives the whole send — no wipe, no reappearance.
        await waitFor(() => expect(getByText('How am I doing?')).toBeTruthy());

        // Adopting the send-created conversation must NOT trigger another
        // chat_history load. A refetch here is exactly what made the message
        // vanish and come back (sent → cancelled → sent).
        expect(chatHistorySelects.length).toBe(selectsBeforeSend);
    });
});
