/**
 * Who sees the full-screen, non-dismissable username form (D17, 2026-09-23).
 *
 * The gate exists for the LEGACY cohort: accounts that finished onboarding
 * before the username step was added (2026-05-18). The plan flow never asks
 * for a username, so without the cutoff every new plan-flow sign-up hit the
 * form right after onboarding (4 of 7 recent completions had no username).
 */
export const USERNAME_GATE_CUTOFF = '2026-05-18T00:00:00Z';

export interface UsernameGateInput {
    /** auth user.created_at (ISO). Missing or unparseable means "don't gate". */
    createdAt: string | null | undefined;
    /** null while unknown; only `true` gates. */
    hasCompletedOnboarding: boolean | null | undefined;
    username: string | null | undefined;
}

/** True only for an onboarded account created before the cutoff with no username. */
export function shouldShowUsernameGate(i: UsernameGateInput): boolean {
    if (i.hasCompletedOnboarding !== true) return false;
    if (i.username) return false;
    if (typeof i.createdAt !== 'string') return false;
    const created = Date.parse(i.createdAt);
    return Number.isFinite(created) && created < Date.parse(USERNAME_GATE_CUTOFF);
}
