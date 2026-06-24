// lib/inviteRedeem.ts
//
// Bridges a hand-entered onboarding invite code that is NOT a referral code —
// i.e. a shared-goal or split-bill invite — across the signup boundary. The
// OnboardingFlow "Have an invite code?" field stashes {kind, code} here once it
// recognises one; the post-onboarding router (app/(auth)/onboarding.tsx) pops it
// and pushes the matching join screen, so a brand-new user lands on the goal/
// bill preview with an Accept/Join button instead of losing the invite.
//
// Referral codes keep using lib/referral's capture + redeem-on-activation flow;
// this module only carries goal/split routes.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const PENDING_ONBOARDING_INVITE_KEY = 'pending:onboarding_invite';

export type OnboardingInviteKind = 'goal' | 'split';

const CODE_RE = /^[A-Z0-9]{4,16}$/;

/** Stash a recognised goal/split invite for routing after onboarding completes. */
export async function stashOnboardingInvite(kind: OnboardingInviteKind, code: string): Promise<void> {
    const clean = (code ?? '').trim().toUpperCase();
    if (!CODE_RE.test(clean)) return;
    try {
        await AsyncStorage.setItem(PENDING_ONBOARDING_INVITE_KEY, JSON.stringify({ kind, code: clean }));
    } catch { /* best-effort */ }
}

/** Clear any stashed onboarding invite (code changed / became invalid). */
export async function clearOnboardingInvite(): Promise<void> {
    try { await AsyncStorage.removeItem(PENDING_ONBOARDING_INVITE_KEY); } catch { /* best-effort */ }
}

/**
 * Pop the stashed onboarding invite and return the in-app route to push, or
 * null. Always clears the key so a code is only auto-opened once.
 */
export async function takePendingOnboardingInviteRoute(): Promise<string | null> {
    let raw: string | null = null;
    try { raw = await AsyncStorage.getItem(PENDING_ONBOARDING_INVITE_KEY); } catch { /* noop */ }
    await clearOnboardingInvite();
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as { kind?: string; code?: string };
        const clean = (parsed.code ?? '').toUpperCase();
        if (!CODE_RE.test(clean)) return null;
        if (parsed.kind === 'goal') return `/join-goal/${clean}`;
        if (parsed.kind === 'split') return `/join-split/${clean}`;
    } catch { /* noop */ }
    return null;
}
