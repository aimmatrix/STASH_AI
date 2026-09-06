// supabase/functions/summer-week-close/index.ts
//
// Weekly close — cron-called Mon 00:05 Europe/London (pg_cron fires Sun 23:05
// UTC, which IS Mon 00:05 London for the whole BST season). Snapshots the
// just-ended week's winners into summer_weeks and pushes "results are in" to
// every participant. IDEMPOTENT: the summer_weeks PK is the guard, so a retry
// or a second cron firing changes nothing and sends nothing.
//
// Winners here are PROVISIONAL — audit_status starts 'pending' and payout is
// manual after human review (spec §review). Ties resolve DETERMINISTICALLY:
// higher points, then whoever reached their final total first (earliest last
// ledger row), then id — never DB row order, which Postgres does not define.
//
// Auth: Bearer LIFECYCLE_CRON_SECRET via assertCronAuth; config.toml declares
// verify_jwt=false so the gateway lets the cron through.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import {
    addDaysToKey,
    londonDayKey,
    parseSummerConfig,
    seasonWeekNumber,
    weekKeyFor,
} from '../_shared/summerLogic.ts';

function requireEnv(name: string): string {
    const v = Deno.env.get(name);
    if (!v) throw new Error(`Missing env: ${name}`);
    return v;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false } },
    );
}

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const authFailure = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'summer-week-close');
    if (authFailure) return authFailure;

    try {
        const serviceClient = createServiceClient();
        const { data: cfgRows } = await serviceClient.from('summer_config').select('key, value');
        const cfg = parseSummerConfig(cfgRows);
        if (!cfg.active) return json({ skipped: 'inactive' });

        // At Mon 00:05 London "yesterday" is the closed week's Sunday; taking
        // yesterday's Monday also makes late/manual re-runs land on the same
        // closed week all week long.
        const today = londonDayKey();
        const closedWeek = weekKeyFor(addDaysToKey(today, -1));
        const seasonFirstWeek = weekKeyFor(cfg.seasonStart);
        if (closedWeek < seasonFirstWeek || closedWeek > cfg.seasonEnd) {
            return json({ skipped: 'out_of_season', week_key: closedWeek });
        }

        // Aggregate the closed week. Referral points count toward the board
        // (they are capped upstream); squad rows roll up to the squad.
        const { data: rows, error: ledgerErr } = await serviceClient
            .from('summer_points_ledger')
            .select('user_id, squad_id, points, created_at')
            .eq('week_key', closedWeek);
        if (ledgerErr) throw new Error(ledgerErr.message);

        // Real money rides on the winner, so the tie-break must be reproducible:
        // points desc → earliest FINAL scoring event (whoever got there first)
        // → id. lastAt covers adjustments too — a clawback re-opens the race.
        interface Tally { points: number; lastAt: number }
        const solo = new Map<string, Tally>();
        const squads = new Map<string, Tally>();
        for (const r of rows ?? []) {
            const at = Date.parse(r.created_at) || 0;
            const bucket = r.squad_id ? squads : solo;
            const key = r.squad_id ?? r.user_id;
            const cur = bucket.get(key) ?? { points: 0, lastAt: 0 };
            cur.points += r.points ?? 0;
            cur.lastAt = Math.max(cur.lastAt, at);
            bucket.set(key, cur);
        }
        const byRank = (a: [string, Tally], b: [string, Tally]) =>
            b[1].points - a[1].points || a[1].lastAt - b[1].lastAt || a[0].localeCompare(b[0]);
        const [winnerUserRow] = [...solo.entries()].sort(byRank);
        const [winnerSquadRow] = [...squads.entries()].sort(byRank);
        const winnerUser: [string, number] | undefined =
            winnerUserRow ? [winnerUserRow[0], winnerUserRow[1].points] : undefined;
        const winnerSquad: [string, number] | undefined =
            winnerSquadRow ? [winnerSquadRow[0], winnerSquadRow[1].points] : undefined;

        // The PK is the idempotency guard — a duplicate close inserts nothing
        // and, crucially, pushes nothing.
        const { data: inserted, error: insErr } = await serviceClient
            .from('summer_weeks')
            .upsert({
                week_key: closedWeek,
                winner_user_id: winnerUser?.[0] ?? null,
                winner_squad_id: winnerSquad?.[0] ?? null,
                points: {
                    winner_solo: winnerUser?.[1] ?? 0,
                    winner_squad: winnerSquad?.[1] ?? 0,
                    solo_players: solo.size,
                    squads: squads.size,
                },
            }, { onConflict: 'week_key', ignoreDuplicates: true })
            .select('week_key')
            .maybeSingle();
        if (insErr) throw new Error(insErr.message);
        if (!inserted) return json({ skipped: 'already_closed', week_key: closedWeek });

        // Fan the news out to every participant with a push token.
        const weekNo = seasonWeekNumber(closedWeek, cfg);
        const { data: participants } = await serviceClient
            .from('summer_participants')
            .select('user_id');
        const participantIds = (participants ?? []).map((p: { user_id: string }) => p.user_id);
        let sent = 0;
        if (participantIds.length > 0) {
            const { data: tokens } = await serviceClient
                .from('push_tokens')
                .select('token')
                .in('user_id', participantIds);
            const messages: ExpoPushMessage[] = (tokens ?? []).map((t: { token: string }) => ({
                to: t.token,
                sound: 'default',
                title: `Week ${weekNo} results are in ☀️`,
                body: 'See who took the weekly prizes — and where you landed.',
                data: { type: 'summer_week_close', week_key: closedWeek },
            }));
            if (messages.length > 0) {
                try {
                    const result = await sendPushAndReconcile(serviceClient, messages, 'summer-week-close');
                    sent = result.okCount;
                } catch (err) {
                    console.error('[summer-week-close] push failed:', err instanceof Error ? err.message : String(err));
                }
            }
        }

        return json({
            closed: closedWeek,
            week_no: weekNo,
            winner_user_id: winnerUser?.[0] ?? null,
            winner_squad_id: winnerSquad?.[0] ?? null,
            pushed: sent,
        });
    } catch (err) {
        console.error('[summer-week-close] error:', err);
        return json({ error: 'Internal server error' }, 500);
    }
});
