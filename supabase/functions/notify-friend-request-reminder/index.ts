// notify-friend-request-reminder
//
// Daily cron: one reminder for a friend request still waiting 48 hours after
// it was sent, by push and by email. The request itself already went out on
// both channels (notify-friend-request); this is the second and last nudge.
// With a daily run the reminder lands 48 to 72 hours after the request.
//
// Why both channels: of the requests stranded on 2026-09-28, two of three
// recipients had no push token at all, so a push-only reminder would miss
// most of the people it exists for. A tap on the push lands on Friends through
// the same `friend_request` data the first push carries.
//
// Once per request, on each channel: both claim lifecycle_messages
// (user_id, touch_key, channel) under friend_request:<id>:reminder BEFORE
// sending, the way lifecycle-push does, and release the claim only when a
// later run could succeed. A request whose email row exists is done, so
// already-reminded requests leave the working set and a token registered
// weeks later never brings a late push. Rules and copy live in
// _shared/friendRequestReminderLogic.ts. Push respects notify_lifecycle,
// email notify_lifecycle_email; internal accounts and requests re-sent after
// a rejection are skipped.
//
// POST {"dry_run": true} returns what a run would send and sends nothing.
//
// Auth: pg_cron sends public.cron_bearer('notify-friend-request-reminder').
// Deploy with verify_jwt=false (config.toml; the MCP deploy defaults to true,
// which makes the gateway 401 the cron while cron.job_run_details still says
// "succeeded"). Deploy the function before migration
// 20260928130213_notify_friend_request_reminder_cron.sql schedules it.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendRawProductEmail } from '../_shared/email.ts';
import { lifecycleEmailClaimAction, type SendResult } from '../_shared/emailPolicy.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import {
    friendRequestReminderTouchKey,
    isReminderDue,
    recipientGreetingName,
    renderFriendRequestReminderEmail,
    renderFriendRequestReminderPush,
    reminderWindow,
    senderDisplayName,
    type ReminderPerson,
    type ReminderRequest,
} from '../_shared/friendRequestReminderLogic.ts';
import { isPushSendableHour } from '../_shared/lifecycleTouches.ts';

const FN = 'notify-friend-request-reminder';
const MAX_REMINDERS_PER_RUN = 100;
const REMINDER_KEY_PATTERN = 'friend_request:%:reminder';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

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

interface RunSummary {
    eligible: number;
    push_sent: number;
    push_skipped: number;
    email: Record<string, number>;
    errors: string[];
}

/** Claim (user, touch, channel). The claim id, or null when a run already has it. */
async function claim(
    service: SupabaseClient,
    userId: string,
    touchKey: string,
    channel: 'push' | 'email',
    summary: RunSummary,
): Promise<string | null> {
    const { data, error } = await service
        .from('lifecycle_messages')
        .insert({ user_id: userId, touch_key: touchKey, channel })
        .select('id')
        .maybeSingle();
    if (error) {
        if (error.code !== '23505') summary.errors.push(`${channel} claim ${touchKey}: ${error.message}`);
        return null;
    }
    return (data?.id as string | undefined) ?? null;
}

async function releaseClaim(service: SupabaseClient, claimId: string): Promise<void> {
    const { error } = await service.from('lifecycle_messages').delete().eq('id', claimId);
    if (error) console.error(`[${FN}] releasing a claim failed:`, error.message);
}

/** Spent but never sent (opted out, no address, suppressed): not a send. */
async function markClaimUnsent(service: SupabaseClient, claimId: string): Promise<void> {
    const { error } = await service.from('lifecycle_messages').update({ email_class: null }).eq('id', claimId);
    if (error) console.error(`[${FN}] marking an unsent claim failed:`, error.message);
}

