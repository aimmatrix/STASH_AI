/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { fireEvent, render, within } from '@testing-library/react-native';

import Profile from '../app/(tabs)/profile';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { PROFILE_CARD_TRANSLATIONS, PROFILE_CARD_UI_STRINGS } from '../constants/i18n/profileCardStrings';
let mockPro = { viewerIsPro: false, proStatusLoading: false };
let mockDemo = false;
let mockWide = false;
const mockPush = jest.fn();
jest.mock('expo-haptics', () => ({}));
jest.mock('expo-calendar', () => ({}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({}) }));
jest.mock('../context/LanguageContext', () => ({ useLanguage: () => ({ language: 'en', t: (s: string) => s }) }));
jest.mock('../hooks/useAchievements', () => ({ useAchievements: () => ({ achievements: [] }) }));
jest.mock('../hooks/useUserRegion', () => ({ useUserRegion: () => ({ isUk: true, regionResolved: true }) }));
jest.mock('../hooks/useCoachIntensity', () => ({ useCoachIntensity: () => ({ level: 'balanced', loaded: true }) }));
jest.mock('../hooks/useSolonCharacter', () => ({ useSolonCharacter: () => ({ character: 'solon' }) }));
jest.mock('../hooks/usePendingFriendRequestCount', () => ({ usePendingFriendRequestCount: () => ({ count: 0 }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ get STASH_PET_DEMO() { return mockDemo; } }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/i18n/useUiLanguage', () => ({ useUiLanguage: () => 'en' }));
jest.mock('../lib/featureGates', () => ({ isFeatureAvailable: () => false, isFeatureInNav: () => false }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/ScreenOverlay', () => ({ ScreenOverlay: () => null }));
jest.mock('../components/AvatarPicker', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/ExportModal', () => ({ ExportModal: () => null }));
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
jest.mock('../components/ExitSurveyModal', () => ({ ExitSurveyModal: () => null }));
jest.mock('../components/referral/ReferralGrantedHost', () => ({ ReferralGrantedHost: () => null }));
jest.mock('../components/SolonCharacterPicker', () => ({ SolonCharacterPickerSheet: () => null }));
jest.mock('../components/CoachStylePrompt', () => ({ CoachStylePrompt: () => null }));
jest.mock('../lib/retentionOffers', () => ({}));
jest.mock('../lib/exitSurvey', () => ({}));
jest.mock('../lib/functionErrors', () => ({}));
jest.mock('../lib/functionAuth', () => ({}));
jest.mock('../lib/supabase', () => ({}));
jest.mock('../lib/subscription', () => ({}));
jest.mock('../lib/notificationService', () => ({}));
jest.mock('../lib/atlasMemory', () => ({}));
jest.mock('../lib/analytics', () => ({}));
jest.mock('../lib/analyticsContext', () => ({}));
jest.mock('../lib/analyticsPolicy', () => ({}));
jest.mock('../lib/offlineQueue', () => ({}));
jest.mock('../lib/safeSignOut', () => ({}));
// The figures this screen last showed: payday rows stay out until they are known.
jest.mock('../lib/tileCache', () => ({
    peekCachedTile: () => ({ data: { region: '', currencyCode: '', currencySymbol: '$', incomeHourly: false, incomeAmount: null, nextPayday: null } }),
    setCachedTile: jest.fn(),
}));


jest.mock('../hooks/useWideLayout', () => ({ WIDE_MIN_WIDTH: 700, useWideLayout: () => mockWide }));

// The profile card (2026-10-26) is for wide screens only (owner, 27 Oct): an unfolded
// foldable or an iPad gets you plus your plan, payday, friends and Stash Bot in a column
// beside the settings. A phone keeps the original list: the identity row at the top,
// "Your pet", Next payday and Friends in Money, and the full Stash Pro card.

beforeEach(() => {
    mockPro = { viewerIsPro: false, proStatusLoading: false };
    mockDemo = false;
    mockWide = false;
    mockPush.mockClear();
});

describe('profile on a phone', () => {
    it('has no profile card, and the identity row opens personal details', () => {
        const view = render(<Profile />);
        expect(view.queryByTestId('profile-card')).toBeNull();
        expect(view.queryByText('Edit profile')).toBeNull();
        fireEvent.press(view.getByLabelText('Personal details'));
        expect(mockPush).toHaveBeenCalledWith('/personal-details');
    });

    it('keeps Pay day, Next payday and Friends in Money, each once', () => {
        const view = render(<Profile />);
        expect(view.getByText('Pay day')).toBeTruthy();
        expect(view.getAllByText('Next payday')).toHaveLength(1);
        expect(view.getAllByTestId('profile-row-friends')).toHaveLength(1);
        fireEvent.press(view.getByTestId('profile-row-friends'));
        expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it('shows the Stash Pro card with the plan for a free member', () => {
        const view = render(<Profile />);
        expect(view.getByText('Stash Pro')).toBeTruthy();
        expect(view.getAllByText('Plan')).toHaveLength(1);
        expect(view.getByText('Free')).toBeTruthy();
    });

    it('shows the plan and Manage subscription for Pro', () => {
        mockPro = { viewerIsPro: true, proStatusLoading: false };
        const view = render(<Profile />);
        expect(view.getByText('Manage subscription')).toBeTruthy();
        expect(view.getAllByText('Plan')).toHaveLength(1);
    });
});

describe('profile card on a wide screen', () => {
    beforeEach(() => { mockWide = true; });

    it('holds name, plan, payday and friends, each once', () => {
        const view = render(<Profile />);
        const card = within(view.getByTestId('profile-card'));
        expect(card.getByText('Edit profile')).toBeTruthy();
        expect(card.getByText('Plan')).toBeTruthy();
        expect(card.getByText('Next payday')).toBeTruthy();
        expect(card.queryByText('Pay day')).toBeNull(); // the schedule stays a row in Money; the card has the next date
        expect(view.getAllByTestId('profile-row-friends')).toHaveLength(1); // moved up from Money, not copied
        expect(view.getAllByText('Plan')).toHaveLength(1);
        expect(view.queryByText('Stash Bot')).toBeNull();
    });

    it('opens income and friends from their facts', () => {
        const view = render(<Profile />);
        fireEvent.press(view.getByTestId('profile-fact-payday'));
        expect(mockPush).toHaveBeenLastCalledWith('/profile/income');
        fireEvent.press(view.getByTestId('profile-row-friends'));
        expect(mockPush).toHaveBeenCalledTimes(2);
    });

    it('drops the empty Stash Pro section for a free member', () => {
        const view = render(<Profile />);
        expect(view.queryByText('Stash Pro')).toBeNull();
        expect(within(view.getByTestId('profile-card')).getByText('Free')).toBeTruthy();
    });

    it('keeps Manage subscription for Pro, with the plan on the card', () => {
        mockPro = { viewerIsPro: true, proStatusLoading: false };
        const view = render(<Profile />);
        expect(view.getByText('Manage subscription')).toBeTruthy();
        expect(within(view.getByTestId('profile-fact-plan')).getByText('Stash Pro')).toBeTruthy();
    });
});

describe('strings', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en') as LanguageCode[];

    it.each(NON_ENGLISH)('%s: every source is translated and merged', (code) => {
        const merged = getAutoTranslations(code);
        for (const src of PROFILE_CARD_UI_STRINGS) {
            const translated = PROFILE_CARD_TRANSLATIONS[code]?.[src];
            expect({ src, translated }).toEqual({ src, translated: expect.any(String) });
            expect(merged[src]).toBe(translated);
        }
    });
});
