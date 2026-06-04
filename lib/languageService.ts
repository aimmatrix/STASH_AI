import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from '../constants/i18n/languages';
import { supabase } from './supabase';

// Mirrors lib/regionService.ts: resolves the active UI language in priority order
//   user override (AsyncStorage) → profiles.language → device language → 'en'
// and publishes changes to subscribers (LanguageContext). Never throws.

export type LanguageSource = 'user_override' | 'server_profile' | 'device_locale' | 'default';

export interface ResolvedLanguage {
    code: LanguageCode;
    source: LanguageSource;
}

const USER_LANGUAGE_OVERRIDE_KEY = '@stashai:user_language_override';

let cachedLanguage: ResolvedLanguage | null = null;
const listeners = new Set<(l: ResolvedLanguage) => void>();

/** Normalize an arbitrary locale/language string to a supported LanguageCode or null. */
function normalizeLanguageCode(code: string | null | undefined): LanguageCode | null {
    if (!code) return null;
    // Accept full BCP-47 tags ("de-DE", "ar_EG") and bare codes; take the primary subtag.
    const primary = code.trim().toLowerCase().split(/[-_]/)[0];
    return isSupportedLanguage(primary) ? primary : null;
}

function publish(language: ResolvedLanguage): void {
    cachedLanguage = language;
    listeners.forEach((cb) => {
        try {
            cb(language);
        } catch {
            // One faulty subscriber should not block global language updates.
        }
    });
}

async function getUserOverride(): Promise<LanguageCode | null> {
    try {
        return normalizeLanguageCode(await AsyncStorage.getItem(USER_LANGUAGE_OVERRIDE_KEY));
    } catch {
        return null;
    }
}

async function getServerProfileLanguage(): Promise<LanguageCode | null> {
    try {
        // getSession() reads the cached session (no network round-trip); we only need user.id.
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) return null;

        const { data, error } = await supabase
            .from('profiles')
            .select('language')
            .eq('id', user.id)
            .maybeSingle();

        if (error) return null;
        return normalizeLanguageCode(data?.language);
    } catch {
        return null;
    }
}

function getDeviceLanguage(): LanguageCode | null {
    try {
        const locales = Localization.getLocales();
        for (const l of locales) {
            const code = normalizeLanguageCode(l?.languageCode ?? l?.languageTag);
            if (code) return code;
        }
        return null;
    } catch {
        return null;
    }
}

export async function resolveLanguage(): Promise<ResolvedLanguage> {
    try {
        const userOverride = await getUserOverride();
        if (userOverride) {
            const resolved: ResolvedLanguage = { code: userOverride, source: 'user_override' };
            publish(resolved);
            return resolved;
        }

        const serverProfile = await getServerProfileLanguage();
        if (serverProfile) {
            const resolved: ResolvedLanguage = { code: serverProfile, source: 'server_profile' };
            publish(resolved);
            return resolved;
        }

        const deviceLanguage = getDeviceLanguage();
        if (deviceLanguage) {
            const resolved: ResolvedLanguage = { code: deviceLanguage, source: 'device_locale' };
            publish(resolved);
            return resolved;
        }
    } catch {
        // Fall through to default. resolveLanguage must never throw.
    }

    const resolved: ResolvedLanguage = { code: DEFAULT_LANGUAGE, source: 'default' };
    publish(resolved);
    return resolved;
}

export async function setUserLanguageOverride(code: LanguageCode | null): Promise<void> {
    if (code && isSupportedLanguage(code)) {
        await AsyncStorage.setItem(USER_LANGUAGE_OVERRIDE_KEY, code);
        return;
    }
    await AsyncStorage.removeItem(USER_LANGUAGE_OVERRIDE_KEY);
}

export function getCachedLanguage(): ResolvedLanguage | null {
    return cachedLanguage;
}

export function onLanguageChange(cb: (l: ResolvedLanguage) => void): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}
