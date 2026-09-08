/**
 * lib/plan/planHome.ts
 *
 * The one on-device marker that says "this account came through the weekly-plan
 * onboarding". The Home week card and the Pro ask are for those students only —
 * everyone else's dashboard is untouched — and nothing on the server records
 * which onboarding a profile went through, so the marker lives here.
 *
 * Same discipline as lib/plan/planDraft.ts: AsyncStorage only, every call is
 * best-effort, and a corrupt blob reads as "no marker" rather than throwing
 * into a dashboard that has no way to recover.
 *
 * The marker is deliberately NOT the source of truth for any number. It carries
 * the two facts the card cannot re-derive (which end date the student picked,
 * and how they picked it) plus when it was written; the weekly amount itself is
 * recomputed from the server on every load (hooks/usePlanWeek.ts) so it stays
 * right as spends land.
 */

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
    /** ISO YYYY-MM-DD the money has to reach. */
    endDate: string;
    /** How that date was chosen — 'target' is the "I'm not sure" 28 days. */
    dateMode: DateMode;
    /** ISO timestamp the plan was saved to the server. */
    savedAt: string;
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
            userId: typeof parsed.userId === 'string' ? parsed.userId : '',
            endDate: parsed.endDate,
            dateMode: parsed.dateMode,
            savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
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
