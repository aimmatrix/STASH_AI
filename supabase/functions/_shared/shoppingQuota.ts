// supabase/functions/_shared/shoppingQuota.ts
//
// Give a user's daily shop search back when they got nothing for it. Pure of Deno
// (the client is injected) so jest can drive it.
//
// consume_free_action has no refund twin and adding one needs a migration, so this
// writes free_action_usage directly (service role only). The update is conditional
// on the value just read, so a concurrent search can only cost a missed refund,
// never a double one. Best-effort: a failed refund must not fail the reply.
//
// The global ceiling is NOT refunded: it is the daily spend limit, and a failed
// search has usually already paid for Parallel.

interface QuotaClient {
    from(table: string): any;
}

export async function refundDailySearch(client: QuotaClient, userId: string, action: string): Promise<boolean> {
    try {
        const { data, error } = await client
            .from('free_action_usage')
            .select('used')
            .eq('user_id', userId)
            .eq('action', action)
            .maybeSingle();
        if (error || typeof data?.used !== 'number' || data.used <= 0) return false;
        const { error: updateError } = await client
            .from('free_action_usage')
            .update({ used: data.used - 1 })
            .eq('user_id', userId)
            .eq('action', action)
            .eq('used', data.used);
        return !updateError;
    } catch {
        return false;
    }
}
