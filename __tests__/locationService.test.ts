const mockGetForegroundPermissionsAsync = jest.fn();
const mockRequestForegroundPermissionsAsync = jest.fn();
const mockGetCurrentPositionAsync = jest.fn();
const mockGetLastKnownPositionAsync = jest.fn();

jest.mock('expo-location', () => ({
    PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
    Accuracy: { Balanced: 3 },
    getForegroundPermissionsAsync: (...args: unknown[]) => mockGetForegroundPermissionsAsync(...args),
    requestForegroundPermissionsAsync: (...args: unknown[]) => mockRequestForegroundPermissionsAsync(...args),
    getCurrentPositionAsync: (...args: unknown[]) => mockGetCurrentPositionAsync(...args),
    getLastKnownPositionAsync: (...args: unknown[]) => mockGetLastKnownPositionAsync(...args),
}));

import { getNearbyCoords, hasLocationPermission } from '../lib/locationService';

describe('getNearbyCoords', () => {
    beforeEach(() => {
        jest.resetAllMocks();
    });

    it('resolves to coords when permission is already granted', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockResolvedValue({
            coords: { latitude: 51.5, longitude: -0.12 },
        });

        const result = await getNearbyCoords();
        expect(result).toEqual({ lat: 51.5, lng: -0.12 });
        expect(mockRequestForegroundPermissionsAsync).not.toHaveBeenCalled();
    });

    it('requests permission when undetermined, then resolves to coords on grant', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
        mockRequestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockResolvedValue({
            coords: { latitude: 40.7, longitude: -74.0 },
        });

        const result = await getNearbyCoords();
        expect(result).toEqual({ lat: 40.7, lng: -74.0 });
        expect(mockRequestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    });

    it('resolves to null when permission is denied (already denied)', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });

        const result = await getNearbyCoords();
        expect(result).toBeNull();
        expect(mockGetCurrentPositionAsync).not.toHaveBeenCalled();
    });

    it('resolves to null when the user denies the permission prompt', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
        mockRequestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });

        const result = await getNearbyCoords();
        expect(result).toBeNull();
        expect(mockGetCurrentPositionAsync).not.toHaveBeenCalled();
    });

    it('resolves to null when getCurrentPositionAsync throws', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockRejectedValue(new Error('GPS hardware error'));

        const result = await getNearbyCoords();
        expect(result).toBeNull();
    });

    it('uses the cached fix when GPS rejects instead of claiming no location', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockRejectedValue(new Error('GPS unavailable'));
        mockGetLastKnownPositionAsync.mockResolvedValue({ coords: { latitude: 51.5, longitude: -0.12 } });
        expect(await getNearbyCoords()).toEqual({ lat: 51.5, lng: -0.12 });
        expect(mockGetLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 600000 });
    });

    it('shares an in-flight permission/fix request between a pin tap and send', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
        mockRequestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 51.5, longitude: -0.12 } });
        const tap = getNearbyCoords();
        const send = getNearbyCoords();
        expect(tap).toBe(send);
        await expect(send).resolves.toEqual({ lat: 51.5, lng: -0.12 });
        expect(mockRequestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
        expect(mockGetCurrentPositionAsync).toHaveBeenCalledTimes(1);
    });

    it.each([[NaN, 0], [91, 0], [0, Infinity], [0, 181]])('rejects invalid coords %s,%s', async (latitude, longitude) => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockResolvedValue({ coords: { latitude, longitude } });
        mockGetLastKnownPositionAsync.mockResolvedValue(null);
        expect(await getNearbyCoords()).toBeNull();
    });

    it('bounds a hung cache lookup and clears completed timers', async () => {
        jest.useFakeTimers();
        try {
            mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
            mockGetCurrentPositionAsync.mockRejectedValue(new Error('GPS unavailable'));
            mockGetLastKnownPositionAsync.mockImplementation(() => new Promise(() => {}));
            const request = getNearbyCoords();
            await jest.advanceTimersByTimeAsync(1000);
            expect(await request).toBeNull();
            expect(jest.getTimerCount()).toBe(0);
        } finally { jest.useRealTimers(); }
    });

    it('resolves to null when getForegroundPermissionsAsync itself throws', async () => {
        mockGetForegroundPermissionsAsync.mockRejectedValue(new Error('native module unavailable'));

        const result = await getNearbyCoords();
        expect(result).toBeNull();
    });

    it('resolves to null when the fetch times out and no last-known position exists', async () => {
        jest.useFakeTimers();
        try {
            mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
            mockGetCurrentPositionAsync.mockImplementation(() => new Promise(() => { /* never resolves */ }));
            mockGetLastKnownPositionAsync.mockResolvedValue(null);

            const promise = getNearbyCoords();
            await jest.advanceTimersByTimeAsync(8000);
            const result = await promise;
            expect(result).toBeNull();
            expect(mockGetLastKnownPositionAsync).toHaveBeenCalledTimes(1);
        } finally {
            jest.useRealTimers();
        }
    });

    it('falls back to the last-known position when the fresh fetch times out', async () => {
        jest.useFakeTimers();
        try {
            mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
            mockGetCurrentPositionAsync.mockImplementation(() => new Promise(() => { /* never resolves */ }));
            mockGetLastKnownPositionAsync.mockResolvedValue({
                coords: { latitude: 51.5, longitude: -0.12 },
            });

            const promise = getNearbyCoords();
            await jest.advanceTimersByTimeAsync(8000);
            const result = await promise;
            expect(result).toEqual({ lat: 51.5, lng: -0.12 });
        } finally {
            jest.useRealTimers();
        }
    });

    it('does not consult the last-known position when the fresh fetch succeeds', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        mockGetCurrentPositionAsync.mockResolvedValue({
            coords: { latitude: 48.85, longitude: 2.35 },
        });

        const result = await getNearbyCoords();
        expect(result).toEqual({ lat: 48.85, lng: 2.35 });
        expect(mockGetLastKnownPositionAsync).not.toHaveBeenCalled();
    });
});

describe('hasLocationPermission', () => {
    beforeEach(() => {
        jest.resetAllMocks();
    });

    it('returns true when permission is granted', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
        expect(await hasLocationPermission()).toBe(true);
    });

    it('returns false when permission is not granted', async () => {
        mockGetForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
        expect(await hasLocationPermission()).toBe(false);
    });

    it('returns false when the check throws', async () => {
        mockGetForegroundPermissionsAsync.mockRejectedValue(new Error('boom'));
        expect(await hasLocationPermission()).toBe(false);
    });
});
