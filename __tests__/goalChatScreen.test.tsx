/**
 * Tests for app/goal-chat/[id].tsx (GoalChatScreen).
 *
 * Coverage:
 *  - empty-state copy when messages=[] and not loading
 *  - own (right, bubbleOwn) vs other (left, bubbleOther) bubble alignment
 *  - deriveDisplayName: first-token only for non-own, "You" for own
 *  - upsell visibility: capped=true + non-Pro → visible; capped=false → hidden;
 *    capped=true + Pro (canScrollFullChatHistory true) → hidden
 *  - send-error rollback: Alert.alert fires + input restored
 */

import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

// ---------- Mock holders (mutable across tests) ----------
const mockGoalChat: {
    messages: any[];
    loading: boolean;
    loadingOlder: boolean;
    sending: boolean;
    hasMore: boolean;
    capped: boolean;
    error: any;
    send: jest.Mock;
    sendAiReply: jest.Mock;
    loadOlder: jest.Mock;
    refetch: jest.Mock;
} = {
    messages: [],
    loading: false,
    loadingOlder: false,
    sending: false,
    hasMore: false,
    capped: false,
    error: null,
    send: jest.fn().mockResolvedValue(undefined),
    sendAiReply: jest.fn().mockResolvedValue(undefined),
    loadOlder: jest.fn().mockResolvedValue(undefined),
    refetch: jest.fn().mockResolvedValue(undefined),
};

const mockAuth: { current: { id: string } | null } = { current: { id: 'me' } };

let mockCanScrollFull = false;

// Rows the goal_contributions read returns (newest first, as the screen orders
// it). Drives the inline "money moment" cards.
let mockContributions: {
    id: string;
    amount: number;
    created_at: string;
    contributor_id: string;
}[] = [];
// goals row backing the header pot rail + the money-moment pot line.
let mockGoalRow: Record<string, unknown> = {
    name: 'Trip to Tokyo',
    currency_code: 'GBP',
    currency_symbol: '£',
};

// ---------- expo-router ----------
// Route params are read per render so a test can hand the screen an `ask`.
const mockParams: { current: Record<string, string> } = { current: { id: 'goal-1' } };
jest.mock('expo-router', () => ({
    useLocalSearchParams: () => mockParams.current,
    useRouter: () => ({ back: jest.fn(), setParams: jest.fn() }),
}));

// The screen gates read-receipt marking on useIsFocused()/useFocusEffect;
// rendering outside a NavigationContainer makes the real hooks throw, so stub
// them as permanently focused.
jest.mock('@react-navigation/native', () => ({
    ...jest.requireActual('@react-navigation/native'),
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void | (() => void)) => {
        const React = jest.requireActual('react');
        React.useEffect(() => callback(), [callback]);
    },
}));

// ---------- lucide-react-native ----------
// Mirror every icon the screen imports — leaving one out makes the
// css-interop wrapper crash with "Cannot read properties of undefined
// (reading 'displayName')" before render even reaches our assertions.
// Return a no-op component for ANY icon the screen (or its children) imports,
// so adding new icons never crashes the css-interop wrapper on a missing key.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// ---------- safe-area-context ----------
jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

// ---------- AuthContext ----------
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: mockAuth.current }),
}));

// ---------- useGoalChat ----------
jest.mock('../hooks/useGoalChat', () => ({
    useGoalChat: () => mockGoalChat,
}));

// ---------- ProStatusContext ----------
// The screen imports useProStatus; the real module pulls ProPaywallModal →
// expo-linear-gradient → expo-modules-core, which throws under the jest preset.
// Mock it so the suite can load.
const mockOpenPaywall = jest.fn();
const mockProStatus: { viewerIsPro: boolean; proStatusLoading: boolean } = {
    viewerIsPro: false,
    proStatusLoading: false,
};
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({
        openPaywall: mockOpenPaywall,
        viewerIsPro: mockProStatus.viewerIsPro,
        proStatusLoading: mockProStatus.proStatusLoading,
    }),
}));

// ---------- chat attachments ----------
// Avoid importing expo-document-picker / expo-file-system at module load (not
// exercised here — no message carries attachments in these tests).
jest.mock('../lib/chatAttachments', () => ({
    getSignedChatUrl: jest.fn().mockResolvedValue(null),
    pickChatImage: jest.fn().mockResolvedValue(null),
    pickChatFile: jest.fn().mockResolvedValue(null),
    uploadChatAttachment: jest.fn(),
    deleteChatAttachment: jest.fn().mockResolvedValue(undefined),
}));

// ---------- typing + receipts ----------
// Isolate the screen — each hook has its own dedicated suite.
jest.mock('../hooks/useGroupTyping', () => ({
    useGroupTyping: () => ({ typers: [], ping: jest.fn() }),
}));
jest.mock('../hooks/useGoalChatReceipts', () => ({
    useGoalChatReceipts: () => ({ receipt: null }),
    formatReceipt: () => '',
}));

// ---------- gemini_v2 ----------
// Only used on @mention (not exercised here); the real module imports
// lib/banking/trueLayer → expo-linking → expo-modules-core, which throws under
// the jest preset.
jest.mock('../lib/gemini_v2', () => ({
    getGroupChatAdvice: jest.fn().mockResolvedValue({ text: '', places_data: null }),
}));

// ---------- goal-chat AI context builders ----------
// Both hit lib/i18n + currency helpers only, but buildGroupChatAiContextLines
// is async and awaited inside handleAiMention — stub it so the AI-route tests
// don't depend on profile/goal fixture shape.
jest.mock('../lib/groupChatAiContext', () => ({
    buildGroupChatAiContextLines: jest.fn().mockResolvedValue(['GOAL: Trip to Tokyo']),
}));

// ---------- location ----------
// The Nearby pin's coords lookup — the real module imports expo-location →
// expo-modules-core, which throws under the jest preset. No test here arms the
// pin, so a null fix (permission unavailable) is the right stand-in.
jest.mock('../lib/locationService', () => ({
    getNearbyCoords: jest.fn().mockResolvedValue(null),
    hasLocationPermission: jest.fn().mockResolvedValue(false),
}));

