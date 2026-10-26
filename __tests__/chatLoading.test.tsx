import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

const mockGoalsState = { goals: [] as unknown[], loading: true };
const mockPreviewsState = {
    assistants: {
        atlas: { status: 'new_chat', lastActivityAt: null },
        solon: { status: 'new_chat', lastActivityAt: null },
    },
    groups: {},
    loading: true,
    markOpenedLocal: jest.fn(),
};

let mockWide = false;
jest.mock('../hooks/useWideLayout', () => ({
    HOME_WIDE_MIN_WIDTH: 900,
    useWideLayout: () => mockWide,
}));
// The real chat screens are far too heavy to render here; each stand-in shows
// what the pane handed it.
jest.mock('../app/assistant/[id]', () => {
    const { Text } = jest.requireActual('react-native');
    const { useChatPane } = jest.requireActual('../context/ChatPaneContext');
    return function MockAssistant() {
        const pane = useChatPane();
        return <Text>{`assistant:${pane.params?.id}:${pane.embedded}`}</Text>;
    };
});
jest.mock('../app/goal-chat/[id]', () => {
    const { Text } = jest.requireActual('react-native');
    const { useChatPane } = jest.requireActual('../context/ChatPaneContext');
    return function MockGoalChat() {
        const pane = useChatPane();
        return <Text>{`goal:${pane.params?.id}:${pane.embedded}`}</Text>;
    };
});

jest.mock('expo-router', () => ({
    router: { push: jest.fn(), replace: jest.fn() },
    useLocalSearchParams: () => ({}),
}));

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(),
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Medium: 'medium' },
}));

jest.mock('../hooks/useGoals', () => ({ useGoals: () => mockGoalsState }));
jest.mock('../hooks/useChatPreviews', () => ({
    useChatPreviews: () => mockPreviewsState,
    formatChatTime: () => '',
}));
jest.mock('../hooks/useChatListTyping', () => ({
    useChatListTyping: () => ({ isTyping: () => false }),
}));
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'user-1' } }),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { from: jest.fn(() => ({ upsert: jest.fn().mockResolvedValue({ error: null }) })) },
}));
jest.mock('../lib/subscription', () => ({
    canUseSolonCall: jest.fn().mockResolvedValue({ allowed: true, isFreeCall: false }),
}));
jest.mock('../lib/solonFreeCall', () => ({
    isSolonFreeCallEligible: jest.fn().mockResolvedValue(false),
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { coachMessageTapped: jest.fn(), coachCallTapped: jest.fn(), solonFreeCallBadgeShown: jest.fn() },
}));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    subscribeActiveLanguage: (cb: () => void) => {
        cb();
        return () => {};
    },
    getActiveTranslationLanguage: () => 'en',
}));
jest.mock('../components/TypingDots', () => () => null);
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('lucide-react-native', () => ({
    Check: () => null,
    CheckCheck: () => null,
    ChevronRight: () => null,
    MessageCircle: () => null,
    Phone: () => null,
}));

import ChatList from '../app/(tabs)/chat';
import { router } from 'expo-router';

describe('ChatList initial loading', () => {
    beforeEach(() => {
        mockWide = false;
        mockGoalsState.loading = true;
        mockGoalsState.goals = [];
        mockPreviewsState.loading = true;
    });

    it('renders coach surface and skeleton rows while previews load', () => {
        const { getByText, getByTestId, queryByText } = render(<ChatList />);
        expect(getByText('Your Coach')).toBeTruthy();
        expect(getByText('Message')).toBeTruthy();
        expect(getByTestId('chat-loading-skeleton')).toBeTruthy();
        expect(
            queryByText(
                'No group chats yet. Convert a personal goal to a shared goal from the Goals tab to start one with friends.',
            ),
        ).toBeNull();
    });
});

describe('ChatList on a wide screen (unfolded foldable, iPad landscape)', () => {
    const goal = { id: 'goal-1', name: 'Lisbon trip', emoji: null, is_shared: true };

    beforeEach(() => {
        jest.clearAllMocks();
        mockGoalsState.loading = false;
        mockGoalsState.goals = [goal];
        mockPreviewsState.loading = false;
    });

    it('phones keep pushing the chat and draw no pane', () => {
        mockWide = false;
        const { getByText, queryByTestId } = render(<ChatList />);
        expect(queryByTestId('chat-wide-pane')).toBeNull();
        fireEvent.press(getByText('Message'));
        expect(router.push).toHaveBeenCalledWith('/assistant/atlas');
    });

    it('opens Atlas beside the list, and a group chat in its place on tap', () => {
        mockWide = true;
        const { getByText, getByTestId, queryByText } = render(<ChatList />);
        expect(getByTestId('chat-wide-pane')).toBeTruthy();
        expect(getByText('assistant:atlas:true')).toBeTruthy();

        fireEvent.press(getByText('Lisbon trip'));
        expect(getByText('goal:goal-1:true')).toBeTruthy();
        expect(queryByText('assistant:atlas:true')).toBeNull();

        fireEvent.press(getByText('Message'));
        expect(getByText('assistant:atlas:true')).toBeTruthy();
        expect(router.push).not.toHaveBeenCalled();
    });
});
