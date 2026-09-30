// __tests__/giveawayHubScreen.test.tsx
//
// The giveaway hub (app/giveaway/index.tsx). Covers the states that matter:
// the giveaway not running, the not-entered pitch + colour picker, an entered
// participant's points/rank/today copy, and the top-3 leaderboard preview with
// its "See all" push to app/giveaway/leaderboard.tsx.

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockSearchParams: { source?: string } = {};

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
    useLocalSearchParams: () => mockSearchParams,
    // The hub only re-loads on a RETURN to the screen (it skips the first
    // focus); a no-op is fine here since none of these tests exercise a
    // second focus pass.
    useFocusEffect: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

// Not used by this screen, but kept aligned with the summer test header so
// this suite survives if the screen ever grows motion/icons.
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: { createAnimatedComponent: () => View, View },
        useReducedMotion: () => true,
        useSharedValue: (v: number) => ({ value: v }),
        useAnimatedStyle: () => ({}),
        useAnimatedProps: () => ({}),
        withTiming: (v: number) => v,
        withSpring: (v: number) => v,
        Easing: { bezier: () => () => 0, out: (f: unknown) => f, ease: () => 0 },
    };
});
jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('react-native-svg', () => {
    const { View } = require('react-native');
    return {
        __esModule: true, default: View,
        Circle: View, Defs: View, G: View, Path: View, Rect: View,
        RadialGradient: View, Stop: View, Svg: View,
    };
});
// Skia draws the colour bloom behind the hero/pitch cards; nothing to assert.
jest.mock('@shopify/react-native-skia', () => {
    const { View } = require('react-native');
    return { __esModule: true, Canvas: View, Circle: View, Blur: () => null };
});
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// lib/giveaway.ts's real module (spread via requireActual below) imports
// these native modules — same crash-avoidance recipe as
// __tests__/giveawayHelpers.test.ts.
jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    setItemAsync: jest.fn(() => Promise.resolve()),
    AFTER_FIRST_UNLOCK: 'afterFirstUnlock',
}));
jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageTag: 'en-GB' }],
    getCalendars: () => [{ timeZone: 'Europe/London' }],
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '2.1.10' } } }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));

jest.mock('../lib/featureFlags', () => ({ isGiveawayEnabled: () => true }));
jest.mock('../lib/referral', () => ({ shareGiveawayInvite: jest.fn() }));
const mockGiveawayQuestTapped = jest.fn();
jest.mock('../lib/analytics', () => ({
    Analytics: {
        giveawayHubOpened: jest.fn(),
        giveawayInviteTapped: jest.fn(),
        giveawayLeaderboardViewed: jest.fn(),
        giveawayQuestTapped: (...args: unknown[]) => mockGiveawayQuestTapped(...args),
    },
    track: jest.fn(),
}));

// The real hook pulls in expo-notifications/expo-auth-session/etc — the
// screen only reads `user.id`, so that's the only shape it needs.
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'u1' } }),
}));
const mockRequestBudgetModalOpen = jest.fn();
jest.mock('../lib/dashboardEvents', () => ({ requestBudgetModalOpen: () => mockRequestBudgetModalOpen() }));
const mockRequestPermissionsInteractively = jest.fn<Promise<'granted' | 'denied' | 'undetermined'>, []>(
    async () => 'granted',
);
const mockRegisterPushToken = jest.fn(async (_userId: string) => true);
jest.mock('../lib/notificationService', () => ({
    requestPermissionsInteractively: () => mockRequestPermissionsInteractively(),
    registerPushToken: (userId: string) => mockRegisterPushToken(userId),
}));

// The pre-prompt reads the stored reminder time; a grant stores the reminder.
const mockEnableReminderFromPrompt = jest.fn(async (_userId: string, _time?: { hour: number; minute: number }) => true);
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: jest.fn(async () => null),
    reminderWords: () => ({ title: 'What’s in your account now?', body: 'Update it in 5 seconds.' }),
    enableReminderFromPrompt: (userId: string, time?: { hour: number; minute: number }) => mockEnableReminderFromPrompt(userId, time),
}));

const mockFetchGiveawayStatus = jest.fn();
const mockFetchGiveawayLeaderboard = jest.fn();
const mockEnterGiveaway = jest.fn();
jest.mock('../lib/giveaway', () => ({
    ...jest.requireActual('../lib/giveaway'),
    fetchGiveawayStatus: () => mockFetchGiveawayStatus(),
    fetchGiveawayLeaderboard: () => mockFetchGiveawayLeaderboard(),
    enterGiveaway: (colour: string) => mockEnterGiveaway(colour),
}));

