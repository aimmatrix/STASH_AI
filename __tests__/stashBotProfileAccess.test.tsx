/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { fireEvent, render, within } from '@testing-library/react-native';

import Profile from '../app/(tabs)/profile';
let mockPro = { viewerIsPro: false, proStatusLoading: false };
let mockDemo = false;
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
jest.mock('../hooks/useRegionTax', () => ({ useRegionTax: () => ({ jurisdiction: { kind: 'none' } }) }));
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


beforeEach(() => {
    mockPro = { viewerIsPro: false, proStatusLoading: false };
    mockDemo = false;
    mockPush.mockClear();
});

it.each([
    { viewerIsPro: false, proStatusLoading: false },
    { viewerIsPro: false, proStatusLoading: true },
    { viewerIsPro: true, proStatusLoading: true },
])('hides the row and its entire section for %o', pro => {
    mockPro = pro;
    const view = render(<Profile />);
    expect(view.queryByTestId('profile-row-stash-pet')).toBeNull();
    expect(view.queryByText('Your pet')).toBeNull();
    expect(view.queryByText('Stash Bot')).toBeNull();
});

it('shows the Pro row and opens Stash Bot', () => {
    mockPro.viewerIsPro = true;
    const view = render(<Profile />);
    fireEvent.press(view.getByTestId('profile-row-stash-pet'));
    expect(mockPush).toHaveBeenCalledWith('/stash');
    // It lives on the profile card now, not in a "Your pet" section of its own.
    expect(within(view.getByTestId('profile-card')).getByText('Stash Bot')).toBeTruthy();
    expect(view.queryByText('Your pet')).toBeNull();
});

it('preserves the signed-out DEV demo', () => {
    mockDemo = true;
    const view = render(<Profile />);
    expect(view.getByTestId('profile-row-stash-pet')).toBeTruthy();
});
