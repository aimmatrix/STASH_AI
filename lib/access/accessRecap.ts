// lib/access/accessRecap.ts
//
// The access-period recap (S07; ACCEPTANCE N01–N03, U12): what this person
// actually did during THEIR free week, over its exact window, independent of
// the Sunday weekly recap. Only things the database recorded are said; with
// little data it recaps setup, never a trend or an absence of spending (there
// is no earlier observed week to compare with).
//
// One comparison IS made, against the person's own plan (owner, 25 Oct: "make
// it personal, like you saved..."): how their logged spending compares with what
// the plan allowed over the same days (planUnderBy). It is said only when it is
// under, the plan has run a few days and something was logged, and the screen
// says it goes by what they logged.

import { supabase } from '../supabase';
import { fillTokens, translateUiString } from '../i18n/translationStore';
import { isCountableSpend } from '../transactionFilters';
import { AUTO_BILLED_MARKER } from '../unloggedDays';
import { calendarDaysBetween } from '../../utils/calendarDays';
import type { AccessGrant } from './accessPolicy';

/** Set when the access recap is opened; the dashboard skips its auto weekly recap while it is set (N02). */
export const ACCESS_RECAP_SEEN_KEY = (grantId: string) => `access:recap-seen:v1:${grantId}`;

export interface AccessRecapFacts {
    /** Expenses saved by hand during the window. */
    manualExpenses: number;
    /** Expenses saved from bank-app screenshots. */
    scannedExpenses: number;
    /** Rows saved from a statement analysis. */
    statementRows: number;
    /** Bills / subscriptions set up during the window. */
    billsSetUp: number;
    goalsCreated: number;
    planSaved: boolean;
}

export interface AccessRecapLine {
    key: 'expenses' | 'statement' | 'bills' | 'goals' | 'plan' | 'nothing';
    template: string;
    vars: Record<string, string>;
}

export type AccessRecapCoverage = 'none' | 'setup_only' | 'some';

/**
 * One headline number for "What you built" (the expiry screen's stat tiles).
 * `label` is an English source the screen translates; counts are what the
 * database recorded in the window, never an estimate.
 */
export interface AccessRecapStat {
    key: 'expenses' | 'bills' | 'goals';
    count: number;
    label: 'Expenses saved' | 'Bills set up' | 'Goals started';
}