import GiveawayHubScreen from '../app/giveaway/index';
import type { GiveawayLeaderboard, GiveawayStatus } from '../lib/giveaway';

function statusFixture(over: Partial<GiveawayStatus> = {}): GiveawayStatus {
    return {
        active: true,
        starts_at: '2026-09-04T23:00:00Z',
        ends_at: '2026-09-30T23:00:00Z',
        prize: 'MacBook Neo',
        colours: ['silver', 'blush', 'indigo', 'citrus'],
        entered: true,
        colour: 'indigo',
        entered_at: '2026-09-15T00:00:00Z',
        points: { total: 143, entry: 21, daily: 88, referral: 34, quests: 0, streak: 0 },
        day_key: '2026-09-20',
        today_logged: true,
        rank: 5,
        participants: 240,
        referral: { code: 'ABC123', friends_credited: 2, points_per_friend: 1, points_cap: 50 },
        age_eligible: true,
        min_age: 16,
        entry_points: 2,
        daily_points: 1,
        // No quests/streak by default so the existing "entered" fixtures keep
        // rendering exactly as before (QuestsBlock returns null on an empty
        // list, and a streak under 2 stays hidden) — tests that care about
        // quests/streak/retention build their own status via overrides below.
        phase: 'main',
        quests: [],
        streak: { current: 0, bonuses: {}, earned: [] },
        retention: { ends_at: null, prize: null, points: 0 },
        ...over,
    };
}

function boardFixture(over: Partial<GiveawayLeaderboard> = {}): GiveawayLeaderboard {
    return {
        active: true,
        generated_at: '2026-09-20T12:00:00Z',
        participants: 240,
        top: [
            { rank: 1, user_id: 'u1', display_name: 'Amara', avatar_url: null, colour: 'silver', points: 90, is_you: false },
            { rank: 2, user_id: 'u2', display_name: 'Ben', avatar_url: null, colour: 'blush', points: 80, is_you: false },
            { rank: 3, user_id: 'u3', display_name: 'Chidi', avatar_url: null, colour: 'indigo', points: 70, is_you: false },
            { rank: 4, user_id: 'u4', display_name: 'Dev', avatar_url: null, colour: 'citrus', points: 60, is_you: false },
        ],
        you: { rank: 12, points: 12 },
        ...over,
    };
}

beforeEach(() => {
    mockFetchGiveawayStatus.mockReset();
    mockFetchGiveawayLeaderboard.mockReset();
    mockEnterGiveaway.mockReset();
    mockPush.mockReset();
    mockNavigate.mockReset();
    mockRequestBudgetModalOpen.mockReset();
    mockRequestPermissionsInteractively.mockReset().mockResolvedValue('granted');
    mockRegisterPushToken.mockReset().mockResolvedValue(true);
    mockEnableReminderFromPrompt.mockReset().mockResolvedValue(true);
    mockGiveawayQuestTapped.mockReset();
    mockSearchParams.source = undefined;
    mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
});

describe('hub — inactive', () => {
    it('shows the calm empty state, not the entry flow', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ active: false }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText("The giveaway isn't running right now.")).toBeTruthy());
        expect(screen.queryByText('Pick your colour')).toBeNull();
    });
});

describe('hub — not entered', () => {
    // Pinned BEFORE starts_at so the schedule line reads "Starts …" (the copy
    // switches to a countdown once the window opens — see scheduleLine.ts).
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-01T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('shows all four colour swatches and a disabled entry button', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            entered: false,
            colour: null,
            rank: null,
            points: { total: 0, entry: 0, daily: 0, referral: 0, quests: 0, streak: 0 },
            today_logged: false,
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Pick your colour')).toBeTruthy());
        expect(screen.getByText('Silver')).toBeTruthy();
        expect(screen.getByText('Blush')).toBeTruthy();
        expect(screen.getByText('Indigo')).toBeTruthy();
        expect(screen.getByText('Citrus')).toBeTruthy();
        // The pitch card sits above the picker before entry.
        expect(screen.getByText('Win a MacBook Neo.')).toBeTruthy();
        expect(screen.getByText('Starts 5th September · Ends 1st October at 12am UK time')).toBeTruthy();
        // Nothing picked yet → the button says so and stays disabled.
        expect(screen.getByText('Pick a colour to enter')).toBeTruthy();
        expect(screen.getByText('16+. By entering you accept the giveaway terms.')).toBeTruthy();
        // Entered-only sections stay hidden until the caller has a ticket.
        expect(screen.queryByText("Today's ticket earned ✓")).toBeNull();
    });

    it('labels the entry button with the colour once one is picked', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            entered: false,
            colour: null,
            rank: null,
            points: { total: 0, entry: 0, daily: 0, referral: 0, quests: 0, streak: 0 },
            today_logged: false,
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByTestId('giveaway-colour-indigo')).toBeTruthy());
        fireEvent.press(screen.getByTestId('giveaway-colour-indigo'));

        await waitFor(() => expect(screen.getByText('Enter with Indigo')).toBeTruthy());
    });
});

