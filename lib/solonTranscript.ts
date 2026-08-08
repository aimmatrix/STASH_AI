// lib/solonTranscript.ts
// Persisted transcripts for past Solon voice calls, shown on
// app/solon-transcripts.tsx. AsyncStorage-backed, capped at the
// MAX_SAVED_TRANSCRIPTS most-recent calls.
//
// Keyed PER-USER (falls back to a shared anon bucket when no session is
// available) — a single bare key would leak the PREVIOUS account's call
// transcripts (which can contain real financial figures) to the NEXT
// signed-in user on a shared device, the same class of bug documented in
// env_root_provider_survives_signout.
//
// The optional per-turn `suggestions` field is forward-compatibility for
// shop-check (live product links during a call) — nothing on main writes it
// yet; the history screen renders the links whenever a turn carries them.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import type { ShopSuggestion } from './solon/shopLinks';

export interface SolonTranscriptTurn {
    role: 'user' | 'solon';
    text: string;
    at: number;
    suggestions?: ShopSuggestion[];
}

export interface SolonCallTranscript {
    id: string;
    startedAt: number;
    endedAt: number;
    turns: SolonTranscriptTurn[];
}

/** Most-recent calls kept on device; older ones are dropped on save. */
export const MAX_SAVED_TRANSCRIPTS = 10;

const STORAGE_KEY_PREFIX = '@solon_call_transcripts_v1';

/**
 * Prepend `t` to `list` (newest first) and cap at `cap` entries. PURE — no
 * storage I/O — so tests can exercise prepend-order / capping / round-trip
 * shape without touching AsyncStorage.
 */
export function appendTranscriptToList(
    list: SolonCallTranscript[],
    t: SolonCallTranscript,
    cap: number = MAX_SAVED_TRANSCRIPTS,
): SolonCallTranscript[] {
    const next = [t, ...list];
    return cap > 0 ? next.slice(0, cap) : [];
}

/**
 * Best-effort per-user storage key; falls back to a shared anon bucket.
 * Uses getSession() (a local, synchronous-ish read of the persisted session)
 * rather than getUser() (a network round-trip to the auth server) — this key
 * is derived on every save/list call, including from handleEndCall right
 * before navigation, so it must never add real network latency or bucket a
 * transcript inconsistently just because the network is slow/offline.
 */
async function storageKey(): Promise<string> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        const userId = session?.user?.id;
        return userId ? `${STORAGE_KEY_PREFIX}:${userId}` : `${STORAGE_KEY_PREFIX}:anon`;
    } catch {
        return `${STORAGE_KEY_PREFIX}:anon`;
    }
}

async function readList(key: string): Promise<SolonCallTranscript[]> {
    try {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as SolonCallTranscript[]) : [];
    } catch {
        // Corrupt / missing storage never blocks the call teardown or the screen.
        return [];
    }
}

/**
 * Persist a finished call's transcript, prepending and capping the saved
 * list. Fire-and-forget from the caller's perspective — never throws.
 */
export async function saveCallTranscript(t: SolonCallTranscript): Promise<void> {
    try {
        const key = await storageKey();
        const existing = await readList(key);
        const next = appendTranscriptToList(existing, t);
        await AsyncStorage.setItem(key, JSON.stringify(next));
    } catch {
        // Losing a transcript is never worth surfacing an error to the user.
    }
}

/** List saved transcripts, newest first. Corrupt/missing storage → []. Never throws. */
export async function listCallTranscripts(): Promise<SolonCallTranscript[]> {
    try {
        const key = await storageKey();
        return await readList(key);
    } catch {
        return [];
    }
}
