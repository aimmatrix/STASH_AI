/**
 * runSave -> preferred name: the name is written only for a NEW account
 * (savePlan === true), never for an existing one, never when blank, and a
 * double tap on Save is one write. The pending record is parked before
 * onComplete runs.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import type { PlanDraft } from '../components/onboarding/plan/types';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, todayIso } from '../lib/plan/planMath';
import { pendingPreferredNameKey } from '../lib/preferredNameSync';

const mockRead = jest.fn();
const mockWrite = jest.fn(async (_draft: unknown) => {});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('../lib/plan/planDraft', () => ({
    ...jest.requireActual('../lib/plan/planDraft'),
    readPlanDraft: () => mockRead(),
    writePlanDraft: (draft: unknown) => mockWrite(draft),
    clearPlanDraft: async () => {},
}));
jest.mock('../lib/plan/spendScan', () => ({
    prepareSpendScan: jest.fn(), pickSpendScreenshots: jest.fn(), scanSpendScreenshots: jest.fn(),
}));
jest.mock('../lib/scanTransactions', () => ({ deletePickerCacheCopies: jest.fn(async () => {}) }));
jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: jest.fn(async () => {}), pickStatementFiles: jest.fn(async () => null), scanStatements: jest.fn(),
}));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('../lib/featureFlags', () => ({ isSwipeOnboardingEnabled: () => false }));
const mockSavePlan = jest.fn();
jest.mock('../lib/plan/planPersist', () => ({ savePlan: (...args: unknown[]) => mockSavePlan(...args) }));
let mockSession: unknown = null;
const mockRefreshProfile = jest.fn(async () => {});
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ session: mockSession, refreshProfile: mockRefreshProfile, signUp: jest.fn(), signInWithApple: jest.fn(), signInWithGoogle: jest.fn() }),
}));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }),
    markActivatedOnce: jest.fn(async () => {}),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => {}) }));
jest.mock('../lib/timezoneSync', () => ({ getDeviceTimezone: () => 'Europe/London' }));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { signOut: jest.fn(async () => ({ error: null })), resend: jest.fn(async () => ({ error: null })) },
        rpc: (...args: unknown[]) => mockRpc(...args),
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { nickname: null }, error: null }) }) }) }),
    },
}));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: async () => null, capturePendingReferralCode: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({
    AppleAuthenticationButton: () => null,
    AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' },
    AppleAuthenticationButtonStyle: { WHITE: 'WHITE' },
}));

const TODAY = todayIso();
const REAL = { user: { id: 'user-1', is_anonymous: false, email: 'student@example.com' } };

function storedDraft(over: Partial<PlanDraft> = {}): PlanDraft {
    return {
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        screen: 'save', balanceText: '280', endDate: addDaysIso(TODAY, 28), dateMode: 'date', paymentsMode: 'later',
        ...over,
    };
}

async function renderFlow(draft: PlanDraft, onComplete = jest.fn()) {
    mockRead.mockResolvedValue(draft);
    const ui = render(React.createElement(PlanOnboardingFlow, { onComplete }));
    await waitFor(() => expect(ui.toJSON()).not.toBeNull());
    return ui;
}

const flush = () => new Promise<void>((r) => setImmediate(r));

beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await AsyncStorage.clear();
    __resetPlanScreenTracking();
    mockSession = REAL;
    mockRpc.mockResolvedValue({ data: { ok: true }, error: null });
});

describe('runSave preferred name', () => {
    it('new account (savePlan true): parks the record before onComplete, then writes once', async () => {
        mockSavePlan.mockResolvedValue(true);
        const onComplete = jest.fn();
        const getSpy = jest.spyOn(AsyncStorage, 'setItem');
        await renderFlow(storedDraft({ autoSaveOnSignIn: true, preferredName: 'Zoë' }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
        const parkCall = getSpy.mock.invocationCallOrder.find((_o, i) => getSpy.mock.calls[i][0] === pendingPreferredNameKey('user-1'));
        expect(parkCall).toBeDefined();
        expect(parkCall!).toBeLessThan(onComplete.mock.invocationCallOrder[0]);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
        expect(mockRpc).toHaveBeenCalledWith('set_nickname', { p_nickname: 'Zoë' });
        await flush();
        expect(await AsyncStorage.getItem(pendingPreferredNameKey('user-1'))).toBeNull();
        await waitFor(() => expect(mockRefreshProfile).toHaveBeenCalledTimes(1));
    });

    it('existing account (savePlan false): set_nickname is never called and nothing is parked', async () => {
        mockSavePlan.mockResolvedValue(false);
        const onComplete = jest.fn();
        await renderFlow(storedDraft({ autoSaveOnSignIn: true, preferredName: 'Guest Name' }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(false));
        await flush();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(pendingPreferredNameKey('user-1'))).toBeNull();
    });

    it.each([undefined, '', '   '])('blank name %p: never called', async (blank) => {
        mockSavePlan.mockResolvedValue(true);
        const onComplete = jest.fn();
        await renderFlow(storedDraft({ autoSaveOnSignIn: true, preferredName: blank }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
        await flush();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(pendingPreferredNameKey('user-1'))).toBeNull();
    });

    it('offline: the save still completes and the name stays pending for retry', async () => {
        mockSavePlan.mockResolvedValue(true);
        mockRpc.mockRejectedValue(new Error('Network request failed'));
        const onComplete = jest.fn();
        await renderFlow(storedDraft({ autoSaveOnSignIn: true, preferredName: 'Zoë' }), onComplete);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
        await waitFor(() => expect(mockRpc).toHaveBeenCalled());
        await flush();
        expect(JSON.parse((await AsyncStorage.getItem(pendingPreferredNameKey('user-1')))!).name).toBe('Zoë');
        expect(mockRefreshProfile).not.toHaveBeenCalled();
    });

    it('double tap on Save is one save and one write', async () => {
        let release!: (v: boolean) => void;
        mockSavePlan.mockImplementation(() => new Promise<boolean>((r) => { release = r; }));
        const onComplete = jest.fn();
        const ui = await renderFlow(storedDraft({ preferredName: 'Zoë' }), onComplete);
        const button = await waitFor(() => ui.getByText('Save my plan'));
        fireEvent.press(button);
        fireEvent.press(button);
        release(true);
        await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
        expect(mockSavePlan).toHaveBeenCalledTimes(1);
    });
});
