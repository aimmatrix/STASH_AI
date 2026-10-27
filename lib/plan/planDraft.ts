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
import { sanitizeSwipeAnswers } from './swipeCards';
import { HABIT_CARDS, habitCount } from './swipeV3';
import { VNEXT_SCREENS, isBillsAnswer, sanitizeBills } from './planBills';
import { normalizePreferredName, PREFERRED_NAME_MAX } from '../preferredName';
import { cleanBotName, isFreeShell } from '../stashBot/botNames';
import { TXN_EXTERNAL_ID_PREFIX } from '../txnIdempotency';
import type { ScannedTransaction } from '../scanParsing';

/** Retry bookkeeping only; a student never gets near this many spend ids. */
const MAX_SPEND_IDS_SENT = 200;
/** Same ceiling as scanParsing's MAX_ROWS. */
const MAX_PENDING_SPEND_ROWS = 60;

/** A scanned row kept for review across a restart; anything malformed is dropped. */
function isPendingSpendRow(row: unknown): row is ScannedTransaction {
    if (!row || typeof row !== 'object') return false;
    const r = row as Record<string, unknown>;
    return typeof r.id === 'string' && r.id.length > 0 &&
        typeof r.merchant === 'string' &&
        typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0 &&
        (r.direction === 'expense' || r.direction === 'income') &&
        typeof r.dateISO === 'string' && planDate(r.dateISO) !== null &&
        typeof r.category === 'string' &&
        typeof r.confidence === 'number' && Number.isFinite(r.confidence) &&
        typeof r.duplicate === 'boolean';
}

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

