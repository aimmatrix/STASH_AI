// lib/locationService.ts
//
// Thin wrapper over expo-location for the Atlas Nearby feature. Deliberately
// small and defensive — this is called from the chat composer, so it must
// NEVER throw and must NEVER hang the send flow. Every failure path
// (permission denied, hardware error, timeout) resolves to `null` so callers
// can fall back to "no location" without a try/catch of their own.
//
// Kept import * as Location so jest can mock the whole module cleanly
// (see __tests__/locationService.test.ts).

import * as Location from 'expo-location';

const COORDS_TIMEOUT_MS = 8000;
// A cached fix no older than this can stand in for a fresh one. Nearby search
// biases a 3km circle — a 10-minute-old position is almost always still inside
// it, and far better than reporting "no location" while the pin is lit.
const LAST_KNOWN_MAX_AGE_MS = 10 * 60 * 1000;

export interface NearbyCoords {
    lat: number;
    lng: number;
}

/**
 * True when the app currently holds when-in-use (or always) foreground
 * location permission. Does NOT prompt — use getNearbyCoords() for that.
 */
export async function hasLocationPermission(): Promise<boolean> {
    try {
        const { status } = await Location.getForegroundPermissionsAsync();
        return status === Location.PermissionStatus.GRANTED;
    } catch {
        return false;
    }
}

/**
 * Resolves to the device's current coordinates for the Atlas Nearby feature,
 * or `null` if permission is undetermined-and-denied, previously denied,
 * unavailable, or the fetch times out. Requests when-in-use permission when
 * the current status is undetermined. Never throws.
 */
let pendingCoords: Promise<NearbyCoords | null> | null = null;

// Tapping the pin, warming location and sending immediately share one fix.
export function getNearbyCoords(): Promise<NearbyCoords | null> {
    if (!pendingCoords) {
        pendingCoords = resolveNearbyCoords().finally(() => { pendingCoords = null; });
    }
    return pendingCoords;
}

async function boundedPosition<T>(request: Promise<T>, timeoutMs: number): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            request.catch(() => null),
            new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function validCoords(coords: { latitude: number; longitude: number } | undefined): NearbyCoords | null {
    if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)
        || Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) return null;
    return { lat: coords.latitude, lng: coords.longitude };
}

async function resolveNearbyCoords(): Promise<NearbyCoords | null> {
    try {
        const { status: currentStatus } = await Location.getForegroundPermissionsAsync();
        let status = currentStatus;
        if (status === Location.PermissionStatus.UNDETERMINED) {
            const requested = await Location.requestForegroundPermissionsAsync();
            status = requested.status;
        }
        if (status !== Location.PermissionStatus.GRANTED) return null;

        const position = await boundedPosition(
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
            COORDS_TIMEOUT_MS,
        );
        const fresh = validCoords(position?.coords);
        if (fresh) return fresh;
        // A rejected GPS request needs the same fallback as a timeout. Bound
        // the cache lookup too, and never reuse unbounded session-old fixes.
        const cached = await boundedPosition(
            Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }),
            1000,
        );
        return validCoords(cached?.coords);
    } catch {
        return null;
    }
}
