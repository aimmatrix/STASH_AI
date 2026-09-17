/**
 * GoalInviteCard — the root-mounted card a tapped `goal_invite` push presents.
 *
 * What is locked down: nothing is rendered until something asks for it (this
 * component is mounted for the whole app's lifetime, so "idle renders null" is
 * a real requirement, not a formality); an invite the user has already seen is
 * never re-shown; accept/decline report back and mark the invite seen; and the
 * card is presented through components/ScreenOverlay rather than a transparent
 * native modal, which at this trigger point is the invisible-window freeze
 * class documented in ScreenOverlay.tsx.
 *
 * The overlay is NOT stubbed — rendering through the real one is what proves
 * that the idle state leaves nothing mounted to swallow taps. Reanimated is
 * stubbed to its final frame: the entrance is a spring and asserting on it
 * mid-flight is how a suite starts flaking.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 'success' },
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: { View, createAnimatedComponent: (c: unknown) => c },
        useAnimatedStyle: () => ({}),
        useSharedValue: (v: number) => ({ value: v }),
        withSpring: (v: unknown) => v,
        withTiming: (v: unknown) => v,
    };
});

let mockPresentListener: ((payload: { inviteId?: string }) => void) | undefined;
const mockFetchGoalInvites = jest.fn();
const mockReadSeenGoalInvites = jest.fn();
const mockMarkGoalInvitesSeen = jest.fn((..._args: unknown[]) => Promise.resolve());
jest.mock('../lib/goalInviteStore', () => ({
    fetchGoalInvites: (...args: unknown[]) => mockFetchGoalInvites(...args),
    readSeenGoalInvites: (...args: unknown[]) => mockReadSeenGoalInvites(...args),
    markGoalInvitesSeen: (...args: unknown[]) => mockMarkGoalInvitesSeen(...args),
    onPresentGoalInviteCard: (listener: (payload: { inviteId?: string }) => void) => {
        mockPresentListener = listener;
        return () => { mockPresentListener = undefined; };
    },
}));
jest.mock('../lib/goals', () => ({ emitGoalsChanged: jest.fn() }));
jest.mock('../lib/motion', () => ({ SPRING: { gentle: {} } }));

const mockRespondToGoalInvite = jest.fn();
jest.mock('../hooks/useGoalInvites', () => ({
    respondToGoalInvite: (...args: unknown[]) => mockRespondToGoalInvite(...args),
}));

import { GoalInviteCard } from '../components/GoalInviteCard';

const invite = (id: string, goalName: string) => ({
    invite_id: id,
    goal_id: `g-${id}`,
    goal_name: goalName,
    goal_currency: 'GBP',
    goal_target: 1200,
    sender_username: 'sam',
    sender_full_name: 'Sam Doe',
});

/** Fire the event a tapped `goal_invite` push fires, and let the card settle. */
async function present(inviteId?: string) {
    await act(async () => {
        mockPresentListener?.({ inviteId });
        await Promise.resolve();
        await Promise.resolve();
    });
}

// The success phase holds for SUCCESS_HOLD_MS and the exit runs for EXIT_MS
// before `visible` flips, both on plain setTimeout — faked so the suite never
// waits on wall-clock and never leaves a timer running past teardown.
const SUCCESS_HOLD_MS = 900;
const EXIT_MS = 180;

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockPresentListener = undefined;
    mockReadSeenGoalInvites.mockResolvedValue(new Set<string>());
    mockFetchGoalInvites.mockResolvedValue({ incoming: [invite('i1', 'Japan trip')] });
    mockRespondToGoalInvite.mockResolvedValue({ ok: true, goal_id: 'g-i1' });
});

afterEach(() => {
    jest.useRealTimers();
});

