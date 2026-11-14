import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { setActiveTheme } from './applyTheme';
import type { ThemeId } from './themeColors';

// The chosen colour theme: device-local, like the safe-to-spend colour. Stash is
// the default and the only theme anyone gets without choosing.

const STORAGE_KEY = 'app_color_theme';
/** First paint waits on this read, so a stalled read must not hold the app. */
const LOAD_TIMEOUT_MS = 1000;
/**
 * A stored theme that lands after the cap is still applied, but only up to this
 * long after the read began. Applying it remounts the app, which would wipe what
 * someone has started typing (login email, chat draft); past this the session
 * stays on the default and the next launch picks the stored theme up.
 */
const LATE_APPLY_LIMIT_MS = 3000;

export const THEMES: readonly { id: ThemeId; label: string }[] = [
    { id: 'stash', label: 'Stash' },
    { id: 'white', label: 'White' },
    { id: 'black', label: 'Black' },
];

/** Themes launch in a store build. An OTA reaching this binary or older stays on Stash. */
const LAST_VERSION_WITHOUT_THEMES = '2.3.5';

// Not lib/appUpdate's compareVersions: this file loads at startup and that one
// pulls native modules in with it. Anything unparsable ranks NaN, so stays on Stash.
const versionRank = (version: string) => {
    const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
    return major * 1_000_000 + minor * 1_000 + patch;
};

/** False on older binaries: no picker, and no storage read before first paint. */
export function themesAvailable(): boolean {
    if (__DEV__) return true;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Application = require('expo-application') as typeof import('expo-application');
        const version = Application.nativeApplicationVersion;
        return !!version && versionRank(version) > versionRank(LAST_VERSION_WITHOUT_THEMES);
    } catch {
        return false;
    }
}

const isThemeId = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);

let current: ThemeId = 'stash';
let ready = false;
/** The user picked a theme this session, so a stored value read late must not undo it. */
let chosen = false;
let loading: Promise<ThemeId> | null = null;
const listeners = new Set<() => void>();

function publish(next: ThemeId) {
    current = next;
    setActiveTheme(next);
    listeners.forEach((cb) => cb());
}

export function loadAppTheme(): Promise<ThemeId> {
    if (ready) return Promise.resolve(current);
    if (!themesAvailable()) {
        ready = true;
        listeners.forEach((cb) => cb());
        return Promise.resolve(current);
    }
    if (!loading) {
        loading = (async () => {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const startedAt = Date.now();
            // A failed read stays on the default: it must never block the app.
            const read = Promise.resolve().then(() => AsyncStorage.getItem(STORAGE_KEY)).then(
                (v) => (isThemeId(v) ? v : null),
                () => null,
            );
            const late = Symbol('late');
            const stored = await Promise.race([
                read,
                new Promise<typeof late>((resolve) => { timer = setTimeout(() => resolve(late), LOAD_TIMEOUT_MS); }),
            ]);
            clearTimeout(timer);
            if (stored === late) {
                // First paint went ahead on Stash. When the read lands soon after,
                // apply it like a theme change rather than leave this session on
                // Stash. Later than LATE_APPLY_LIMIT_MS from the start it would
                // remount the app under someone mid-typing, so it waits for the
                // next launch.
                void read.then((next) => {
                    if (Date.now() - startedAt > LATE_APPLY_LIMIT_MS) return;
                    if (next && !chosen && next !== current) publish(next);
                });
            } else if (stored && !chosen) {
                current = stored;
                setActiveTheme(stored);
            }
            ready = true;
            loading = null;
            listeners.forEach((cb) => cb());
            return current;
        })();
    }
    return loading;
}

export async function setAppTheme(next: ThemeId): Promise<void> {
    chosen = true;
    ready = true;
    publish(next);
    try {
        if (next === 'stash') await AsyncStorage.removeItem(STORAGE_KEY);
        else await AsyncStorage.setItem(STORAGE_KEY, next);
    } catch {
        // The in-memory value still drives this session.
    }
}

const subscribe = (cb: () => void) => {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
};

export function getAppTheme(): ThemeId {
    return current;
}

/** The chosen theme, live. */
export function useAppTheme(): ThemeId {
    return useSyncExternalStore(subscribe, getAppTheme, getAppTheme);
}

/** False until the stored theme has been read, so the app can hold first paint. */
export function useAppThemeReady(): boolean {
    return useSyncExternalStore(subscribe, () => ready, () => ready);
}

/** Test-only: back to a fresh launch. */
export function __resetAppTheme(): void {
    if (process.env.NODE_ENV !== 'test') return;
    current = 'stash';
    ready = false;
    chosen = false;
    loading = null;
    listeners.clear();
    setActiveTheme('stash');
}

// Start the read at bundle load so it is done before the splash finishes.
if (process.env.NODE_ENV !== 'test') void loadAppTheme();
