/**
 * lib/plan/planDraft.ts
 *
 * The weekly-plan draft: everything the student has answered before there is
 * an account, held on-device so email confirmation (which leaves and re-enters
 * the app) doesn't lose the flow.
 *
 * Same discipline as lib/onboardingDraft.ts: AsyncStorage only, every call is
 * best-effort, and a corrupt or wrong-version blob reads as "no draft" rather
 * than throwing into a screen that has no way to recover.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { PLAN_DRAFT_KEY, type PlanDraft } from '../../components/onboarding/plan/types';
import { targetEndDate } from './planMath';

export function emptyDraft(defaults: {
    currencyCode: string;
    currencySymbol: string;
    languageCode: string;
    today: string;
}): PlanDraft {
    return {
        version: 1,
        screen: 'welcome',
        currencyCode: defaults.currencyCode,
        currencySymbol: defaults.currencySymbol,
        languageCode: defaults.languageCode,
        balanceText: '',
        // Pre-seeded so the date screen always has something to render; the
        // student either accepts it ('target') or picks a real date ('date').
        endDate: targetEndDate(defaults.today),
        dateMode: 'date',
        incomeContext: [],
        payments: [],
        paymentsMode: null,
        statement: null,
        signupAwaitingConfirm: false,
        signupEmail: '',
        updatedAt: new Date().toISOString(),
    };
}

export async function readPlanDraft(): Promise<PlanDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(PLAN_DRAFT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as PlanDraft;
        if (parsed?.version !== 1) return null;
        // Two fields every screen dereferences without checking.
        if (typeof parsed.screen !== 'string' || typeof parsed.endDate !== 'string') return null;
        if (!Array.isArray(parsed.payments)) return null;
        return parsed;
    } catch {
        return null;
    }
}

export async function writePlanDraft(draft: PlanDraft): Promise<void> {
    try {
        await AsyncStorage.setItem(
            PLAN_DRAFT_KEY,
            JSON.stringify({ ...draft, updatedAt: new Date().toISOString() }),
        );
    } catch {
        /* best-effort */
    }
}

export async function clearPlanDraft(): Promise<void> {
    try {
        await AsyncStorage.removeItem(PLAN_DRAFT_KEY);
    } catch {
        /* best-effort */
    }
}
