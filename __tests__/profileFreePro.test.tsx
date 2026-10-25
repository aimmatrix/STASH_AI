/**
 * __tests__/profileFreePro.test.tsx
 *
 * Profile during the 14-day free Pro (app/(tabs)/profile.tsx; P9, GAP P-G10):
 * the Pro card says "Free Pro until <date>" and opens the membership screen
 * instead of showing a plan the person never bought with a "Manage subscription"
 * for a subscription that does not exist, and an always-free "Export my records"
 * row is there in every pilot state, including after the free days.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import Profile from '../app/(tabs)/profile';
let mockPro = { viewerIsPro: false, proStatusLoading: false };
let mockDemo = false;
const mockPush = jest.fn();
jest.mock('expo-haptics', () => ({}));
jest.mock('expo-calendar', () => ({}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({}) }));
jest.mock('../context/LanguageContext', () => ({ useLanguage: () => ({ language: 'en', t: (s: string) => s }) }));
jest.mock('../hooks/useAchievements', () => ({ useAchievements: () => ({ achievements: [] }) }));
jest.mock('../hooks/useUserRegion', () => ({ useUserRegion: () => ({ isUk: true, regionResolved: true }) }));
jest.mock('../hooks/useRegionTax', () => ({ useRegionTax: () => ({ jurisdiction: { kind: 'none' } }) }));
jest.mock('../hooks/useCoachIntensity', () => ({ useCoachIntensity: () => ({ level: 'balanced', loaded: true }) }));
jest.mock('../hooks/useSolonCharacter', () => ({ useSolonCharacter: () => ({ character: 'solon' }) }));
jest.mock('../hooks/usePendingFriendRequestCount', () => ({ usePendingFriendRequestCount: () => ({ count: 0 }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ get STASH_PET_DEMO() { return mockDemo; } }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    getActiveTranslationLanguage: () => 'en',
    fillTokens: (template: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));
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
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/analyticsContext', () => ({}));
jest.mock('../lib/analyticsPolicy', () => ({}));
jest.mock('../lib/offlineQueue', () => ({}));
jest.mock('../lib/safeSignOut', () => ({}));



let mockAccess: { enabled: boolean; phase: string; endsAt: number | null } = { enabled: true, phase: 'active', endsAt: Date.parse('2026-11-06T12:00:00Z') };
let mockAccessCache: { source: unknown; value: unknown } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => {
        if (mockAccessCache?.source !== mockAccess) {
            const a = mockAccess;
            mockAccessCache = { source: a, value: { enabled: a.enabled, phase: a.phase, grant: a.endsAt ? { id: 'g1', startedAt: a.endsAt - 1_209_600_000, endsAt: a.endsAt } : null } };
        }
        return mockAccessCache.value;
    },
}));
const mockExport = jest.fn();
jest.mock('../lib/access/exportRecords', () => ({ exportTransactionsCsv: (...a: unknown[]) => mockExport(...a) }));
const mockEmit = jest.fn();
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: (...a: unknown[]) => mockEmit(...a) }));

beforeEach(() => {
    jest.clearAllMocks();
    mockPro = { viewerIsPro: true, proStatusLoading: false };
    mockDemo = false;
    mockAccess = { enabled: true, phase: 'active', endsAt: Date.parse('2026-11-06T12:00:00Z') };
    mockExport.mockResolvedValue('shared');
});

describe('during the free days', () => {
    it('shows "Free Pro until <date>" and opens the membership screen; no subscription to manage', () => {
        const view = render(<Profile />);
        const row = view.getByTestId('profile-row-free-pro');
        expect(view.getByText('Free Pro until Fri 6 Nov')).toBeTruthy();
        expect(view.queryByText('Manage subscription')).toBeNull();
        expect(view.queryByText('Stash Pro')).toBeTruthy(); // the section title only
        fireEvent.press(row);
        expect(mockPush).toHaveBeenCalledWith('/access?source=profile');
    });

    it('ending soon reads the same', () => {
        mockAccess = { ...mockAccess, phase: 'ending_soon' };
        const view = render(<Profile />);
        expect(view.getByText('Free Pro until Fri 6 Nov')).toBeTruthy();
    });
});

describe('the free export row', () => {
    it('is there during the free days and shares a CSV of the records', async () => {
        const view = render(<Profile />);
        await act(async () => { fireEvent.press(view.getByTestId('profile-row-export-records')); });
        expect(mockExport).toHaveBeenCalledWith('u1');
        expect(mockEmit).toHaveBeenCalledWith('access_export_result', { outcome: 'shared', phase: 'active' });
    });

    it('is there after the free days too, next to the plain "Free" plan row that leads to Pro', () => {
        mockPro = { viewerIsPro: false, proStatusLoading: false };
        mockAccess = { enabled: true, phase: 'expired', endsAt: Date.parse('2026-10-20T12:00:00Z') };
        const view = render(<Profile />);
        expect(view.getByTestId('profile-row-export-records')).toBeTruthy();
        expect(view.getByText('Free')).toBeTruthy();
        expect(view.queryByTestId('profile-row-free-pro')).toBeNull();
    });

    it('says so when there is nothing to export yet, and when it fails', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        const view = render(<Profile />);
        mockExport.mockResolvedValueOnce('empty');
        await act(async () => { fireEvent.press(view.getByTestId('profile-row-export-records')); });
        expect(alert).toHaveBeenLastCalledWith('There are no transactions to export yet.');
        mockExport.mockResolvedValueOnce('error');
        await act(async () => { fireEvent.press(view.getByTestId('profile-row-export-records')); });
        expect(alert).toHaveBeenLastCalledWith("The export couldn't be created. Please try again.");
        alert.mockRestore();
    });
});

describe('outside the pilot nothing changes', () => {
    it('a subscriber keeps "Stash Pro" and "Manage subscription", with no free-export row', () => {
        mockAccess = { enabled: true, phase: 'subscribed', endsAt: null };
        const view = render(<Profile />);
        expect(view.getByText('Manage subscription')).toBeTruthy();
        expect(view.queryByTestId('profile-row-free-pro')).toBeNull();
        expect(view.queryByTestId('profile-row-export-records')).toBeNull();
    });

    it('the pilot off: the legacy free plan row and no free-export row', () => {
        mockPro = { viewerIsPro: false, proStatusLoading: false };
        mockAccess = { enabled: false, phase: 'not_in_pilot', endsAt: null };
        const view = render(<Profile />);
        expect(view.getByText('Free')).toBeTruthy();
        expect(view.queryByTestId('profile-row-export-records')).toBeNull();
    });
});


// F12: a pilot member has two export rows with opposite gates. The free CSV of their records is "Export my
// records" (Stash Pro card); the other one is the Pro PDF report, so it says so instead of reading as a
// second, mysteriously locked way to do the same thing.
describe('F12 the two export rows say which is which', () => {
    it.each(['active', 'ending_soon', 'expired', 'not_started'])('%s: the free CSV row and a Pro-labelled PDF row', phase => {
        mockPro = { viewerIsPro: phase === 'active' || phase === 'ending_soon', proStatusLoading: false };
        mockAccess = { enabled: true, phase, endsAt: Date.parse('2026-11-06T12:00:00Z') };
        const view = render(<Profile />);
        expect(view.getByText('Export my records')).toBeTruthy();
        expect(view.getByText('PDF report (Pro)')).toBeTruthy();
        expect(view.queryByText('Export transactions')).toBeNull();
    });

    it('they are two different rows: the free CSV one is the testID\'d row, the Pro PDF one is not', () => {
        mockPro = { viewerIsPro: false, proStatusLoading: false };
        mockAccess = { enabled: true, phase: 'expired', endsAt: Date.parse('2026-10-20T12:00:00Z') };
        const view = render(<Profile />);
        expect(view.getByTestId('profile-row-export-records')).toBeTruthy();
        expect(view.getAllByText(/export|PDF report/i).length).toBeGreaterThanOrEqual(2);
    });

    it.each([
        ['a subscriber', { enabled: true, phase: 'subscribed', endsAt: null }],
        ['an account outside the pilot', { enabled: true, phase: 'not_in_pilot', endsAt: null }],
        ['the pilot off', { enabled: false, phase: 'not_in_pilot', endsAt: null }],
    ])('%s keeps the single "Export transactions" row, with no free-export row to tell apart from', (_name, access) => {
        mockPro = { viewerIsPro: access.phase === 'subscribed', proStatusLoading: false };
        mockAccess = access;
        const view = render(<Profile />);
        expect(view.getByText('Export transactions')).toBeTruthy();
        expect(view.queryByText('PDF report (Pro)')).toBeNull();
        expect(view.queryByTestId('profile-row-export-records')).toBeNull();
    });
});
