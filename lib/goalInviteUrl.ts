// lib/goalInviteUrl.ts — single source of truth for the public shareable
// invite URL. We build an https URL backed by the `goal-invite` Supabase
// Edge Function rather than sharing the raw `stashai://` custom scheme,
// because messaging apps (iMessage, WhatsApp, Mail, Discord, etc.) only
// auto-linkify http(s) URLs. Custom schemes appear as un-tappable plain
// text on the recipient side. The edge function returns an HTML landing
// page that renders a goal preview and bridges to the app via the deep
// link (`stashai://join-goal/CODE`) if installed.

const trimTrailingSlash = (s: string) => s.replace(/\/+$/, '');

/**
 * Build the public https invite URL for a shared goal.
 *
 * Returns null when EXPO_PUBLIC_SUPABASE_URL is not set — callers should
 * fall back to sharing just the invite code in that case (e.g. dev/test
 * envs without Supabase configured).
 */
export function buildGoalInviteUrl(inviteCode: string): string | null {
    const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
    if (!base || !inviteCode) return null;
    return `${trimTrailingSlash(base)}/functions/v1/goal-invite/${inviteCode.toUpperCase()}`;
}

/**
 * Build the share message text. We include both the https URL (tappable in
 * any messaging app) AND the invite code (for users who'd rather type it
 * manually after installing the app). Same copy across all share entry
 * points so behaviour is consistent.
 */
export function buildGoalInviteShareMessage(
    goalName: string,
    inviteCode: string,
    inviteUrl: string | null,
): string {
    const code = inviteCode.toUpperCase();
    if (inviteUrl) {
        return `Join my "${goalName}" savings goal on Stash! 🎯\n\nTap to join: ${inviteUrl}\n\nOr enter invite code: ${code}`;
    }
    // No https URL available — the code is the only path in.
    return `Join my "${goalName}" savings goal on Stash! 🎯\n\nOpen the Stash app and use invite code: ${code}`;
}
