// supabase/functions/_shared/expoPush.ts
//
// Shared Expo push sender with ticket parsing, dead-token pruning and a
// receipt sweep. Every push-sending edge function should send through
// `sendPushAndReconcile` instead of fetching exp.host directly.
//
// Why: the Expo push API returns HTTP 200 even when individual tickets fail
// (e.g. `DeviceNotRegistered` after an uninstall). Checking only `res.ok`
// counts those sends as successes forever and the dead token is never
// removed, so the user silently receives nothing for eternity.
//
// Ticket-level errors are handled synchronously here. Errors that only
// surface later in *receipts* (APNs rejections Expo learns about after the
// ticket is issued) are handled by `sweepPushReceipts`, which the hourly
// lifecycle-push cron calls; 'ok' tickets are recorded in `push_tickets`
// (best-effort — if the table doesn't exist yet the send still works).

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const EXPO_BATCH_SIZE = 100;
// Expo asks senders to wait ~15 minutes before fetching receipts.
const RECEIPT_MIN_AGE_MS = 15 * 60 * 1000;
const RECEIPT_SWEEP_LIMIT = 300;

export interface ExpoPushMessage {
    to: string;
    sound?: 'default';
    title: string;
    body: string;
    data?: Record<string, unknown>;
    badge?: number;
    channelId?: string;
}

export interface ExpoSendResult {
    /** Tickets Expo accepted (status 'ok'). */
    okCount: number;
    /** Tickets Expo rejected at send time (any error status). */
    errorCount: number;
    /** Tokens whose ticket came back DeviceNotRegistered (pruned). */
    deadTokens: string[];
}

interface ExpoTicket {
    status: 'ok' | 'error';
    id?: string;
    message?: string;
    details?: { error?: string };
}

function chunk<T>(arr: T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
}

/**
 * Send messages to exp.host in batches of 100 and parse the per-message
 * tickets. Never throws on per-ticket errors; throws only if EVERY batch
 * failed at the HTTP level (so single-user senders keep their existing
 * catch semantics for total failures).
 */
async function sendExpoBatches(
    messages: ExpoPushMessage[],
): Promise<{ result: ExpoSendResult; okTickets: { id: string; token: string }[] }> {
    const result: ExpoSendResult = { okCount: 0, errorCount: 0, deadTokens: [] };
    const okTickets: { id: string; token: string }[] = [];
    if (messages.length === 0) return { result, okTickets };

    let httpFailures = 0;
    let batches = 0;
    for (const batch of chunk(messages, EXPO_BATCH_SIZE)) {
        batches += 1;
        let res: Response;
        try {
            res = await fetch(EXPO_PUSH_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Accept-Encoding': 'gzip, deflate',
                },
                body: JSON.stringify(batch),
            });
        } catch (err) {
            console.error('[expoPush] network error:', err);
            httpFailures += 1;
            result.errorCount += batch.length;
            continue;
        }
        if (!res.ok) {
            console.error('[expoPush] Expo push HTTP', res.status, await res.text().catch(() => ''));
            httpFailures += 1;
            result.errorCount += batch.length;
            continue;
        }
        let tickets: ExpoTicket[] = [];
        try {
            const body = await res.json();
            tickets = Array.isArray(body?.data) ? (body.data as ExpoTicket[]) : [];
        } catch {
            // 200 with an unparseable body — treat as accepted, nothing to reconcile.
            result.okCount += batch.length;
            continue;
        }
        tickets.forEach((ticket, i) => {
            const token = batch[i]?.to;
            if (ticket?.status === 'ok') {
                result.okCount += 1;
                if (ticket.id && token) okTickets.push({ id: ticket.id, token });
                return;
            }
            result.errorCount += 1;
            if (ticket?.details?.error === 'DeviceNotRegistered' && token) {
                result.deadTokens.push(token);
            } else {
                console.error('[expoPush] ticket error:', ticket?.details?.error ?? ticket?.message ?? 'unknown');
            }
        });
    }

    if (batches > 0 && httpFailures === batches) {
        throw new Error('Expo push API error (all batches failed)');
    }
    return { result, okTickets };
}

/** Delete dead tokens for ALL users holding them (a dead device token is dead everywhere). */
export async function pruneDeadTokens(serviceClient: SupabaseClient, tokens: string[]): Promise<void> {
    if (tokens.length === 0) return;
    const unique = [...new Set(tokens)];
    const { error } = await serviceClient.from('push_tokens').delete().in('token', unique);
    if (error) console.error('[expoPush] token prune failed:', error.message);
    else console.log(`[expoPush] pruned ${unique.length} dead push token(s)`);
}

/**
 * Send + reconcile: parse tickets, prune DeviceNotRegistered tokens, record
 * 'ok' ticket ids for the later receipt sweep. Throws only on total HTTP
 * failure. Callers should treat `okCount === 0` as "nothing delivered".
 */
