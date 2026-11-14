/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { act, render } from '@testing-library/react-native';

import Profile from '../app/(tabs)/profile';
let mockPro = { viewerIsPro: false, proStatusLoading: false };
let mockDemo = false;
const mockPush = jest.fn();
jest.mock('expo-haptics', () => ({}));
jest.mock('expo-calendar', () => ({}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../context/AuthContext', () => { const user = { id: 'user-1' }; return { useAuth: () => ({ user }) }; });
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
let mockProfileResult: { data: unknown; error: unknown } = { data: null, error: null };
jest.mock('../lib/supabase', () => {
    const chain: any = { select: () => chain, eq: () => chain, single: () => Promise.resolve(mockProfileResult) };
    return { supabase: { from: () => chain, rpc: () => Promise.resolve({ data: 0, error: null }) } };
});
jest.mock('../lib/subscription', () => ({}));
jest.mock('../lib/notificationService', () => ({ getNotificationStatus: () => Promise.resolve('denied'), registerPushToken: () => Promise.resolve() }));
jest.mock('../lib/atlasMemory', () => ({ fetchMemorySettings: () => Promise.resolve({ enabled: true }), subscribeMemoriesChanged: () => () => {} }));
jest.mock('../lib/analytics', () => ({}));
jest.mock('../lib/analyticsContext', () => ({}));
jest.mock('../lib/analyticsPolicy', () => ({}));
jest.mock('../lib/offlineQueue', () => ({ getDeadLetterCount: () => Promise.resolve(0), OFFLINE_QUEUE_CHANGED_EVENT: 'offline-queue-changed' }));
jest.mock('../lib/safeSignOut', () => ({}));


jest.mock('../lib/tileCache', () => ({ peekCachedTile: () => null, setCachedTile: jest.fn() }));
jest.mock('../hooks/useWideLayout', () => ({ WIDE_MIN_WIDTH: 700, useWideLayout: () => false }));

// A failed profile read must leave the income and pay day rows unknown (blank), not show
// "Add your income" / "monthly on the 25th" as if they were the user's own values.
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
    mockPro = { viewerIsPro: false, proStatusLoading: false };
    mockDemo = false;
    mockProfileResult = { data: null, error: null };
});

it('keeps income and pay day unknown when the profile read fails', async () => {
    mockProfileResult = { data: null, error: { message: 'Network request failed' } };
    const view = render(<Profile />);
    await flush();
    expect(view.queryByText('Add your income')).toBeNull();
    expect(view.queryByText('25th of the month')).toBeNull();
});

it('shows the real values once the profile read succeeds', async () => {
    mockProfileResult = {
        data: { region: 'GB', currency_code: 'GBP', currency_symbol: '£', income_amount: null, pay_frequency: 'monthly', pay_day: 25, working_days_only: false, next_payday: null, income_pay_type: 'salary', hourly_rate: null },
        error: null,
    };
    const view = render(<Profile />);
    await flush();
    expect(view.getByText('Add your income')).toBeTruthy();
    expect(view.getByText('25th of the month')).toBeTruthy();
});
