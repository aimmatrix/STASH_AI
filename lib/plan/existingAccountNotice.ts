/**
 * lib/plan/existingAccountNotice.ts
 *
 * One-shot memory for the person who ran onboarding on a phone that already
 * belongs to a finished Stash account (a reinstall, a new phone) and signed in
 * on the Save screen with Apple or Google instead of "Log in". savePlan writes
 * nothing for an account that has already finished onboarding, so the answers
 * they typed are not used; without a word about it, four screens of input
 * would simply vanish.
 *
 * The flow records the marker when that happens; Home reads it once, shows
 * EXISTING_ACCOUNT_NOTICE under the plan, and clears it.
 *
 *   AsyncStorage key   existing_account_notice_v1:<userId>
 *   stored value       {"pending":true,"at":"<ISO time>"}
 *
 * Owner-scoped by key like first_use_v1, so a second account on the same phone
 * never inherits it. Best-effort like every AsyncStorage store here: a failed
 * read is "nothing to say", a failed write loses a nicety, never the sign-in.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

/** What Home says, once. English source; render it through translateUiString. */
export const EXISTING_ACCOUNT_NOTICE = 'You already have a Stash account, so we kept your existing plan.';

const key = (userId: string) => `existing_account_notice_v1:${userId}`;

/** The flow calls this when savePlan answered "already onboarded" for a vNext draft. */
export async function markExistingAccountNotice(userId: string, now: Date = new Date()): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(key(userId), JSON.stringify({ pending: true, at: now.toISOString() }));
    } catch { /* a missed notice costs one sentence */ }
}

/** True while the notice is waiting to be shown for this account. */
export async function hasExistingAccountNotice(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
        const raw = await AsyncStorage.getItem(key(userId));
        if (!raw) return false;
        const parsed = JSON.parse(raw) as { pending?: unknown } | null;
        return !!parsed && typeof parsed === 'object' && parsed.pending === true;
    } catch {
        return false;
    }
}

/** Home calls this as it shows the line, so it is said once. */
export async function clearExistingAccountNotice(userId: string): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.removeItem(key(userId));
    } catch { /* best-effort */ }
}
