import { supabase } from '../supabase';
import { withDeadline } from '../withDeadline';
import { planDate } from '../plannedCashflows';
import { markPlanHome, readPlanHome, type PlanHomeMarker } from './planHome';

/**
 * PostgREST's answer when a write or read names a column the live table does
 * not have yet (PGRST204 on a payload, 42703 on a query). The vNext columns
 * (supabase/migrations/20261023130000_weekly_plans_vnext_fields.sql) are
 * written only for vNext plans and are optional until that migration runs.
 */
function isUnknownColumnError(error: unknown): boolean {
    const code = (error as { code?: unknown } | null)?.code;
    return code === 'PGRST204' || code === '42703';
}

function sameInstant(a: string | null | undefined, b: string | null | undefined): boolean {
    const x = Date.parse(a ?? '');
    const y = Date.parse(b ?? '');
    return Number.isFinite(x) && x === y;
}

export async function savePlanHomeToServer(marker: PlanHomeMarker): Promise<void> {
    if (!marker.userId || !planDate(marker.endDate)) throw new Error('Invalid plan');
    const row = {
        user_id: marker.userId, end_date: marker.endDate, date_mode: marker.dateMode,
        protected_amount: marker.protectedAmount ?? 0,
        payments_mode: marker.paymentsMode ?? 'later', saved_at: marker.savedAt || new Date().toISOString(),
    };
    const vnextFields = marker.flow === 'vnext'
        ? { onboarding_flow: 'vnext', bills_unknown: marker.billsUnknown === true } : null;
    let { error } = await withDeadline(supabase.from('weekly_plans')
        .upsert(vnextFields ? { ...row, ...vnextFields } : row, { onConflict: 'user_id' }));
    // Before the vNext columns exist, keep the plan and drop only them: the
    // device marker below still carries both for this phone.
    if (error && vnextFields && isUnknownColumnError(error)) {
        ({ error } = await withDeadline(supabase.from('weekly_plans').upsert(row, { onConflict: 'user_id' })));
    }
    if (error) throw error;
    await markPlanHome(marker);
}

/** Server wins across devices. An owner-matched legacy marker is migrated once. */
export async function recoverPlanHome(userId: string): Promise<PlanHomeMarker | null> {
    const local = await readPlanHome();
    const ownLocal = local?.userId === userId && planDate(local.endDate) ? local : null;
    // Every column, so the optional vNext ones are read once they exist and a
    // table without them is not an error.
    const { data, error } = await withDeadline(supabase.from('weekly_plans')
        .select('*').eq('user_id', userId).maybeSingle());
    if (error) throw error;
    if (data) {
        if (!planDate(data.end_date) || !['date', 'target'].includes(data.date_mode)) throw new Error('Invalid saved plan');
        const marker: PlanHomeMarker = { userId, endDate: data.end_date, dateMode: data.date_mode,
            paymentsMode: data.payments_mode, savedAt: data.saved_at };
        if (data.protected_amount != null) {
            const amount = Number(data.protected_amount);
            if (!Number.isFinite(amount) || amount < 0) throw new Error('Invalid saved reserve');
            marker.protectedAmount = amount;
        }
        if (data.onboarding_flow === 'vnext') marker.flow = 'vnext';
        if (data.bills_unknown === true) marker.billsUnknown = true;
        // This phone's extras for the SAME saved plan survive the server read:
        // the vNext flow and unknown bills until the server stores them, and the
        // opening balance, which only ever lives on the device that saved it.
        if (ownLocal && sameInstant(ownLocal.savedAt, data.saved_at)) {
            if (ownLocal.flow === 'vnext') marker.flow = 'vnext';
            if (ownLocal.billsUnknown === true && typeof data.bills_unknown !== 'boolean') marker.billsUnknown = true;
            if (ownLocal.openingBalance !== undefined) marker.openingBalance = ownLocal.openingBalance;
            if (ownLocal.openingBalanceAt !== undefined) marker.openingBalanceAt = ownLocal.openingBalanceAt;
        }
        await markPlanHome(marker);
        return marker;
    }
    if (ownLocal) {
        // Do not overwrite a plan saved by another device during this read.
        const { error: migrationError } = await withDeadline(supabase.from('weekly_plans').upsert({
            user_id: userId, end_date: ownLocal.endDate, date_mode: ownLocal.dateMode,
            protected_amount: ownLocal.protectedAmount ?? 0,
            payments_mode: ownLocal.paymentsMode ?? 'later', saved_at: ownLocal.savedAt || new Date().toISOString(),
        }, { onConflict: 'user_id', ignoreDuplicates: true }));
        if (migrationError) throw migrationError;
        return ownLocal;
    }
    return null;
}
