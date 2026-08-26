// lib/onboardingDraft.ts
//
// The onboarding draft: everything a not-yet-signed-up user has typed, held
// on-device until they create an account. Replaces the raw
// 'onboarding_saved_state_v2' blob, which had two defects the deferred-auth
// flow turns from theoretical into real:
//
//   1. It was not user-namespaced — user A abandons mid-flow, user B signs in
//      on the same device, B inherits A's answers. The v3 envelope carries
//      `ownerUserId`; a draft owned by someone else is never restored.
//   2. It stored a raw stepIndex. Under a reordered, branching step list an
//      old index points at an arbitrary wrong step — potentially a post-auth
//      step with no session. v3 stores the step ID; unknown ids fall back
//      to step 0. v2 blobs are deleted, never translated.
//
// AsyncStorage only (no MMKV in this repo). All functions are best-effort:
// a storage failure must never take down onboarding.

import AsyncStorage from '@react-native-async-storage/async-storage';

const DRAFT_KEY = 'onboarding_draft_v3';
const LEGACY_V2_KEY = 'onboarding_saved_state_v2';

export type DraftEnvelope = {
    version: 3;
    /** null = anonymous (pre-signup); set when a signed-in user resumes. */
    ownerUserId: string | null;
    /** Step ID, never an index — survives reorders. */
    stepId: string;
    updatedAt: string;
    /** formData snapshot; Date fields serialized as ISO strings. */
    data: Record<string, unknown>;
};

/**
 * Read the draft for the current identity. Returns null when there is no
 * draft, the draft is corrupt, or the draft belongs to a DIFFERENT signed-in
 * user (never leak one account's answers into another's flow). An anonymous
 * draft is readable by anyone — claimDraft() binds it on sign-up.
 */
export async function readDraft(currentUserId: string | null): Promise<DraftEnvelope | null> {
    try {
        const raw = await AsyncStorage.getItem(DRAFT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as DraftEnvelope;
        if (parsed?.version !== 3 || typeof parsed.stepId !== 'string') return null;
        if (parsed.ownerUserId !== null && parsed.ownerUserId !== currentUserId) return null;
        return parsed;
    } catch {
        return null;
    }
}

export async function writeDraft(envelope: DraftEnvelope): Promise<void> {
    try {
        await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(envelope));
    } catch {
        /* best-effort */
    }
}

/** The returning-user discard: called whenever answers must never persist. */
export async function clearDraft(): Promise<void> {
    try {
        await AsyncStorage.removeItem(DRAFT_KEY);
    } catch {
        /* best-effort */
    }
}

/**
 * Bind an anonymous draft to the user who just signed up, so a later
 * different-account sign-in on this device can't restore it.
 */
export async function claimDraft(userId: string): Promise<void> {
    try {
        const raw = await AsyncStorage.getItem(DRAFT_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as DraftEnvelope;
        if (parsed?.version !== 3) return;
        if (parsed.ownerUserId !== null && parsed.ownerUserId !== userId) return;
        parsed.ownerUserId = userId;
        await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(parsed));
    } catch {
        /* best-effort */
    }
}

/**
 * Delete any v2 blob. Deliberately NOT a migration: the v2 stepIndex is
 * meaningless under the v5 step order, and translating half a payload is
 * worse than asking the (rare) mid-flow upgrader three questions again.
 */
export async function migrateV2Draft(): Promise<void> {
    try {
        await AsyncStorage.removeItem(LEGACY_V2_KEY);
    } catch {
        /* best-effort */
    }
}
