// lib/preferredNameSync.ts
//
// Carries the optional onboarding name ("What should we call you?") from the
// guest plan draft to `profiles.nickname`, only after a NEW account's plan has
// saved. Storage is the existing nickname column, written only through the
// `set_nickname` RPC (nickname is not client-writable, and profiles upserts
// are always refused).
//
// Reliability model: the value is first parked under a per-user key
// (`pending_preferred_name_v1:<userId>`), then applied. A permanent refusal or
// a success clears it; a network failure keeps it, and
// `flushPendingPreferredName` (called when the profile is next read from the
// server) retries. Keying by user id means a pending name can never reach a
// different account on a shared device.
//
// Nothing here throws, and the name is never logged (only result codes).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { checkPreferredName, normalizePreferredName } from './preferredName';

export const PENDING_PREFERRED_NAME_PREFIX = 'pending_preferred_name_v1:';

export const pendingPreferredNameKey = (userId: string) => `${PENDING_PREFERRED_NAME_PREFIX}${userId}`;

interface PendingRecord {
    name: string;
    createdAt: string;
}

/** Codes the server will answer the same way every time: retrying cannot help. */
const PERMANENT_CODES = new Set(['invalid_length', 'invalid_chars', 'inappropriate', 'cooldown']);

async function readPending(userId: string): Promise<PendingRecord | null> {
    try {
        const raw = await AsyncStorage.getItem(pendingPreferredNameKey(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<PendingRecord> | null;
        if (!parsed || typeof parsed.name !== 'string') return null;
        return { name: parsed.name, createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '' };
    } catch {
        return null;
    }
}

async function clearPending(userId: string): Promise<void> {
    try { await AsyncStorage.removeItem(pendingPreferredNameKey(userId)); } catch { /* best-effort */ }
}

function logOutcome(outcome: string): void {
    try { if (__DEV__) console.warn(`[preferredNameSync] ${outcome}`); } catch { /* best-effort */ }
}

// One run per user at a time: a double tap, or the sign-in flush racing the
// post-save write, must produce one RPC.
const inFlight = new Map<string, Promise<boolean>>();

/** Applies the pending record for exactly this user. Resolves true only when it wrote a nickname. */
async function apply(userId: string): Promise<boolean> {
    const pending = await readPending(userId);
    if (!pending) return false;

    const checked = checkPreferredName(pending.name);
    if (!checked.ok || checked.value === '') {
        await clearPending(userId); // can never be valid
        return false;
    }

    // Never overwrite a name the account already has.
    let existing: string | null | undefined;
    try {
        const { data, error } = await supabase.from('profiles').select('nickname').eq('id', userId).maybeSingle();
        if (error) { logOutcome('profile read failed; kept for retry'); return false; }
        existing = (data as { nickname?: string | null } | null)?.nickname;
    } catch {
        logOutcome('profile read threw; kept for retry');
        return false;
    }
    if (normalizePreferredName(existing) !== '') {
        await clearPending(userId);
        return false;
    }

    // set_nickname acts as the CURRENT session user. If the account switched
    // since this record was parked (the sign-in flush and the profile read
    // above are both async), A's name would land on B. Verify immediately
    // before the RPC; on mismatch keep A's record for A's next session.
    // getSession reads local storage; getUser is a network call that returns
    // null on any fetch failure, so it must not decide identity here.
    try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.user?.id !== userId) {
            logOutcome('session is not this user; kept for retry');
            return false;
        }
    } catch {
        logOutcome('session read threw; kept for retry');
        return false;
    }

    try {
        const { data, error } = await supabase.rpc('set_nickname', { p_nickname: checked.value });
        if (error) { logOutcome('rpc error; kept for retry'); return false; }
        const res = (data ?? null) as { ok?: boolean; code?: string } | null;
        if (res?.ok === true) {
            await clearPending(userId);
            return true;
        }
        const code = res?.code ?? 'unknown';
        if (PERMANENT_CODES.has(code)) {
            logOutcome(`refused: ${code}`);
            await clearPending(userId);
            return false;
        }
        // unauthenticated, or anything unexpected: keep for retry.
        logOutcome(`not applied: ${code}`);
        return false;
    } catch {
        logOutcome('rpc threw; kept for retry');
        return false;
    }
}

/**
 * Applies and clears the pending name for `userId`, if any. Single-flight per
 * user. Never throws. Resolves true only when a nickname was written (so the
 * caller knows to refresh its profile).
 */
export function flushPendingPreferredName(userId: string): Promise<boolean> {
    if (!userId) return Promise.resolve(false);
    const running = inFlight.get(userId);
    if (running) return running;
    const run = apply(userId).catch(() => false).finally(() => { inFlight.delete(userId); });
    inFlight.set(userId, run);
    return run;
}

/**
 * Call after a NEW account's plan has saved. Parks the name under the user's
 * key FIRST (so an app kill right after cannot lose it) and resolves as soon
 * as that is done; applying it runs in the background and never delays the
 * caller. `onWritten` fires only if a nickname was actually written, so the
 * caller can refresh its profile. Never throws; a blank or invalid name is a
 * no-op. Resolves true when a record was parked.
 */
export async function savePreferredNameAfterSignup(
    userId: string,
    name: string | null | undefined,
    onWritten?: () => void,
): Promise<boolean> {
    try {
        if (!userId) return false;
        const checked = checkPreferredName(name);
        if (!checked.ok || checked.value === '') return false;
        const record: PendingRecord = { name: checked.value, createdAt: new Date().toISOString() };
        await AsyncStorage.setItem(pendingPreferredNameKey(userId), JSON.stringify(record));
        void flushPendingPreferredName(userId).then((wrote) => {
            if (wrote) { try { onWritten?.(); } catch { /* best-effort */ } }
        });
        return true;
    } catch {
        return false;
    }
}
