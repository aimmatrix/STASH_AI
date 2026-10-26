/**
 * __tests__/useSignupAccessDays.test.tsx
 *
 * The vNext Welcome and Save screens' "{days} days of Stash Pro free" line
 * (DECISIONS D15, D21) is shown only when the bundle flag is on AND the server
 * says free Pro is open for this device's store country; anything else says
 * nothing.
 *
 * The first describe runs the REAL hook, the REAL storefront lookup and the
 * REAL client against a stand-in server, with RevenueCat unconfigured exactly as
 * it is before sign-up (every call rejects), so what the Save screen shows on a
 * fresh install is what is asserted (GAP O-G02 / P-G03). The second describe
 * isolates the hook from the lookup.
 */
import { renderHook, waitFor } from '@testing-library/react-native';

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isAccessPilotEnabled: () => mockFlag }));

// RevenueCat before sign-up: unconfigured, every call rejects.
let mockStoreWorks = false;
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        getStorefront: () => (mockStoreWorks ? Promise.resolve({ countryCode: 'GB' }) : Promise.reject(new Error('There is no singleton instance. Configure first.'))),
        getOfferings: () => (mockStoreWorks
            ? Promise.resolve({ current: { monthly: { product: { currencyCode: 'GBP' } }, availablePackages: [] }, all: {} })
            : Promise.reject(new Error('There is no singleton instance. Configure first.'))),
    },
}));
jest.mock('../lib/subscription', () => ({
    withTimeout: <T,>(p: PromiseLike<T>) => Promise.resolve(p),
    getCurrentOffering: async () => {
        const { default: P } = jest.requireMock('react-native-purchases');
        const o = await P.getOfferings();
        return o.current;
    },
}));

let mockRegion: string | null = 'GB';
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: mockRegion }] }));

// The stand-in server: access_offer_open is open only for a pounds hint.
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

import { useSignupAccessDays } from '../hooks/useSignupAccessDays';

beforeEach(() => {
    mockFlag = true;
    mockStoreWorks = false;
    mockRegion = 'GB';
    mockRpc.mockReset();
    mockRpc.mockImplementation(async (fn: string, args: { p_currency: string | null }) => {
        if (fn !== 'access_offer_open') return { data: null, error: { code: 'x' } };
        return { data: { open: args.p_currency === 'GBP', grant_hours: 336 }, error: null };
    });
});

describe('before sign-up, with RevenueCat unconfigured (the real lookup)', () => {
    test('a UK device sees 14 days: the device region stands in for the store', async () => {
        const { result } = renderHook(() => useSignupAccessDays(true));
        await waitFor(() => expect(result.current).toBe(14));
        expect(mockRpc).toHaveBeenCalledWith('access_offer_open', { p_storefront: 'GBR', p_currency: 'GBP' });
    });

    test('a device outside the UK says nothing, and the server is asked with no currency', async () => {
        mockRegion = 'US';
        const { result } = renderHook(() => useSignupAccessDays(true));
        await waitFor(() => expect(mockRpc).toHaveBeenCalled());
        expect(result.current).toBeNull();
        expect(mockRpc).toHaveBeenCalledWith('access_offer_open', { p_storefront: null, p_currency: null });
    });

    test('an unreadable region says nothing', async () => {
        mockRegion = null;
        const { result } = renderHook(() => useSignupAccessDays(true));
        await waitFor(() => expect(mockRpc).toHaveBeenCalled());
        expect(result.current).toBeNull();
    });

    test('the store wins when it can answer (a returning device): its currency, not the region', async () => {
        mockStoreWorks = true;
        mockRegion = 'US';
        const { result } = renderHook(() => useSignupAccessDays(true));
        await waitFor(() => expect(result.current).toBe(14));
        expect(mockRpc).toHaveBeenCalledWith('access_offer_open', { p_storefront: 'GBR', p_currency: 'GBP' });
    });

    test('a closed pilot says nothing even for a UK device', async () => {
        mockRpc.mockResolvedValue({ data: { open: false, grant_hours: 336 }, error: null });
        const { result } = renderHook(() => useSignupAccessDays(true));
        await waitFor(() => expect(mockRpc).toHaveBeenCalled());
        expect(result.current).toBeNull();
    });
});

describe('the flag and the screen', () => {
    test('flag off or not on the Save screen: the server is never asked', () => {
        mockFlag = false;
        renderHook(() => useSignupAccessDays(true));
        mockFlag = true;
        renderHook(() => useSignupAccessDays(false));
        expect(mockRpc).not.toHaveBeenCalled();
    });
});
