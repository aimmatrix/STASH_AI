import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { supabase } from './supabase';

export type RegionSource = 'user_override' | 'server_profile' | 'device_locale' | 'unknown';

export interface ResolvedRegion {
    code: string | null;
    isUk: boolean;
    source: RegionSource;
}

const USER_REGION_OVERRIDE_KEY = '@stashai:user_region_override';

let cachedRegion: ResolvedRegion | null = null;
const listeners = new Set<(r: ResolvedRegion) => void>();

function normalizeRegionCode(code: string | null | undefined): string | null {
    const trimmed = code?.trim();
    return trimmed ? trimmed.toUpperCase() : null;
}

function toResolvedRegion(code: string | null, source: RegionSource): ResolvedRegion {
    return {
        code,
        isUk: code === 'GB',
        source,
    };
}

function publish(region: ResolvedRegion): void {
    cachedRegion = region;
    listeners.forEach((cb) => {
        try {
            cb(region);
        } catch {
            // One faulty subscriber should not block global region updates.
        }
    });
}

async function getUserOverride(): Promise<string | null> {
    try {
        return normalizeRegionCode(await AsyncStorage.getItem(USER_REGION_OVERRIDE_KEY));
    } catch {
        return null;
    }
}

async function getServerProfileRegion(): Promise<string | null> {
    try {
        // getSession() reads the cached session (no network round-trip). resolveRegion
        // runs on every auth state change and currency change, so avoiding getUser()'s
        // server validation here removes a recurring RTT. We only need user.id.
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) return null;

        const { data, error } = await supabase
            .from('profiles')
            .select('region_code')
            .eq('id', user.id)
            .maybeSingle();

        if (error) return null;
        return normalizeRegionCode(data?.region_code);
    } catch {
        return null;
    }
}

function getDeviceLocaleRegion(): string | null {
    try {
        return normalizeRegionCode(Localization.getLocales()[0]?.regionCode);
    } catch {
        return null;
    }
}

export async function resolveRegion(): Promise<ResolvedRegion> {
    try {
        const userOverride = await getUserOverride();
        if (userOverride) {
            const resolved = toResolvedRegion(userOverride, 'user_override');
            publish(resolved);
            return resolved;
        }

        const serverProfile = await getServerProfileRegion();
        if (serverProfile) {
            const resolved = toResolvedRegion(serverProfile, 'server_profile');
            publish(resolved);
            return resolved;
        }

        const deviceLocale = getDeviceLocaleRegion();
        if (deviceLocale) {
            const resolved = toResolvedRegion(deviceLocale, 'device_locale');
            publish(resolved);
            return resolved;
        }
    } catch {
        // Fall through to unknown. resolveRegion must never throw.
    }

    const resolved = toResolvedRegion(null, 'unknown');
    publish(resolved);
    return resolved;
}

export async function setUserRegionOverride(code: string | null): Promise<void> {
    const normalized = normalizeRegionCode(code);
    if (normalized) {
        await AsyncStorage.setItem(USER_REGION_OVERRIDE_KEY, normalized);
        return;
    }
    await AsyncStorage.removeItem(USER_REGION_OVERRIDE_KEY);
}

export async function clearUserRegionOverride(): Promise<void> {
    await setUserRegionOverride(null);
}

export function getCachedRegion(): ResolvedRegion | null {
    return cachedRegion;
}

export function onRegionChange(cb: (r: ResolvedRegion) => void): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}