// halalPreference transitively imports lib/analytics → posthog → expo-constants
// (native). Mock the nearest lib, per the expo-modules-core jest gotcha.
jest.mock('../lib/halalPreference', () => ({
    fetchHalalPreference: jest.fn().mockResolvedValue(false),
    updateHalalPreference: jest.fn().mockResolvedValue(true),
    maybeOfferHalalPreference: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/analytics', () => ({
    track: jest.fn(),
    Analytics: { sharedPlanFallback: jest.fn() },
}));

// ---------- reanimated-backed bubble chrome ----------
// SwipeToReply just wraps each bubble; render its children straight through so
// the bubble testIDs survive. GroupTypingIndicator only shows while typing.
jest.mock('../components/SwipeToReply', () => ({
    SwipeToReply: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../components/GroupTypingIndicator', () => ({
    GroupTypingIndicator: () => null,
}));

// ---------- subscription ----------
jest.mock('../lib/subscription', () => ({
    canScrollFullChatHistory: jest.fn(() => Promise.resolve(mockCanScrollFull)),
    // The AI path checks quota, then counts the turn. getSubscriptionStatus is
    // the live entitlement read used only while ProStatusContext is still loading.
    canUseAtlas: jest.fn(() => Promise.resolve({ allowed: true })),
    incrementAtlasCount: jest.fn(() => Promise.resolve(undefined)),
    getSubscriptionStatus: jest.fn(() => Promise.resolve({ isPro: mockProStatus.viewerIsPro })),
}));

// ---------- supabase ----------
jest.mock('../lib/supabase', () => {
    const goalsQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn(() => Promise.resolve({ data: mockGoalRow, error: null })),
        // fetchGroupContext (the AI path) also pulls contributions and
        // sub-goals: .order(...).limit(...) and a bare .eq(...) that resolves.
        // Without these the whole @mention / map-mode turn throws before it
        // ever reaches getGroupChatAdvice.
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve),
        // goal_chat_views upsert path: screen now bumps last_viewed_at on
        // mount + on every new message (chat-list unread counter accuracy).
        upsert: jest.fn().mockReturnValue(Promise.resolve({ data: null, error: null })),
    };
    // Stub realtime channel — useGroupTyping subscribes to a broadcast channel
    // on mount. Without this, the chat screen render crashes with
    // "supabase.channel is not a function" before any assertion runs.
    const channelStub = {
        on: jest.fn().mockReturnThis(),
        subscribe: jest.fn().mockReturnThis(),
        unsubscribe: jest.fn().mockResolvedValue(undefined),
        send: jest.fn().mockResolvedValue(undefined),
    };
    // goal_contributions needs its own chain: the screen reads it for the
    // inline money moments, and the AI-context path reads it too.
    const contribQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn(() => Promise.resolve({ data: mockContributions, error: null })),
        then: (resolve: (v: unknown) => unknown) =>
            Promise.resolve({ data: mockContributions, error: null }).then(resolve),
    };
    return {
        supabase: {
            from: jest.fn((table: string) =>
                table === 'goal_contributions' ? contribQuery : goalsQuery,
            ),
            // get_member_profiles RPC — chat screen calls this instead of querying
            // the profiles table directly (profiles RLS is owner-only).
            rpc: jest.fn((fn: string, _args: unknown) => {
                if (fn === 'get_member_profiles') {
                    return Promise.resolve({
                        data: [
                            { id: 'them', nickname: null, username: 'sarahj', avatar_url: null },
                            { id: 'me', nickname: null, username: 'me42', avatar_url: null },
                        ],
                        error: null,
                    });
                }
                return Promise.resolve({ data: null, error: null });
            }),
            channel: jest.fn(() => channelStub),
            removeChannel: jest.fn().mockResolvedValue(undefined),
        },
    };
});

// ---------- IMPORT under test (after mocks!) ----------
import GoalChatScreen, { deriveDisplayName, deriveInitials } from '../app/goal-chat/[id]';
import { stripIsolates } from '../lib/currencyBidi';

/**
 * Read what the user actually SEES from a rendered node. Currency amounts carry
 * invisible bidi marks (lib/currencyBidi.ts) so an Arabic symbol can't flip
 * them; an exact-text query would miss on characters nobody can read.
 */
const visibleTextOf = (element: any): string => {
    const children = element?.props?.children;
    const raw = Array.isArray(children) ? children.join('') : String(children ?? '');
    return stripIsolates(raw);
};

function resetMockGoalChat() {
    mockGoalChat.messages = [];
    mockGoalChat.loading = false;
    mockGoalChat.loadingOlder = false;
    mockGoalChat.sending = false;
    mockGoalChat.hasMore = false;
    mockGoalChat.capped = false;
    mockGoalChat.error = null;
    mockGoalChat.send = jest.fn().mockResolvedValue(undefined);
    mockGoalChat.sendAiReply = jest.fn().mockResolvedValue(undefined);
    mockGoalChat.loadOlder = jest.fn().mockResolvedValue(undefined);
    mockGoalChat.refetch = jest.fn().mockResolvedValue(undefined);
}

beforeEach(async () => {
    // The Nearby pin persists its state to AsyncStorage, so without this a test
    // that arms the pin leaves map mode ON for every test after it.
    const storage = require('@react-native-async-storage/async-storage');
    await (storage.default ?? storage).clear();
    resetMockGoalChat();
    mockContributions = [];
    mockGoalRow = { name: 'Trip to Tokyo', currency_code: 'GBP', currency_symbol: '£' };
    mockAuth.current = { id: 'me' };
    mockParams.current = { id: 'goal-1' };
    mockCanScrollFull = false;
    mockProStatus.viewerIsPro = false;
    mockProStatus.proStatusLoading = false;
    jest.clearAllMocks();
});