async function sendReminderPush(
    service: SupabaseClient,
    request: ReminderRequest,
    recipient: ReminderPerson,
    senderName: string,
    tokens: string[],
    summary: RunSummary,
): Promise<void> {
    const touchKey = friendRequestReminderTouchKey(request.id);
    const claimId = await claim(service, recipient.id, touchKey, 'push', summary);
    if (!claimId) {
        summary.push_skipped += 1;
        return;
    }
    const copy = renderFriendRequestReminderPush(recipient.language, senderName);
    const messages: ExpoPushMessage[] = tokens.map((token) => ({
        to: token,
        sound: 'default',
        title: copy.title,
        body: copy.body,
        data: { type: 'friend_request', request_id: request.id, reminder: true, touch_key: touchKey },
    }));
    try {
        const result = await sendPushAndReconcile(service, messages, FN);
        if (result.okCount > 0) {
            summary.push_sent += 1;
        } else {
            // Nothing accepted: release, so a later run with a live token can send.
            await releaseClaim(service, claimId);
            summary.errors.push(`push ${touchKey}: no ticket accepted`);
        }
    } catch (err) {
        await releaseClaim(service, claimId);
        summary.errors.push(`push ${touchKey}: ${getErrorMessage(err)}`);
    }
}

async function sendReminderEmail(
    service: SupabaseClient,
    request: ReminderRequest,
    recipient: ReminderPerson,
    senderName: string,
    emailOptedOut: boolean,
    summary: RunSummary,
): Promise<void> {
    const touchKey = friendRequestReminderTouchKey(request.id);
    const claimId = await claim(service, recipient.id, touchKey, 'email', summary);
    if (!claimId) return;

    let result: SendResult | 'no_email';
    if (emailOptedOut) {
        result = 'opted_out';
    } else {
        const { data: userData, error } = await service.auth.admin.getUserById(recipient.id);
        const email = error ? null : userData?.user?.email ?? null;
        if (!email) {
            result = 'no_email';
        } else {
            const copy = renderFriendRequestReminderEmail(senderName, recipientGreetingName(recipient));
            try {
                result = await sendRawProductEmail({
                    supabase: service,
                    userId: recipient.id,
                    email,
                    subject: copy.subject,
                    heading: copy.heading,
                    paragraphs: copy.paragraphs,
                    cta: copy.cta,
                    // Same landing as the request email: the app opens directly
                    // when installed (and ?from=email passes them on to Friends),
                    // everyone else gets a page.
                    ctaUrl: 'https://stashai.co.uk/add-friend?from=email',
                    touchKey,
                    emailClass: 'transactional',
                    // The claim row above is the dedupe; the gate refreshes it on send.
                    claimed: true,
                });
            } catch (err) {
                result = 'send_failed';
                summary.errors.push(`email ${touchKey}: ${getErrorMessage(err)}`);
            }
        }
    }

    // Keep the claim when the reminder is spent (sent, or it can never go to
    // this person: marked unsent); release it when a later run may succeed.
    const action = result === 'no_email' ? 'keep_unsent' : lifecycleEmailClaimAction(result);
    if (action === 'release') await releaseClaim(service, claimId);
    else if (action === 'keep_unsent') await markClaimUnsent(service, claimId);
    summary.email[result] = (summary.email[result] ?? 0) + 1;
}

