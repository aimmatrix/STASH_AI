// supabase/functions/notify-chore/index.ts
//
// Sends a push notification to the OTHER side of a family_links pair when
// something happens to a family_chores row (created / submitted / approved /
// declined / requested / gift). Caller must be authenticated AND must be the
// side of the link that legitimately triggers that event — a member cannot
// fire "approved", a parent cannot fire "submitted".
//
// Copy is English-only server-side on purpose: the client renders its own
// localised copy in-app, the push body is the only place the server speaks.
// Amounts are emitted as plain `<amount> <currency-code>` — no locale
// formatting server-side (the Arabic bidi hazard lives in the client).
//
// Mismatched actor / missing row / missing link → silent 200 {sent:0}, exactly
// like notify-goal-invite does for a wrong sender. Notifications are not an
// authorization surface; they must never leak "this chore exists".

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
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

const CHORE_EVENTS = ['created', 'submitted', 'approved', 'declined', 'requested', 'gift'] as const;
type ChoreEvent = (typeof CHORE_EVENTS)[number];

/** Events the PARENT fires; everything else is fired by the member. */
const PARENT_EVENTS: ReadonlySet<ChoreEvent> = new Set<ChoreEvent>([
    'created',
    'approved',
    'declined',
    'gift',
]);

interface NotifyPayload {
    chore_id?: string;
    event?: string;
}

interface ChoreRow {
    id: string;
    link_id: string;
    created_by: string | null;
    assignee_id: string | null;
    kind: string | null;
    title: string | null;
    reward_amount: number | string | null;
    reward_currency: string | null;
    decline_reason: string | null;
}

interface LinkRow {
    id: string;
    parent_id: string;
    member_id: string;
    status: string | null;
}

/** Plain `<amount> <CODE>` — deliberately no Intl.NumberFormat server-side. */
function formatReward(amount: number | string | null, currency: string | null): string {
    const n = typeof amount === 'string' ? Number(amount) : amount;
    const safe = typeof n === 'number' && Number.isFinite(n) ? n : 0;
    // Trim a trailing ".00" so whole amounts read naturally in a push body.
    const text = Number.isInteger(safe) ? String(safe) : safe.toFixed(2);
    const code = (currency ?? '').trim();
    return code ? `${text} ${code}` : text;
}

function buildCopy(event: ChoreEvent, chore: ChoreRow): { title: string; body: string } {
    const choreTitle = (chore.title ?? '').trim() || 'A chore';
    const reward = formatReward(chore.reward_amount, chore.reward_currency);

    switch (event) {
        case 'created':
            return { title: 'New chore 🧹', body: `${choreTitle} — earn ${reward}` };
        case 'submitted':
            return { title: 'Proof submitted 📸', body: `${choreTitle} is ready for your review` };
        case 'approved':
            return { title: 'Chore approved 🎉', body: `You earned ${reward} for ${choreTitle}` };
        case 'declined':
            return {
                title: 'Chore declined',
                body: `${choreTitle}: ${(chore.decline_reason ?? '').trim() || 'see the app for details'}`,
            };
        case 'requested':
            return { title: 'Money request 💸', body: `${reward} requested` };
        case 'gift':
            return { title: 'You got money 🎁', body: `${reward} from your family` };
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const body: NotifyPayload = await req.json();
        const choreId = body?.chore_id?.trim();
        if (!choreId) return json({ error: 'Missing chore_id' }, 400, req);

        const event = body?.event?.trim() as ChoreEvent | undefined;
        if (!event || !CHORE_EVENTS.includes(event)) {
            return json({ error: 'Invalid event' }, 400, req);
        }

        const { data: chore } = await serviceClient
            .from('family_chores')
            .select('id, link_id, created_by, assignee_id, kind, title, reward_amount, reward_currency, decline_reason')
            .eq('id', choreId)
            .maybeSingle();

        if (!chore) return json({ sent: 0 }, 200, req);

        const { data: link } = await serviceClient
            .from('family_links')
            .select('id, parent_id, member_id, status')
            .eq('id', (chore as ChoreRow).link_id)
            .maybeSingle();

        if (!link) return json({ sent: 0 }, 200, req);

        const choreRow = chore as ChoreRow;
        const linkRow = link as LinkRow;

        // A removed link stops talking. Never push across a severed pair.
        if (linkRow.status !== 'active') return json({ sent: 0 }, 200, req);

        // Caller must be ON the link…
        const isParent = linkRow.parent_id === user.id;
        const isMember = linkRow.member_id === user.id;
        if (!isParent && !isMember) return json({ sent: 0 }, 200, req);

        // …AND must be the expected actor for this event.
        const expectsParent = PARENT_EVENTS.has(event);
        if (expectsParent && !isParent) return json({ sent: 0 }, 200, req);
        if (!expectsParent) {
            if (!isMember) return json({ sent: 0 }, 200, req);
            // When the chore names an assignee, only that assignee may submit /
            // request against it.
            if (choreRow.assignee_id && choreRow.assignee_id !== user.id) {
                return json({ sent: 0 }, 200, req);
            }
        }

        // Recipient is always the other side of the link.
        const recipientId = isParent ? linkRow.member_id : linkRow.parent_id;

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('token')
            .eq('user_id', recipientId);

        const copy = buildCopy(event, choreRow);

        const messages = (tokens ?? []).map((t: { token: string }) => ({
            to: t.token,
            sound: 'default' as const,
            title: copy.title,
            body: copy.body,
            data: {
                type: 'family_chore',
                chore_id: choreRow.id,
                event,
            },
        }));

        let sentCount = messages.length;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-chore');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-chore] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        return json({ sent: sentCount }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-chore error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
