/**
 * __tests__/feedbackPromptCard.test.tsx
 *
 * The optional feedback card after an online Quick Expense save
 * (components/FeedbackPromptCard.tsx, final_design.md §E). Shipped dark: with no
 * config row nothing renders and nothing is sent. With an enabled row and an
 * eligible moment the card appears 8 s after EXPENSE_LOGGED_EVENT, sends exactly
 * the §A.3 props, and gets out of the way on Undo, a busy PromoBanner, the
 * keyboard, a route change or the app leaving the foreground.
 *
 * lib/posthog is mocked (track() is real), lib/supabase is an in-memory fake for
 * the three tables the prompt reads, AsyncStorage is the global jest mock.
 */

import React from 'react';
import {
    AccessibilityInfo,
    Animated,
    AppState,
    DeviceEventEmitter,
    Keyboard,
    Modal,
    PixelRatio,
    StyleSheet,
    Text,
    type AppStateStatus,
} from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockUnlocked = true;
jest.mock('../components/BiometricVault', () => ({ useVaultUnlocked: () => mockUnlocked }));
let mockUuidSeq = 0;
jest.mock('expo-crypto', () => ({
    randomUUID: () => {
        mockUuidSeq += 1;
        return `00000000-0000-4000-8000-${String(mockUuidSeq).padStart(12, '0')}`;
    },
}));

// ─── In-memory Supabase: app_config, user_nudge_state, profiles, auth ─────────
type MockSession = { user: { id: string; created_at?: string; is_anonymous?: boolean } } | null;
let mockSession: MockSession = null;
let mockConfigValue: unknown = undefined; // undefined = no row
let mockIsInternal = false;
/** > 0: each user_nudge_state read settles this many (fake) ms late. */
let mockNudgeDelayMs = 0;
const mockNudgeRows = new Set<string>();
const mockUpserts: { user_id: string; nudge_key: string; reason: string }[] = [];
const mockTables: string[] = [];
const mockGetSession = jest.fn(async () => ({ data: { session: mockSession }, error: null }));

function mockFrom(table: string) {
    mockTables.push(table);
    const filters: Record<string, unknown> = {};
    const chain = {
        select: () => chain,
        eq: (column: string, value: unknown) => {
            filters[column] = value;
            return chain;
        },
        maybeSingle: async () => {
            if (table === 'app_config') {
                return { data: mockConfigValue === undefined ? null : { value: mockConfigValue }, error: null };
            }
            if (table === 'user_nudge_state') {
                if (mockNudgeDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, mockNudgeDelayMs));
                const has = mockNudgeRows.has(`${filters.user_id}:${filters.nudge_key}`);
                return { data: has ? { user_id: filters.user_id } : null, error: null };
            }
            if (table === 'profiles') return { data: { is_internal: mockIsInternal }, error: null };
            return { data: null, error: null };
        },
        upsert: async (row: { user_id: string; nudge_key: string; reason: string }) => {
            mockUpserts.push(row);
            mockNudgeRows.add(`${row.user_id}:${row.nudge_key}`);
            return { error: null };
        },
    };
    return chain;
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: () => mockGetSession() },
        from: (table: string) => mockFrom(table),
    },
}));

import { FeedbackPromptHost } from '../components/FeedbackPromptCard';
import { ScreenOverlay } from '../components/ScreenOverlay';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { Analytics } from '../lib/analytics';
import { __resetAnalyticsBusForTests, noteAnalyticsEvent, noteBusySurface } from '../lib/analyticsBus';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';
import { requestComebackSheet, takeComebackSheetRequest } from '../lib/comebackSheetEvents';
import * as currentRouteModule from '../lib/currentRoute';
import { requestPlanDaySheet, takePlanDaySheetRequest } from '../lib/planDaySheetEvents';
import { __resetFeedbackPromptForTests, feedbackStateKey, type FeedbackPromptState } from '../lib/feedbackPrompt';
import { FEEDBACK_DISCOVERY_DONE_KEY, FEEDBACK_PROMPT_STOP_KEY } from '../lib/featureNudges';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const { posthog: mockPosthog } = jest.requireMock('../lib/posthog') as { posthog: { capture: jest.Mock } };
const { setCurrentRoute } = currentRouteModule;

const UID = 'user-1';
const JOURNEY_ID = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-10-12T12:00:00Z');
const DAY = 86_400_000;