describe('hub — entered', () => {
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('shows the points total, breakdown, rank, deadline and today copy', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('143')).toBeTruthy());
        expect(screen.getByText('points')).toBeTruthy();
        expect(screen.getByText('21')).toBeTruthy(); // Entry
        expect(screen.getByText('88')).toBeTruthy(); // Daily
        expect(screen.getByText('34')).toBeTruthy(); // Friends
        expect(screen.getByText('#5 of 240')).toBeTruthy();
        // 20 Sep 12:00Z → 30 Sep 23:00Z rounds up to 11 days; the hero uses the compact form.
        expect(screen.getByText('11 days left')).toBeTruthy();
        expect(screen.getByText("Today's ticket earned ✓")).toBeTruthy();
        expect(screen.getByText('Your pick: Indigo')).toBeTruthy();
        expect(screen.getByText('Your tickets')).toBeTruthy();
    });

    it('shows the log-a-spend prompt when today has not been logged', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ today_logged: false }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText("Today's ticket is waiting")).toBeTruthy());
        expect(screen.getByText('Log one spend for +1')).toBeTruthy();
        expect(screen.queryByText("Today's ticket earned ✓")).toBeNull();
    });
});

describe('hub — quests', () => {
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('renders the 4 quest rows, ticks done ones, and routes taps to the right destination', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            phase: 'main',
            quests: [
                { code: 'connect', points: 5, done: false, ready: false },
                { code: 'budget', points: 3, done: false, ready: false },
                { code: 'goal', points: 4, done: false, ready: false },
                { code: 'notifications', points: 6, done: true, ready: false },
            ],
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        expect(screen.getByText('Import a statement or link a bank')).toBeTruthy();
        expect(screen.getByText('+5')).toBeTruthy();
        expect(screen.getByText('Set a monthly budget')).toBeTruthy();
        expect(screen.getByText('+3')).toBeTruthy();
        expect(screen.getByText('Create a goal with a target date')).toBeTruthy();
        expect(screen.getByText('+4')).toBeTruthy();
        expect(screen.getByText('Turn on notifications')).toBeTruthy();
        expect(screen.getByText('+6')).toBeTruthy();
        expect(screen.getByText('1 of 4 done')).toBeTruthy();

        // A done quest is a tick, not a tappable row.
        expect(screen.queryByRole('button', { name: 'Turn on notifications' })).toBeNull();

        fireEvent.press(screen.getByText('Import a statement or link a bank'));
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/import');

        fireEvent.press(screen.getByText('Set a monthly budget'));
        expect(mockRequestBudgetModalOpen).toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith('/(tabs)');

        fireEvent.press(screen.getByText('Create a goal with a target date'));
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/goals/new');
    });

    it('drops an unknown quest code instead of rendering it blind', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            phase: 'main',
            quests: [
                { code: 'connect', points: 5, done: false, ready: false },
                { code: 'mystery', points: 9, done: false, ready: false },
            ],
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Import a statement or link a bank')).toBeTruthy());
        expect(screen.queryByText('+9')).toBeNull();
        expect(screen.getByText('0 of 1 done')).toBeTruthy();
    });

    it('does not tick, does not count, and is not pressable for a ready-but-unpaid quest before the window opens', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            phase: null,
            quests: [
                { code: 'connect', points: 5, done: false, ready: false },
                { code: 'budget', points: 3, done: false, ready: false },
                { code: 'goal', points: 4, done: false, ready: false },
                // Satisfied server-side but pre-window: not ticked, not tappable,
                // and excluded from the footer count (questTicked requires phase 'main').
                { code: 'notifications', points: 6, done: false, ready: true },
            ],
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        expect(screen.getByText('0 of 4 done')).toBeTruthy();
        // Not ticked (phase isn't 'main' yet) AND not a tappable row — same
        // "no button role" proof the done-quest case above uses. QuestRow
        // renders a satisfied quest as a plain View with no onPress wired to
        // any native responder, so it can never navigate or fire analytics.
        expect(screen.queryByRole('button', { name: 'Turn on notifications' })).toBeNull();
        expect(mockPush).not.toHaveBeenCalled();
        expect(mockNavigate).not.toHaveBeenCalled();
        expect(mockGiveawayQuestTapped).not.toHaveBeenCalled();
    });
});

