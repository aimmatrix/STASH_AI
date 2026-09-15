// notify-split-reminder
//
// Daily cron: nudge people about unsettled split bills.
//
// Two audiences, because most participants are not app users:
//   • debtor  — if they claimed the row (user_id is set) and have a push token,
//     "You still owe £12 for Dinner".
//   • creator — "Sam still owes you £12", deep-linked to the person screen
//     where the share-sheet reminder already lives. Reaches the organiser
//     even when the debtor has no app.
//
// Cadence (shared with the in-app badge): first nudge at 3 days, repeat every
// 7, cap of 3. See _shared/splitReminderLogic.ts.
//
// Auth: pg_cron sends public.cron_bearer('notify-split-reminder').
// Deploy with verify_jwt=false (config.toml). Do not apply the companion
// migration without an explicit go.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import { isPushSendableHour } from '../_shared/lifecycleTouches.ts';
import {
    FIRST_REMINDER_AFTER_DAYS,
    remainingFromAmounts,
    planSends,
    renderSplitPush,
    type ReminderCandidate,
    type ReminderLogRow,
} from '../_shared/splitReminderLogic.ts';

const MAX_SENDS_PER_RUN = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowed = [
        'https://stashai.co.uk',
        'https://www.stashai.co.uk',
        'http://localhost:8081',
        'http://localhost:19006',
    ];
    return {
        'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

function getErrorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function isMissingSchema(err: { code?: string; message?: string } | null): boolean {
    if (!err) return false;
    if (err.code === '42P01' || err.code === '42703') return true;
    const msg = (err.message ?? '').toLowerCase();
    return msg.includes('does not exist') || msg.includes('schema cache');
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    const authFailure = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'notify-split-reminder');
    if (authFailure) return authFailure;

    const now = new Date();
    if (!isPushSendableHour(now.getUTCHours())) {
        return json({ ok: true, skipped: 'quiet_hours', sent: 0 }, 200, req);
    }

    try {
        const service = createServiceClient();
        const nowMs = now.getTime();
        const firstWindowIso = new Date(nowMs - FIRST_REMINDER_AFTER_DAYS * DAY_MS).toISOString();

        const { data: billRows, error: billErr } = await service
            .from('split_bills')
            .select('id, creator_id, title, status, created_at, currency')
            .eq('status', 'open')
            .lte('created_at', firstWindowIso)
            .limit(500);
        if (billErr) throw new Error(`split_bills fetch failed: ${billErr.message}`);
        const bills = (billRows ?? []) as {
            id: string;
            creator_id: string;
            title: string;
            status: string;
            created_at: string;
            currency: string;
        }[];
        if (bills.length === 0) return json({ ok: true, sent: 0, eligible: 0 }, 200, req);

        const billById = new Map(bills.map((b) => [b.id, b]));
        const billIds = bills.map((b) => b.id);

        const { data: partRows, error: partErr } = await service
            .from('split_bill_participants')
            .select(
                'id, split_bill_id, user_id, contact_name, is_self, status, proof_status, amount_owed, amount_owed_local, amount_paid_local, currency_code, last_reminded_at, reminder_count',
            )
            .in('split_bill_id', billIds)
            .eq('is_self', false)
            .neq('status', 'paid');
        if (partErr) {
            if (isMissingSchema(partErr)) {
                return json({ ok: true, skipped: 'schema', sent: 0 }, 200, req);
            }
            throw new Error(`participants fetch failed: ${partErr.message}`);
        }

        const candidates: ReminderCandidate[] = [];
        for (const p of (partRows ?? []) as Record<string, unknown>[]) {
            const bill = billById.get(p.split_bill_id as string);
            if (!bill) continue;
            const remaining = remainingFromAmounts(
                p.amount_owed_local as number | null,
                p.amount_owed as number | null,
                p.amount_paid_local as number | null,
            );
            candidates.push({
                participantId: p.id as string,
                billId: bill.id,
                billTitle: bill.title,
                billStatus: bill.status,
                billCreatedAt: bill.created_at,
                billCurrency: bill.currency,
                creatorId: bill.creator_id,
                userId: (p.user_id as string | null) ?? null,
                contactName: (p.contact_name as string | null) ?? '',
                isSelf: !!p.is_self,
                participantStatus: p.status as string,
                proofStatus: (p.proof_status as string | null) ?? null,
                remaining,
                remainingCurrency: ((p.currency_code as string | null) || bill.currency) as string,
                lastRemindedAt: (p.last_reminded_at as string | null) ?? null,
                reminderCount: Number(p.reminder_count ?? 0) || 0,
            });
        }
        if (candidates.length === 0) return json({ ok: true, sent: 0, eligible: 0 }, 200, req);

        const participantIds = [...new Set(candidates.map((c) => c.participantId))];
        const { data: logRows, error: logErr } = await service
            .from('split_reminder_log')
            .select('participant_id, recipient_user_id, kind, sent_at')
            .in('participant_id', participantIds);
        if (logErr) {
            if (isMissingSchema(logErr)) {
                return json({ ok: true, skipped: 'schema', sent: 0 }, 200, req);
            }
            throw new Error(`split_reminder_log fetch failed: ${logErr.message}`);
        }
        const logs: ReminderLogRow[] = ((logRows ?? []) as {
            participant_id: string;
            recipient_user_id: string;
            kind: 'debtor' | 'creator';
            sent_at: string;
        }[]).map((r) => ({
            participantId: r.participant_id,
            recipientUserId: r.recipient_user_id,
            kind: r.kind,
            sentAt: r.sent_at,
        }));

        const recipientIds = [...new Set(candidates.flatMap((c) => [c.creatorId, c.userId].filter((id): id is string => !!id)))];

        const { data: tokenRows, error: tokErr } = await service
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', recipientIds);
        if (tokErr) throw new Error(`push_tokens fetch failed: ${tokErr.message}`);
        const tokensByUser = new Map<string, string[]>();
        for (const row of (tokenRows ?? []) as { user_id: string; token: string }[]) {
            const list = tokensByUser.get(row.user_id) ?? [];
            list.push(row.token);
            tokensByUser.set(row.user_id, list);
        }
        const tokenUserIds = new Set(tokensByUser.keys());

        const { data: prefRows, error: prefErr } = await service
            .from('user_notification_prefs')
            .select('user_id, notify_split_reminder')
            .in('user_id', recipientIds);
        if (prefErr && !isMissingSchema(prefErr)) {
            throw new Error(`prefs fetch failed: ${prefErr.message}`);
        }
        const optedOut = new Set<string>();
        for (const row of (prefRows ?? []) as { user_id: string; notify_split_reminder: boolean | null }[]) {
            if (row.notify_split_reminder === false) optedOut.add(row.user_id);
        }

        const planned = planSends({ now: nowMs, candidates, logs, optedOut, tokenUserIds })
            .slice(0, MAX_SENDS_PER_RUN);
        if (planned.length === 0) {
            return json({ ok: true, sent: 0, eligible: candidates.length }, 200, req);
        }

        const { data: profileRows, error: profErr } = await service
            .from('profiles')
            .select('id, language')
            .in('id', planned.map((p) => p.recipientUserId));
        if (profErr) throw new Error(`profiles fetch failed: ${profErr.message}`);
        const langByUser = new Map<string, string | null>();
        for (const p of (profileRows ?? []) as { id: string; language: string | null }[]) {
            langByUser.set(p.id, p.language);
        }

        const messages: ExpoPushMessage[] = [];
        const claimed: { id: string; participantId: string; kind: 'debtor' | 'creator' }[] = [];

        for (const send of planned) {
            const tokens = tokensByUser.get(send.recipientUserId);
            if (!tokens?.length) continue;

            const { data: claim, error: claimErr } = await service
                .from('split_reminder_log')
                .insert({
                    participant_id: send.participantId,
                    recipient_user_id: send.recipientUserId,
                    kind: send.kind,
                    wave: send.wave,
                })
                .select('id')
                .maybeSingle();
            if (claimErr) {
                // Unique violation = another run already claimed this wave.
                if (claimErr.code === '23505') continue;
                console.error('[notify-split-reminder] claim failed:', claimErr.message);
                continue;
            }
            if (claim?.id) {
                claimed.push({ id: claim.id as string, participantId: send.participantId, kind: send.kind });
            }

            if (send.kind === 'creator') {
                const { data: current } = await service
                    .from('split_bill_participants')
                    .select('reminder_count')
                    .eq('id', send.participantId)
                    .maybeSingle();
                const currentCount = Number((current as { reminder_count?: number | null } | null)?.reminder_count ?? 0);
                const next = (Number.isFinite(currentCount) && currentCount > 0 ? currentCount : 0) + 1;
                await service
                    .from('split_bill_participants')
                    .update({ last_reminded_at: now.toISOString(), reminder_count: next })
                    .eq('id', send.participantId);
            }

            const copy = renderSplitPush(send.kind, langByUser.get(send.recipientUserId), {
                amount: send.amount,
                name: send.name,
                title: send.title,
            });
            const data = send.kind === 'debtor'
                ? { type: 'split_bill_owed', bill_id: send.billId, participant_id: send.participantId }
                : { type: 'split_bill_chase', bill_id: send.billId, participant_id: send.participantId };

            for (const token of tokens) {
                messages.push({
                    to: token,
                    sound: 'default',
                    title: copy.title,
                    body: copy.body,
                    data,
                });
            }
        }

        if (messages.length === 0) {
            return json({ ok: true, sent: 0, eligible: candidates.length }, 200, req);
        }

        const result = await sendPushAndReconcile(service, messages, 'notify-split-reminder');
        if (result.okCount === 0 && result.errorCount > 0) {
            for (const row of claimed) {
                await service.from('split_reminder_log').delete().eq('id', row.id);
            }
        }

        return json({
            ok: true,
            eligible: candidates.length,
            planned: planned.length,
            sent: result.okCount,
            errors: result.errorCount,
        }, 200, req);
    } catch (err) {
        console.error('[notify-split-reminder] failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});