export interface AccessRecap {
    coverage: AccessRecapCoverage;
    lines: AccessRecapLine[];
    /** Up to three tiles, only counts above zero; empty when nothing countable was built (the sentences are the fallback). */
    stats: AccessRecapStat[];
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** The tiles: expenses (typed, scanned or imported), bills, goals; zero counts are left out. */
export function accessRecapStats(f: AccessRecapFacts): AccessRecapStat[] {
    const stats: AccessRecapStat[] = [
        { key: 'expenses', count: f.manualExpenses + f.scannedExpenses + f.statementRows, label: 'Expenses saved' },
        { key: 'bills', count: f.billsSetUp, label: 'Bills set up' },
        { key: 'goals', count: f.goalsCreated, label: 'Goals started' },
    ];
    return stats.filter(stat => stat.count > 0);
}

export function buildAccessRecap(f: AccessRecapFacts): AccessRecap {
    const stats = accessRecapStats(f);
    const lines: AccessRecapLine[] = [];
    const logged = f.manualExpenses + f.scannedExpenses;
    if (f.planSaved) {
        lines.push({ key: 'plan', template: 'You made your spending plan.', vars: {} });
    }
    if (logged > 0) {
        lines.push(f.scannedExpenses > 0
            ? {
                key: 'expenses',
                template: plural(logged, 'You logged 1 expense ({scanned} from a screenshot).', 'You logged {count} expenses ({scanned} from screenshots).'),
                vars: { '{count}': String(logged), '{scanned}': String(f.scannedExpenses) },
            }
            : {
                key: 'expenses',
                template: plural(logged, 'You logged 1 expense.', 'You logged {count} expenses.'),
                vars: { '{count}': String(logged) },
            });
    }
    if (f.statementRows > 0) {
        lines.push({
            key: 'statement',
            template: plural(f.statementRows, 'You imported 1 transaction from a statement.', 'You imported {count} transactions from a statement.'),
            vars: { '{count}': String(f.statementRows) },
        });
    }
    if (f.billsSetUp > 0) {
        lines.push({
            key: 'bills',
            template: plural(f.billsSetUp, 'You set up 1 bill to plan around.', 'You set up {count} bills to plan around.'),
            vars: { '{count}': String(f.billsSetUp) },
        });
    }
    if (f.goalsCreated > 0) {
        lines.push({
            key: 'goals',
            template: plural(f.goalsCreated, 'You started 1 goal.', 'You started {count} goals.'),
            vars: { '{count}': String(f.goalsCreated) },
        });
    }
    if (lines.length === 0) {
        lines.push({ key: 'nothing', template: "You haven't logged anything yet.", vars: {} });
        return { coverage: 'none', lines, stats };
    }
    const activity = logged + f.statementRows + f.billsSetUp + f.goalsCreated;
    return { coverage: activity === 0 ? 'setup_only' : 'some', lines, stats };
}

/**
 * The one personal line on the ending-soon banner, from what was recorded:
 * "You've logged 23 expenses and set up 4 bills."
 *
 *  · facts not read yet           null: no line at all. A guess ("your bills are
 *                                 set up") before the numbers arrive could be false;
 *  · nothing countable (no bills, no expenses)
 *                                 "Your plan is set up.": the one thing true of a
 *                                 pilot member that never names a bill that does
 *                                 not exist.
 */
export function accessPersonalLine(f: AccessRecapFacts | null): string | null {
    if (!f) return null;
    const expenses = f.manualExpenses + f.scannedExpenses + f.statementRows;
    const bills = f.billsSetUp;
    const phrase = (n: number, one: string, many: string) =>
        (n === 1 ? translateUiString(one) : fillTokens(translateUiString(many), { '{count}': String(n) }));
    const expensePhrase = expenses > 0 ? phrase(expenses, '1 expense', '{count} expenses') : '';
    const billPhrase = bills > 0 ? phrase(bills, '1 bill', '{count} bills') : '';
    if (expensePhrase && billPhrase) {
        return fillTokens(translateUiString("You've logged {expenses} and set up {bills}."), { '{expenses}': expensePhrase, '{bills}': billPhrase });
    }
    if (expensePhrase) return fillTokens(translateUiString("You've logged {expenses}."), { '{expenses}': expensePhrase });
    if (billPhrase) return fillTokens(translateUiString("You've set up {bills}."), { '{bills}': billPhrase });
    return translateUiString('Your plan is set up.');
}

/**
 * The span every access recap counts over: the grant's start to now, or to its end once it is over. The expiry
 * screen, the membership screen in the last 3 days, the recap screen and the Home banner's personal line all read
 * it from here, so the same records give the same numbers on each (G-i).
 */
export function accessRecapWindow(grant: AccessGrant, now: number): { from: number; to: number } {
    return { from: grant.startedAt, to: Math.min(now, grant.endsAt) };
}

/** Count the person's own records inside the grant window. Missing tables/columns count as 0. */
export async function loadAccessRecapFacts(userId: string, grant: AccessGrant, now: number): Promise<AccessRecapFacts> {
    const span = accessRecapWindow(grant, now);
    const from = new Date(span.from).toISOString();
    const to = new Date(span.to).toISOString();
    const count = async (table: string, filter?: (q: any) => any): Promise<number> => {
        try {
            let q: any = supabase.from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId)
                .gte('created_at', from).lt('created_at', to);
            if (filter) q = filter(q);
            const { count: n, error } = await q;
            return error ? 0 : Number(n ?? 0);
        } catch {
            return 0;
        }
    };
    const [manual, scanned, statement, bills, recurring, goals, plan] = await Promise.all([
        count('transactions', q => q.eq('type', 'expense').or('source.is.null,source.eq.manual').eq('is_sample', false)),
        count('transactions', q => q.eq('type', 'expense').eq('source', 'statement_scan')),
        count('transactions', q => q.eq('source', 'statement_import')),
        count('obligations'),
        count('recurring_payments'),
        count('goals'),
        (async () => {
            try {
                const { data, error } = await supabase.from('weekly_plans').select('user_id').eq('user_id', userId).maybeSingle();
                return !error && !!data;
            } catch {
                return false;
            }
        })(),
    ]);
    return {
        manualExpenses: manual,
        scannedExpenses: scanned,
        statementRows: statement,
        billsSetUp: bills + recurring,
        goalsCreated: goals,
        planSaved: plan,
    };
}

/**
 * The plan's own spending since it was saved, as the recap counts it: the wallet's countable spend
 * (no bank account), leaving out what the plan had already set aside (a planned bill recorded as a
 * transaction, a subscription the biller posted). `days` is how many different local days had any.
 */
