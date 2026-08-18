// supabase/functions/notify-chore/index.ts
//
// Sends a push notification to the OTHER side of a family_links pair when
// something happens to a family_chores row (created / submitted / approved /
// declined / requested / gift), or when the link itself changes state
// (joined, the friend→family request, and the Family Monitoring consent
// handshake). Caller must be authenticated AND must be the side of the link
// that legitimately triggers that event — a member cannot fire "approved", a
// parent cannot fire "submitted", and only the member can accept or decline
// monitoring.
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

const CHORE_EVENTS = [
    'created',
    'submitted',
    'approved',
    'declined',
    'requested',
    'gift',
    'cancelled',
    'joined',
    'link_requested',
    'monitor_requested',
    'monitor_accepted',
    'monitor_declined',
    'monitor_stopped',
] as const;
type ChoreEvent = (typeof CHORE_EVENTS)[number];

/**
 * Link-level events: there is no family_chores row, the link itself is the
 * subject. They take the link-only path before any chore lookup.
 *
 * 'link_requested' is the friend→family request (request_family_link): the
 * only link event that fires on a PENDING row, from its requester. The accept
 * deliberately reuses 'joined' — "accepted your invite" is exactly the copy,
 * and the active-link + other-side-recipient verification already fits.
 */
const LINK_EVENTS: ReadonlySet<ChoreEvent> = new Set<ChoreEvent>([
    'joined',
    'link_requested',
    'monitor_requested',
    'monitor_accepted',
    'monitor_declined',
    'monitor_stopped',
]);

/** Family Monitoring consent handshake — a subset of LINK_EVENTS. */
type MonitorEvent = 'monitor_requested' | 'monitor_accepted' | 'monitor_declined' | 'monitor_stopped';

/**
 * Which side of the link may fire each monitoring event. The parent asks; only
 * the member answers (consent is theirs to give); either side can stop.
 */
const MONITOR_ACTOR: Record<MonitorEvent, 'parent' | 'member' | 'either'> = {
    monitor_requested: 'parent',
    monitor_accepted: 'member',
    monitor_declined: 'member',
    monitor_stopped: 'either',
};

/** Events the PARENT fires; everything else is fired by the member. */
const PARENT_EVENTS: ReadonlySet<ChoreEvent> = new Set<ChoreEvent>([
    'created',
    'approved',
    'declined',
    'gift',
]);

interface NotifyPayload {
    chore_id?: string;
    link_id?: string;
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
    monitoring_requested_at?: string | null;
    monitoring_consented_at?: string | null;
    /** Initiator of a friend→family request; NULL on invite-code links. */
    requested_by?: string | null;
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
        case 'cancelled':
            return {
                title: chore.kind === 'request' ? 'Request cancelled' : 'Chore cancelled',
                body: `${choreTitle} was cancelled`,
            };
        case 'joined':
        case 'link_requested':
        case 'monitor_requested':
        case 'monitor_accepted':
        case 'monitor_declined':
        case 'monitor_stopped':
            // Unreachable — link-level events take the link-only path and get
            // their copy from buildMonitorCopy / the inline branches.
            return { title: 'Family connected 🎉', body: 'Your invite was accepted' };
    }
}

/**
 * Copy for the monitoring consent handshake. Deliberately plain: the request
 * push must read as an ask the member can refuse, not as a notice that
 * watching has started.
 */
function buildMonitorCopy(event: MonitorEvent, actorName: string): { title: string; body: string } {
    switch (event) {
        case 'monitor_requested':
            return {
                title: 'Family monitoring',
                body: `${actorName} asked to see your spending summary. You choose — open Family to respond.`,
            };
        case 'monitor_accepted':
            return {
                title: 'Family monitoring',
                body: `${actorName} accepted spending summary sharing.`,
            };
        case 'monitor_declined':
            return {
                title: 'Family monitoring',
                body: `${actorName} declined spending summary sharing.`,
            };
        case 'monitor_stopped':
            return {
                title: 'Family monitoring',
                body: `${actorName} turned off spending summary sharing.`,
            };
    }
}

/** Same precedence the client uses for a person's display name. */
function displayName(p: { nickname?: string | null; username?: string | null; full_name?: string | null } | null): string {
    for (const candidate of [p?.nickname, p?.username, p?.full_name]) {
        const trimmed = (candidate ?? '').trim();
        if (trimmed) return trimmed;
    }
    return 'Someone';
}

/**
 * How many family items are waiting on THIS user — the same definition
 * FamilyCard's "N waiting" badge uses (assignee_id is always the member
 * seat): assignee=me → chores I still have to do; assignee≠me → proof to
 * review or a request to decide. Best-effort: any failure counts as 0 so a
 * badge hiccup never blocks the push itself.
 */
// deno-lint-ignore no-explicit-any
async function actionableCountFor(serviceClient: any, userId: string): Promise<number> {
    try {
        const { data: links } = await serviceClient
            .from('family_links')
            .select('id')
            .eq('status', 'active')
            .or(`parent_id.eq.${userId},member_id.eq.${userId}`);

        const linkIds = (links ?? []).map((l: { id: string }) => l.id);
        if (linkIds.length === 0) return 0;

        const { count } = await serviceClient
            .from('family_chores')
            .select('id', { count: 'exact', head: true })
            .in('link_id', linkIds)
            .or(
                `and(assignee_id.eq.${userId},kind.eq.chore,status.eq.open),`
                + `and(assignee_id.neq.${userId},kind.eq.chore,status.eq.submitted),`
                + `and(assignee_id.neq.${userId},kind.eq.request,status.eq.open)`,
            );
        return count ?? 0;
    } catch {
        return 0;
    }
}

