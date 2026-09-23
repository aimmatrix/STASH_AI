// App-switcher privacy: swiping up and holding leaves the app 'inactive' (never
// 'background'), so the vault never locked and the switcher card showed every
// balance. The native PrivacyCover module covers it; older binaries fall back to
// a JS cover.
import React from 'react';
import { AppState, AppStateStatus, Text } from 'react-native';
import { act, render } from '@testing-library/react-native';

const mockSetEnabled = jest.fn();
let mockNativeCover: { setEnabled: typeof mockSetEnabled } | null = null;
jest.mock('../modules/privacy-cover', () => ({
    get PrivacyCover() { return mockNativeCover; },
}));
jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn().mockResolvedValue(true),
    isEnrolledAsync: jest.fn().mockResolvedValue(true),
    authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
}));
let mockLockPref = true;
// null = follow mockLockPref ('on' / 'off'); 'default' = never chosen in Profile.
let mockLockSetting: 'default' | null = null;
const mockPrefListeners = new Set<(enabled: boolean) => void>();
jest.mock('../lib/biometricPrefs', () => ({
    getBiometricLockEnabled: () => Promise.resolve(mockLockPref),
    getBiometricLockSetting: () => Promise.resolve(mockLockSetting ?? (mockLockPref ? 'on' : 'off')),
    onBiometricLockChange: (cb: (enabled: boolean) => void) => { mockPrefListeners.add(cb); return () => mockPrefListeners.delete(cb); },
}));
jest.mock('../lib/ownerAuthentication', () => ({ authenticateOwner: (fn: () => unknown) => fn() }));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ hidePaydayFeatures: true, loading: false }) }));
jest.mock('../lib/paydayTrigger', () => ({ checkAndProcessPayday: jest.fn(), submitHourlyHours: jest.fn() }));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/hourlyPayPromptEvents', () => ({ onHourlyHoursPrompt: () => () => {} }));
jest.mock('../components/PaydaySuccessModal', () => ({ PaydaySuccessModal: () => null }));
jest.mock('../components/HourlyHoursModal', () => ({ HourlyHoursModal: () => null }));

// eslint-disable-next-line import/first
import { BiometricVault } from '../components/BiometricVault';

let appStateListeners: ((s: AppStateStatus) => void)[] = [];
beforeEach(() => {
    mockSetEnabled.mockReset();
    mockNativeCover = null;
    mockLockPref = true;
    mockLockSetting = null;
    mockPrefListeners.clear();
    appStateListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
        appStateListeners.push(cb as (s: AppStateStatus) => void);
        return { remove: () => { appStateListeners = appStateListeners.filter(l => l !== cb); } } as never;
    });
});
afterEach(() => jest.restoreAllMocks());

const emit = (state: AppStateStatus) => act(() => { appStateListeners.forEach(l => l(state)); });
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });

async function renderUnlockedVault(quietStart = false) {
    const utils = render(
        <BiometricVault splashFinished quietStart={quietStart}>
            <Text>£1,234 balance</Text>
        </BiometricVault>,
    );
    await flush();
    expect(utils.queryByText('Vault Locked')).toBeNull();
    return utils;
}

describe('app-switcher cover (JS fallback, no native module)', () => {
    it('covers the app when it goes inactive and uncovers when active again', async () => {
        const { queryByTestId } = await renderUnlockedVault();
        expect(queryByTestId('privacy-cover')).toBeNull();
        emit('inactive');
        expect(queryByTestId('privacy-cover')).not.toBeNull();
        emit('active');
        expect(queryByTestId('privacy-cover')).toBeNull();
    });

    it('does not cover when the Face ID lock is turned off', async () => {
        mockLockPref = false;
        const { queryByTestId } = await renderUnlockedVault();
        emit('inactive');
        expect(queryByTestId('privacy-cover')).toBeNull();
    });
});

describe('app-switcher cover (native module)', () => {
    beforeEach(() => { mockNativeCover = { setEnabled: mockSetEnabled }; });

    it('enables the native cover while the lock is on and leaves the JS cover off', async () => {
        const { queryByTestId } = await renderUnlockedVault();
        expect(mockSetEnabled).toHaveBeenLastCalledWith(true);
        emit('inactive');
        expect(queryByTestId('privacy-cover')).toBeNull();
    });

    it('disables the native cover when the lock is turned off and on sign-out', async () => {
        const { unmount } = await renderUnlockedVault();
        act(() => mockPrefListeners.forEach(cb => cb(false)));
        expect(mockSetEnabled).toHaveBeenLastCalledWith(false);
        act(() => mockPrefListeners.forEach(cb => cb(true)));
        expect(mockSetEnabled).toHaveBeenLastCalledWith(true);
        unmount();
        expect(mockSetEnabled).toHaveBeenLastCalledWith(false);
    });
});

describe('app-switcher cover during a quiet start (onboarding or the first 72h)', () => {
    it('stays off with the default lock, like the lock itself', async () => {
        mockNativeCover = { setEnabled: mockSetEnabled };
        mockLockSetting = 'default';
        const { queryByTestId } = await renderUnlockedVault(true);
        expect(mockSetEnabled).not.toHaveBeenCalledWith(true);
        emit('inactive');
        expect(queryByTestId('privacy-cover')).toBeNull();
    });

    it('JS fallback: no cover with the default lock either', async () => {
        mockLockSetting = 'default';
        const { queryByTestId } = await renderUnlockedVault(true);
        emit('inactive');
        expect(queryByTestId('privacy-cover')).toBeNull();
    });

    it('covers when the owner turned the lock on in Profile', async () => {
        mockNativeCover = { setEnabled: mockSetEnabled };
        await renderUnlockedVault(true);
        expect(mockSetEnabled).toHaveBeenLastCalledWith(true);
    });
});
