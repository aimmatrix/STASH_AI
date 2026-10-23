// lib/access/accessRecap.ts
//
// The access-period recap (S07; ACCEPTANCE N01–N03, U12): what this person
// actually did during THEIR free week, over its exact window, independent of
// the Sunday weekly recap. Only things the database recorded are said; with
// little data it recaps setup, never a trend, a saving or an absence of
// spending (there is no earlier observed week to compare with).

import { supabase } from '../supabase';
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

export interface AccessRecap {
    coverage: AccessRecapCoverage;
    lines: AccessRecapLine[];
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function buildAccessRecap(f: AccessRecapFacts): AccessRecap {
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
        lines.push({ key: 'nothing', template: "You haven't logged anything yet this week.", vars: {} });
        return { coverage: 'none', lines };
    }
    const activity = logged + f.statementRows + f.billsSetUp + f.goalsCreated;
    return { coverage: activity === 0 ? 'setup_only' : 'some', lines };
}

/** Count the person's own records inside the grant window. Missing tables/columns count as 0. */
export async function loadAccessRecapFacts(userId: string, grant: AccessGrant, now: number): Promise<AccessRecapFacts> {
    const from = new Date(grant.startedAt).toISOString();
    const to = new Date(Math.min(now, grant.endsAt)).toISOString();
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
