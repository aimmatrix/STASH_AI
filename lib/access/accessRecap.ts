// lib/access/accessRecap.ts
//
// The access-period recap (S07; ACCEPTANCE N01–N03, U12): what this person
// actually did during THEIR free week, over its exact window, independent of
// the Sunday weekly recap. Only things the database recorded are said; with
// little data it recaps setup, never a trend, a saving or an absence of
// spending (there is no earlier observed week to compare with).

import { supabase } from '../supabase';
import { fillTokens, translateUiString } from '../i18n/translationStore';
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
