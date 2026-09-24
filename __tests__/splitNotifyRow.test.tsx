/* eslint-disable import/first */
/**
 * __tests__/splitNotifyRow.test.tsx
 *
 * "Get a notification when people pay · Turn on" on an open split bill. The
 * proof / paid / confirmed pushes are sent either way; this row is how a phone
 * that can't show them yet starts to.
 *
 * Coverage:
 *  1. shows while the phone was never asked ('none')
 *  2. shows for iOS quiet delivery too — no banner is its own "never saw it"
 *  3. stays hidden once notifications are fully on, or were refused
 *  4. a tap asks, hides at once, and registers this phone's push token on a yes
 *  5. a no hides it too and registers nothing
 *  6. the payer's wording is about their payment being confirmed
 */

const mockGetState = jest.fn();
const mockRequestFull = jest.fn();
const mockRegister = jest.fn();
jest.mock('../lib/notificationPermission', () => ({
    getNotificationPermissionState: () => mockGetState(),
    requestFullPermission: () => mockRequestFull(),
}));
jest.mock('../lib/notificationService', () => ({
    registerPushToken: (userId: string) => mockRegister(userId),
    supportsLocalNotifications: () => true,
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { SplitNotifyRow } from '../components/SplitNotifyRow';

beforeEach(() => {
    mockGetState.mockReset();
    mockRequestFull.mockReset();
    mockRegister.mockReset().mockResolvedValue(true);
});

describe('SplitNotifyRow', () => {
    it('shows while the phone was never asked', async () => {
        mockGetState.mockResolvedValue('none');
        render(<SplitNotifyRow userId="u1" role="owed" />);
        expect(await screen.findByText('Get a notification when people pay')).toBeTruthy();
        expect(screen.getByText('Turn on')).toBeTruthy();
    });

    it('shows for iOS quiet delivery, which puts nothing on screen', async () => {
        mockGetState.mockResolvedValue('quiet');
        render(<SplitNotifyRow userId="u1" role="owed" />);
        expect(await screen.findByText('Turn on')).toBeTruthy();
    });

    it.each(['full', 'denied'])('stays hidden when the state is already %s', async (state) => {
        mockGetState.mockResolvedValue(state);
        render(<SplitNotifyRow userId="u1" role="owed" />);
        await waitFor(() => expect(mockGetState).toHaveBeenCalled());
        expect(screen.queryByText('Turn on')).toBeNull();
    });

    it('asks on tap, hides, and registers the push token on a yes', async () => {
        mockGetState.mockResolvedValue('none');
        mockRequestFull.mockResolvedValue('full');
        render(<SplitNotifyRow userId="u1" role="owed" />);
        fireEvent.press(await screen.findByText('Turn on'));
        await waitFor(() => expect(screen.queryByText('Turn on')).toBeNull());
        expect(mockRegister).toHaveBeenCalledWith('u1');
    });

    it('hides after a no and registers nothing', async () => {
        mockGetState.mockResolvedValue('none');
        mockRequestFull.mockResolvedValue('denied');
        render(<SplitNotifyRow userId="u1" role="owed" />);
        fireEvent.press(await screen.findByText('Turn on'));
        await waitFor(() => expect(screen.queryByText('Turn on')).toBeNull());
        expect(mockRegister).not.toHaveBeenCalled();
    });

    it('speaks to the payer about their payment being confirmed', async () => {
        mockGetState.mockResolvedValue('none');
        render(<SplitNotifyRow userId="u1" role="owing" />);
        expect(await screen.findByText('Get a notification when your payment is confirmed')).toBeTruthy();
    });
});
