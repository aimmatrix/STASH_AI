/**
 * __tests__/usernameGateSignOut.test.tsx
 *
 * The onboarding username form's Sign out button calls AuthContext.signOut,
 * whose first parameter is the options object. Passing the press handler
 * straight through handed it the press EVENT as options; it must pass nothing.
 */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'user-1' }, refreshProfile: jest.fn() }),
}));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../lib/username', () => ({
    checkUsernameAvailable: jest.fn(async () => ({ available: true })),
    getCachedAvailability: jest.fn(() => null),
    isReservedUsername: jest.fn(() => false),
    setUsername: jest.fn(),
    suggestUsernames: jest.fn(async () => []),
    validateUsernameFormat: jest.fn(() => ({ ok: false, reason: 'too_short' })),
}));

import { UsernameForm } from '../components/UsernameGate';

it('Sign out passes no press event to signOut', () => {
    const onSignOut = jest.fn();
    const ui = render(<UsernameForm mode="onboarding" onSignOut={onSignOut} />);
    fireEvent.press(ui.getByLabelText('Sign out'), { nativeEvent: {} });
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(onSignOut.mock.calls[0]).toEqual([]);
});