// The CTA is inert until the stored reminder time has been read.
async function pressRemindMe(screen: ReturnType<typeof render>) {
    await waitFor(() => expect(screen.getByText(/^Remind me at /)).toBeTruthy());
    await waitFor(() => expect(screen.getByLabelText(/^Remind me at /).props.accessibilityState).toEqual({ disabled: false }));
    fireEvent.press(screen.getByText(/^Remind me at /));
}

describe('hub — notification pre-prompt', () => {
    // statusFixture's window is 4 Sep to 30 Sep 2026 (starts_at / ends_at); the
    // hub reads the real clock against it (giveawayScheduleState), and once the
    // window has closed it stops rendering the setup quests these tests press.
    // Pin the clock inside the window, as the quests and streak blocks do.
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    function questsFixture() {
        return [
            { code: 'connect' as const, points: 5, done: false, ready: false },
            { code: 'budget' as const, points: 3, done: false, ready: false },
            { code: 'goal' as const, points: 4, done: false, ready: false },
            { code: 'notifications' as const, points: 6, done: false, ready: false },
        ];
    }

    it('shows the in-tree pre-prompt instead of calling the OS dialog directly', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ phase: 'main', quests: questsFixture() }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        // Before the tap, only the quest row carries this label.
        expect(screen.queryByText('One nudge each evening')).toBeNull();

        fireEvent.press(screen.getByText('Turn on notifications'));

        await waitFor(() => expect(screen.getByText('One nudge each evening')).toBeTruthy());
        // requestPermissionsInteractively is only ever called from onEnable, never on the row tap itself.
        expect(mockRequestPermissionsInteractively).not.toHaveBeenCalled();
    });

    it('granted: Enable requests permission, registers the push token, and refetches status', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ phase: 'main', quests: questsFixture() }));
        mockRequestPermissionsInteractively.mockResolvedValue('granted');
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        fireEvent.press(screen.getByText('Turn on notifications'));
        await waitFor(() => expect(screen.getByText('One nudge each evening')).toBeTruthy());

        // The prompt's own CTA names the reminder time.
        await pressRemindMe(screen);

        await waitFor(() => expect(mockRequestPermissionsInteractively).toHaveBeenCalled());
        await waitFor(() => expect(mockRegisterPushToken).toHaveBeenCalledWith('u1'));
        // The button promised a reminder, so the grant stores it.
        await waitFor(() => expect(mockEnableReminderFromPrompt).toHaveBeenCalledWith('u1', { hour: 20, minute: 30 }));
        // fetchGiveawayStatus: once on mount, once from the post-grant reload.
        await waitFor(() => expect(mockFetchGiveawayStatus.mock.calls.length).toBeGreaterThanOrEqual(2));
        expect(screen.queryByText('One nudge each evening')).toBeNull();
    });

    it('a reminder helper that never resolves cannot stall push registration or the status refresh', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ phase: 'main', quests: questsFixture() }));
        mockRequestPermissionsInteractively.mockResolvedValue('granted');
        mockEnableReminderFromPrompt.mockReturnValue(new Promise<boolean>(() => {}));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        fireEvent.press(screen.getByText('Turn on notifications'));
        await waitFor(() => expect(screen.getByText('One nudge each evening')).toBeTruthy());
        await pressRemindMe(screen);

        await waitFor(() => expect(mockRegisterPushToken).toHaveBeenCalledWith('u1'));
        await waitFor(() => expect(mockFetchGiveawayStatus.mock.calls.length).toBeGreaterThanOrEqual(2));
        expect(mockEnableReminderFromPrompt.mock.invocationCallOrder[0])
            .toBeLessThan(mockRegisterPushToken.mock.invocationCallOrder[0]);
    });

    it('a push-token registration that never resolves cannot lose the reminder, and it gets the shown time', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ phase: 'main', quests: questsFixture() }));
        mockRequestPermissionsInteractively.mockResolvedValue('granted');
        mockRegisterPushToken.mockReturnValue(new Promise<boolean>(() => {}));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        fireEvent.press(screen.getByText('Turn on notifications'));
        await waitFor(() => expect(screen.getByText('One nudge each evening')).toBeTruthy());
        await pressRemindMe(screen);

        await waitFor(() => expect(mockEnableReminderFromPrompt).toHaveBeenCalledWith('u1', { hour: 20, minute: 30 }));
        expect(mockEnableReminderFromPrompt.mock.invocationCallOrder[0])
            .toBeLessThan(mockRegisterPushToken.mock.invocationCallOrder[0] ?? Infinity);
    });

    it('denied: opens Settings and never registers a push token', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ phase: 'main', quests: questsFixture() }));
        mockRequestPermissionsInteractively.mockResolvedValue('denied');
        const openSettingsSpy = jest.spyOn(Linking, 'openSettings').mockImplementation(async () => {});
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        fireEvent.press(screen.getByText('Turn on notifications'));
        await waitFor(() => expect(screen.getByText('One nudge each evening')).toBeTruthy());

        await pressRemindMe(screen);

        await waitFor(() => expect(mockRequestPermissionsInteractively).toHaveBeenCalled());
        await waitFor(() => expect(openSettingsSpy).toHaveBeenCalled());
        expect(mockRegisterPushToken).not.toHaveBeenCalled();
        expect(mockEnableReminderFromPrompt).not.toHaveBeenCalled();

        openSettingsSpy.mockRestore();
    });

    it('dismiss: hides the prompt without requesting permission, registering a token, or opening Settings', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ phase: 'main', quests: questsFixture() }));
        const openSettingsSpy = jest.spyOn(Linking, 'openSettings').mockImplementation(async () => {});
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Setup quests')).toBeTruthy());
        fireEvent.press(screen.getByText('Turn on notifications'));
        await waitFor(() => expect(screen.getByText('One nudge each evening')).toBeTruthy());

        fireEvent.press(screen.getByText('Not now'));

        await waitFor(() => expect(screen.queryByText('One nudge each evening')).toBeNull());
        expect(mockRequestPermissionsInteractively).not.toHaveBeenCalled();
        expect(mockRegisterPushToken).not.toHaveBeenCalled();
        expect(openSettingsSpy).not.toHaveBeenCalled();

        openSettingsSpy.mockRestore();
    });
});

