/**
 * Ask for a username at the moment one is needed (an invite or referral
 * share), not at sign-up.
 *
 * D17 limited the full-screen sign-up username gate to accounts created
 * before 2026-05-18, so a newer account has no username until it first
 * shares. Every invite link is built from the username, so the share paths in
 * lib/referral.ts call promptForUsername() when there is none, and carry on
 * with the share once one is saved.
 *
 * The host is components/UsernamePromptHost.tsx, mounted by app/_layout.tsx
 * for a real signed-in account. A request while one is already open joins it.
 *
 * No React or native imports, so it is jest-safe.
 */
export type UsernamePromptResult = 'saved' | 'cancelled' | 'unavailable';

type Host = () => Promise<UsernamePromptResult>;

let host: Host | null = null;

/** Called by the host on mount; returns its unregister function. */
export function registerUsernamePromptHost(next: Host): () => void {
    host = next;
    return () => {
        if (host === next) host = null;
    };
}

/**
 * Show the username form. 'saved' once a username is stored, 'cancelled' when
 * the person closes it, 'unavailable' when no host is mounted (signed out,
 * or the vault has not mounted the app yet) or the form could not be shown
 * (iOS will not present it over another modal). Never throws.
 */
export async function promptForUsername(): Promise<UsernamePromptResult> {
    const current = host;
    if (!current) return 'unavailable';
    try {
        return await current();
    } catch {
        return 'cancelled';
    }
}