describe('deriveDisplayName', () => {
    it('returns the first token of full_name when no nickname/username', () => {
        expect(deriveDisplayName({ id: 'x', nickname: null, username: null, full_name: 'Sarah Johnson', name: null, avatar_url: null })).toBe('Sarah');
    });

    it('falls back to name field when full_name + username are empty', () => {
        expect(deriveDisplayName({ id: 'x', nickname: null, username: null, full_name: null, name: 'Alex Pope', avatar_url: null })).toBe('Alex');
    });

    it('returns "Member" when profile is null or all name fields blank', () => {
        expect(deriveDisplayName(null)).toBe('Member');
        expect(deriveDisplayName({ id: 'x', nickname: null, username: null, full_name: '   ', name: '   ', avatar_url: null })).toBe('Member');
    });

    it('collapses whitespace and uses first token only', () => {
        expect(deriveDisplayName({ id: 'x', nickname: null, username: null, full_name: '  Maria   Anne   Lopez  ', name: null, avatar_url: null })).toBe('Maria');
    });

    it('prefers nickname over username and full_name', () => {
        expect(deriveDisplayName({ id: 'x', nickname: 'Crash', username: 'crashb', full_name: 'Sarah Johnson', name: null, avatar_url: null })).toBe('Crash');
    });

    it('prefers username over full_name when nickname is missing', () => {
        expect(deriveDisplayName({ id: 'x', nickname: null, username: 'sarahj', full_name: 'Sarah Johnson', name: null, avatar_url: null })).toBe('sarahj');
    });
});

describe('deriveInitials', () => {
    it('returns single uppercase letter for one-word names', () => {
        expect(deriveInitials('Sarah')).toBe('S');
    });
    it('returns first+last initials for multi-word names', () => {
        expect(deriveInitials('Sarah Johnson')).toBe('SJ');
        expect(deriveInitials('Maria Anne Lopez')).toBe('ML');
    });
    it('returns ? when name is empty', () => {
        expect(deriveInitials('')).toBe('?');
        expect(deriveInitials('   ')).toBe('?');
    });
});

describe('GoalChatScreen — empty state', () => {
    it('renders "Be the first to say something about <goalName>" when messages=[] and loading=false', async () => {
        mockGoalChat.messages = [];
        mockGoalChat.loading = false;
        const { findByText } = render(<GoalChatScreen />);
        // Wait for goalName fetch to populate
        await findByText(/Be the first to say something about Trip to Tokyo/);
    });
});

describe('GoalChatScreen — bubble alignment', () => {
    it('renders own bubble with own testID and other bubble with other testID', async () => {
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'hello from me', created_at: '2026-05-16T10:00:00Z' },
            { id: 'm2', goal_id: 'goal-1', sender_id: 'them', body: 'hi back', created_at: '2026-05-16T09:00:00Z' },
        ];
        const { findByTestId } = render(<GoalChatScreen />);
        await findByTestId('bubble-own');
        await findByTestId('bubble-other');
    });
});

describe('GoalChatScreen — sender name label', () => {
    // Incoming bubbles carry the sender's display name above the bubble, and an
    // avatar in the left gutter — both only on the row that STARTS a run (see
    // the run-grouping tests below).
    it('renders the first token of full_name above an incoming bubble', async () => {
        const supabaseMock = require('../lib/supabase').supabase;
        (supabaseMock.rpc as jest.Mock).mockImplementation((fn: string) => {
            if (fn === 'get_member_profiles') {
                return Promise.resolve({
                    data: [
                        { id: 'them', nickname: null, username: null, full_name: 'Sarah Johnson', avatar_url: null },
                    ],
                    error: null,
                });
            }
            return Promise.resolve({ data: null, error: null });
        });
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'hi', created_at: '2026-05-16T09:00:00Z' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByTestId('bubble-other');
        await screen.findByText('Sarah');
    });

    it('falls back to the username when no name fields are set', async () => {
        const supabaseMock = require('../lib/supabase').supabase;
        (supabaseMock.rpc as jest.Mock).mockImplementation((fn: string) => {
            if (fn === 'get_member_profiles') {
                return Promise.resolve({
                    data: [
                        { id: 'them', nickname: null, username: 'sarahj', full_name: null, avatar_url: null },
                    ],
                    error: null,
                });
            }
            return Promise.resolve({ data: null, error: null });
        });
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'hi', created_at: '2026-05-16T09:00:00Z' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByTestId('bubble-other');
        await screen.findByText('sarahj');
    });
});

describe('GoalChatScreen — header pot rail', () => {
    it('renders saved-of-target once the goal has a target', async () => {
        mockGoalRow = {
            name: 'Trip to Tokyo',
            currency_code: 'GBP',
            current_amount: 2480,
            target_amount: 6000,
        };
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'hi', created_at: '2026-05-16T09:00:00Z' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByTestId('header-progress');
        await screen.findByText('£2,480');
        await screen.findByText('£6,000');
    });

    it('falls back to the text subtitle when the goal has no target', async () => {
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'hi', created_at: '2026-05-16T09:00:00Z' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByTestId('bubble-other');
        expect(screen.queryByTestId('header-progress')).toBeNull();
    });
});

