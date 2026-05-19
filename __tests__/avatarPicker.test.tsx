/**
 * Smoke tests for components/AvatarPicker.tsx.
 *
 * Coverage:
 *  - Renders the initials fallback when no currentUrl is set.
 *  - Renders an Image when a currentUrl is provided.
 *  - Tapping the picker opens an Alert with the right options
 *    (Add photo vs. Change/Remove photo).
 */

import React from 'react';
import { Alert, Image } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

// ---------- Mocks ----------
jest.mock('expo-image-picker', () => ({
    launchImageLibraryAsync: jest.fn(),
    requestMediaLibraryPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
    MediaTypeOptions: { Images: 'Images' },
}));

jest.mock('expo-document-picker', () => ({
    getDocumentAsync: jest.fn(),
}));

jest.mock('expo-file-system/legacy', () => ({
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' },
}));

const mockRefreshProfile = jest.fn();
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'user-1', email: 'u@example.com' },
        refreshProfile: mockRefreshProfile,
    }),
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
        functions: { invoke: jest.fn() },
        storage: {
            from: jest.fn(() => ({
                upload: jest.fn(),
                getPublicUrl: jest.fn(),
                remove: jest.fn(),
            })),
        },
    },
}));

import AvatarPicker from '../components/AvatarPicker';

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('AvatarPicker — render fallback', () => {
    it('renders initials when no currentUrl is provided', () => {
        const { getByText, queryByLabelText } = render(
            <AvatarPicker displayName="Alice" currentUrl={null} />,
        );
        // Initial letter rendered as fallback.
        expect(getByText('A')).toBeTruthy();
        // No accessible "Change profile photo" button — only "Add".
        expect(queryByLabelText('Add profile photo')).toBeTruthy();
        expect(queryByLabelText('Change profile photo')).toBeNull();
    });

    it('falls back to "?" when displayName is empty', () => {
        const { getByText } = render(
            <AvatarPicker displayName="" currentUrl={null} />,
        );
        expect(getByText('?')).toBeTruthy();
    });
});

describe('AvatarPicker — render image', () => {
    it('renders an Image when currentUrl is set', () => {
        const url = 'https://inilmwnucqhxdnznlidt.supabase.co/storage/v1/object/public/avatars/user-1/avatar-1.jpg';
        const { UNSAFE_getByType, queryByLabelText } = render(
            <AvatarPicker displayName="Alice" currentUrl={url} />,
        );
        const img = UNSAFE_getByType(Image);
        expect(img.props.source).toEqual({ uri: url });
        // Accessibility label reflects the "change" affordance.
        expect(queryByLabelText('Change profile photo')).toBeTruthy();
    });
});

describe('AvatarPicker — action sheet', () => {
    it('opens an Alert with Add + Cancel when no current photo', () => {
        const { getByTestId } = render(
            <AvatarPicker displayName="Alice" currentUrl={null} />,
        );
        fireEvent.press(getByTestId('avatar-picker'));
        expect(Alert.alert).toHaveBeenCalledTimes(1);
        const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as { text: string }[];
        const labels = buttons.map((b) => b.text);
        expect(labels).toEqual(['Add photo', 'Cancel']);
    });

    it('opens an Alert with Change + Remove + Cancel when a photo exists', () => {
        const url = 'https://inilmwnucqhxdnznlidt.supabase.co/storage/v1/object/public/avatars/user-1/avatar-1.jpg';
        const { getByTestId } = render(
            <AvatarPicker displayName="Alice" currentUrl={url} />,
        );
        fireEvent.press(getByTestId('avatar-picker'));
        expect(Alert.alert).toHaveBeenCalledTimes(1);
        const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as { text: string }[];
        const labels = buttons.map((b) => b.text);
        expect(labels).toEqual(['Change photo', 'Remove photo', 'Cancel']);
    });
});
