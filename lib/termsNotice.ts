// lib/termsNotice.ts
//
// The one-time "We've updated our Terms" notice on Home (components/TermsUpdatedNotice).
// Who sees it: any signed-in account created before the change, once per Terms version,
// stamped per account when the notice SHOWS. Accounts created on or after the change
// accepted the new Terms when they signed up, so they never see it.
//
// To announce a later change: bump TERMS_NOTICE_VERSION and TERMS_NOTICE_ACCOUNTS_BEFORE
// and update the copy in components/TermsUpdatedNotice.tsx.

import AsyncStorage from '@react-native-async-storage/async-storage';

/** The Terms "Last updated" date this notice announces. */
export const TERMS_NOTICE_VERSION = '2026-10-28';

/** Accounts created at or after this instant signed up under the new Terms. */
export const TERMS_NOTICE_ACCOUNTS_BEFORE = '2026-10-29T00:00:00Z';

const KEY_PREFIX = '@stashai:terms_notice_seen:';

export function termsNoticeKey(userId: string): string {
    return `${KEY_PREFIX}${userId}`;
}

export function shouldShowTermsNotice(input: {
    createdAt: string | null | undefined;
    seenVersion: string | null | undefined;
}): boolean {
    if (input.seenVersion === TERMS_NOTICE_VERSION) return false;
    // An account we cannot date still gets the notice: telling someone twice is
    // harmless, never telling an existing account is not.
    if (!input.createdAt) return true;
    const created = Date.parse(input.createdAt);
    if (!Number.isFinite(created)) return true;
    return created < Date.parse(TERMS_NOTICE_ACCOUNTS_BEFORE);
}

export async function getTermsNoticeDue(userId: string, createdAt: string | null | undefined): Promise<boolean> {
    let seenVersion: string | null = null;
    try {
        seenVersion = await AsyncStorage.getItem(termsNoticeKey(userId));
    } catch {
        // Storage unreadable: show it; the stamp below is best-effort too.
    }
    return shouldShowTermsNotice({ createdAt, seenVersion });
}

export async function markTermsNoticeSeen(userId: string): Promise<void> {
    try {
        await AsyncStorage.setItem(termsNoticeKey(userId), TERMS_NOTICE_VERSION);
    } catch {
        // best-effort
    }
}
