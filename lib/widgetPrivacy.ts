// lib/widgetPrivacy.ts — "Private widgets": keep today's money off the glance.
//
// Not everyone wants whoever picks up their phone to read their safe-to-spend
// figure off the Home Screen. With this preference ON, the widget masks every
// MONEY figure (safe to spend, per-account pages, bill amounts) as •••• and shows "Tap to
// reveal". Non-money metrics — the next bill's date, the streak, the health
// score — stay visible: hiding when a bill lands is misinformation, not privacy.
//
// Revealing is authentication-gated and TIME-BOXED. A reveal window is granted
// for WIDGET_REVEAL_SECONDS whenever the user proves it's them:
//   • they tap a masked widget → stashai://widget-reveal → Face ID → back home.
// The window is a single epoch-seconds value under WIDGET_REVEAL_KEY in the
// App Group; the Swift side (targets/widget/index.swift) builds a two-entry
// timeline from it — revealed now, masked again at the deadline — so the
// widget re-hides itself on WidgetKit's clock with no app involvement.
//
// What iOS does NOT offer: a device-unlock event a widget or a suspended app
// could hear. So "unlock the phone → see it briefly" is approximated by
// "authenticate in Stash → see it briefly". The Lock Screen additionally
// honours the system's own redaction (.privacySensitive in Swift) when the
// user turns off Settings → Face ID & Passcode → Lock Screen Widgets.
//
// This module must not import lib/widgetSnapshot (it is imported BY it).

import { clearOwnerAuthentication, ownerJustAuthenticated } from './ownerAuthentication';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { ExtensionStorage } from '@bacons/apple-targets';

/** AsyncStorage key for the user preference. '1' = private, anything else = off. */
export const WIDGET_PRIVATE_MODE_KEY = 'widget_private_mode';
/** App Group key holding the reveal deadline as epoch SECONDS (a string —
 *  ExtensionStorage stores strings via setString, which Swift reads back with
 *  string(forKey:); same contract as the snapshot itself). */
export const WIDGET_REVEAL_KEY = 'widget_reveal_until_v1';
/** How long a granted reveal keeps the money visible on the widget. */
export const WIDGET_REVEAL_SECONDS = 10;

// Mirrors lib/widgetSnapshot.ts — redeclared so this module stays import-free
// of it (a jest source assertion keeps the three literals in sync).
const WIDGET_APP_GROUP = 'group.com.ammadd04.stashai';
const WIDGET_KIND = 'StashWidget';

let revealGeneration = 0;
const listeners = new Set<(enabled: boolean) => void>();

/** Private by default; an explicit saved opt-out remains respected. */
export async function getWidgetPrivateMode(): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(WIDGET_PRIVATE_MODE_KEY)) !== '0';
    } catch {
        return true;
    }
}

/** Persist the preference and notify subscribers. The caller re-writes the
 *  snapshot (refreshWidgetSnapshot) so the flag reaches the widget now. Any
 *  change drops authentication and the live reveal window. */
export async function setWidgetPrivateMode(enabled: boolean): Promise<void> {
    clearWidgetReveal();
    // Do not report success while the persisted preference still exposes money.
    // The caller restores the switch and displays an error if storage fails.
    await AsyncStorage.setItem(WIDGET_PRIVATE_MODE_KEY, enabled ? '1' : '0');
    listeners.forEach((cb) => { try { cb(enabled); } catch { /* one bad subscriber */ } });
}

export function onWidgetPrivateModeChange(cb: (enabled: boolean) => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}

/**
 * Open a reveal window: the widget shows real money for WIDGET_REVEAL_SECONDS,
 * then masks itself again. iOS only; no-op unless private mode is on (a window
 * with nothing to gate would still cost a WidgetKit reload). Returns whether a
 * window was written.
 */
export async function grantWidgetReveal(now: number = Date.now()): Promise<boolean> {
    if (Platform.OS !== 'ios' || !ownerJustAuthenticated()) return false;
    const generation = revealGeneration;
    if (!(await getWidgetPrivateMode()) || generation !== revealGeneration || !ownerJustAuthenticated()) return false;
    try {
        const until = Math.floor(now / 1000) + WIDGET_REVEAL_SECONDS;
        new ExtensionStorage(WIDGET_APP_GROUP).set(WIDGET_REVEAL_KEY, String(until));
        ExtensionStorage.reloadWidget(WIDGET_KIND);
        return true;
    } catch {
        return false;
    }
}

/** Drop the reveal deadline (sign-out, mode turned off). Callers that also
 *  rewrite or remove the snapshot own the reload; this reloads only when asked. */
export function clearWidgetReveal(reload = true): void {
    revealGeneration++;
    clearOwnerAuthentication();
    if (Platform.OS !== 'ios') return;
    try {
        new ExtensionStorage(WIDGET_APP_GROUP).remove(WIDGET_REVEAL_KEY);
        if (reload) ExtensionStorage.reloadWidget(WIDGET_KIND);
    } catch { /* best-effort */ }
}
