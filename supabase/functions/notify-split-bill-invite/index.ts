// supabase/functions/notify-split-bill-invite/index.ts
//
// Notifies every participant of a split bill who has a real user_id on BOTH
// channels — a "X wants to split a bill with you" push AND an email, regardless
// of whether the push landed. Skips contact-only participants (no user
// account). The push is best-effort by nature; the email is what reaches
// someone who has notifications off or missed the banner, and money owed is
// exactly the thing that must not go unseen. Repeat calls re-push (rare; the
// client only fires once after create) but do NOT re-email: the email arm
// dedupes per participant via `once` + touchKey.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';
import { sendRawProductEmail } from '../_shared/email.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface BillForEmail {
    id: string;
    title: string;
    currency: string | null;
    total_amount: number | string | null;
    invite_code: string | null;
}

/**
 * "£42.50" where the runtime knows the currency, "GBP 42.50" where it does not.
 * Intl throws a RangeError on an unrecognised currency code, and a split bill's
 * currency is whatever the creator's account was set to — never assume it is
 * one ICU knows.
 */
function formatBillTotal(amount: number, currency: string): string {
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
    } catch {
        return `${currency} ${amount.toFixed(2)}`;
    }
}

/**
 * Sends one participant their split-bill invite email. Returns why it did not
 * send rather than throwing: a mail failure must never turn a created bill into
 * a 500 for the organiser's client.
 *
 * Classed 'transactional' — a named person added this account to a specific
 * bill with a specific amount owed, which is service correspondence, not a
 * campaign. It is still skipped for anyone who has switched lifecycle email
 * off: that flag is the only "do not email me" signal the schema has, and it
 * costs one notification to honour versus sender reputation to ignore.
 */
