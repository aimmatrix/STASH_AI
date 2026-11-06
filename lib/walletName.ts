// lib/walletName.ts
//
// Custom display name for the manual money balance ("Wallet" by default).
// Users tracking a real bank by hand can name it (components/BankNameSheet.tsx)
// and the name replaces the hardcoded "Wallet" label across the UI.
//
// Storage — graceful degradation while the wallet_display_name migration
// (supabase/migrations/20260827000000_wallet_display_name.sql) is unapplied:
//   • reads try profiles.wallet_display_name first, then fall back to
//     AsyncStorage; a non-null profile value always wins over the local copy.
//   • writes always land in AsyncStorage (instant local cache + offline/
//     pre-migration fallback) and then ATTEMPT the profiles update; a failed
//     profile write (missing column, missing grant, offline) is swallowed —
//     the name still works on this device and syncs up on a later save.
//
// A module-level cache + subscriber set (same shape as
// lib/i18n/translationStore.ts) lets every mounted label re-render the moment
// the user saves a name, via the useWalletDisplayName() hook below.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { translateUiString } from './i18n/translationStore';

export const WALLET_NAME_MAX_LENGTH = 40;

const nameStorageKey = (userId: string) => `wallet_display_name_${userId}`;
const promptSeenStorageKey = (userId: string) => `wallet_name_prompt_seen_${userId}`;

// ── Module cache (per signed-in user) ────────────────────────────────────────

let cachedUserId: string | null = null;
let cachedName: string | null = null;
let loadInFlight: Promise<string | null> | null = null;
let loadInFlightUserId: string | null = null;
const listeners = new Set<() => void>();

function emit(): void {
    listeners.forEach((cb) => {
        try { cb(); } catch { /* one bad subscriber shouldn't block the rest */ }
    });
}

function setCache(userId: string, name: string | null): void {
    cachedUserId = userId;
    cachedName = name;
    emit();
}

/** Test-only: reset the module cache between cases. */
export function __resetWalletNameCacheForTests(): void {
    cachedUserId = null;
    cachedName = null;
    loadInFlight = null;
    loadInFlightUserId = null;
    listeners.clear();
}

// ── Core get/set ─────────────────────────────────────────────────────────────

/** Trim + cap; empty/whitespace-only → null (meaning "no custom name"). */
export function normalizeWalletName(raw: string | null | undefined): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().slice(0, WALLET_NAME_MAX_LENGTH).trim();
    return trimmed.length > 0 ? trimmed : null;
}

/**
 * The label to show for the manual balance: the user's custom name, or the
 * translated "Wallet" fallback. Accepts either a profile row (so callers that
 * already fetched profiles can pass it straight in) or a bare name string.
 */
export function getWalletDisplayName(
    profileOrName: { wallet_display_name?: string | null } | string | null | undefined,
): string {
    const raw = typeof profileOrName === 'string'
        ? profileOrName
        : profileOrName?.wallet_display_name;
    return normalizeWalletName(raw) ?? translateUiString('Wallet');
}

/**
 * Load the saved name: profile first, AsyncStorage fallback. A non-null
 * profile value is preferred when both exist. Errors on either side (e.g. the
 * migration not yet applied → unknown-column error) degrade to the other
 * source rather than throwing.
 */
export async function loadWalletName(userId: string): Promise<string | null> {
    // This phone's copy first, so the label is right from the first paint: waiting
    // for the network showed "Wallet" and then shoved the balance beside it sideways.
    // The profile below still has the last word.
    let localName: string | null = null;
    try {
        localName = normalizeWalletName(await AsyncStorage.getItem(nameStorageKey(userId)));
    } catch {
        localName = null;
    }
    if (localName !== null) setCache(userId, localName);

    let profileName: string | null = null;
    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('wallet_display_name')
            .eq('id', userId)
            .maybeSingle();
        if (!error) profileName = normalizeWalletName(data?.wallet_display_name);
    } catch {
        // Column missing pre-migration / offline — fall through to local.
    }
    if (profileName !== null) {
        setCache(userId, profileName);
        if (profileName !== localName) AsyncStorage.setItem(nameStorageKey(userId), profileName).catch(() => {});
        return profileName;
    }
    setCache(userId, localName);
    return localName;
}

/**
 * Save the name. AsyncStorage write is unconditional (local cache + fallback);
 * the profiles update is attempted and its failure swallowed — see module doc.
 * Returns whether the server accepted it (informational; callers don't need
 * to branch on it).
 */
export async function saveWalletName(
    userId: string,
    name: string,
): Promise<{ savedToProfile: boolean; name: string | null }> {
    const normalized = normalizeWalletName(name);
    try {
        if (normalized === null) {
            await AsyncStorage.removeItem(nameStorageKey(userId));
        } else {
            await AsyncStorage.setItem(nameStorageKey(userId), normalized);
        }
    } catch {
        // Local cache is best-effort; the profile write below may still land.
    }
    setCache(userId, normalized);

    let savedToProfile = false;
    try {
        const { error } = await supabase
            .from('profiles')
            .update({ wallet_display_name: normalized })
            .eq('id', userId);
        savedToProfile = !error;
    } catch {
        savedToProfile = false;
    }
    return { savedToProfile, name: normalized };
}

// ── One-time prompt flag (BankNameSheet on the dashboard) ────────────────────

export async function hasSeenWalletNamePrompt(userId: string): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(promptSeenStorageKey(userId))) === '1';
    } catch {
        // Unreadable flag → treat as seen so a storage failure can never nag.
        return true;
    }
}

export async function markWalletNamePromptSeen(userId: string): Promise<void> {
    try {
        await AsyncStorage.setItem(promptSeenStorageKey(userId), '1');
    } catch {
        // Best-effort; worst case the prompt re-offers next launch.
    }
}

/** True when the one-time sheet is still due: never seen AND no name saved. */
export async function shouldPromptForWalletName(userId: string): Promise<boolean> {
    if (await hasSeenWalletNamePrompt(userId)) return false;
    return (await loadWalletName(userId)) === null;
}

// ── React hook ───────────────────────────────────────────────────────────────

function subscribe(cb: () => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}

/**
 * The current user's custom wallet name (null = none / still loading).
 * Kicks off a load on first use and re-renders every subscriber when
 * saveWalletName() lands, so the label updates app-wide immediately.
 * Pass through getWalletDisplayName() for the rendered label.
 */
export function useWalletDisplayName(userId: string | null | undefined): string | null {
    const name = useSyncExternalStore(
        subscribe,
        () => (userId && cachedUserId === userId ? cachedName : null),
    );
    useEffect(() => {
        if (!userId) return;
        if (cachedUserId === userId) return; // already loaded for this user
        if (loadInFlight && loadInFlightUserId === userId) return; // load already running
        loadInFlightUserId = userId;
        loadInFlight = loadWalletName(userId).finally(() => {
            loadInFlight = null;
            loadInFlightUserId = null;
        });
    }, [userId]);
    return name;
}
