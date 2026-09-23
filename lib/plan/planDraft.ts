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
import { PLAN_DRAFT_KEY, PLAN_SCREEN_ORDER, type PlanDraft, type PlanSpend } from '../../components/onboarding/plan/types';
import { planDate } from '../plannedCashflows';
import { isStarterAmounts } from './planBudgetBuilder';
import { targetEndDate } from './planMath';
import { MAX_PLAN_SPENDS, isValidPlanSpend } from './planSpend';
import { TXN_EXTERNAL_ID_PREFIX } from '../txnIdempotency';

/** Retry bookkeeping only; a student never gets near this many spend ids. */
const MAX_SPEND_IDS_SENT = 200;

/**
 * Mirrors `clampCreatorCode` in lib/creatorPromo. Deliberately duplicated: that
 * module pulls in the RevenueCat SDK and Supabase, and draft storage — and the
 * save screen's code field — must stay free of both. Upper-case BEFORE clamping
 * — `'ß'.toUpperCase()` is two characters, so 32 typed characters can otherwise
 * become 64.
 */
export function clampCodeInput(raw: string): string {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
}

function safeCreatorCode(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    return clampCodeInput(value);
}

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
        goal: 'last',
        // The first session no longer builds a category budget (D18); the
        // budget screen stays reachable from reveal's "Adjust my budget".
        buildBudget: false,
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
        spends: [],
        spendScanUsed: false,
        updatedAt: new Date().toISOString(),
    };
}

export async function readPlanDraft(): Promise<PlanDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(PLAN_DRAFT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as PlanDraft;
        if (parsed?.version !== 1) return null;
        // The creator code is cosmetic and optional. Clamp it — NEVER null the
        // whole draft for it, or a stray character throws away the balance,
        // dates, payments and statement scan the student already typed in.
        parsed.creatorCode = safeCreatorCode(parsed.creatorCode);
        if (parsed.buildBudget !== undefined && typeof parsed.buildBudget !== 'boolean') return null;
        if (parsed.categoryBudget !== undefined && !isStarterAmounts(parsed.categoryBudget)) return null;
        if (parsed.budgetText !== undefined && typeof parsed.budgetText !== 'string') return null;
        if (!['last', 'aside', 'control'].includes(parsed.goal ?? '')) parsed.goal = 'last';
        // Two fields every screen dereferences without checking.
        if (typeof parsed.screen !== 'string' || typeof parsed.endDate !== 'string') return null;
        if (!PLAN_SCREEN_ORDER.includes(parsed.screen) ||
            !planDate(parsed.endDate) || !['date', 'target'].includes(parsed.dateMode) ||
            typeof parsed.balanceText !== 'string' || typeof parsed.currencyCode !== 'string' ||
            typeof parsed.currencySymbol !== 'string' || typeof parsed.languageCode !== 'string' ||
            typeof parsed.signupEmail !== 'string' || typeof parsed.signupAwaitingConfirm !== 'boolean' ||
            !Array.isArray(parsed.incomeContext) || !Array.isArray(parsed.payments) ||
            ![null, 'added', 'none', 'later'].includes(parsed.paymentsMode)) return null;
        if (parsed.payments.some(p => !p || typeof p.id !== 'string' || typeof p.name !== 'string' ||
            !Number.isFinite(p.amount) || p.amount <= 0 || !planDate(p.due) ||
            !['rent', 'bill', 'other'].includes(p.kind) || !['manual', 'statement'].includes(p.source))) return null;
        // Spend-step fields. Legacy drafts have none of them, and a bad row is
        // dropped on its own — never a reason to null the draft and lose the
        // balance, dates and payments the student already typed. A repeated
        // spend id keeps its first row only (savePlan would count it twice).
        const rawSpends: unknown = parsed.spends;
        const spendIds = new Set<string>();
        parsed.spends = Array.isArray(rawSpends)
            ? rawSpends.filter((s: unknown): s is PlanSpend => {
                if (!isValidPlanSpend(s) || spendIds.has(s.id)) return false;
                spendIds.add(s.id);
                return true;
            }).slice(0, MAX_PLAN_SPENDS)
            : [];
        parsed.spendScanUsed = parsed.spendScanUsed === true;
        // Ids are appended attempt by attempt, so keep the NEWEST distinct
        // ones: those most likely landed on a recent attempt and have since
        // been removed, which is what savePlan's stale delete needs them for.
        const rawIdsSent: unknown = parsed.spendIdsSent;
        parsed.spendIdsSent = Array.isArray(rawIdsSent)
            ? Array.from(new Set(rawIdsSent.filter((x: unknown): x is string =>
                typeof x === 'string' && x.startsWith(TXN_EXTERNAL_ID_PREFIX)))).slice(-MAX_SPEND_IDS_SENT)
            : [];
        parsed.autoSaveOnSignIn = parsed.autoSaveOnSignIn === true;
        return parsed;
    } catch {
        return null;
    }
}

let storageQueue: Promise<void> = Promise.resolve();

export async function writePlanDraft(draft: PlanDraft): Promise<void> {
    // Clamp on the way in as well as on the way out, so an over-long code never
    // reaches storage in the first place.
    const payload = JSON.stringify({
        ...draft,
        creatorCode: safeCreatorCode(draft.creatorCode),
        updatedAt: new Date().toISOString(),
    });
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
