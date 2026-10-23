/**
 * __tests__/useSignupAccessDays.test.tsx
 *
 * The vNext Save screen's "New accounts get {days} days of Stash Pro free" line
 * (DECISIONS D15) is shown only when the bundle flag is on AND the server says
 * free Pro is open for this store country; anything else says nothing.
 */
import { renderHook, waitFor } from '@testing-library/react-native';

let mockFlag = true;
const mockFetch = jest.fn();
jest.mock('../lib/featureFlags', () => ({ isAccessPilotEnabled: () => mockFlag }));
jest.mock('../lib/access/accessClient', () => ({ fetchSignupAccessHours: (...a: unknown[]) => mockFetch(...a) }));
jest.mock('../lib/access/storefront', () => ({ loadStorefrontHint: async () => ({ storefront: 'GBR', currency: 'GBP' }) }));

import { useSignupAccessDays } from '../hooks/useSignupAccessDays';

beforeEach(() => { mockFlag = true; mockFetch.mockReset(); });

test('open on the server: the policy length in days, asked with the device storefront', async () => {
    mockFetch.mockResolvedValue(336);
    const { result } = renderHook(() => useSignupAccessDays(true));
    await waitFor(() => expect(result.current).toBe(14));
    expect(mockFetch).toHaveBeenCalledWith({ storefront: 'GBR', currency: 'GBP' });
});

test('closed, offline or unknown: nothing to show', async () => {
    mockFetch.mockResolvedValue(null);
    const { result } = renderHook(() => useSignupAccessDays(true));
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(result.current).toBeNull();
});

test('flag off or not on the Save screen: the server is never asked', () => {
    mockFlag = false;
    renderHook(() => useSignupAccessDays(true));
    mockFlag = true;
    renderHook(() => useSignupAccessDays(false));
    expect(mockFetch).not.toHaveBeenCalled();
});