export async function sendPushAndReconcile(
    serviceClient: SupabaseClient,
    messages: ExpoPushMessage[],
    sourceFn: string,
): Promise<ExpoSendResult> {
    const { result, okTickets } = await sendExpoBatches(messages);
    if (result.deadTokens.length > 0) {
        await pruneDeadTokens(serviceClient, result.deadTokens).catch(() => {});
    }
    if (okTickets.length > 0) {
        // Best-effort: if the push_tickets migration hasn't been applied yet
        // this fails quietly and delivery is unaffected.
        const rows = okTickets.map((t) => ({ ticket_id: t.id, token: t.token, source_fn: sourceFn }));
        const { error } = await serviceClient.from('push_tickets').insert(rows);
        if (error) console.warn('[expoPush] ticket record skipped:', error.message);
    }
    return result;
}

/**
 * Check receipts for tickets recorded ≥15 min ago, prune tokens whose
 * receipt says DeviceNotRegistered, and delete the processed rows. Intended
 * to be called once per hourly cron run (lifecycle-push does this).
 */
export async function sweepPushReceipts(
    serviceClient: SupabaseClient,
): Promise<{ checked: number; pruned: number }> {
    const cutoff = new Date(Date.now() - RECEIPT_MIN_AGE_MS).toISOString();
    const { data: rows, error } = await serviceClient
        .from('push_tickets')
        .select('id, ticket_id, token, created_at')
        .lt('created_at', cutoff)
        .limit(RECEIPT_SWEEP_LIMIT);
    if (error) {
        // Table missing (migration not applied) or transient — never block sends.
        console.warn('[expoPush] receipt sweep skipped:', error.message);
        return { checked: 0, pruned: 0 };
    }
    if (!rows || rows.length === 0) return { checked: 0, pruned: 0 };

    type TicketRow = { id: string; ticket_id: string; token: string; created_at: string };
    const ticketRows = rows as TicketRow[];
    const byTicket = new Map<string, string>();
    for (const r of ticketRows) byTicket.set(r.ticket_id, r.token);

    const dead: string[] = [];
    const resolvedTicketIds = new Set<string>();
    try {
        const res = await fetch(EXPO_RECEIPTS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ ids: [...byTicket.keys()] }),
        });
        if (!res.ok) {
            console.warn('[expoPush] getReceipts HTTP', res.status);
            return { checked: 0, pruned: 0 };
        }
        const body = await res.json();
        const receipts = (body?.data ?? {}) as Record<string, { status: string; details?: { error?: string } }>;
        for (const [ticketId, receipt] of Object.entries(receipts)) {
            resolvedTicketIds.add(ticketId);
            if (receipt?.status === 'error' && receipt.details?.error === 'DeviceNotRegistered') {
                const token = byTicket.get(ticketId);
                if (token) dead.push(token);
            }
        }
    } catch (err) {
        console.warn('[expoPush] receipt sweep fetch failed:', err);
        return { checked: 0, pruned: 0 };
    }

    if (dead.length > 0) await pruneDeadTokens(serviceClient, dead).catch(() => {});

    // Delete rows whose receipt was resolved; unresolved (still pending at
    // Expo) rows are retried next sweep until they age out at 3 days.
    const expiry = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const ids = ticketRows
        .filter((r) => resolvedTicketIds.has(r.ticket_id) || new Date(r.created_at).getTime() < expiry)
        .map((r) => r.id);
    if (ids.length > 0) {
        const { error: delError } = await serviceClient.from('push_tickets').delete().in('id', ids);
        if (delError) console.warn('[expoPush] ticket cleanup failed:', delError.message);
    }

    return { checked: ticketRows.length, pruned: dead.length };
}

/**
 * Run a push (or any best-effort side effect) OFF the response path.
 *
 * Why: notification sends are two or three sequential network round-trips
 * (profile lookup → push_tokens lookup → exp.host). Awaiting them inline adds
 * that latency to every settle/create response the user is waiting on, for
 * work the user never sees the result of. Supabase's edge runtime exposes
 * `EdgeRuntime.waitUntil(promise)`, which keeps the isolate alive until the
 * promise settles *after* the response has been flushed — exactly this case.
 *
 * When that global is absent (local `deno serve`, tests) we fall back to a
 * plain fire-and-forget. Either way the task's rejection is swallowed here, so
 * a push failure can never surface as a 500 on the caller's request.
 */
export function deferPush(task: () => Promise<unknown>, label: string): void {
    let promise: Promise<unknown>;
    try {
        promise = Promise.resolve(task());
    } catch (err) {
        // A task that throws synchronously (before returning its promise)
        // must be as harmless as one that rejects.
        console.error(`[${label}] deferred push failed:`, err instanceof Error ? err.message : err);
        return;
    }
    const guarded = promise.catch((err) => {
        console.error(`[${label}] deferred push failed:`, err instanceof Error ? err.message : err);
    });
    // No ambient `declare` — Deno type-checks this cast without extra libs.
    const waitUntil = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
        .EdgeRuntime?.waitUntil;
    if (typeof waitUntil === 'function') {
        try {
            // Call through the EdgeRuntime object so `this` is preserved.
            (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
                .EdgeRuntime!.waitUntil(guarded);
            return;
        } catch (err) {
            // waitUntil itself refused (e.g. response already closed) — the
            // guarded promise is already running, so nothing more to do.
            console.warn(`[${label}] waitUntil unavailable:`, err instanceof Error ? err.message : err);
        }
    }
    // Fire-and-forget: `guarded` already swallows every rejection.
}