Deno.serve(async (req: Request) => {
    const authFailure = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', FN);
    if (authFailure) return authFailure;

    let dryRun = false;
    try {
        const body = await req.json();
        dryRun = body?.dry_run === true;
    } catch {
        // pg_cron always sends a JSON body; anything else is a normal run.
    }

    const now = new Date();
    if (!dryRun && !isPushSendableHour(now.getUTCHours())) {
        return json({ ok: true, skipped: 'quiet_hours' });
    }

    try {
        const service = createServiceClient();
        const nowMs = now.getTime();
        const { oldestIso, newestIso } = reminderWindow(nowMs);

        const { data: requestRows, error: reqErr } = await service
            .from('friend_requests')
            .select('id, sender_id, recipient_id, status, created_at, updated_at')
            .eq('status', 'pending')
            .gte('created_at', oldestIso)
            .lte('created_at', newestIso)
            .order('created_at', { ascending: true })
            .limit(500);
        if (reqErr) throw new Error(`friend_requests fetch failed: ${reqErr.message}`);
        const requests = (requestRows ?? []) as ReminderRequest[];

        // Already reminded: every reminder row in the window, read by pattern
        // (no id list, so no URL limit), BEFORE the per-run cap, so reminded
        // requests leave the working set instead of crowding out new ones.
        const { data: reminderRows, error: remErr } = await service
            .from('lifecycle_messages')
            .select('touch_key, channel')
            .like('touch_key', REMINDER_KEY_PATTERN)
            .gte('sent_at', oldestIso);
        if (remErr) throw new Error(`lifecycle_messages fetch failed: ${remErr.message}`);
        const emailDone = new Set<string>();
        const pushDone = new Set<string>();
        for (const row of (reminderRows ?? []) as { touch_key: string; channel: string }[]) {
            (row.channel === 'email' ? emailDone : pushDone).add(row.touch_key);
        }

        const candidates = requests
            .filter((r) => !emailDone.has(friendRequestReminderTouchKey(r.id)))
            .slice(0, MAX_REMINDERS_PER_RUN);
        if (candidates.length === 0) return json({ ok: true, dry_run: dryRun, eligible: 0 });

        const personIds = [...new Set(candidates.flatMap((r) => [r.sender_id, r.recipient_id]))];
        const { data: peopleRows, error: peopleErr } = await service
            .from('profiles')
            .select('id, username, nickname, full_name, language, is_internal')
            .in('id', personIds);
        if (peopleErr) throw new Error(`profiles fetch failed: ${peopleErr.message}`);
        const people = new Map(((peopleRows ?? []) as ReminderPerson[]).map((p) => [p.id, p]));

        const due = candidates.filter((r) =>
            isReminderDue(r, people.get(r.sender_id), people.get(r.recipient_id), nowMs));
        if (due.length === 0) return json({ ok: true, dry_run: dryRun, eligible: 0 });

        const recipientIds = [...new Set(due.map((r) => r.recipient_id))];
        const [{ data: tokenRows, error: tokErr }, { data: prefRows, error: prefErr }] = await Promise.all([
            service.from('push_tokens').select('user_id, token').in('user_id', recipientIds),
            service.from('user_notification_prefs')
                .select('user_id, notify_lifecycle, notify_lifecycle_email')
                .in('user_id', recipientIds),
        ]);
        if (tokErr) throw new Error(`push_tokens fetch failed: ${tokErr.message}`);
        if (prefErr) throw new Error(`prefs fetch failed: ${prefErr.message}`);

        const tokensByUser = new Map<string, string[]>();
        for (const row of (tokenRows ?? []) as { user_id: string; token: string }[]) {
            tokensByUser.set(row.user_id, [...(tokensByUser.get(row.user_id) ?? []), row.token]);
        }
        // No prefs row means the defaults, and both columns default to on.
        const pushOff = new Set<string>();
        const emailOff = new Set<string>();
        for (const row of (prefRows ?? []) as { user_id: string; notify_lifecycle: boolean; notify_lifecycle_email: boolean }[]) {
            if (row.notify_lifecycle === false) pushOff.add(row.user_id);
            if (row.notify_lifecycle_email === false) emailOff.add(row.user_id);
        }

        const plan = due.map((request) => {
            const key = friendRequestReminderTouchKey(request.id);
            const tokens = tokensByUser.get(request.recipient_id) ?? [];
            return {
                request,
                tokens,
                push: tokens.length > 0 && !pushOff.has(request.recipient_id) && !pushDone.has(key),
                emailOptedOut: emailOff.has(request.recipient_id),
            };
        });

        if (dryRun) {
            return json({
                ok: true,
                dry_run: true,
                eligible: plan.length,
                plan: plan.map((p) => ({
                    request_id: p.request.id,
                    created_at: p.request.created_at,
                    push: p.push,
                    email: !p.emailOptedOut,
                })),
            });
        }

        const summary: RunSummary = { eligible: plan.length, push_sent: 0, push_skipped: 0, email: {}, errors: [] };
        for (const item of plan) {
            const sender = people.get(item.request.sender_id)!;
            const recipient = people.get(item.request.recipient_id)!;
            const senderName = senderDisplayName(sender);
            if (item.push) {
                await sendReminderPush(service, item.request, recipient, senderName, item.tokens, summary);
            }
            // Email whatever the push did, like the request itself: a push on a
            // locked phone is routinely swiped away unseen.
            await sendReminderEmail(service, item.request, recipient, senderName, item.emailOptedOut, summary);
        }

        console.log(`[${FN}] run`, summary);
        return json({ ok: true, ...summary });
    } catch (err) {
        console.error(`[${FN}] failed:`, getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500);
    }
});