describe('GoalChatScreen — money moments', () => {
    // A contribution is rendered inline in the timeline, derived on the client
    // from goal_contributions. The pot line is the part that has to be right:
    // it states a real balance, so it only appears where we can state it exactly.
    const withGoal = () => {
        mockGoalRow = {
            name: 'Trip to Tokyo',
            currency_code: 'GBP',
            current_amount: 2480,
            target_amount: 6000,
        };
    };
    const twoMessages = () => {
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'nice', created_at: '2026-05-16T10:00:00Z' },
            { id: 'm2', goal_id: 'goal-1', sender_id: 'them', body: 'hi', created_at: '2026-05-16T09:00:00Z' },
        ];
    };

    it('renders a contribution inside the loaded window with the pot line', async () => {
        withGoal();
        twoMessages();
        mockContributions = [
            { id: 'c1', amount: 20, created_at: '2026-05-16T09:30:00Z', contributor_id: 'them' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByTestId('money-moment');
        await screen.findByText('£20');
        await screen.findByText(/Pot now £2,480 · 41% funded/);
    });

    it('states the pot only under the newest contribution', async () => {
        withGoal();
        twoMessages();
        mockContributions = [
            { id: 'c1', amount: 20, created_at: '2026-05-16T09:45:00Z', contributor_id: 'them' },
            { id: 'c2', amount: 35, created_at: '2026-05-16T09:15:00Z', contributor_id: 'them' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByText('£35');
        // Both cards render; only one may claim a running total, because the
        // earlier one's pot can't be reconstructed without replaying withdrawals.
        expect(screen.getAllByTestId('money-moment')).toHaveLength(2);
        expect(screen.getAllByText(/Pot now/)).toHaveLength(1);
    });

    it('drops a contribution older than the oldest loaded message', async () => {
        withGoal();
        twoMessages();
        mockContributions = [
            { id: 'c1', amount: 20, created_at: '2026-05-15T08:00:00Z', contributor_id: 'them' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByTestId('bubble-own');
        expect(screen.queryByTestId('money-moment')).toBeNull();
    });

    it('renders nothing when the chat has no messages at all', async () => {
        withGoal();
        mockGoalChat.messages = [];
        mockContributions = [
            { id: 'c1', amount: 20, created_at: '2026-05-16T09:30:00Z', contributor_id: 'them' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByText(/Be the first to say something/);
        expect(screen.queryByTestId('money-moment')).toBeNull();
    });
});

describe('GoalChatScreen — run grouping', () => {
    it('labels a back-to-back run from one sender once', async () => {
        mockGoalChat.messages = [
            { id: 'm2', goal_id: 'goal-1', sender_id: 'them', body: 'and another', created_at: '2026-05-16T09:01:00Z' },
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'one thing', created_at: '2026-05-16T09:00:00Z' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByText('and another');
        expect(screen.getAllByText('sarahj')).toHaveLength(1);
    });

    it('labels each message when the same sender returns after a long gap', async () => {
        mockGoalChat.messages = [
            { id: 'm2', goal_id: 'goal-1', sender_id: 'them', body: 'and another', created_at: '2026-05-16T11:00:00Z' },
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'one thing', created_at: '2026-05-16T09:00:00Z' },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByText('and another');
        expect(screen.getAllByText('sarahj')).toHaveLength(2);
    });

    it('breaks a run across a day boundary', async () => {
        // Two minutes apart — inside the grouping window — but straddling LOCAL
        // midnight, so the date divider has to split them. Built from a local
        // Date rather than a fixed Z-string, which would only straddle midnight
        // in one timezone.
        const midnight = new Date(2026, 4, 17, 0, 0, 0).getTime();
        mockGoalChat.messages = [
            { id: 'm2', goal_id: 'goal-1', sender_id: 'them', body: 'morning', created_at: new Date(midnight + 60_000).toISOString() },
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'night', created_at: new Date(midnight - 60_000).toISOString() },
        ];
        const screen = render(<GoalChatScreen />);
        await screen.findByText('morning');
        expect(screen.getAllByText('sarahj')).toHaveLength(2);
    });
});

describe('GoalChatScreen — Pro upsell visibility', () => {
    it('renders upsell when capped=true and viewer is non-Pro (canScrollFullChatHistory=false)', async () => {
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'x', created_at: '2026-05-16T10:00:00Z' },
        ];
        mockGoalChat.capped = true;
        mockCanScrollFull = false;
        const { findByTestId } = render(<GoalChatScreen />);
        await findByTestId('pro-upsell');
    });

    it('does NOT render upsell when capped=false (even when non-Pro)', async () => {
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'x', created_at: '2026-05-16T10:00:00Z' },
        ];
        mockGoalChat.capped = false;
        mockCanScrollFull = false;
        const { queryByTestId, findByTestId } = render(<GoalChatScreen />);
        // Wait for a deterministic element to render so the async effects settle.
        await findByTestId('bubble-other');
        await waitFor(() => {
            expect(queryByTestId('pro-upsell')).toBeNull();
        });
    });

    it('does NOT render upsell when capped=true but viewer is Pro (canScrollFullChatHistory=true)', async () => {
        mockGoalChat.messages = [
            { id: 'm1', goal_id: 'goal-1', sender_id: 'them', body: 'x', created_at: '2026-05-16T10:00:00Z' },
        ];
        mockGoalChat.capped = true;
        mockCanScrollFull = true;
        const { queryByTestId, findByTestId } = render(<GoalChatScreen />);
        await findByTestId('bubble-other');
        await waitFor(() => {
            expect(queryByTestId('pro-upsell')).toBeNull();
        });
    });
});

describe('GoalChatScreen — member autocomplete', () => {
    it('suggests a silent member and inserts their username', async () => {
        const supabaseMock = require('../lib/supabase').supabase;
        (supabaseMock.rpc as jest.Mock).mockImplementation((fn: string) => Promise.resolve({
            data: fn === 'get_shared_goal_detail'
                ? { contributors: [{ user_id: 'them', display_name: 'Sarah', is_creator: true }] }
                : fn === 'get_member_profiles'
                  ? [{ id: 'them', username: 'sarahj', avatar_url: null }]
                  : null,
            error: null,
        }));
        mockGoalChat.messages = [];
        const screen = render(<GoalChatScreen />);
        const input = await screen.findByTestId('chat-composer-input');
        await act(async () => {
            fireEvent.changeText(input, '@sar');
            fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 4, end: 4 } } });
        });
        const suggestion = await screen.findByTestId('mention-option-sarahj');
        await act(async () => { fireEvent.press(suggestion); });
        expect(screen.getByTestId('chat-composer-input').props.value).toBe('@sarahj ');
        expect(require('../lib/gemini_v2').getGroupChatAdvice).not.toHaveBeenCalled();
    });
});

describe('GoalChatScreen — send-error rollback', () => {
    it('restores input value and fires Alert.alert when send() rejects', async () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        mockGoalChat.send = jest.fn().mockRejectedValue(new Error('network down'));
        mockGoalChat.messages = [];

        const { getByTestId, findByTestId } = render(<GoalChatScreen />);
        const input = await findByTestId('chat-composer-input');
        const sendBtn = getByTestId('chat-send-button');

        await act(async () => {
            fireEvent.changeText(input, 'hello world');
        });

        await act(async () => {
            fireEvent.press(sendBtn);
        });

        await waitFor(() => {
            expect(mockGoalChat.send).toHaveBeenCalledWith('hello world', null, []);
            expect(alertSpy).toHaveBeenCalledWith('Could not send', 'network down');
        });

        // Input should be restored after rollback
        const refreshedInput = getByTestId('chat-composer-input');
        expect(refreshedInput.props.value).toBe('hello world');

        alertSpy.mockRestore();
    });
});

