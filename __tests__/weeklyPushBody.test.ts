/**
 * __tests__/weeklyPushBody.test.ts
 *
 * Unit tests for buildWeeklyPushBody from lib/notificationService.ts.
 *
 * All tests run in English (translateUiString is identity-mocked) so we can
 * assert the exact English output strings. The logic being tested is the
 * part selection (under/over, stashed, no-activity) and money formatting.
 */

// ─── Module mocks (must come before any imports) ─────────────────────────────

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => {}),
        removeItem: jest.fn(async () => {}),
    },
}));

jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
    scheduleNotificationAsync: jest.fn(async () => 'id'),
    cancelScheduledNotificationAsync: jest.fn(async () => {}),
}));

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

// translateUiString is identity in English — mock to pass strings through
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: jest.fn() },
        from: jest.fn(),
    },
}));

jest.mock('../lib/reviewPrompt', () => ({
    shouldScheduleRatingPush: jest.fn(async () => true),
}));

// registerPushToken (push-notif-batch U3c) now imports `track` from
// lib/analytics, which transitively pulls in lib/posthog → posthog-react-native
// → react-native-svg — a real native module that crashes under Jest. Mock it
// out at the source so this suite doesn't need the real analytics stack.
jest.mock('../lib/analytics', () => ({
    track: jest.fn(),
}));

// weeklyRecap is also imported transitively — mock computeWeeklyPushSummary
// so notificationService tests don't need a real Supabase connection.
jest.mock('../lib/weeklyRecap', () => {
    const actual = jest.requireActual('../lib/weeklyRecap');
    return {
        ...actual,
        computeWeeklyPushSummary: jest.fn(async () => null),
    };
});

// ─── Imports ─────────────────────────────────────────────────────────────────

import { buildWeeklyPushBody } from '../lib/notificationService';
import { WeeklyPushSummary } from '../lib/weeklyRecap';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function summary(overrides: Partial<WeeklyPushSummary> = {}): WeeklyPushSummary {
    return {
        spent: 214,
        stashed: 20,
        budgetLimit: 250,
        budgetedSpent: 214,
        currencyCode: 'GBP',
        hasActivity: true,
        ...overrides,
    };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('buildWeeklyPushBody', () => {
    it('returns null when hasActivity is false', () => {
        expect(buildWeeklyPushBody(summary({ hasActivity: false }))).toBeNull();
    });

    it('builds a full 4-part body: spent + under budget + stashed + CTA', () => {
        const body = buildWeeklyPushBody(summary({ spent: 214, budgetLimit: 250, budgetedSpent: 214, stashed: 20 }));
        expect(body).not.toBeNull();
        // Part 1: spent
        expect(body).toContain('This week you spent');
        expect(body).toContain('£214.00');
        // Part 2: under budget (delta = 250 − 214 = 36)
        expect(body).toContain("You're");
        expect(body).toContain('£36.00');
        expect(body).toContain('under budget');
        expect(body).toContain('🎯');
        // Part 3: stashed
        expect(body).toContain('You stashed');
        expect(body).toContain('£20.00');
        expect(body).toContain('💪');
        // Part 4: CTA
        expect(body).toContain('Tap to see your full recap.');
    });

    it('shows the past-plan clause with abs delta when budgetedSpent > budgetLimit', () => {
        const body = buildWeeklyPushBody(summary({ budgetLimit: 200, budgetedSpent: 260, stashed: 0 }));
        // Copy is mode-neutral (Prompt 2): no "over budget" shaming wording.
        expect(body).toContain('past what you planned');
        expect(body).not.toContain('over budget');
        expect(body).toContain('£60.00');
        expect(body).not.toContain('under budget');
        expect(body).not.toContain('🎯');
    });

    it('omits budget clause when budgetLimit is 0', () => {
        const body = buildWeeklyPushBody(summary({ budgetLimit: 0, budgetedSpent: 100 }));
        expect(body).not.toContain('under budget');
        expect(body).not.toContain('past what you planned');
        // Still has the spent part and CTA
        expect(body).toContain('This week you spent');
        expect(body).toContain('Tap to see your full recap.');
    });

    it('omits stashed clause when stashed is 0', () => {
        const body = buildWeeklyPushBody(summary({ stashed: 0 }));
        expect(body).not.toContain('You stashed');
        expect(body).not.toContain('💪');
        // CTA still present
        expect(body).toContain('Tap to see your full recap.');
    });

    it('renders correctly when there is no budget and no stash (minimal body)', () => {
        const body = buildWeeklyPushBody(summary({ budgetLimit: 0, budgetedSpent: 0, stashed: 0, spent: 50 }));
        expect(body).not.toBeNull();
        expect(body).toContain('This week you spent');
        expect(body).toContain('£50.00');
        expect(body).not.toContain('budget');
        expect(body).not.toContain('stashed');
        expect(body).toContain('Tap to see your full recap.');
    });

    it('parts are space-joined (single space between each)', () => {
        const body = buildWeeklyPushBody(summary({ budgetLimit: 0, stashed: 0 }))!;
        // No double spaces between parts
        expect(body).not.toContain('  ');
    });

    it('uses the correct currency symbol for non-GBP currencies', () => {
        const body = buildWeeklyPushBody(summary({ currencyCode: 'USD', spent: 100, budgetLimit: 0, stashed: 0 }));
        expect(body).toContain('$100.00');
    });

    it('formats amounts with 2 decimal places', () => {
        const body = buildWeeklyPushBody(summary({ spent: 99, budgetLimit: 0, stashed: 0 }));
        expect(body).toContain('£99.00');
    });
});