/** Sanitises a held preferred name; anything that is not a usable string is dropped. */
function safePreferredName(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const cleaned = Array.from(normalizePreferredName(value)).slice(0, PREFERRED_NAME_MAX).join('').trim();
    return cleaned === '' ? undefined : cleaned;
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
        // The first session no longer builds a category budget (D18); only a
        // draft that already built one reaches the builder, via reveal's Back.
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
        // Optional and cosmetic like the code: clamp or drop, never null the draft.
        parsed.preferredName = safePreferredName(parsed.preferredName);
        // The sign-up bot (botOnboarding): cosmetic too. A bad value falls back to Bix / Mint.
        if (parsed.botName !== undefined) parsed.botName = typeof parsed.botName === 'string' ? cleanBotName(parsed.botName) : undefined;
        if (parsed.botColour !== undefined && !(typeof parsed.botColour === 'string' && isFreeShell(parsed.botColour))) parsed.botColour = undefined;
        if (parsed.buildBudget !== undefined && typeof parsed.buildBudget !== 'boolean') return null;
        if (parsed.categoryBudget !== undefined && !isStarterAmounts(parsed.categoryBudget)) return null;
        if (parsed.budgetText !== undefined && typeof parsed.budgetText !== 'string') return null;
        // D18 removed the money step's budget question. A draft saved before
        // that can still hold a custom budget the student can no longer see or
        // change, and the old buildBudget default, which would route the save
        // through the budget builder. Only a budget the builder produced
        // (categoryBudget, which sets budgetText with it) survives.
        if (!parsed.categoryBudget) {
            parsed.budgetText = undefined;
            parsed.buildBudget = false;
        }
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
        const rawPending: unknown = parsed.pendingSpendRows;
        const pending = Array.isArray(rawPending)
            ? rawPending.filter(isPendingSpendRow).slice(0, MAX_PENDING_SPEND_ROWS).map((row) => ({
                ...row,
                duplicateReason: row.duplicateReason === 'batch' || row.duplicateReason === 'history' ? row.duplicateReason : null,
                similarTo: typeof row.similarTo === 'string' ? row.similarTo : null,
                isSubscription: row.isSubscription === true,
                suggestedCycle: row.suggestedCycle ?? null,
            }))
            : [];
        parsed.pendingSpendRows = pending.length > 0 ? pending : undefined;
        // Ids are appended attempt by attempt, so keep the NEWEST distinct
        // ones: those most likely landed on a recent attempt and have since
        // been removed, which is what savePlan's stale delete needs them for.
        const rawIdsSent: unknown = parsed.spendIdsSent;
        parsed.spendIdsSent = Array.isArray(rawIdsSent)
            ? Array.from(new Set(rawIdsSent.filter((x: unknown): x is string =>
                typeof x === 'string' && x.startsWith(TXN_EXTERNAL_ID_PREFIX)))).slice(-MAX_SPEND_IDS_SENT)
            : [];
        parsed.autoSaveOnSignIn = parsed.autoSaveOnSignIn === true;
        // Swipe variant. Anything unreadable falls back to the live flow's
        // shape rather than nulling the draft, like the spend fields above.
        parsed.variant = parsed.variant === 'swipe' || parsed.variant === 'vnext' ? parsed.variant : undefined;
        parsed.swipeVersion = parsed.variant === 'swipe' && parsed.swipeVersion === 3 ? 3 : undefined;
        parsed.currencyConfirmed = parsed.currencyConfirmed === true;
        parsed.swipeStartDate = parsed.swipeStartDate && planDate(parsed.swipeStartDate) ? parsed.swipeStartDate : undefined;
        const subscriptions = parsed.swipeAnswers?.subscriptions;
        parsed.swipeAnswers = sanitizeSwipeAnswers(parsed.swipeAnswers);
        if (parsed.swipeVersion === 3) {
            if (subscriptions && typeof subscriptions.yes === 'boolean') {
                parsed.swipeAnswers = { ...parsed.swipeAnswers, subscriptions: { yes: subscriptions.yes,
                    ...(typeof subscriptions.amount === 'number' && Number.isFinite(subscriptions.amount) && subscriptions.amount >= 0 && subscriptions.amount <= 10_000_000 ? { amount: subscriptions.amount } : {}) } };
            }
            // Keep explicit zero edits: a free bill/category is valid.
            const rawAnswers = (JSON.parse(raw) as PlanDraft).swipeAnswers;
            for (const card of HABIT_CARDS) if (rawAnswers?.[card.id]?.amount === 0 && parsed.swipeAnswers?.[card.id]?.yes) parsed.swipeAnswers[card.id].amount = 0;
            // Truncate noncontiguous answers so undo and resume always agree on the top card.
            const count = habitCount(parsed.swipeAnswers);
            parsed.swipeAnswers = Object.fromEntries(HABIT_CARDS.slice(0, count).map(card => [card.id, parsed.swipeAnswers![card.id]]));
            if (['currency', 'money', 'date', 'reveal', 'save'].includes(parsed.screen) && count < HABIT_CARDS.length) parsed.screen = 'swipe';
            if (['extras', 'budget', 'spend', 'payments'].includes(parsed.screen)) parsed.screen = count < HABIT_CARDS.length ? 'swipe' : 'reveal';
            if (['money', 'date', 'reveal', 'save'].includes(parsed.screen) && !parsed.currencyConfirmed) parsed.screen = 'currency';
        }
        const swipeFor: unknown = parsed.swipeFor;
        const forShape = swipeFor && typeof swipeFor === 'object' ? swipeFor as Record<string, unknown> : null;
        parsed.swipeFor = parsed.swipeAnswers && forShape && typeof forShape.endDate === 'string' &&
            planDate(forShape.endDate) && typeof forShape.currencyCode === 'string'
            ? { endDate: forShape.endDate, currencyCode: forShape.currencyCode }
            : undefined;
        // vNext (lib/plan/planBills.ts): its own optional fields, each sanitised
        // alone. Swipe answers never apply to it. Any screen it does not have
        // (a damaged draft) resumes at the date step, where every later answer
        // is still on the draft.
        if (parsed.variant === 'vnext') {
            parsed.vnextVersion = 1;
            parsed.reserveText = typeof parsed.reserveText === 'string' ? parsed.reserveText.slice(0, 32) : '';
            parsed.dateAnswered = parsed.dateAnswered === true;
            parsed.balanceAt = typeof parsed.balanceAt === 'string' && Number.isFinite(Date.parse(parsed.balanceAt)) ? parsed.balanceAt : undefined;
            parsed.bills = sanitizeBills(parsed.bills);
            parsed.billsAnswer = isBillsAnswer(parsed.billsAnswer) && !(parsed.billsAnswer === 'listed' && parsed.bills.length === 0)
                ? parsed.billsAnswer : null;
            parsed.swipeAnswers = undefined;
            parsed.swipeFor = undefined;
            parsed.swipeStartDate = undefined;
            if (!(VNEXT_SCREENS as readonly string[]).includes(parsed.screen)) parsed.screen = 'date';
        } else {
            parsed.vnextVersion = undefined;
            parsed.reserveText = undefined;
            parsed.dateAnswered = undefined;
            parsed.balanceAt = undefined;
            parsed.bills = undefined;
            parsed.billsAnswer = undefined;
        }
        // The variant's screens mean nothing to the live flow (the flag was
        // switched off, or the draft is damaged): resume at the date step.
        if (parsed.variant !== 'swipe' && (parsed.screen === 'swipe' || parsed.screen === 'extras' || parsed.screen === 'currency')) parsed.screen = 'date';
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

/**
 * writePlanDraft, but says whether the draft really reached storage, so a save
 * failure can truthfully say "Your plan is still on this device" (or not).
 * Queued behind any write already running, like every other write here.
 */
export async function writePlanDraftChecked(draft: PlanDraft): Promise<boolean> {
    const payload = JSON.stringify({
        ...draft,
        creatorCode: safeCreatorCode(draft.creatorCode),
        updatedAt: new Date().toISOString(),
    });
    let ok = false;
    storageQueue = storageQueue.then(async () => {
        await AsyncStorage.setItem(PLAN_DRAFT_KEY, payload);
        ok = (await AsyncStorage.getItem(PLAN_DRAFT_KEY)) === payload;
    }).catch(() => { ok = false; });
    await storageQueue;
    return ok;
}

export async function clearPlanDraft(): Promise<void> {
    // Clear runs after any already-started write, so a slow write cannot
    // resurrect a completed plan on the next launch.
    storageQueue = storageQueue.then(async () => {
        await AsyncStorage.removeItem(PLAN_DRAFT_KEY);
    }).catch(() => { /* best-effort */ });
    await storageQueue;
}