/** Fan a single title/body out to every push token the recipient has. */
// deno-lint-ignore no-explicit-any
async function sendToRecipient(
    serviceClient: any,
    recipientId: string,
    copy: { title: string; body: string },
    data: Record<string, string>,
    req: Request,
): Promise<Response> {
    const { data: tokens } = await serviceClient
        .from('push_tokens')
        .select('token')
        .eq('user_id', recipientId);

    if (!tokens || tokens.length === 0) return json({ sent: 0 }, 200, req);

    // iOS app-icon badge = items waiting on the recipient right now. The
    // triggering row is already committed (clients notify after RPC success),
    // so this count includes it.
    const badge = await actionableCountFor(serviceClient, recipientId);

    const messages = (tokens ?? []).map((t: { token: string }) => ({
        to: t.token,
        sound: 'default' as const,
        title: copy.title,
        body: copy.body,
        badge,
        data,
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
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const body: NotifyPayload = await req.json();

        const event = body?.event?.trim() as ChoreEvent | undefined;
        if (!event || !CHORE_EVENTS.includes(event)) {
            return json({ error: 'Invalid event' }, 400, req);
        }

        // ── Link-level events: there is no chore row ──────────────────────
        if (LINK_EVENTS.has(event)) {
            const linkId = body?.link_id?.trim();
            if (!linkId) return json({ error: 'Missing link_id' }, 400, req);

            const { data: joinedLink } = await serviceClient
                .from('family_links')
                .select('id, parent_id, member_id, status, monitoring_requested_at, monitoring_consented_at, requested_by')
                .eq('id', linkId)
                .maybeSingle();

            if (!joinedLink) return json({ sent: 0 }, 200, req);
            const jl = joinedLink as LinkRow;
            // 'link_requested' is the one event whose subject is a PENDING row;
            // every other link event only exists on a live link.
            if (event === 'link_requested') {
                if (jl.status !== 'pending') return json({ sent: 0 }, 200, req);
            } else if (jl.status !== 'active') {
                return json({ sent: 0 }, 200, req);
            }

            const callerIsParent = jl.parent_id === user.id;
            const callerIsMember = jl.member_id === user.id;
            if (!callerIsParent && !callerIsMember) return json({ sent: 0 }, 200, req);

            // Only the requester announces their own request; the DB row is
            // the witness, same replay posture as the monitor_* gates below.
            if (event === 'link_requested') {
                if (!jl.requested_by || jl.requested_by !== user.id) {
                    return json({ sent: 0 }, 200, req);
                }
                const { data: requester } = await serviceClient
                    .from('profiles')
                    .select('nickname, username, full_name')
                    .eq('id', user.id)
                    .maybeSingle();
                return sendToRecipient(
                    serviceClient,
                    callerIsParent ? jl.member_id : jl.parent_id,
                    {
                        title: 'Family request 👋',
                        body: `${displayName(requester)} wants to add you as family`,
                    },
                    { type: 'family_link', link_id: jl.id, event },
                    req,
                );
            }

            // Wrong side firing a consent event → silent 200, same posture as
            // a mismatched chore actor. Never confirm the link's state.
            if (event !== 'joined') {
                const expected = MONITOR_ACTOR[event as MonitorEvent];
                if (expected === 'parent' && !callerIsParent) return json({ sent: 0 }, 200, req);
                if (expected === 'member' && !callerIsMember) return json({ sent: 0 }, 200, req);

                // …and the LINK must actually be in the state the event claims.
                // These calls are client-invoked (the RPC succeeds, then the app
                // fires the push), so without this a caller could replay any
                // monitor_* event at will and spam the counterpart. The DB is
                // the witness; a mismatch is a silent 200 like a wrong actor,
                // never a confirmation of what the state really is.
                const requestedAt = jl.monitoring_requested_at ?? null;
                const consentedAt = jl.monitoring_consented_at ?? null;
                const monitorEvent = event as MonitorEvent;
                const stateMatches =
                    monitorEvent === 'monitor_requested'
                        ? requestedAt !== null && consentedAt === null
                        : monitorEvent === 'monitor_accepted'
                            ? consentedAt !== null
                            : monitorEvent === 'monitor_declined'
                                ? requestedAt === null && consentedAt === null
                                : /* monitor_stopped */ consentedAt === null;
                if (!stateMatches) return json({ sent: 0 }, 200, req);
            }

            const { data: actor } = await serviceClient
                .from('profiles')
                .select('nickname, username, full_name')
                .eq('id', user.id)
                .maybeSingle();

            const recipientId = callerIsParent ? jl.member_id : jl.parent_id;

            if (event === 'joined') {
                return sendToRecipient(
                    serviceClient,
                    recipientId,
                    {
                        title: 'Family connected 🎉',
                        body: `${displayName(actor)} accepted your invite`,
                    },
                    { type: 'family_link', link_id: jl.id, event },
                    req,
                );
            }

            return sendToRecipient(
                serviceClient,
                recipientId,
                buildMonitorCopy(event as MonitorEvent, displayName(actor)),
                { type: 'family_monitor', link_id: jl.id, event },
                req,
            );
        }

        const choreId = body?.chore_id?.trim();
        if (!choreId) return json({ error: 'Missing chore_id' }, 400, req);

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

        // …AND must be the expected actor for this event. 'cancelled' can be
        // fired by either side, but only by whoever created the row — same
        // rule cancel_family_chore enforces.
        if (event === 'cancelled') {
            if (choreRow.created_by !== user.id) return json({ sent: 0 }, 200, req);
        } else {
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
        }

        // Recipient is always the other side of the link.
        return sendToRecipient(
            serviceClient,
            isParent ? linkRow.member_id : linkRow.parent_id,
            buildCopy(event, choreRow),
            { type: 'family_chore', chore_id: choreRow.id, event },
            req,
        );
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-chore error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
