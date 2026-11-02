/**
 * UpdateAvailableBanner render behaviour.
 *
 * This exists because the banner's VISIBLE state is unreachable in a
 * simulator: the sim runs whatever version app.json carries, which is by
 * definition the version already on the App Store, so the real app correctly
 * renders nothing. The only way to see the thing users will see — and to keep
 * seeing it after future edits — is to drive lib/appUpdate's decision directly.
 *
 * lib/appUpdate is mocked rather than exercised; its own comparison, caching
 * and dismissal-window logic is pinned separately in __tests__/appUpdate.test.ts.
 */
jest.mock('lucide-react-native', () => ({
    ArrowUpCircle: () => null,
    X: () => null,
}));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (tpl: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl),
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => {},
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const mockGetAvailability = jest.fn();
const mockDismiss = jest.fn();
const mockOpenStoreListing = jest.fn();
jest.mock('../lib/appUpdate', () => ({
    getUpdateAvailability: (...a: unknown[]) => mockGetAvailability(...a),
    dismissUpdateBanner: (...a: unknown[]) => mockDismiss(...a),
    // Which URL each platform opens is pinned in __tests__/appUpdate.test.ts.
    openStoreListing: (...a: unknown[]) => mockOpenStoreListing(...a),
}));

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { UpdateAvailableBanner } from '../components/UpdateAvailableBanner';

beforeEach(() => {
    jest.clearAllMocks();
    mockDismiss.mockResolvedValue(undefined);
    mockOpenStoreListing.mockResolvedValue(undefined);
});

it('renders nothing when no update is available', async () => {
    mockGetAvailability.mockResolvedValue({ visible: false, storeVersion: null });
    const ui = render(<UpdateAvailableBanner />);
    await waitFor(() => expect(mockGetAvailability).toHaveBeenCalled());
    expect(ui.queryByTestId('update-available-banner')).toBeNull();
});

it('renders nothing when the module reports a store version but not visible', async () => {
    // A user who already dismissed within the window: a version IS known, but
    // the decision is "no". Rendering off storeVersion alone would nag them.
    mockGetAvailability.mockResolvedValue({ visible: false, storeVersion: '2.3.0' });
    const ui = render(<UpdateAvailableBanner />);
    await waitFor(() => expect(mockGetAvailability).toHaveBeenCalled());
    expect(ui.queryByTestId('update-available-banner')).toBeNull();
});

it('shows the update copy when an update is available', async () => {
    mockGetAvailability.mockResolvedValue({ visible: true, storeVersion: '2.3.0' });
    const ui = render(<UpdateAvailableBanner />);
    await waitFor(() => expect(ui.getByTestId('update-available-banner')).toBeTruthy());
    expect(ui.getByText('Update available')).toBeTruthy();
    expect(ui.getByText('A new version of Stash AI is ready in the App Store.')).toBeTruthy();
    expect(ui.getByLabelText('Update now')).toBeTruthy();
});

it('opens the store listing when the CTA is pressed', async () => {
    mockGetAvailability.mockResolvedValue({ visible: true, storeVersion: '2.3.0' });
    const ui = render(<UpdateAvailableBanner />);
    await waitFor(() => expect(ui.getByLabelText('Update now')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Update now'));
    expect(mockOpenStoreListing).toHaveBeenCalledTimes(1);
});

it('hides itself and records the dismissal against the store version shown', async () => {
    mockGetAvailability.mockResolvedValue({ visible: true, storeVersion: '2.3.0' });
    const ui = render(<UpdateAvailableBanner />);
    await waitFor(() => expect(ui.getByLabelText('Dismiss update reminder')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Dismiss update reminder'));
    await waitFor(() => expect(ui.queryByTestId('update-available-banner')).toBeNull());
    // The version dismissed must be the one that was on screen — dismissing
    // against anything else would silence a DIFFERENT release.
    expect(mockDismiss).toHaveBeenCalledWith('2.3.0');
});

describe('blocking wall (mode="wall")', () => {
    const blocked = { visible: true, blocking: true, storeVersion: '2.2.6', minSupportedBuild: 129 };

    it('renders the non-dismissable wall when the native build is below the minimum', async () => {
        mockGetAvailability.mockResolvedValue(blocked);
        const ui = render(<UpdateAvailableBanner mode="wall" />);
        await waitFor(() => expect(ui.getByTestId('update-required-wall')).toBeTruthy());
        expect(ui.getByText('Update Stash to keep going')).toBeTruthy();
        expect(ui.queryByTestId('update-available-banner-dismiss')).toBeNull();
        expect(ui.queryByTestId('update-available-banner')).toBeNull();
    });

    it('opens the store listing from the wall CTA', async () => {
        mockGetAvailability.mockResolvedValue(blocked);
        const ui = render(<UpdateAvailableBanner mode="wall" />);
        await waitFor(() => expect(ui.getByTestId('update-required-wall-cta')).toBeTruthy());
        fireEvent.press(ui.getByTestId('update-required-wall-cta'));
        expect(mockOpenStoreListing).toHaveBeenCalledTimes(1);
    });

    it('renders the same wall for an Android result (no store version, blocking only)', async () => {
        mockGetAvailability.mockResolvedValue({ visible: true, blocking: true, storeVersion: null, minSupportedBuild: 28 });
        const ui = render(<UpdateAvailableBanner mode="wall" />);
        await waitFor(() => expect(ui.getByTestId('update-required-wall')).toBeTruthy());
        expect(ui.getByText('Update Stash')).toBeTruthy();
        expect(ui.queryByTestId('update-available-banner-dismiss')).toBeNull();
    });

    it('renders nothing in wall mode when only the dismissable card is due', async () => {
        mockGetAvailability.mockResolvedValue({ visible: true, blocking: false, storeVersion: '2.3.0', minSupportedBuild: 129 });
        const ui = render(<UpdateAvailableBanner mode="wall" />);
        await new Promise((r) => setTimeout(r, 0));
        expect(ui.toJSON()).toBeNull();
    });

    it('hides the dashboard card while a wall is due, so the two never stack', async () => {
        mockGetAvailability.mockResolvedValue(blocked);
        const ui = render(<UpdateAvailableBanner />);
        await new Promise((r) => setTimeout(r, 0));
        expect(ui.queryByTestId('update-available-banner')).toBeNull();
        expect(ui.queryByTestId('update-required-wall')).toBeNull();
    });
});
