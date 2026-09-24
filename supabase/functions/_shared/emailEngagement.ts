// ============================================================================
// Resend engagement events → the lifecycle_messages stamp they make
// ============================================================================
// Pure (no Deno globals, no remote imports) so jest can pin it; resend-webhook
// does the one database write. email.opened / email.clicked stamp opened_at /
// clicked_at on the row whose provider_message_id is the event's
// data.email_id, first event only (the write is guarded by `IS NULL`).
// ============================================================================

export type EngagementColumn = 'opened_at' | 'clicked_at';

/** Engagement events → the lifecycle_messages column they stamp. */
export const ENGAGEMENT_COLUMNS: Readonly<Record<string, EngagementColumn>> = {
    'email.opened': 'opened_at',
    'email.clicked': 'clicked_at',
};

/** The event's own time (top-level created_at), else `now`. Always a valid ISO string. */
export function eventTimestamp(event: Record<string, unknown>, now: number = Date.now()): string {
    const raw = event.created_at;
    if (typeof raw === 'string') {
        const ms = Date.parse(raw);
        if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
    return new Date(now).toISOString();
}

export type EngagementStamp =
    | { kind: 'stamp'; column: EngagementColumn; emailId: string; at: string }
    | { kind: 'not_engagement' }
    | { kind: 'no_email_id'; column: EngagementColumn };

/** What a webhook event should stamp, if anything. Never throws. */
export function engagementStampFor(event: Record<string, unknown>, now: number = Date.now()): EngagementStamp {
    const column = ENGAGEMENT_COLUMNS[String(event.type ?? '')];
    if (!column) return { kind: 'not_engagement' };
    const data = event.data && typeof event.data === 'object' ? event.data as Record<string, unknown> : {};
    const emailId = typeof data.email_id === 'string' ? data.email_id.trim() : '';
    if (!emailId) return { kind: 'no_email_id', column };
    return { kind: 'stamp', column, emailId, at: eventTimestamp(event, now) };
}
