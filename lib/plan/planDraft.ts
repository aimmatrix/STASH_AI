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
import { planDate } from '../plannedCashflows';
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
        dateMode: 'target',
        incomeContext: [],
        payments: [],
        paymentsMode: null,
        statement: null,
        signupAwaitingConfirm: false,
        signupEmail: '',
        creatorCode: '',
        updatedAt: new Date().toISOString(),
    };
}

export async function readPlanDraft(): Promise<PlanDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(PLAN_DRAFT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as PlanDraft;
        if (parsed?.version !== 1) return null;
        if (parsed.creatorCode !== undefined &&
            (typeof parsed.creatorCode !== 'string' || parsed.creatorCode.length > 32)) return null;
        // Two fields every screen dereferences without checking.
        if (typeof parsed.screen !== 'string' || typeof parsed.endDate !== 'string') return null;
        if (!['welcome', 'money', 'date', 'payments', 'reveal', 'save'].includes(parsed.screen) ||
            !planDate(parsed.endDate) || !['date', 'target'].includes(parsed.dateMode) ||
            typeof parsed.balanceText !== 'string' || typeof parsed.currencyCode !== 'string' ||
            typeof parsed.currencySymbol !== 'string' || typeof parsed.languageCode !== 'string' ||
            typeof parsed.signupEmail !== 'string' || typeof parsed.signupAwaitingConfirm !== 'boolean' ||
            !Array.isArray(parsed.incomeContext) || !Array.isArray(parsed.payments) ||
            ![null, 'added', 'none', 'later'].includes(parsed.paymentsMode)) return null;
        if (parsed.payments.some(p => !p || typeof p.id !== 'string' || typeof p.name !== 'string' ||
            !Number.isFinite(p.amount) || p.amount <= 0 || !planDate(p.due) ||
            !['rent', 'bill', 'other'].includes(p.kind) || !['manual', 'statement'].includes(p.source))) return null;
        return parsed;
    } catch {
        return null;
    }
}

let storageQueue: Promise<void> = Promise.resolve();

export async function writePlanDraft(draft: PlanDraft): Promise<void> {
    const payload = JSON.stringify({ ...draft, updatedAt: new Date().toISOString() });
    storageQueue = storageQueue.then(async () => {
        await AsyncStorage.setItem(PLAN_DRAFT_KEY, payload);
    }).catch(() => { /* best-effort */ });
    await storageQueue;
}

export async function clearPlanDraft(): Promise<void> {
    // Clear runs after any already-started write, so a slow write cannot
    // resurrect a completed plan on the next launch.
    storageQueue = storageQueue.then(async () => {
        await AsyncStorage.removeItem(PLAN_DRAFT_KEY);
    }).catch(() => { /* best-effort */ });
    await storageQueue;
}
