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
export async function getNearbyCoords(): Promise<NearbyCoords | null> {
    try {
        const { status: currentStatus } = await Location.getForegroundPermissionsAsync();
        let status = currentStatus;
        if (status === Location.PermissionStatus.UNDETERMINED) {
            const requested = await Location.requestForegroundPermissionsAsync();
            status = requested.status;
        }
        if (status !== Location.PermissionStatus.GRANTED) return null;

        const position = await Promise.race([
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), COORDS_TIMEOUT_MS)),
        ]);
        // A cold GPS fix indoors routinely blows the 8s cap. Permission is
        // GRANTED at this point, so "no coords" would be a lie the server can
        // only relay as "share your location" — fall back to the OS's cached
        // last-known position before giving up.
        const coords = position?.coords
            ?? (await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }))?.coords;
        if (!coords) return null;

        const { latitude, longitude } = coords;
        if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
        return { lat: latitude, lng: longitude };
    } catch {
        return null;
    }
}
