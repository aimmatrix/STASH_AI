import { supabase } from '../supabase';
import { withDeadline } from '../withDeadline';
import { planDate } from '../plannedCashflows';
import { markPlanHome, readPlanHome, type PlanHomeMarker } from './planHome';

export async function savePlanHomeToServer(marker: PlanHomeMarker): Promise<void> {
    if (!marker.userId || !planDate(marker.endDate)) throw new Error('Invalid plan');
    const { error } = await withDeadline(supabase.from('weekly_plans').upsert({
        user_id: marker.userId, end_date: marker.endDate, date_mode: marker.dateMode,
        protected_amount: marker.protectedAmount ?? 0,
        payments_mode: marker.paymentsMode ?? 'later', saved_at: marker.savedAt || new Date().toISOString(),
    }, { onConflict: 'user_id' }));
    if (error) throw error;
    await markPlanHome(marker);
}

/** Server wins across devices. An owner-matched legacy marker is migrated once. */
export async function recoverPlanHome(userId: string): Promise<PlanHomeMarker | null> {
    const local = await readPlanHome();
    const ownLocal = local?.userId === userId && planDate(local.endDate) ? local : null;
    const { data, error } = await withDeadline(supabase.from('weekly_plans')
        .select('end_date,date_mode,payments_mode,saved_at,protected_amount').eq('user_id', userId).maybeSingle());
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