export interface PlanSpend {
    /** Spent before today, and today. */
    before: number;
    today: number;
    /** Expenses counted. */
    count: number;
    /** Distinct local calendar days with at least one. */
    days: number;
}

export interface PlanSpendRow {
    id?: string | null;
    amount: number | string;
    created_at: string;
    category?: string | null;
    description?: string | null;
    exclude_from_budget?: boolean | null;
    bank_account_id?: string | null;
    is_sample?: boolean | null;
}

export function summarisePlanSpend(rows: readonly PlanSpendRow[], setAsideIds: ReadonlySet<string>, now: Date): PlanSpend {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const days = new Set<string>();
    let before = 0;
    let today = 0;
    let count = 0;
    for (const row of rows) {
        if (row.bank_account_id || row.is_sample === true) continue;
        if (row.id && setAsideIds.has(row.id)) continue;
        if (AUTO_BILLED_MARKER.test(row.description ?? '')) continue;
        if (!isCountableSpend(row as Parameters<typeof isCountableSpend>[0])) continue;
        const at = new Date(row.created_at);
        if (!Number.isFinite(at.getTime())) continue;
        const amount = Math.abs(Number(row.amount));
        if (at.getTime() >= todayStart) today += amount; else before += amount;
        count += 1;
        days.add(`${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`);
    }
    return { before, today, count, days: days.size };
}

/** Fewest whole days a plan must have run before the recap compares spending with it. */
export const PLAN_COMPARE_MIN_DAYS = 3;

/**
 * How much less than the plan allowed the person has spent, over the whole days since the plan was
 * saved (today is still being spent, so it is left out). The plan spreads its money evenly, so its
 * money at the start was what it has now plus what was spent since (the weekly figure's own rewind,
 * lib/weeklySafeToSpend.ts):
 *
 *     rate    = (left now + spent today + spent before today) ÷ (days left + whole days gone)
 *     allowed = rate × whole days gone
 *     under   = allowed − spent before today
 *
 * Floored to the penny so it never says more than is true. null when it would not be honest or kind
 * to say: no plan figure, too few days, nothing logged, or not under.
 */
export function planUnderBy(p: { left: number | null | undefined; daysLeft: number | null | undefined; spend: PlanSpend | null; daysGone: number }): number | null {
    if (p.left == null || !p.spend || p.spend.count === 0 || p.spend.before <= 0) return null;
    const left = Number(p.left);
    const daysLeft = Math.round(Number(p.daysLeft));
    const gone = Math.round(p.daysGone);
    if (!Number.isFinite(left) || left < 0 || !Number.isFinite(daysLeft) || daysLeft < 1 || gone < PLAN_COMPARE_MIN_DAYS) return null;
    const rate = (left + p.spend.today + p.spend.before) / (daysLeft + gone);
    const under = Math.floor((rate * gone - p.spend.before) * 100) / 100;
    return under >= 1 ? under : null;
}

/** Whole local days from the plan's save day to today (today not counted). */
export function planDaysGone(savedAt: string | null | undefined, now: Date): number {
    const saved = savedAt ? new Date(savedAt) : null;
    if (!saved || !Number.isFinite(saved.getTime())) return 0;
    return Math.max(0, calendarDaysBetween(new Date(saved.getFullYear(), saved.getMonth(), saved.getDate()), new Date(now.getFullYear(), now.getMonth(), now.getDate())));
}

/** Read the plan's spending since it was saved. null when it could not be read (the recap then says nothing about it). */
export async function loadPlanSpendSince(userId: string, savedAt: string, now: Date): Promise<PlanSpend | null> {
    try {
        const [txns, setAside] = await Promise.all([
            supabase.from('transactions')
                .select('id, amount, created_at, category, description, exclude_from_budget, bank_account_id, is_sample')
                .eq('user_id', userId).gte('created_at', savedAt).lt('created_at', now.toISOString()),
            supabase.from('planned_cashflows').select('transaction_id').eq('user_id', userId).not('transaction_id', 'is', null),
        ]);
        if (txns.error || setAside.error) return null;
        const ids = new Set<string>(((setAside.data ?? []) as { transaction_id: string | null }[])
            .map(r => r.transaction_id).filter((id): id is string => typeof id === 'string'));
        return summarisePlanSpend((txns.data ?? []) as PlanSpendRow[], ids, now);
    } catch {
        return null;
    }
}