const INTENT_ONLY = {
    enabled: true,
    audience: 'all',
    questions: { 'expense_log.intent': { enabled: true }, 'account.discovery': { enabled: false } },
    min_account_age_hours: 72,
    journey_cooldown_days: 14,
    global_cooldown_days: 7,
    max_asks_per_60d: 3,
};

const INTENT_LABELS = [
    'Logging something I just bought',
    'Catching up on earlier spending',
    'Seeing what I have left to spend',
    'Just trying the app',
    'Something else',
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const appStateMock = AppState as unknown as { currentState: unknown; addEventListener: jest.Mock };

function setAppState(status: AppStateStatus) {
    appStateMock.currentState = status;
    for (const call of appStateMock.addEventListener.mock.calls) {
        if (call[0] === 'change') act(() => (call[1] as (s: AppStateStatus) => void)(status));
    }
}

async function flush() {
    await act(async () => {
        for (let i = 0; i < 50; i += 1) await Promise.resolve();
    });
}

async function advance(ms: number) {
    await act(async () => {
        jest.advanceTimersByTime(ms);
    });
    await flush();
}

function logExpense(extra: Record<string, unknown> = {}) {
    act(() => {
        DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, {
            id: 'txn-1',
            userId: UID,
            amount: 3.2,
            currencySymbol: '£',
            entry: 'home',
            journeyId: JOURNEY_ID,
            ...extra,
        });
    });
}

/** Render, log an expense, and run to the T+8 s check. */
async function showCard(extra: Record<string, unknown> = {}) {
    render(<FeedbackPromptHost />);
    logExpense(extra);
    await advance(8000);
}

type Captured = { name: string; props: Record<string, unknown> };

function feedbackEvents(): Captured[] {
    return mockPosthog.capture.mock.calls
        .map(([name, props]) => ({ name: name as string, props: (props ?? {}) as Record<string, unknown> }))
        .filter(({ name }) => name.startsWith('feedback_prompt_'));
}

/** RULE 7: valid against the catalogue on its own, without the platform runtime. */
function expectCanonical({ name, props }: Captured) {
    const { feature: _f, feature_area: _a, policy_edits: _p, ...own } = props;
    const before = getPolicyViolations().length;
    expect(validateCanonical(name, own).edits).toBe(0);
    const added = getPolicyViolations().slice(before).filter((v) => v.rule.startsWith('canonical_'));
    expect(added).toEqual([]);
    return own;
}

/** The stored dismissal memory, once the fire-and-forget writes have landed. */
async function storedState(): Promise<FeedbackPromptState | null> {
    await flush();
    const raw = await AsyncStorage.getItem(feedbackStateKey(UID));
    return raw ? (JSON.parse(raw) as FeedbackPromptState) : null;
}

