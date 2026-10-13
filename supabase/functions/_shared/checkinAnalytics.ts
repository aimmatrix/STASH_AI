// Pure builder for the one server-side PostHog event the weekly atlas-checkin
// cron sends: `checkin_pushed`, the server leg of the check-in funnel (the
// open / answer / advise legs come from the client). No I/O and no Deno
// globals, so the exact payload is unit-tested under jest.
//
// Privacy (analytics schema 2, final_design.md C14): the event used to carry
// `merchant` (the habit's merchant key, e.g. 'tesco'). It now carries only the
// check-in id (a pseudonymous join key the client events share), the cadence
// enum and `source`. Never a merchant name, an amount, a currency symbol or a
// category: the payload is built from an allowlist, so an extra field on the
// input can never reach PostHog.
//
// Dedupe: `uuid` is deterministic per user + check-in, so a retried capture
// (or a re-run that pushes the same check-in) lands on the SAME PostHog event
// instead of a second one. It falls back to the week when there is no check-in
// id, which bounds the event to one per user per week.

import { deterministicUuid } from './revenueCatAnalytics.ts';

export interface CheckinPushedInput {
    /** Supabase user id; the PostHog distinct_id, as in revenuecat-webhook. */
    userId: string;
    /** atlas_checkins.id of the row the push deep-links to. */
    checkinId?: string | null;
    /** ISO week of the run (`isoWeekKey`); the dedupe seed when there is no check-in id. */
    weekKey: string;
    /**
     * Accepted for callers that have it, deliberately NOT sent: the call this
     * replaces never sent a category, and a transaction category can be a
     * user-typed custom name (the client clamps it for the same reason).
     */
    category?: string | null;
    /** The detector's cadence enum ('weekly' | 'biweekly' | 'monthly'). */
    cadence?: string | null;
}

export interface CheckinPushedCapture {
    event: 'checkin_pushed';
    distinct_id: string;
    uuid: string;
    properties: Record<string, unknown>;
}

const nonEmpty = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/**
 * ISO-8601 week of `d` in UTC, e.g. '2026-W41'. The cron runs once a week
 * (Sunday 19:00 UTC), so this names the run.
 */
export function isoWeekKey(d: Date): string {
    const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    // Thursday of this ISO week decides the year (ISO weeks start on Monday).
    const dow = day.getUTCDay() || 7;
    day.setUTCDate(day.getUTCDate() + 4 - dow);
    const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
    const week = Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
    return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * The capture for a delivered check-in push. Properties are exactly the keys
 * the previous inline call sent minus `merchant` (`checkin_id`, `cadence`),
 * plus `source: 'atlas_checkin'`.
 */
export function checkinPushedCapture(input: CheckinPushedInput): CheckinPushedCapture {
    const checkinId = nonEmpty(input.checkinId);
    const cadence = nonEmpty(input.cadence);
    const properties: Record<string, unknown> = {};
    if (checkinId) properties.checkin_id = checkinId;
    if (cadence) properties.cadence = cadence;
    properties.source = 'atlas_checkin';
    return {
        event: 'checkin_pushed',
        distinct_id: input.userId,
        uuid: deterministicUuid(`checkin_pushed:${input.userId}:${checkinId ?? input.weekKey}`),
        properties,
    };
}