// ── Group Nearby ────────────────────────────────────────────────────────────
// The venue card is persisted on the message row so EVERY member sees the same
// picks, and the composer pin is Pro-gated on the way in.

const NEARBY_PLACES = {
    query: 'burger restaurant',
    max_price: 16.67,
    party_size: 3,
    total_budget: 50,
    budget_currency_symbol: '£',
    radius_m: 3000,
    venues: [
        {
            id: 'v1', name: 'Patty Place', address: '1 High St', lat: 51.5, lng: -0.1,
            distance_m: 320, rating: 4.4, rating_count: 118, price_level: 1,
            price_range: { start: 10, end: 15, currency: 'GBP' },
            maps_uri: 'https://maps.google.com/?cid=1',
        },
        {
            id: 'v2', name: 'Bun & Co', address: null, lat: 51.51, lng: -0.11,
            distance_m: 780, rating: 4.1, rating_count: 40, price_level: 2,
            price_range: null, maps_uri: null,
        },
    ],
    source: 'google_places' as const,
    fetched_at: '2026-07-29T12:00:00.000Z',
};

describe('GoalChatScreen — Nearby venue card', () => {
    it('renders the card under an AI reply that carries places_data', async () => {
        mockGoalChat.messages = [
            {
                id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Three spots that fit.',
                created_at: '2026-07-29T12:00:00Z', ai_persona: 'atlas',
                places_data: NEARBY_PLACES,
            },
        ];
        const { findByTestId, findByText } = render(<GoalChatScreen />);

        await findByTestId('group-places-card');
        // Venue names and the budget chip come from the payload, never the prose.
        await findByText('Patty Place');
        await findByText('Bun & Co');
        expect(visibleTextOf(await findByTestId('places-card-budget'))).toBe('£50 for 3 · £16.67 each');
    });

    it.each([
        [true, 'Open now'], [false, 'Closed now'], [null, 'Hours unavailable'],
    ])('shows opening status %s on a fresh card', async (open, label) => {
        mockGoalChat.messages = [{
            id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Places to eat.',
            created_at: new Date().toISOString(), ai_persona: 'atlas',
            places_data: { ...NEARBY_PLACES, fetched_at: new Date().toISOString(), venues: [{ ...NEARBY_PLACES.venues[0], open_now: open }] },
        }];
        const screen = render(<GoalChatScreen />);
        await screen.findByText(label as string);
        await screen.findByText('1 High St');
    });

    it('does not label a saved old card as open now', async () => {
        mockGoalChat.messages = [{
            id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Places to eat.',
            created_at: '2020-01-01T12:00:00Z', ai_persona: 'atlas',
            places_data: { ...NEARBY_PLACES, fetched_at: '2020-01-01T12:00:00Z', venues: [{ ...NEARBY_PLACES.venues[0], open_now: true }] },
        }];
        const screen = render(<GoalChatScreen />);
        await screen.findByText('Check current hours');
        expect(screen.queryByText('Open now')).toBeNull();
    });

    it('labels halal results as search matches rather than certified venues', async () => {
        mockGoalChat.messages = [{
            id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Search matches.',
            created_at: new Date().toISOString(), ai_persona: 'atlas',
            places_data: { ...NEARBY_PLACES, halal_filter: true },
        }];
        const screen = render(<GoalChatScreen />);
        await screen.findByText('Halal search');
        await screen.findByText('Halal search matches · confirm menu and certification with the venue');
    });

    // Destination search: the conversion line is echoed from the server's fx
    // block, never recomputed here.
    it('renders the conversion line for a destination search', async () => {
        mockGoalChat.messages = [
            {
                id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: '£20 is roughly €23.',
                created_at: '2026-07-29T12:00:00Z', ai_persona: 'atlas',
                places_data: {
                    ...NEARBY_PLACES,
                    destination_label: 'Paris, France',
                    fx: {
                        from_currency: 'GBP', to_currency: 'EUR', rate: 1.17,
                        original_amount: 20, converted_amount: 23,
                    },
                },
            },
        ];
        const { findByTestId } = render(<GoalChatScreen />);
        expect(visibleTextOf(await findByTestId('places-card-fx'))).toBe('£20 ≈ €23 · Paris, France');
    });

    it('renders no conversion line on an ordinary nearby card', async () => {
        mockGoalChat.messages = [
            {
                id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Three spots that fit.',
                created_at: '2026-07-29T12:00:00Z', ai_persona: 'atlas',
                places_data: NEARBY_PLACES,
            },
        ];
        const { findByTestId, queryByTestId } = render(<GoalChatScreen />);
        await findByTestId('group-places-card');
        expect(queryByTestId('places-card-fx')).toBeNull();
        expect(queryByTestId('places-card-fx-note')).toBeNull();
    });

    it('says so honestly when a needed conversion was unavailable', async () => {
        mockGoalChat.messages = [
            {
                id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Here are some spots.',
                created_at: '2026-07-29T12:00:00Z', ai_persona: 'atlas',
                places_data: {
                    ...NEARBY_PLACES,
                    destination_label: 'Marrakech',
                    fx: null,
                    fx_unavailable: true,
                },
            },
        ];
        const { findByTestId } = render(<GoalChatScreen />);
        await findByTestId('places-card-fx-note');
    });

    it('does not render a card for an AI reply with no search', async () => {
        mockGoalChat.messages = [
            {
                id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Keep saving.',
                created_at: '2026-07-29T12:00:00Z', ai_persona: 'atlas',
            },
        ];
        const { queryByTestId, findByTestId } = render(<GoalChatScreen />);
        await findByTestId('bubble-ai');
        expect(queryByTestId('group-places-card')).toBeNull();
    });

    it('drops a malformed payload instead of rendering half a card', async () => {
        mockGoalChat.messages = [
            {
                id: 'm1', goal_id: 'goal-1', sender_id: 'me', body: 'Spots.',
                created_at: '2026-07-29T12:00:00Z', ai_persona: 'atlas',
                // No usable venue: missing coordinates.
                places_data: { ...NEARBY_PLACES, venues: [{ id: 'v1', name: 'Nowhere' }] } as never,
            },
        ];
        const { queryByTestId, findByTestId } = render(<GoalChatScreen />);
        await findByTestId('bubble-ai');
        expect(queryByTestId('group-places-card')).toBeNull();
    });
});