beforeEach(async () => {
    jest.useFakeTimers({ now: NOW });
    jest.clearAllMocks();
    __resetAnalyticsBusForTests();
    __resetFeedbackPromptForTests();
    resetPolicyViolations();
    await AsyncStorage.clear();
    mockUuidSeq = 0;
    mockUnlocked = true;
    mockIsInternal = false;
    mockNudgeDelayMs = 0;
    mockConfigValue = INTENT_ONLY;
    mockSession = { user: { id: UID, created_at: new Date(NOW - 30 * DAY).toISOString(), is_anonymous: false } };
    mockNudgeRows.clear();
    mockUpserts.length = 0;
    mockTables.length = 0;
    appStateMock.currentState = 'active';
    setCurrentRoute('/');
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
    (AccessibilityInfo.isScreenReaderEnabled as jest.Mock).mockResolvedValue(false);
    (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValue(false);
});

afterEach(() => {
    setActiveTranslationLanguage('en');
    setCurrentRoute(null);
    // A sheet request nobody took would reach the next test's host on subscribe.
    takeComebackSheetRequest();
    takePlanDaySheetRequest();
    jest.restoreAllMocks();
    jest.useRealTimers();
});

// ─── Dark by default ─────────────────────────────────────────────────────────

describe('shipped dark', () => {
    it('with no config row: nothing renders, nothing is sent, nothing else is read or written', async () => {
        mockConfigValue = undefined;
        await showCard();
        // Idle again straight after the check: the route watch has stopped.
        const routeReads = jest.spyOn(currentRouteModule, 'getCurrentRoute');
        await advance(60_000);
        expect(routeReads).not.toHaveBeenCalled();
        expect(screen.toJSON()).toBeNull();
        expect(mockPosthog.capture).not.toHaveBeenCalled();
        expect(mockGetSession).not.toHaveBeenCalled();
        expect(mockTables).toEqual(['app_config']);
        expect(await storedState()).toBeNull();
        expect(mockUpserts).toEqual([]);
    });

    it('with the row switched off: the same', async () => {
        mockConfigValue = { ...INTENT_ONLY, enabled: false };
        await showCard();
        const routeReads = jest.spyOn(currentRouteModule, 'getCurrentRoute');
        await advance(60_000);
        expect(routeReads).not.toHaveBeenCalled();
        expect(screen.toJSON()).toBeNull();
        expect(mockPosthog.capture).not.toHaveBeenCalled();
        expect(mockGetSession).not.toHaveBeenCalled();
    });

    it('renders nothing before an expense is logged', () => {
        render(<FeedbackPromptHost />);
        expect(screen.toJSON()).toBeNull();
    });
});

// ─── Showing ─────────────────────────────────────────────────────────────────

describe('enabled and eligible', () => {
    it('shows the card at T+8 s, not before, and sends feedback_prompt_shown with exactly the §A.3 props', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(7999);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        await advance(1);

        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        expect(screen.getByText('Quick question')).toBeTruthy();
        expect(screen.getByText('What were you doing just now?')).toBeTruthy();
        for (const label of INTENT_LABELS) expect(screen.getByText(label)).toBeTruthy();
        expect(screen.getByText('Not now')).toBeTruthy();
        expect(screen.queryByText('Done')).toBeNull();

        const events = feedbackEvents();
        expect(events.map((e) => e.name)).toEqual(['feedback_prompt_shown']);
        expect(expectCanonical(events[0])).toEqual({
            journey: 'expense_log',
            question: 'intent',
            question_v: 1,
            placement: 'post_expense_save',
            prompt_id: '00000000-0000-4000-8000-000000000001',
            journey_id: JOURNEY_ID,
        });
        const state = await storedState();
        expect(state).toMatchObject({ lastShownAt: NOW + 8000, perJourney: { expense_log: NOW + 8000 }, shownAt: [NOW + 8000] });
    });

    it('omits journey_id when the payload has none (or it is not a uuid)', async () => {
        await showCard({ journeyId: 'txn-row-42' });
        const [shown] = feedbackEvents();
        expect(shown.name).toBe('feedback_prompt_shown');
        expect(expectCanonical(shown)).not.toHaveProperty('journey_id');
    });

    it('is a box-none overlay marked ph-no-capture, never a modal', async () => {
        await showCard();
        const wrap = screen.getByTestId('feedback-prompt');
        expect(wrap.props.pointerEvents).toBe('box-none');
        expect(wrap.props['ph-no-capture']).toBe(true);
        expect(screen.UNSAFE_queryAllByType(Modal)).toHaveLength(0);
    });

    it('chips are buttons with the answer as label and a hint; the title is a header', async () => {
        await showCard();
        const chip = screen.getByTestId('feedback-prompt-answer-just_bought');
        expect(chip.props.accessibilityRole).toBe('button');
        expect(chip.props.accessibilityLabel).toBe('Logging something I just bought');
        expect(chip.props.accessibilityHint).toBe('Sends this answer');
        expect(screen.getByText('Quick question').props.accessibilityRole).toBe('header');
        expect(screen.getByTestId('feedback-prompt-not-now').props.accessibilityRole).toBe('button');
    });

    it('answering sends feedback_prompt_answered, says "Thanks." for 1.5 s, then hides', async () => {
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-answer-checking_left'));

        expect(screen.getByText('Thanks.')).toBeTruthy();
        expect(screen.queryByText('Quick question')).toBeNull();
        const events = feedbackEvents();
        expect(events.map((e) => e.name)).toEqual(['feedback_prompt_shown', 'feedback_prompt_answered']);
        expect(expectCanonical(events[1])).toEqual({
            journey: 'expense_log',
            question: 'intent',
            question_v: 1,
            placement: 'post_expense_save',
            prompt_id: events[0].props.prompt_id,
            answer: 'checking_left',
            journey_id: JOURNEY_ID,
        });

        await advance(1499);
        expect(screen.getByText('Thanks.')).toBeTruthy();
        await advance(1);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        // No dismissal after an answer, even past the 20 s auto-hide.
        await advance(30_000);
        expect(feedbackEvents()).toHaveLength(2);
        expect(await storedState()).toMatchObject({ consecutiveNonAnswers: 0, lifetimeNotNow: 0 });
        expect(mockUpserts).toEqual([]);
    });

    it('a second tap after answering sends nothing more', async () => {
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-answer-trying_app'));
        expect(screen.queryByTestId('feedback-prompt-answer-trying_app')).toBeNull();
        expect(feedbackEvents().filter((e) => e.name === 'feedback_prompt_answered')).toHaveLength(1);
    });

    it('Not now sends feedback_prompt_dismissed{not_now} and hides at once', async () => {
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-not-now'));
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        const events = feedbackEvents();
        expect(events.map((e) => e.name)).toEqual(['feedback_prompt_shown', 'feedback_prompt_dismissed']);
        expect(expectCanonical(events[1])).toEqual({
            journey: 'expense_log',
            question: 'intent',
            question_v: 1,
            placement: 'post_expense_save',
            prompt_id: events[0].props.prompt_id,
            how: 'not_now',
        });
        await flush();
        expect(await storedState()).toMatchObject({ lifetimeNotNow: 1, consecutiveNonAnswers: 1, lastNotNowAt: NOW + 8000 });
        expect(mockUpserts).toEqual([]);
    });

    it('the third lifetime Not now stops the prompt for good (feedback_prompt_stop_v1)', async () => {
        await AsyncStorage.setItem(feedbackStateKey(UID), JSON.stringify({
            lastShownAt: NOW - 100 * DAY,
            perJourney: { expense_log: NOW - 100 * DAY },
            shownAt: [],
            consecutiveNonAnswers: 0,
            lifetimeNotNow: 2,
            lastNotNowAt: NOW - 100 * DAY,
        }));
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-not-now'));
        await flush();
        expect(mockUpserts).toEqual([expect.objectContaining({ user_id: UID, nudge_key: FEEDBACK_PROMPT_STOP_KEY, reason: 'dismissed' })]);
    });

    it('a stopped account never sees it', async () => {
        mockNudgeRows.add(`${UID}:${FEEDBACK_PROMPT_STOP_KEY}`);
        await showCard();
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(feedbackEvents()).toEqual([]);
    });

    it('sighted: auto-hides after 20 s with dismissed{ignored_timeout}', async () => {
        await showCard();
        await advance(19_999);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        await advance(1);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        const dismissed = feedbackEvents().filter((e) => e.name === 'feedback_prompt_dismissed');
        expect(dismissed).toHaveLength(1);
        expect(expectCanonical(dismissed[0]).how).toBe('ignored_timeout');
    });

    it('screen reader on: one polite announcement, focus not moved, no auto-hide', async () => {
        (AccessibilityInfo.isScreenReaderEnabled as jest.Mock).mockResolvedValue(true);
        await showCard();
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        const announced = [
            ...(AccessibilityInfo.announceForAccessibility as jest.Mock).mock.calls,
            ...(AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock).mock.calls,
        ].map((call) => call[0]);
        expect(announced).toEqual(['Quick question What were you doing just now? Answer options follow.']);
        expect(AccessibilityInfo.setAccessibilityFocus).not.toHaveBeenCalled();

        await advance(60_000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        expect(feedbackEvents().map((e) => e.name)).toEqual(['feedback_prompt_shown']);
    });

    it('screen reader switched off while the card is up: it then auto-hides after 20 s', async () => {
        (AccessibilityInfo.isScreenReaderEnabled as jest.Mock).mockResolvedValue(true);
        await showCard();
        await advance(30_000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();

        const changed = (AccessibilityInfo.addEventListener as jest.Mock).mock.calls
            .filter((call) => call[0] === 'screenReaderChanged')
            .map((call) => call[1] as (enabled: boolean) => void);
        expect(changed).toHaveLength(1);
        act(() => changed[0](false));

        await advance(19_999);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        await advance(1);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        const dismissed = feedbackEvents().filter((e) => e.name === 'feedback_prompt_dismissed');
        expect(dismissed).toHaveLength(1);
        expect(expectCanonical(dismissed[0]).how).toBe('ignored_timeout');
    });

    it('screen reader switched on while the card is up: the auto-hide stops', async () => {
        await showCard();
        const changed = (AccessibilityInfo.addEventListener as jest.Mock).mock.calls
            .filter((call) => call[0] === 'screenReaderChanged')
            .map((call) => call[1] as (enabled: boolean) => void);
        act(() => changed[0](true));
        await advance(60_000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        expect(feedbackEvents().map((e) => e.name)).toEqual(['feedback_prompt_shown']);
    });

    it('reduce motion: appears without animation; otherwise a short fade', async () => {
        const timing = jest.spyOn(Animated, 'timing');
        (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValue(true);
        await showCard();
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        expect(timing).not.toHaveBeenCalled();
        screen.unmount();

        (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValue(false);
        mockUuidSeq = 0;
        await AsyncStorage.clear();
        await showCard();
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        expect(timing).toHaveBeenCalledTimes(1);
    });

    it('large text: chips stack one per row, full width', async () => {
        (PixelRatio.getFontScale as jest.Mock).mockReturnValue(1.4);
        await showCard();
        expect(StyleSheet.flatten(screen.getByTestId('feedback-prompt-chips').props.style)).toMatchObject({ flexDirection: 'column' });
        expect(StyleSheet.flatten(screen.getByTestId('feedback-prompt-answer-other').props.style)).toMatchObject({ alignSelf: 'stretch', minHeight: 44 });
    });

    it('normal text: chips wrap in a row', async () => {
        await showCard();
        expect(StyleSheet.flatten(screen.getByTestId('feedback-prompt-chips').props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
        expect(StyleSheet.flatten(screen.getByTestId('feedback-prompt-answer-other').props.style).alignSelf).toBeUndefined();
    });

    it('labels go through translateUiString (French), the generic sources keep their existing translation', async () => {
        setActiveTranslationLanguage('fr');
        await showCard();
        expect(screen.getByText('Petite question')).toBeTruthy();
        expect(screen.getByText("Que faisais-tu à l'instant ?")).toBeTruthy();
        expect(screen.getByText("J'essaie juste l'appli")).toBeTruthy();
        expect(screen.getByText('Autre chose')).toBeTruthy(); // generic "Something else"
        expect(screen.getByText('Pas maintenant')).toBeTruthy(); // generic "Not now"
        const chip = screen.getByTestId('feedback-prompt-answer-trying_app');
        expect(chip.props.accessibilityLabel).toBe("J'essaie juste l'appli");
        expect(chip.props.accessibilityHint).toBe('Envoie cette réponse');
        fireEvent.press(chip);
        expect(screen.getByText('Merci.')).toBeTruthy();
    });

    it('internal audience: only an internal account', async () => {
        mockConfigValue = { ...INTENT_ONLY, audience: 'internal' };
        mockIsInternal = false;
        await showCard();
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(mockTables).toContain('profiles');
        expect(feedbackEvents()).toEqual([]);
    });

    it('internal audience: an internal account sees it', async () => {
        mockConfigValue = { ...INTENT_ONLY, audience: 'internal' };
        mockIsInternal = true;
        await showCard();
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
    });
});

// ─── Discovery ───────────────────────────────────────────────────────────────

describe('discovery question', () => {
    const BOTH = { ...INTENT_ONLY, questions: { 'expense_log.intent': { enabled: true }, 'account.discovery': { enabled: true } } };

    it('is asked first, once per account; an answer writes feedback_discovery_done_v1 (acted)', async () => {
        mockConfigValue = BOTH;
        await showCard();
        expect(screen.getByText('How did you first hear about Stash?')).toBeTruthy();
        expect(screen.queryByText('Quick question')).toBeNull();
        expect(screen.getByText('TikTok')).toBeTruthy();
        expect(screen.getByText('Somewhere else')).toBeTruthy();

        fireEvent.press(screen.getByTestId('feedback-prompt-answer-tiktok'));
        await flush();
        const events = feedbackEvents();
        expect(events.map((e) => e.name)).toEqual(['feedback_prompt_shown', 'feedback_prompt_answered']);
        expect(expectCanonical(events[0])).toMatchObject({ journey: 'account', question: 'discovery', question_v: 1 });
        expect(expectCanonical(events[1])).toMatchObject({ journey: 'account', question: 'discovery', answer: 'tiktok' });
        expect(mockUpserts).toEqual([expect.objectContaining({ user_id: UID, nudge_key: FEEDBACK_DISCOVERY_DONE_KEY, reason: 'acted' })]);
        expect(await storedState()).toMatchObject({ perJourney: { account: NOW + 8000 } });
    });

    it('Not now also closes it for good (dismissed)', async () => {
        mockConfigValue = BOTH;
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-not-now'));
        await flush();
        expect(mockUpserts).toEqual([expect.objectContaining({ nudge_key: FEEDBACK_DISCOVERY_DONE_KEY, reason: 'dismissed' })]);
    });

    it('once done, the intent question is asked instead', async () => {
        mockConfigValue = BOTH;
        mockNudgeRows.add(`${UID}:${FEEDBACK_DISCOVERY_DONE_KEY}`);
        await showCard();
        expect(screen.getByText('Quick question')).toBeTruthy();
    });

    describe('the first-use card already asked "How did you hear about Stash?" (acquisition_source_v1:<userId>)', () => {
        const firstUseKey = `acquisition_source_v1:${UID}`;
        const answered = JSON.stringify({ outcome: 'answered', source: 'tiktok', at: new Date(NOW - DAY).toISOString() });
        const skipped = JSON.stringify({ outcome: 'skipped', at: new Date(NOW - DAY).toISOString() });

        it.each([['an answer', answered], ['a Skip', skipped]])('%s there counts as the discovery question done: the intent question is asked instead, with no nudge row', async (_name, stored) => {
            mockConfigValue = BOTH;
            await AsyncStorage.setItem(firstUseKey, stored);
            await showCard();
            expect(screen.queryByText('How did you first hear about Stash?')).toBeNull();
            expect(screen.getByText('Quick question')).toBeTruthy();
            expect(mockUpserts).toEqual([]);
        });

        it('with only the discovery question enabled, nothing shows at all', async () => {
            mockConfigValue = { ...BOTH, questions: { 'expense_log.intent': { enabled: false }, 'account.discovery': { enabled: true } } };
            await AsyncStorage.setItem(firstUseKey, answered);
            await showCard();
            expect(screen.queryByTestId('feedback-prompt')).toBeNull();
            expect(feedbackEvents()).toEqual([]);
        });

        it('another account\'s answer on this device does not count, and an unreadable record reads as not asked', async () => {
            mockConfigValue = BOTH;
            await AsyncStorage.setItem('acquisition_source_v1:someone-else', answered);
            await AsyncStorage.setItem(firstUseKey, '{not json');
            await showCard();
            expect(screen.getByText('How did you first hear about Stash?')).toBeTruthy();
        });

        it('never reads the first-use record when the discovery question is off', async () => {
            const read = jest.spyOn(AsyncStorage, 'getItem');
            await showCard();
            expect(read.mock.calls.map(([key]) => key)).not.toContain(firstUseKey);
        });
    });
});

// ─── Cancelled and suppressed ────────────────────────────────────────────────

describe('stays away', () => {
    const expectNothing = () => {
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(feedbackEvents()).toEqual([]);
    };

    it('Undo before T+8 s cancels it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(3000);
        noteAnalyticsEvent('transaction_log_undone', { entry: 'home' });
        await advance(10_000);
        expectNothing();
    });

    it('an Undo through expense_record_changed (toast_undo) cancels it too', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(3000);
        noteAnalyticsEvent('expense_record_changed', { action: 'delete', surface: 'toast_undo', outcome: 'saved' });
        await advance(10_000);
        expectNothing();
    });

    it('an edit elsewhere does not cancel it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(3000);
        noteAnalyticsEvent('expense_record_changed', { action: 'edit', surface: 'activity_sheet', outcome: 'saved' });
        await advance(5000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
    });

    it('a new expense journey before T+8 s cancels it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(4000);
        noteAnalyticsEvent('expense_journey_started', { surface: 'scanner' });
        await advance(10_000);
        expectNothing();
    });

    it('a busy PromoBanner (countdown / expired / offer) suppresses it', async () => {
        noteBusySurface('promo_banner', true);
        await showCard();
        expectNothing();
    });

    it('any other busy surface suppresses it too (e.g. a logged toast still undoing)', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(5000);
        noteBusySurface('expense_toast', true);
        await advance(3000);
        expectNothing();
    });

    it('the comeback sheet opening (the toast\'s "over today" line) before T+8 s cancels it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(4000);
        act(() => requestComebackSheet({ source: 'toast', view: 'offer' }));
        expect(takeComebackSheetRequest()).toEqual({ source: 'toast', view: 'offer' }); // still there for the sheet
        await advance(10_000);
        expectNothing();
    });

    it('"Plan a bigger day" opening before T+8 s cancels it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(4000);
        act(() => requestPlanDaySheet({ source: 'hero' }));
        expect(takePlanDaySheetRequest()).toEqual({ source: 'hero' });
        await advance(10_000);
        expectNothing();
    });

    it('reads still out after the check budget: no late card, and the host goes idle', async () => {
        mockNudgeDelayMs = 10_000;
        await showCard();
        await advance(3000);
        // From the deadline on, the route watch is off.
        const routeReads = jest.spyOn(currentRouteModule, 'getCurrentRoute');
        await advance(10_000); // the reads settle now, past the budget
        expectNothing();
        expect(routeReads).not.toHaveBeenCalled();
    });

    it('reads that settle inside the budget still show it', async () => {
        mockNudgeDelayMs = 2000;
        await showCard();
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        await advance(2000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
    });

    it('the keyboard being up suppresses it', async () => {
        (Keyboard.isVisible as jest.Mock).mockReturnValue(true);
        await showCard();
        expectNothing();
    });

    it('a locked vault suppresses it', async () => {
        mockUnlocked = false;
        await showCard();
        expectNothing();
    });

    it('a route change before T+8 s cancels it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(2000);
        setCurrentRoute('/plan');
        await advance(1000);
        setCurrentRoute('/');
        await advance(10_000);
        expectNothing();
    });

    it('not on a tab root', async () => {
        setCurrentRoute('/scanner');
        await showCard();
        expectNothing();
    });

    it('the app leaving the foreground before T+8 s cancels it', async () => {
        render(<FeedbackPromptHost />);
        logExpense();
        await advance(2000);
        setAppState('background');
        setAppState('active');
        await advance(10_000);
        expectNothing();
    });

    it('another ask in the last 30 minutes', async () => {
        noteAnalyticsEvent('paywall_viewed', { source: 'home' });
        await showCard();
        expectNothing();
    });

    it('an error in the last 5 minutes', async () => {
        noteAnalyticsEvent('balance_checkin_failed', { source: 'home_balance', error_code: 'network' });
        await showCard();
        expectNothing();
    });

    it('an anonymous session, a different account or no session', async () => {
        mockSession = { user: { id: UID, created_at: new Date(NOW - 30 * DAY).toISOString(), is_anonymous: true } };
        await showCard();
        expectNothing();
    });

    it('a session for a different account', async () => {
        mockSession = { user: { id: 'someone-else', created_at: new Date(NOW - 30 * DAY).toISOString() } };
        await showCard();
        expectNothing();
    });

    it('an account younger than 72 h', async () => {
        mockSession = { user: { id: UID, created_at: new Date(NOW - 48 * 3_600_000).toISOString() } };
        await showCard();
        expectNothing();
    });

    it('at most once per foreground session', async () => {
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-not-now'));
        await flush();
        // Even with the stored history cleared, the same session never asks twice.
        await AsyncStorage.removeItem(feedbackStateKey(UID));
        logExpense();
        await advance(8000);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(feedbackEvents().filter((e) => e.name === 'feedback_prompt_shown')).toHaveLength(1);
    });
});

// ─── Leaving while it is up ──────────────────────────────────────────────────

describe('dismissed by moving on', () => {
    const lastHow = () => {
        const dismissed = feedbackEvents().filter((e) => e.name === 'feedback_prompt_dismissed');
        expect(dismissed).toHaveLength(1);
        return expectCanonical(dismissed[0]).how;
    };

    it('backgrounded', async () => {
        await showCard();
        setAppState('background');
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('backgrounded');
    });

    it('navigated away', async () => {
        await showCard();
        setCurrentRoute('/goals/new');
        await advance(500);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
    });

    it('a new expense journey while it is up', async () => {
        await showCard();
        noteAnalyticsEvent('expense_journey_started', { surface: 'quick_expense' });
        await advance(0);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
    });

    it('undo while it is up', async () => {
        await showCard();
        noteAnalyticsEvent('transaction_log_undone', { entry: 'home' });
        await advance(0);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('undo');
    });

    it('a root sheet opening over it', async () => {
        await showCard();
        act(() => requestComebackSheet({ source: 'toast' }));
        await advance(0);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
    });

    it('another save while it is up: the save\'s own events go first, the dismissal after', async () => {
        await showCard();
        // The Quick Expense save order: emitExpenseLogged, then its own transaction_logged.
        act(() => {
            DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, { id: 'txn-2', userId: UID, amount: 4, currencySymbol: '£', entry: 'home' });
            Analytics.transactionLogged({ category: 'Food', amount: 4, currency: '£', surface: 'quick_expense', entry: 'home' });
        });
        expect(feedbackEvents().map((e) => e.name)).toEqual(['feedback_prompt_shown']);
        await advance(0);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
        const names = mockPosthog.capture.mock.calls.map(([name]) => name as string);
        expect(names.indexOf('transaction_logged')).toBeGreaterThan(-1);
        expect(names.indexOf('transaction_logged')).toBeLessThan(names.indexOf('feedback_prompt_dismissed'));
    });

    // The card is a root sibling drawn above every screen: an in-screen overlay,
    // sheet or Pro promotion that comes up after it (no route change) must not end
    // up underneath it.
    it('an in-screen ScreenOverlay opening over it (e.g. Profile > Currency)', async () => {
        const noop = () => {};
        const HostWithSheet = ({ sheet }: { sheet: boolean }) => (
            <>
                <FeedbackPromptHost />
                <ScreenOverlay visible={sheet} onRequestClose={noop}>
                    <Text>Currency</Text>
                </ScreenOverlay>
            </>
        );
        const view = render(<HostWithSheet sheet={false} />);
        logExpense();
        await advance(8000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();

        view.rerender(<HostWithSheet sheet />);
        await advance(500);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
        // Still one dismissal on later ticks while the overlay stays open.
        await advance(5000);
        expect(lastHow()).toBe('navigated_away');
    });

    it('a busy surface coming up with the screen reader on (no auto-hide) still moves it out of the way', async () => {
        (AccessibilityInfo.isScreenReaderEnabled as jest.Mock).mockResolvedValue(true);
        await showCard();
        await advance(30_000);
        expect(screen.getByTestId('feedback-prompt')).toBeTruthy();
        noteBusySurface('screen_overlay:r1', true);
        await advance(500);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
    });

    it('the PromoBanner entering countdown while it is up: gone at once, one dismissal', async () => {
        await showCard();
        // PromoBanner's order: setShown + promo_expiry_banner_shown, then its busy flag effect.
        noteAnalyticsEvent('promo_expiry_banner_shown', { phase: 'countdown', has_intro_price: true, has_offer: false });
        noteBusySurface('promo_banner', true);
        await advance(0);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        await advance(1000);
        expect(lastHow()).toBe('navigated_away');
    });

    it('the PromoBanner busy flag alone (no event) hides it within one route tick', async () => {
        await showCard();
        noteBusySurface('promo_banner', true);
        await advance(500);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
    });

    it('another ask (e.g. the paywall) while it is up', async () => {
        await showCard();
        noteAnalyticsEvent('paywall_viewed', { source: 'home' });
        await advance(0);
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(lastHow()).toBe('navigated_away');
    });

    it('a busy surface or another ask during "Thanks." sends nothing more', async () => {
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-answer-just_bought'));
        noteBusySurface('screen_overlay:r2', true);
        noteAnalyticsEvent('paywall_viewed', { source: 'home' });
        await advance(1000);
        expect(screen.getByTestId('feedback-prompt-thanks')).toBeTruthy();
        expect(feedbackEvents().map((e) => e.name)).toEqual(['feedback_prompt_shown', 'feedback_prompt_answered']);
    });

    it('backgrounding during "Thanks." sends nothing more', async () => {
        await showCard();
        fireEvent.press(screen.getByTestId('feedback-prompt-answer-just_bought'));
        setAppState('background');
        expect(screen.queryByTestId('feedback-prompt')).toBeNull();
        expect(feedbackEvents().map((e) => e.name)).toEqual(['feedback_prompt_shown', 'feedback_prompt_answered']);
    });
});

it('never records a canonical policy violation', async () => {
    await showCard();
    fireEvent.press(screen.getByTestId('feedback-prompt-not-now'));
    expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
});