describe('GoalInviteCard', () => {
    it('renders nothing while idle — it is mounted for the whole session', () => {
        const { toJSON } = render(<GoalInviteCard />);
        expect(toJSON()).toBeNull();
    });

    it('shows the invite when a tapped push asks it to present', async () => {
        render(<GoalInviteCard />);
        await present('i1');
        expect(screen.getByText('Japan trip')).toBeTruthy();
        // resolveDisplayName prefers the chosen handle over the legal name.
        expect(screen.getByText('sam')).toBeTruthy();
        expect(screen.getByText('Target £1,200')).toBeTruthy();
    });

    it('stays silent when the invite has already been seen', async () => {
        mockReadSeenGoalInvites.mockResolvedValue(new Set(['i1']));
        const { toJSON } = render(<GoalInviteCard />);
        await present('i1');
        expect(toJSON()).toBeNull();
    });

    it('re-reads uncached when the tapped invite is not in the cached list', async () => {
        mockFetchGoalInvites
            .mockResolvedValueOnce({ incoming: [] })
            .mockResolvedValueOnce({ incoming: [invite('i9', 'New bike')] });
        render(<GoalInviteCard />);
        await present('i9');
        expect(mockFetchGoalInvites).toHaveBeenLastCalledWith({ force: true });
        expect(screen.getByText('New bike')).toBeTruthy();
    });

    it('puts the tapped invite first when several are queued', async () => {
        mockFetchGoalInvites.mockResolvedValue({
            incoming: [invite('i1', 'Japan trip'), invite('i2', 'New bike')],
        });
        render(<GoalInviteCard />);
        await present('i2');
        expect(screen.getByText('New bike')).toBeTruthy();
        expect(screen.getByText('1 of 2')).toBeTruthy();
    });

    it('accepting confirms, marks the invite seen, then opens the goal', async () => {
        const { toJSON } = render(<GoalInviteCard />);
        await present('i1');
        await act(async () => {
            fireEvent.press(screen.getByLabelText('Accept invite'));
        });
        expect(mockRespondToGoalInvite).toHaveBeenCalledWith('i1', true);
        expect(mockMarkGoalInvitesSeen).toHaveBeenCalledWith('u1', ['i1']);
        expect(screen.getByText("You're in!")).toBeTruthy();
        // The card closes BEFORE navigating: it is root-mounted, so it would
        // otherwise sit over the goal screen it just pushed.
        expect(mockPush).not.toHaveBeenCalled();
        await act(async () => { jest.advanceTimersByTime(SUCCESS_HOLD_MS + EXIT_MS); });
        expect(toJSON()).toBeNull();
        expect(mockPush).toHaveBeenCalledWith({
            pathname: '/(tabs)/goals/[id]',
            params: { id: 'g-i1' },
        });
    });

    it('does not navigate when the accept is refused', async () => {
        mockRespondToGoalInvite.mockResolvedValue({ ok: false, code: 'free_tier_limit' });
        render(<GoalInviteCard />);
        await present('i1');
        await act(async () => {
            fireEvent.press(screen.getByLabelText('Accept invite'));
        });
        await act(async () => { jest.advanceTimersByTime(SUCCESS_HOLD_MS + EXIT_MS); });
        expect(mockPush).not.toHaveBeenCalled();
        expect(mockMarkGoalInvitesSeen).not.toHaveBeenCalled();
        // Still on the invite, so the user can decline or come back to it.
        expect(screen.getByText('Japan trip')).toBeTruthy();
    });

    it('declining responds and closes without navigating', async () => {
        mockRespondToGoalInvite.mockResolvedValue({ ok: true });
        render(<GoalInviteCard />);
        await present('i1');
        await act(async () => {
            fireEvent.press(screen.getByLabelText('Decline invite'));
        });
        expect(mockRespondToGoalInvite).toHaveBeenCalledWith('i1', false);
        expect(mockMarkGoalInvitesSeen).toHaveBeenCalledWith('u1', ['i1']);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('"Maybe later" marks the whole queue seen so it does not nag again', async () => {
        mockFetchGoalInvites.mockResolvedValue({
            incoming: [invite('i1', 'Japan trip'), invite('i2', 'New bike')],
        });
        render(<GoalInviteCard />);
        await present();
        await act(async () => {
            fireEvent.press(screen.getByLabelText('Maybe later'));
        });
        expect(mockMarkGoalInvitesSeen).toHaveBeenCalledWith('u1', ['i1', 'i2']);
        expect(mockRespondToGoalInvite).not.toHaveBeenCalled();
    });

    // Presented from a tapped `goal_invite` push, i.e. possibly at cold start
    // while the splash and the Face ID gate are still up — exactly where a
    // transparent native Modal is orphaned as a tap-eating invisible window.
    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'GoalInviteCard.tsx'),
            'utf8',
        );
        // The guard in screenOverlay.test.tsx greps the WHOLE file, comments
        // included, so a stale `<Modal>` mention in prose fails it too. That is
        // intended: a comment describing native-modal behaviour is stale here.
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad it.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});