describe('GoalChatScreen — Nearby pin gating', () => {
    it('opens the paywall instead of asking a free member for location', async () => {
        mockProStatus.viewerIsPro = false;
        const { getNearbyCoords } = require('../lib/locationService');
        const { findByTestId } = render(<GoalChatScreen />);

        const pin = await findByTestId('chat-nearby-button');
        await act(async () => { fireEvent.press(pin); });

        expect(mockOpenPaywall).toHaveBeenCalledWith('nearbyRecommendations');
        expect(getNearbyCoords).not.toHaveBeenCalled();
    });

    it('asks a Pro member for coordinates and never opens the paywall', async () => {
        mockProStatus.viewerIsPro = true;
        const { getNearbyCoords } = require('../lib/locationService');
        (getNearbyCoords as jest.Mock).mockResolvedValueOnce({ lat: 51.5, lng: -0.1 });

        const { findByTestId } = render(<GoalChatScreen />);
        const pin = await findByTestId('chat-nearby-button');
        await act(async () => { fireEvent.press(pin); });

        expect(getNearbyCoords).toHaveBeenCalledTimes(1);
        expect(mockOpenPaywall).not.toHaveBeenCalled();
    });

    // viewerIsPro is a plain boolean that reads `false` until entitlement
    // resolves — treating that window as "free" showed real Pro members the
    // paywall for tapping the pin quickly.
    it('does nothing while Pro status is still loading', async () => {
        mockProStatus.viewerIsPro = false;
        mockProStatus.proStatusLoading = true;
        const { getNearbyCoords } = require('../lib/locationService');

        const { findByTestId } = render(<GoalChatScreen />);
        const pin = await findByTestId('chat-nearby-button');
        await act(async () => { fireEvent.press(pin); });

        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(getNearbyCoords).not.toHaveBeenCalled();
    });
});

// ── Map mode: the pin lit + a plain message must reach Atlas ─────────────────
// The bug this covers: handleSend only ever fired the AI on an @mention or a
// swipe-reply, so "where can I get sushi for £20pp" with the pin on posted to
// the group and nothing else happened — no card, no error, no hint.
describe('GoalChatScreen — map mode routing', () => {
    /** Render, arm the pin as a Pro member, and return the composer handles. */
    async function renderWithMapMode(screen: ReturnType<typeof render>) {
        const pin = await screen.findByTestId('chat-nearby-button');
        await act(async () => { fireEvent.press(pin); });
        return {
            input: screen.getByTestId('chat-composer-input'),
            sendBtn: screen.getByTestId('chat-send-button'),
        };
    }

    async function sendText(input: any, sendBtn: any, text: string) {
        await act(async () => { fireEvent.changeText(input, text); });
        await act(async () => { fireEvent.press(sendBtn); });
    }

    beforeEach(() => {
        const { getNearbyCoords } = require('../lib/locationService');
        (getNearbyCoords as jest.Mock).mockResolvedValue({ lat: 51.5, lng: -0.1 });
    });

    it('routes a plain message to Atlas with coordinates when the pin is on', async () => {
        mockProStatus.viewerIsPro = true;
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Try these.', places_data: null });

        const screen = render(<GoalChatScreen />);
        const { input, sendBtn } = await renderWithMapMode(screen);
        await sendText(input, sendBtn, 'where can I get sushi for £20 each');

        await waitFor(() => expect(getGroupChatAdvice).toHaveBeenCalled());
        const [persona, , , , opts] = (getGroupChatAdvice as jest.Mock).mock.calls[0];
        expect(persona).toBe('atlas');
        expect(opts.nearby).toEqual({ lat: 51.5, lng: -0.1 });
    });

    it('sends the new halal opt-in on the first message after enabling the pin', async () => {
        mockProStatus.viewerIsPro = true;
        const { maybeOfferHalalPreference } = require('../lib/halalPreference');
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (maybeOfferHalalPreference as jest.Mock).mockImplementationOnce(async (_id, onChange) => { onChange(true); });
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Halal search matches.', places_data: null });
        const screen = render(<GoalChatScreen />);
        const { input, sendBtn } = await renderWithMapMode(screen);
        await sendText(input, sendBtn, 'Where can we get fast food now');
        await waitFor(() => expect(getGroupChatAdvice).toHaveBeenCalled());
        expect((getGroupChatAdvice as jest.Mock).mock.calls[0][4].halalOnly).toBe(true);
    });

    it('keeps the pin-on signal when a later GPS lookup fails, without reusing old coordinates', async () => {
        mockProStatus.viewerIsPro = true;
        const { getNearbyCoords } = require('../lib/locationService');
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Location unavailable. Please try again.', places_data: null });
        const screen = render(<GoalChatScreen />);
        const { input, sendBtn } = await renderWithMapMode(screen);
        (getNearbyCoords as jest.Mock).mockResolvedValue(null);
        await sendText(input, sendBtn, 'somewhere to eat');
        await waitFor(() => expect(getGroupChatAdvice).toHaveBeenCalled());
        expect((getGroupChatAdvice as jest.Mock).mock.calls[0][4]).toMatchObject({ nearby: null, nearbyEnabled: true });
    });

    it('holds the draft while the pin is acquiring location, then sends it with the fix', async () => {
        mockProStatus.viewerIsPro = true;
        const { getNearbyCoords } = require('../lib/locationService');
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Here are some spots.', places_data: null });
        let resolveFix!: (coords: { lat: number; lng: number }) => void;
        (getNearbyCoords as jest.Mock).mockReturnValue(new Promise(resolve => { resolveFix = resolve; }));
        const screen = render(<GoalChatScreen />);
        const input = await screen.findByTestId('chat-composer-input');
        await act(async () => { fireEvent.changeText(input, 'places where I cna go and eat'); });
        act(() => { fireEvent.press(screen.getByTestId('chat-nearby-button')); });
        await act(async () => { fireEvent.press(screen.getByTestId('chat-send-button')); });
        expect(mockGoalChat.send).not.toHaveBeenCalled();
        expect(screen.getByTestId('chat-composer-input').props.value).toBe('places where I cna go and eat');
        await act(async () => { resolveFix({ lat: 51.5, lng: -0.1 }); });
        await act(async () => { fireEvent.press(screen.getByTestId('chat-send-button')); });
        await waitFor(() => expect(getGroupChatAdvice).toHaveBeenCalled());
        expect((getGroupChatAdvice as jest.Mock).mock.calls[0][4].nearby).toEqual({ lat: 51.5, lng: -0.1 });
    });

    it('does not summon the AI for a plain message when the pin is off', async () => {
        mockProStatus.viewerIsPro = true;
        const { getGroupChatAdvice } = require('../lib/gemini_v2');

        const screen = render(<GoalChatScreen />);
        const input = await screen.findByTestId('chat-composer-input');
        const sendBtn = screen.getByTestId('chat-send-button');
        await sendText(input, sendBtn, 'anyone up for dinner?');

        expect(mockGoalChat.send).toHaveBeenCalled();
        expect(getGroupChatAdvice).not.toHaveBeenCalled();
    });

    it('paywalls a free member and never routes their message', async () => {
        mockProStatus.viewerIsPro = false;
        const { getGroupChatAdvice } = require('../lib/gemini_v2');

        const screen = render(<GoalChatScreen />);
        const { input, sendBtn } = await renderWithMapMode(screen);
        expect(mockOpenPaywall).toHaveBeenCalledWith('nearbyRecommendations');

        await sendText(input, sendBtn, 'cheap sushi near us?');
        expect(getGroupChatAdvice).not.toHaveBeenCalled();
    });

    // A Places call was made and billed; throwing the card away because the
    // model returned no prose loses the only thing the turn produced.
    it('persists the card with a fallback line when the model returns no text', async () => {
        mockProStatus.viewerIsPro = true;
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({
            text: '',
            places_data: NEARBY_PLACES,
        });

        const screen = render(<GoalChatScreen />);
        const { input, sendBtn } = await renderWithMapMode(screen);
        await sendText(input, sendBtn, 'burgers under £15 each');

        await waitFor(() => expect(mockGoalChat.sendAiReply).toHaveBeenCalled());
        const [body, persona, , placesData] = mockGoalChat.sendAiReply.mock.calls[0];
        expect(body).toBe('Here are some nearby spots that fit.');
        expect(persona).toBe('atlas');
        expect(placesData).toBe(NEARBY_PLACES);
    });
});