describe('hub — streak', () => {
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('shows the current run and the next milestone copy', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            phase: 'main',
            streak: { current: 7, bonuses: { '7': 3, '14': 5, '30': 8 }, earned: [7] },
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('7-day streak')).toBeTruthy());
        expect(screen.getByText('+5 bonus at day 14')).toBeTruthy();
    });
});

describe('hub — retention phase', () => {
    it('hides the quests and invite blocks and shows the round-two copy', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            phase: 'retention',
            quests: [
                { code: 'connect', points: 5, done: false, ready: false },
                { code: 'budget', points: 3, done: false, ready: false },
                { code: 'goal', points: 4, done: false, ready: false },
                { code: 'notifications', points: 2, done: false, ready: false },
            ],
            retention: { ends_at: '2026-10-20T00:00:00Z', prize: 'Beats headphones', points: 4 },
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Round two: Beats headphones')).toBeTruthy());
        expect(screen.getByText('4 tickets so far')).toBeTruthy();
        expect(screen.queryByText('Setup quests')).toBeNull();
        expect(screen.queryByText('Invite a friend')).toBeNull();
    });

    it('hides the "Change" colour link and never offers the colour picker for an entered user', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            phase: 'retention',
            retention: { ends_at: '2026-10-20T00:00:00Z', prize: 'Beats headphones', points: 4 },
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Your pick: Indigo')).toBeTruthy());
        expect(screen.queryByText('Change')).toBeNull();
        expect(screen.queryByText('Pick your colour')).toBeNull();
    });
});

describe('hub — leaderboard preview', () => {
    it('shows only the top three and pushes the full board from "See all"', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Leaderboard')).toBeTruthy());
        expect(screen.getByText('Amara')).toBeTruthy();
        expect(screen.getByText('Ben')).toBeTruthy();
        expect(screen.getByText('Chidi')).toBeTruthy();
        // Rank 4 belongs to the full board now, not the hub preview.
        expect(screen.queryByText('Dev')).toBeNull();

        fireEvent.press(screen.getByText('See all'));
        expect(mockPush).toHaveBeenCalledWith('/giveaway/leaderboard');
    });

    it('shows the empty board copy when nobody has entered', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture({ top: [], you: null }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('No entries yet — be the first.')).toBeTruthy());
    });
});

describe('hub — error', () => {
    it('surfaces the failure with a retry that refetches', async () => {
        mockFetchGiveawayStatus.mockRejectedValueOnce(new Error('network down'));
        mockFetchGiveawayLeaderboard.mockRejectedValueOnce(new Error('network down'));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('network down')).toBeTruthy());

        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
        fireEvent.press(screen.getByText('Retry'));

        await waitFor(() => expect(screen.getByText('143')).toBeTruthy());
    });
});
