import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { render } from '@testing-library/react-native';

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
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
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

describe('ChatList initial loading', () => {
    beforeEach(() => {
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
