/**
 * Who sees the full-screen, non-dismissable username form (D17, 2026-09-23).
 *
 * The gate exists for the LEGACY cohort: accounts that finished onboarding
 * before the username step was added (2026-05-18). The plan flow never asks
 * for a username, so without the cutoff every new plan-flow sign-up hit the
 * form right after onboarding (4 of 7 recent completions had no username).
 */
export const USERNAME_GATE_CUTOFF = '2026-05-18T00:00:00Z';

export interface UsernameGateCandidateInput {
    /** auth user.created_at (ISO). Missing or unparseable means "don't gate". */
    createdAt: string | null | undefined;
    /** null while unknown. */
    hasCompletedOnboarding: boolean | null | undefined;
    username: string | null | undefined;
}

export interface UsernameGateInput extends UsernameGateCandidateInput {
    /**
     * True only once a SERVER read of the profile has answered `username`.
     *
     * `hasCompletedOnboarding !== null` is not that signal. On a slow or
     * offline launch AuthContext answers onboarding from its last-known cache
     * and never reads the profile fields, so `username` stays null even for an
     * account that has one. Gating on that would put the form (which cannot
     * submit offline) in front of a user who already picked a name.
     */
    profileFieldsLoaded: boolean;
}

/**
 * An onboarded legacy account with no username known yet. Cheap and offline:
 * the caller confirms `username` with the server only when this is true.
 */
export function isUsernameGateCandidate(i: UsernameGateCandidateInput): boolean {
    if (i.hasCompletedOnboarding !== true) return false;
    if (i.username) return false;
    if (typeof i.createdAt !== 'string') return false;
    const created = Date.parse(i.createdAt);
    return Number.isFinite(created) && created < Date.parse(USERNAME_GATE_CUTOFF);
}

export function shouldShowUsernameGate(i: UsernameGateInput): boolean {
    return i.profileFieldsLoaded === true && isUsernameGateCandidate(i);
}
