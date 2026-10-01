/**
 * __tests__/appSecurityBiometricLock.test.tsx
 *
 * Profile → App & security used to read the raw preference, where "never
 * chosen" reads as on. During the quiet start (onboarding or the first 72h,
 * lib/vaultLockPolicy.ts) the vault does not lock on that default, so a new
 * user was told the app was locked when it was not, and the switch already
 * showed On, so the only way to get the lock was off and on again.
 *
 * The switch now shows what the vault does, with a note while the default
 * waits, and any toggle writes an explicit choice.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

let mockAuth: { user: { id: string } | null; hasCompletedOnboarding: boolean | null } = {
    user: { id: 'u1' },
    hasCompletedOnboarding: true,
};
const mockFirstDays = { value: false };

jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '$' }) }));

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => undefined) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({
    SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/FeatureTourModal', () => ({ FeatureTourModal: () => null }));
jest.mock('../components/SiriShortcutSetupSheet', () => ({ SiriShortcutSetupSheet: () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => mockFirstDays.value }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/widgetPrivacy', () => ({
    getWidgetPrivateMode: jest.fn(async () => false),
    setWidgetPrivateMode: jest.fn(async () => undefined),
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn(async () => undefined) }));
jest.mock('../lib/featureNudges', () => ({ resetAllNudges: jest.fn(async () => undefined) }));
jest.mock('../lib/halalPreference', () => ({
    fetchHalalPreference: jest.fn(async () => false),
    updateHalalPreference: jest.fn(async () => undefined),
}));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/navigation', () => ({ HOME_ROUTE: '/(tabs)', safeGoBack: jest.fn() }));
jest.mock('../lib/shakePrefs', () => ({
    getShakeEnabled: jest.fn(async () => false),
    setShakeEnabled: jest.fn(async () => undefined),
}));
jest.mock('../lib/solonContactPreference', () => ({
    getSolonContactPreference: jest.fn(async () => null),
    setSolonContactPreference: jest.fn(async () => undefined),
}));
jest.mock('../lib/whatsNew', () => ({ resetWhatsNew: jest.fn(async () => undefined) }));
jest.mock('../lib/whatsStashDoesSlides', () => ({ buildWhatsStashDoesDeck: () => [] }));

// eslint-disable-next-line import/first
import AppSecurityScreen from '../app/profile/app-security';

const NOTE = 'Turns on by itself after your first 3 days.';

async function renderScreen() {
    const ui = render(<AppSecurityScreen />);
    // Let the preference reads settle.
    await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
    return ui;
}

const lockSwitch = (ui: Awaited<ReturnType<typeof renderScreen>>) => ui.getByLabelText('Enable biometric lock');

beforeEach(async () => {
    await AsyncStorage.clear();
    mockAuth = { user: { id: 'u1' }, hasCompletedOnboarding: true };
    mockFirstDays.value = false;
});

describe('App & security: Face ID lock row', () => {
    it('in the first days with the lock never chosen: Off, with the note (the vault does not lock)', async () => {
        mockFirstDays.value = true;
        const ui = await renderScreen();
        expect(lockSwitch(ui).props.value).toBe(false);
        expect(ui.queryByText(NOTE)).not.toBeNull();
    });

    it('turning it on writes an explicit "on" that the vault honours in the first days too', async () => {
        mockFirstDays.value = true;
        const ui = await renderScreen();
        await act(async () => { fireEvent(lockSwitch(ui), 'valueChange', true); });
        expect(await AsyncStorage.getItem('biometric_lock_enabled')).toBe('1');
        expect(lockSwitch(ui).props.value).toBe(true);
        expect(ui.queryByText(NOTE)).toBeNull();
    });

    it('an unfinished onboarding counts as the quiet start too', async () => {
        mockAuth = { user: { id: 'u1' }, hasCompletedOnboarding: false };
        const ui = await renderScreen();
        expect(lockSwitch(ui).props.value).toBe(false);
        expect(ui.queryByText(NOTE)).not.toBeNull();
    });

    it('an established account with the lock never chosen: On, no note', async () => {
        const ui = await renderScreen();
        expect(lockSwitch(ui).props.value).toBe(true);
        expect(ui.queryByText(NOTE)).toBeNull();
    });

    it('an explicit choice shows as chosen, in the first days too', async () => {
        mockFirstDays.value = true;
        await AsyncStorage.setItem('biometric_lock_enabled', '1');
        let ui = await renderScreen();
        expect(lockSwitch(ui).props.value).toBe(true);
        expect(ui.queryByText(NOTE)).toBeNull();
        ui.unmount();

        mockFirstDays.value = false;
        await AsyncStorage.setItem('biometric_lock_enabled', '0');
        ui = await renderScreen();
        expect(lockSwitch(ui).props.value).toBe(false);
        expect(ui.queryByText(NOTE)).toBeNull();
    });
});