describe('GoalChatScreen — map mode banner', () => {
    it('is hidden until the pin is armed, then shows with a working turn-off', async () => {
        mockProStatus.viewerIsPro = true;
        const { getNearbyCoords } = require('../lib/locationService');
        (getNearbyCoords as jest.Mock).mockResolvedValue({ lat: 51.5, lng: -0.1 });

        const { findByTestId, getByTestId, queryByTestId } = render(<GoalChatScreen />);
        expect(queryByTestId('map-mode-banner')).toBeNull();

        const pin = await findByTestId('chat-nearby-button');
        await act(async () => { fireEvent.press(pin); });
        await findByTestId('map-mode-banner');

        await act(async () => { fireEvent.press(getByTestId('map-mode-turn-off')); });
        await waitFor(() => expect(queryByTestId('map-mode-banner')).toBeNull());
    });

    it('never shows for a free member', async () => {
        mockProStatus.viewerIsPro = false;
        const { findByTestId, queryByTestId } = render(<GoalChatScreen />);
        const pin = await findByTestId('chat-nearby-button');
        await act(async () => { fireEvent.press(pin); });
        expect(queryByTestId('map-mode-banner')).toBeNull();
    });
});

describe('GoalChatScreen — a draft handed in from the goal screen is never auto-posted', () => {
    const ASK = "@atlas Where does our plan for Trip to Tokyo stand, and what's one useful next step for the group?";

    function rosterOf(n: number) {
        const ids = ['me', 'them', 'third', 'fourth'].slice(0, n);
        return ids.map((user_id, i) => ({ user_id, display_name: user_id, is_creator: i === 0 }));
    }

    function mockRpc(extra: Record<string, unknown> = {}) {
        const supabaseMock = require('../lib/supabase').supabase;
        (supabaseMock.rpc as jest.Mock).mockImplementation((fn: string) => Promise.resolve(
            fn in extra
                ? (extra[fn] as object)
                : {
                    data: fn === 'get_shared_goal_detail'
                        ? { contributors: rosterOf(3) }
                        : fn === 'get_member_profiles'
                          ? [{ id: 'them', username: 'sarahj', avatar_url: null }]
                          : null,
                    error: null,
                },
        ));
    }

    // A persisted plan: three members, £10 a week each from today, £240 left by 13 Nov.
    const todayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    const planPayload = {
        data: {
            goal: { id: 'goal-1', user_id: 'me', target_amount: 600, current_amount: 360, target_date: null, currency_code: 'GBP', archived_at: null },
            members: [{ user_id: 'me', is_owner: true }, { user_id: 'them', is_owner: false }, { user_id: 'third', is_owner: false }],
            commitments: ['me', 'them', 'third'].map((u) => ({ user_id: u, amount: 10, currency_code: 'GBP', cadence: 'weekly', first_due_date: todayKey, revision: 1, accepted_at: '2026-01-01T00:00:00Z', recorded_net_since_accept: 0 })),
            activity: null,
            caller_id: 'me',
        },
        error: null,
    };

    it('prefills the composer and posts nothing until the member taps "Send to group"', async () => {
        mockParams.current = { id: 'goal-1', draft: ASK };
        mockRpc();
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        const { findByTestId } = render(<GoalChatScreen />);

        const banner = await findByTestId('plan-draft-banner');
        expect(banner).toBeTruthy();
        expect((await findByTestId('chat-composer-input')).props.value).toBe(ASK);
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(mockGoalChat.send).not.toHaveBeenCalled();
        expect(getGroupChatAdvice).not.toHaveBeenCalled();
    });

    it('treats the old `ask` param as a draft too — an old link cannot auto-post', async () => {
        mockParams.current = { id: 'goal-1', ask: ASK };
        mockRpc();
        const { findByTestId } = render(<GoalChatScreen />);
        expect((await findByTestId('chat-composer-input')).props.value).toBe(ASK);
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(mockGoalChat.send).not.toHaveBeenCalled();
    });

    it('"Send to group" posts it once and summons Atlas with the deduped headcount and plan facts', async () => {
        mockParams.current = { id: 'goal-1', draft: ASK };
        mockRpc({
            get_shared_goal_detail: { data: { contributors: [...rosterOf(3), { user_id: 'me', display_name: 'me', is_creator: false }] }, error: null },
        });
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Nice progress so far.', places_data: null, plan_guard: null });

        const { findByTestId } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-send')); });

        await waitFor(() => expect(mockGoalChat.send).toHaveBeenCalledTimes(1));
        expect(mockGoalChat.send.mock.calls[0][0]).toBe(ASK);
        await waitFor(() => expect(getGroupChatAdvice).toHaveBeenCalledTimes(1));
        const [persona, , , , opts] = (getGroupChatAdvice as jest.Mock).mock.calls[0];
        expect(persona).toBe('atlas');
        expect(opts.memberCount).toBe(3); // the creator listed twice counts once
        expect(opts.planFacts).toMatchObject({ version: 1 });
        await waitFor(() => expect(mockGoalChat.sendAiReply).toHaveBeenCalledTimes(1));
        expect(mockGoalChat.sendAiReply.mock.calls[0][0]).toBe('Nice progress so far.');
    });

    it('checks quota BEFORE posting the draft', async () => {
        mockParams.current = { id: 'goal-1', draft: ASK };
        mockRpc();
        const { canUseAtlas } = require('../lib/subscription');
        (canUseAtlas as jest.Mock).mockResolvedValueOnce({ allowed: false });
        const { getGroupChatAdvice } = require('../lib/gemini_v2');

        const { findByTestId } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-send')); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(mockGoalChat.send).not.toHaveBeenCalled();
        expect(getGroupChatAdvice).not.toHaveBeenCalled();
        expect(mockOpenPaywall).toHaveBeenCalledWith('atlasUnlimited');
    });

    it('"Discard" clears the draft without posting', async () => {
        mockParams.current = { id: 'goal-1', draft: ASK };
        mockRpc();
        const { findByTestId, queryByTestId } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-discard')); });
        expect(queryByTestId('plan-draft-banner')).toBeNull();
        expect((await findByTestId('chat-composer-input')).props.value).toBe('');
        expect(mockGoalChat.send).not.toHaveBeenCalled();
    });

    it('round-trips an emoji, apostrophe and currency symbol in a draft', async () => {
        const spicy = "@atlas Where does our plan for Amara's Trip 🎉 (₦) stand?";
        mockParams.current = { id: 'goal-1', draft: spicy };
        mockRpc();
        const { findByTestId } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-send')); });
        await waitFor(() => expect(mockGoalChat.send).toHaveBeenCalledTimes(1));
        expect(mockGoalChat.send.mock.calls[0][0]).toBe(spicy);
    });

    it('a plan answer with figures the app never computed is replaced by the app\'s own summary', async () => {
        mockParams.current = { id: 'goal-1', draft: '@atlas how much should each of us put in a week?' };
        mockRpc({ get_shared_goal_plan: planPayload });
        const ctx = require('../lib/groupChatAiContext');
        (ctx.buildGroupChatAiContextLines as jest.Mock).mockResolvedValueOnce(['GROUP GOAL (amounts in GBP): Trip — target £600.00, saved £360.00, no date set']);
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Each of you can afford £27.50 a week.', places_data: null, plan_guard: null });

        const { findByTestId } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-send')); });
        await waitFor(() => expect(mockGoalChat.sendAiReply).toHaveBeenCalledTimes(1));
        const posted = mockGoalChat.sendAiReply.mock.calls[0][0] as string;
        expect(posted).not.toContain('£27.50');
        expect(posted).toContain('Everyone has chosen a contribution.');
        expect(posted).toContain('£30.00 a week');
    });

    it('the server withholding a reply (plan_guard) also posts the app\'s summary, never the model text', async () => {
        mockParams.current = { id: 'goal-1', draft: '@atlas are we on track with the plan?' };
        mockRpc({ get_shared_goal_plan: planPayload });
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: '', places_data: null, plan_guard: 'amount' });

        const { findByTestId } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-send')); });
        await waitFor(() => expect(mockGoalChat.sendAiReply).toHaveBeenCalledTimes(1));
        expect(mockGoalChat.sendAiReply.mock.calls[0][0]).toContain('Projections assume each planned contribution is recorded.');
    });

    it('an unverifiable reply to a non-plan question is not posted at all; only the asker is told', async () => {
        mockParams.current = { id: 'goal-1', draft: '@atlas any dinner ideas tonight?' };
        mockRpc({ get_shared_goal_plan: planPayload });
        const { getGroupChatAdvice } = require('../lib/gemini_v2');
        (getGroupChatAdvice as jest.Mock).mockResolvedValue({ text: 'Try somewhere for £12.99 a head.', places_data: null, plan_guard: null });

        const { findByTestId, findByText } = render(<GoalChatScreen />);
        await act(async () => { fireEvent.press(await findByTestId('plan-draft-send')); });
        await findByText(/couldn’t check, so it wasn’t posted/);
        expect(mockGoalChat.sendAiReply).not.toHaveBeenCalled();
    });

    it('sends nothing on a plain open', async () => {
        mockRpc();
        render(<GoalChatScreen />);
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(mockGoalChat.send).not.toHaveBeenCalled();
    });
});
