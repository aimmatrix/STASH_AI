/** Device cache for the weekly-plan Home card. planRecovery.ts persists and
 * restores the owner-scoped metadata; sign-out clears only this local cache. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DateMode, PaymentsMode } from '../../components/onboarding/plan/types';

export const PLAN_HOME_KEY = 'plan_home_v1';

/** 7 days, in ms — how long "Not now" silences the Pro card for. */
const PRO_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const PRO_SNOOZE_KEY = 'plan_home_pro_snoozed_until_v1';

export interface PlanHomeMarker {
    /**
     * The account the plan was made on. The marker is device-wide, so without
     * this a second account signing in on the same phone would inherit the
     * first student's plan surface. Empty string = a marker written before
     * this field existed.
     */
    userId: string;
    paymentsMode?: PaymentsMode;
    /** Fixed reserve deducted from the live wallet before calculating spending money. */
    protectedAmount?: number;
    /** ISO YYYY-MM-DD the money has to reach. */
    endDate: string;
    /** How that date was chosen: calendar date or a chosen duration. */
    dateMode: DateMode;
    /** ISO timestamp the plan was saved to the server. */
    savedAt: string;
    /**
     * 'vnext' when the vNext onboarding saved this plan. Gates the Home
     * qualifiers and first-use card that belong to that candidate.
     */
    flow?: 'vnext';
    /** vNext: some bills before the end date had no amount when the plan was saved. */
    billsUnknown?: boolean;
    /**
     * vNext: the balance typed when the plan was saved — the anchor the
     * first-use scan explains history against. Device-local; never a number
     * the plan is computed from (that is always the live wallet).
     */
    openingBalance?: number;
    /** vNext: when that balance was stated (ISO); the first-use scan's anchor. Device-local. */
    openingBalanceAt?: string;
}

export async function markPlanHome(marker: PlanHomeMarker): Promise<void> {
    try {
        await AsyncStorage.setItem(PLAN_HOME_KEY, JSON.stringify(marker));
    } catch {
        /* best-effort: no marker just means the standard dashboard */
    }
}

export async function readPlanHome(): Promise<PlanHomeMarker | null> {
    try {
        const raw = await AsyncStorage.getItem(PLAN_HOME_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<PlanHomeMarker> | null;
        // Both fields are dereferenced without checking by the card.
        if (!parsed || typeof parsed.endDate !== 'string' || parsed.endDate === '') return null;
        if (parsed.dateMode !== 'date' && parsed.dateMode !== 'target') return null;
        return {
            paymentsMode: ['added', 'none', 'later'].includes(parsed.paymentsMode ?? '') ? parsed.paymentsMode : undefined,
            ...(typeof parsed.protectedAmount === 'number' && Number.isFinite(parsed.protectedAmount) && parsed.protectedAmount >= 0
                ? { protectedAmount: parsed.protectedAmount } : {}),
            userId: typeof parsed.userId === 'string' ? parsed.userId : '',
            endDate: parsed.endDate,
            dateMode: parsed.dateMode,
            savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
            ...(parsed.flow === 'vnext' ? { flow: 'vnext' as const } : {}),
            ...(parsed.billsUnknown === true ? { billsUnknown: true } : {}),
            ...(typeof parsed.openingBalance === 'number' && Number.isFinite(parsed.openingBalance)
                ? { openingBalance: parsed.openingBalance } : {}),
            ...(typeof parsed.openingBalanceAt === 'string' && Number.isFinite(Date.parse(parsed.openingBalanceAt))
                ? { openingBalanceAt: parsed.openingBalanceAt } : {}),
        };
    } catch {
        return null;
    }
}

export async function clearPlanHome(): Promise<void> {
    try {
        await AsyncStorage.multiRemove([PLAN_HOME_KEY, PRO_SNOOZE_KEY]);
    } catch {
        /* best-effort */
    }
}

/** "Not now" on the Pro card: hide it for a week, never permanently. */
export async function snoozeProCard(now: Date = new Date()): Promise<void> {
    try {
        await AsyncStorage.setItem(PRO_SNOOZE_KEY, String(now.getTime() + PRO_SNOOZE_MS));
    } catch {
        /* best-effort */
    }
}

export async function isProCardSnoozed(now: Date = new Date()): Promise<boolean> {
    try {
        const raw = await AsyncStorage.getItem(PRO_SNOOZE_KEY);
        if (!raw) return false;
        const until = Number(raw);
        if (!Number.isFinite(until)) return false;
        return now.getTime() < until;
    } catch {
        return false;
    }
}
