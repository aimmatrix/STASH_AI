/**
 * __tests__/biometricVaultQuietStart.test.tsx
 *
 * A new account used to get an "Unlock Stash AI" Face ID prompt and the lock
 * card the moment sign-up landed on the plan flow's save screen, between the
 * Apple/Google sheet and the reminder step's notification ask. The default
 * lock now waits out a quiet start (still onboarding, or the first 72h). An
 * explicit "on" in Profile still locks, and an established account keeps
 * today's launch prompt.
 */
import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Text } from 'react-native';

const mockAuthenticate = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/PaydaySuccessModal', () => ({ PaydaySuccessModal: () => null }));
jest.mock('../components/HourlyHoursModal', () => ({ HourlyHoursModal: () => null }));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/paydayTrigger', () => ({
    checkAndProcessPayday: jest.fn(async () => ({ status: 'not_payday' })),
    submitHourlyHours: jest.fn(),
}));
jest.mock('../hooks/useIncomeMode', () => ({
    useIncomeMode: () => ({ hidePaydayFeatures: true, loading: false }),
}));
jest.mock('../lib/hourlyPayPromptEvents', () => ({ onHourlyHoursPrompt: () => () => {} }));
jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn(async () => true),
    isEnrolledAsync: jest.fn(async () => true),
    authenticateAsync: (...args: unknown[]) => mockAuthenticate(...args),
}));

import { BiometricVault, useVaultUnlocked } from '../components/BiometricVault';
import { vaultLockApplies } from '../lib/vaultLockPolicy';

function Probe() {
    return <Text testID="probe">{useVaultUnlocked() ? 'unlocked' : 'locked'}</Text>;
}

let appStateHandler: ((s: string) => void) | null = null;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAuthenticate.mockResolvedValue({ success: true });
    appStateHandler = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
        appStateHandler = cb;
        return { remove: () => {} };
    }) as never);
});

afterEach(() => jest.restoreAllMocks());

async function mount(quietStart: boolean) {
    const ui = render(
        <BiometricVault splashFinished quietStart={quietStart}>
            <Probe />
        </BiometricVault>,
    );
    // Let the hardware check and the preference read settle.
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    return ui;
}

describe('vaultLockApplies', () => {
    it('an explicit choice always wins; the default waits out a quiet start', () => {
        expect(vaultLockApplies('on', true)).toBe(true);
        expect(vaultLockApplies('off', false)).toBe(false);
        expect(vaultLockApplies('default', true)).toBe(false);
        expect(vaultLockApplies('default', false)).toBe(true);
        expect(vaultLockApplies(null, true)).toBe(false);
        expect(vaultLockApplies(null, false)).toBe(true);
    });
});

describe('BiometricVault quiet start', () => {
    it('never prompts or shows the lock card during onboarding or the first days', async () => {
        const ui = await mount(true);
        await waitFor(() => expect(ui.getByTestId('probe').props.children).toBe('unlocked'));
        expect(mockAuthenticate).not.toHaveBeenCalled();
        expect(ui.queryByText('Vault Locked')).toBeNull();

        // Coming back from the banking app (or a reminder tap) does not prompt either.
        await act(async () => { appStateHandler?.('background'); });
        await act(async () => { appStateHandler?.('active'); });
        expect(mockAuthenticate).not.toHaveBeenCalled();
        expect(ui.queryByText('Vault Locked')).toBeNull();
    });

    it('still locks a new account whose owner turned the lock on in Profile', async () => {
        await AsyncStorage.setItem('biometric_lock_enabled', '1');
        await mount(true);
        await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledTimes(1));
    });

    it('keeps the launch prompt for an established account', async () => {
        const ui = await mount(false);
        await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(ui.getByTestId('probe').props.children).toBe('unlocked'));
    });

    it('never prompts at launch when the lock was turned off, even before the preference loads', async () => {
        await AsyncStorage.setItem('biometric_lock_enabled', '0');
        const ui = await mount(false);
        await waitFor(() => expect(ui.getByTestId('probe').props.children).toBe('unlocked'));
        expect(mockAuthenticate).not.toHaveBeenCalled();
    });

    it('does not prompt mid-session when the quiet start ends; the next resume locks', async () => {
        const ui = await mount(true);
        await waitFor(() => expect(ui.getByTestId('probe').props.children).toBe('unlocked'));
        ui.rerender(
            <BiometricVault splashFinished quietStart={false}>
                <Probe />
            </BiometricVault>,
        );
        await act(async () => { await Promise.resolve(); });
        expect(mockAuthenticate).not.toHaveBeenCalled();

        await act(async () => { appStateHandler?.('background'); });
        await act(async () => { appStateHandler?.('active'); });
        await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledTimes(1));
    });
});

describe('root layout wiring', () => {
    it('passes a quiet start (onboarding unfinished or first 72h) to the vault', () => {
        const fs = jest.requireActual('fs') as typeof import('fs');
        const path = jest.requireActual('path') as typeof import('path');
        const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
        expect(layout).toMatch(/const vaultQuietStart = hasCompletedOnboarding === false \|\| inFirstDays;/);
        expect(layout).toMatch(/<BiometricVault [^>]*quietStart=\{vaultQuietStart\}/);
    });
});