async function emailSplitBillInvite(
    serviceClient: SupabaseClient,
    recipientId: string,
    participantId: string,
    senderName: string,
    bill: BillForEmail,
    contactName: string | null,
): Promise<string> {
    try {
        const code = (bill.invite_code ?? '').trim().toUpperCase();
        // The CTA is the whole email; without a join code there is nothing to
        // link to and a dead-end mail is worse than none.
        if (!code) return 'no_invite_code';

        const { data: prefs } = await serviceClient
            .from('user_notification_prefs')
            .select('notify_lifecycle_email')
            .eq('user_id', recipientId)
            .maybeSingle();
        // No row means defaults apply, and the column default is true.
        if (prefs && prefs.notify_lifecycle_email === false) return 'opted_out';

        const { data: userData, error: userErr } = await serviceClient.auth.admin.getUserById(recipientId);
        if (userErr || !userData?.user?.email) return 'no_email';

        const { data: recipientProfile } = await serviceClient
            .from('profiles')
            .select('nickname, full_name')
            .eq('id', recipientId)
            .maybeSingle();

        // Same chain as the friend-request helper, plus the name the organiser
        // typed on the participant row as a last resort — for someone who
        // signed up without ever filling in a profile it is the only name we
        // have, and "Hi there," to a person your friend just named is colder
        // than it needs to be.
        const name = (recipientProfile?.nickname ?? '').trim()
            || (recipientProfile?.full_name ?? '').trim().split(/\s+/)[0]
            || (contactName ?? '').trim().split(/\s+/)[0]
            || null;
        const hi = name ? `Hi ${name},` : 'Hi there,';

        const currency = (bill.currency ?? 'GBP').trim().toUpperCase() || 'GBP';
        const totalText = formatBillTotal(Number(bill.total_amount ?? 0) || 0, currency);

        // Same shape lib/inviteLinks.ts buildInviteUrl('split', code) produces —
        // the universal link, so an installed app opens the bill directly and
        // everyone else gets the web landing page.
        const ctaUrl = `https://stashai.co.uk/join/${encodeURIComponent(code)}?k=split`;

        return await sendRawProductEmail({
            supabase: serviceClient,
            userId: recipientId,
            email: userData.user.email,
            subject: `${senderName} wants to split "${bill.title}" with you`,
            heading: "You've been invited to split a bill.",
            paragraphs: [
                `${hi} ${senderName} added you to "${bill.title}" (${totalText}). Open it to tap what you had and see what you owe.`,
                "If you don't have the app on this device, the link below opens the bill in your browser.",
            ],
            cta: 'Open the bill',
            ctaUrl,
            // Keyed on bill + participant: a re-push, a second call for the same
            // bill, or a participant added twice must not mail twice.
            touchKey: `split_bill_invite:${bill.id}:${participantId}`,
            emailClass: 'transactional',
            once: true,
        });
    } catch (err) {
        console.error('[notify-split-bill-invite] email failed:', err instanceof Error ? err.message : String(err));
        return 'error';
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const body = await req.json();
        const billId: string | undefined = body?.bill_id?.trim();
        if (!billId) return json({ error: 'Missing bill_id' }, 400, req);
        // Optional: only these participant rows. The edit screen passes the
        // people it just added so existing invitees are not pushed again
        // (the email arm is already once-per-participant either way).
        const onlyParticipantIds: string[] | null = Array.isArray(body?.participant_ids)
            ? (body.participant_ids as unknown[])
                .filter((v): v is string => typeof v === 'string' && v.length > 0)
                .slice(0, 50)
            : null;
        if (onlyParticipantIds && onlyParticipantIds.length === 0) {
            return json({ sent: 0, emailed: { sent: 0, skipped: 0, failed: 0 } }, 200, req);
        }

        const { data: bill } = await serviceClient
            .from('split_bills')
            .select('id, title, creator_id, currency, total_amount, invite_code')
            .eq('id', billId)
            .maybeSingle();

        if (!bill) return json({ sent: 0 }, 200, req);
        if (bill.creator_id !== user.id) return json({ sent: 0 }, 200, req);

        // Participants tied to real user accounts (not contact-only entries).
        // NB: the FK column is `split_bill_id` (not `bill_id`) — querying the
        // wrong name returned zero rows, so split-bill invites never pushed.
        let partsQuery = serviceClient
            .from('split_bill_participants')
            .select('id, user_id, contact_name, amount_owed')
            .eq('split_bill_id', billId)
            .not('user_id', 'is', null);
        if (onlyParticipantIds) partsQuery = partsQuery.in('id', onlyParticipantIds);
        const { data: parts } = await partsQuery
            .neq('user_id', user.id);

        type Participant = { id: string; user_id: string; contact_name: string | null; amount_owed: number | string | null };
        const recipients = (parts ?? []) as Participant[];
        const recipientIds = recipients.map((p) => p.user_id);
        if (recipientIds.length === 0) return json({ sent: 0, emailed: { sent: 0, skipped: 0, failed: 0 } }, 200, req);

        const { data: senderProfile } = await serviceClient
            .from('profiles')
            .select('username, full_name')
            .eq('id', user.id)
            .maybeSingle();

        const senderName = senderProfile?.username
            ? `@${senderProfile.username}`
            : (senderProfile?.full_name?.split(' ')[0] || 'A friend');

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', recipientIds);

        const messages = (tokens ?? []).map((t: { token: string; user_id: string }) => ({
            to: t.token,
            sound: 'default',
            title: 'Split bill',
            body: `${senderName} wants to split "${bill.title}" with you.`,
            data: {
                type: 'split_bill_invite',
                bill_id: bill.id,
                invite_code: bill.invite_code,
            },
        }));

        let sentCount = messages.length;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-split-bill-invite');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-split-bill-invite] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        // Email every recipient, whatever the push did. allSettled, not all:
        // one bad address must not stop the rest, and no email outcome may
        // change the HTTP status the organiser's client sees.
        const emailed = { sent: 0, skipped: 0, failed: 0 };
        const results = await Promise.allSettled(
            recipients.map((p) =>
                emailSplitBillInvite(serviceClient, p.user_id, p.id, senderName, bill as BillForEmail, p.contact_name)
            ),
        );
        for (const r of results) {
            if (r.status === 'rejected') { emailed.failed += 1; continue; }
            if (r.value === 'sent') emailed.sent += 1;
            else if (r.value === 'error' || r.value === 'send_failed') emailed.failed += 1;
            else emailed.skipped += 1;
        }

        console.log('[notify-split-bill-invite] delivery', { sent: sentCount, emailed });
        return json({ sent: sentCount, emailed }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-split-bill-invite error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
