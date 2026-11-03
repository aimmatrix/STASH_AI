// lib/scanFirstHome.ts
//
// Home's scan-first card for an account with no spending yet (organic-growth sprint
// stream F, 2 Nov 2026). The behaviour report (docs/audits/user-behaviour-2026-11-02)
// found 0 deliberate expense saves in 7 days, 13 of 18 abandoned logs at the typed
// form, and that everyone who stays logs in bulk (a screenshot scan or a statement).
// So an empty Home leads with ONE filled button, "Scan a bank screenshot", and keeps
// typing as the quiet "Add one manually".
//
// The vNext first-use card (hooks/useFirstUse.ts) already does this for the first 7
// days after a plan is saved on this phone, and it outranks this card in the
// next-step slot. This card covers the empty accounts that card never reaches: past
// its week, signed in on a second phone (its record is per device), or an account
// whose plan came from another onboarding. A person who hid the first-use scan card
// has already said no to it, so this card never shows to them under another name.
//
// New accounts first (memory feedback_protect_existing_layout): only accounts created
// on or after SCAN_FIRST_HOME_FROM, the day the bot/vNext onboarding went live, so no
// existing account's Home changes. Widening it is a one-line change here (and an OTA).

import AsyncStorage from '@react-native-async-storage/async-storage';

/** First day ('YYYY-MM-DD', from midnight UTC) whose new accounts get the card: the 2.3.5 flag-on onboarding, 27 Oct 2026. */
export const SCAN_FIRST_HOME_FROM = '2026-10-27';

/** True when an account created at `createdAt` is in the scan-first cohort. Missing or malformed dates are "not in it". */
export function inScanFirstCohort(createdAt: string | null | undefined, from: string | null = SCAN_FIRST_HOME_FROM): boolean {
    if (!createdAt || !from || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return false;
    const start = Date.parse(`${from}T00:00:00Z`);
    const created = Date.parse(createdAt);
    if (Number.isNaN(start) || Number.isNaN(created)) return false;
    return created >= start;
}

export interface SpendingRow {
    amount: number;
    type?: string | null;
    description?: string | null;
}

/**
 * The account has spending Home can work with: any expense in the recent feed (typed,
 * scanned or imported from a statement: imported history is data too), or anything
 * spent this month. An overdrawn plan's own "Starting Balance" row is the plan, not
 * spending, and a downward balance check-in is a 'transfer'. Pure.
 */
export function hasSpending(rows: readonly SpendingRow[], spentThisMonth: number | null | undefined): boolean {
    if (typeof spentThisMonth === 'number' && Number.isFinite(spentThisMonth) && spentThisMonth > 0) return true;
    return rows.some((tx) => tx.amount < 0 && tx.type === 'expense' && tx.description !== 'Starting Balance');
}

export interface ScanFirstInput {
    /** Focused Home (binary 2.3.3+): the only Home with a next-step slot. */
    focusedHome: boolean;
    /** inScanFirstCohort(user.created_at). */
    inCohort: boolean;
    /** Home's data has loaded (null data = still loading or failed: say nothing yet). */
    dataLoaded: boolean;
    /** hasSpending(...) on the loaded data. */
    hasSpending: boolean;
    /** The vNext first-use card's eligibility. Anything but false means that card owns the job. */
    firstUseEligible: boolean | 'unknown';
    /** This card, or the first-use scan card, was hidden on this phone. null while that is being read. */
    dismissed: boolean | null;
    /** The free-Pro start owns Home (homePromptHolds firstUseHeldForPilot): wait for it. */
    pilotHold: boolean;
    isOnline: boolean;
    scanLoading: boolean;
    canScan: boolean;
}

/**
 * Whether the scan-first card may take the next-step slot. 'unknown' holds the slot
 * (nothing lower may show and then be displaced) while a fact is still being read.
 * Offline, or with no scan to spend, there is nothing to lead with: false, and Home's
 * own Add expense button stays the one action.
 */
export function scanFirstEligibility(input: ScanFirstInput): boolean | 'unknown' {
    if (!input.focusedHome || !input.inCohort) return false;
    if (input.firstUseEligible !== false) return false;
    if (!input.dataLoaded) return 'unknown';
    if (input.hasSpending) return false;
    if (input.dismissed === null) return 'unknown';
    if (input.dismissed) return false;
    if (!input.isOnline) return false;
    if (input.pilotHold) return 'unknown';
    if (input.scanLoading) return 'unknown';
    return input.canScan;
}

const key = (userId: string) => `scan_first_home_dismissed_v1:${userId}`;

/** The card was hidden by this account on this phone. Best-effort: a failed read is "not hidden". */
export async function readScanFirstDismissed(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
        return (await AsyncStorage.getItem(key(userId))) !== null;
    } catch {
        return false;
    }
}

export async function writeScanFirstDismissed(userId: string, atIso: string = new Date().toISOString()): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(key(userId), atIso);
    } catch { /* best-effort: the card hides for this visit either way */ }
}
