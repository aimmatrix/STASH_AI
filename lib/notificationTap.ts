/**
 * Notification tap routing, kept free of native imports so it can be unit
 * tested. `app/_layout.tsx` owns the side effects and passes them in as
 * `TapDeps`; this module decides what a tap means, makes sure each tap is
 * handled once, and holds taps that arrive before sign-in.
 *
 * Why this exists (UK activation, 2026-09-23):
 * - The cold-start pickup used to drop any response whose notification was
 *   delivered more than 30s earlier. `notification.date` is the DELIVERY time,
 *   so tapping the 8:30pm reminder a few minutes later did nothing. Instead,
 *   each handled response is cleared (`clearLast`) and remembered by key, so a
 *   stale response can't be routed twice.
 * - A launch tap arrives through both the cold-start pickup and the listener;
 *   the key once-gate handles it once.
 * - A tap that lands with no real user is held (at most 5, for 30 minutes) and
 *   routed when a user is signed in, including one restored later (an offline
 *   cold start with an expired token settles signed out, then the same account
 *   comes back on the next token refresh).
 * - Which account a held tap belongs to:
 *   - A logging reminder (`daily-log:<uid>:<YYYY-MM-DD>`, or the legacy
 *     repeating `daily-log:<uid>`) names its owner and is only ever routed for
 *     that account.
 *   - A server push (`data.type`: a card, goal, bill, friend...) names nobody
 *     but carries that account's ids. It is held only while this launch is
 *     still restoring the session (whose account it is for); once auth settles
 *     with no real user (signed out, anonymous, or a timed-out restore), it is
 *     dropped, so it can never open inside whichever account signs in next.
 *   - An action tap (log today, quick add, weekly recap, rate, hours) carries
 *     no account data and opens for whoever signs in.
 * - "Log today" taps go to the log-entry target (the balance check-in), never
 *   a paywall.
 * - Logging habit pilot (loggingCatchUp flag): a `daily-log:*` reminder tap asks
 *   Home for the catch-up instead (lib/catchUpEvents), for the day in the
 *   reminder's own identifier, so a tap that comes days late still names its
 *   own date. Flag off: unchanged. Same owner check and once-gate as ever.
 */

import { requestCatchUpOpen } from './catchUpEvents';
import { cleanAttributionKey } from './deepLinkAttribution';
import { isLoggingCatchUpEnabled } from './featureFlags';

export type NotificationRoute =
    | { kind: 'log' }
    | { kind: 'quick_add' }
    | { kind: 'weekly_summary' }
    | { kind: 'rate_app' }
    | { kind: 'hourly_hours_prompt' }
    | { kind: 'typed' }
    | { kind: 'none' };

export interface TapDeps {
    /** The signed-in, non-anonymous user id, or null. */
    getUserId(): string | null;
    /**
     * True while this launch is still restoring the session (or re-checking it
     * after a retry). A timed-out restore is NOT pending: nobody is known to be
     * signed in, so a held server push is dropped then.
     */
    isAuthPending(): boolean;
    /** Opens the log-entry target and resolves to where it went. */
    openLog(): Promise<string>;
    openQuickAdd(): void;
    /**
     * Brings Home to the front (the catch-up sheet opens there). Optional so
     * existing callers keep working; the catch-up request itself is made by this
     * module and waits for Home to mount, so a missing dep only means the app
     * stays on whatever screen it opened on.
     */
    openHome?(): void;
    markWeeklyRecap(): void;
    openReview(): void;
    hourlyPrompt(): void;
    /**
     * Routes a `data.type` push. May return (or resolve to) the destination it
     * chose, e.g. a lifecycle push with target 'log'; otherwise 'typed' is
     * tracked.
     */
    typed(data: Record<string, unknown>): void | string | Promise<string | void>;
    clearLast(): void;
    track(p: { action: string; kind: string; cold_start: boolean; destination: string; touch_key: string }): void;
}

export interface ResponseHandler {
    handle(response: unknown, coldStart: boolean): void;
    flush(): void;
}

const MAX_QUEUED = 5;
const MAX_REMEMBERED = 50;
/** A held tap older than this is dropped instead of opening out of the blue. */
export const HELD_TAP_TTL_MS = 30 * 60 * 1000;
const MAX_LABEL = 40;
const REMINDER_PREFIX = 'daily-log:';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function clip(value: string): string {
    return value.length > MAX_LABEL ? value.slice(0, MAX_LABEL) : value;
}

function nonEmptyString(value: unknown): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * action 'scan_expenses' | 'log_today' | 'streak_reminder' → log; 'quick_expense' → quick_add;
 * 'weekly_summary'; 'rate_app'; 'hourly_hours_prompt'; no action on an
 * object → typed; anything else → none.
 */
export function decideNotificationRoute(data: unknown): NotificationRoute {
    const d = asRecord(data);
    if (!d) return { kind: 'none' };
    const action = d.action;
    if (action === undefined || action === null || action === '') return { kind: 'typed' };
    switch (action) {
        case 'scan_expenses':
        case 'log_today':
        // The day-4+ streak nudge ("log something today to keep it alive").
        case 'streak_reminder':
            return { kind: 'log' };
        case 'quick_expense':
            return { kind: 'quick_add' };
        case 'weekly_summary':
            return { kind: 'weekly_summary' };
        case 'rate_app':
            return { kind: 'rate_app' };
        case 'hourly_hours_prompt':
            return { kind: 'hourly_hours_prompt' };
        default:
            return { kind: 'none' };
    }
}

/**
 * Which server touch a push was, for analytics: `data.touch_key`, else
 * `data.touch` (what live lifecycle pushes send), else `data.type`, else
 * `data.kind`, else 'unknown'. The value is mapped onto the static touch
 * families in lib/attributionKeys.ts (`friend_request:<uuid>:reminder` ->
 * `friend_request:reminder`); a value that is not a known touch is 'other', so
 * a key can never carry a person or a record.
 */
export function notificationTouchKey(data: unknown): string {
    const d = asRecord(data);
    const raw = nonEmptyString(d?.touch_key) ?? nonEmptyString(d?.touch) ?? nonEmptyString(d?.type) ?? nonEmptyString(d?.kind);
    if (raw === null) return 'unknown';
    return cleanAttributionKey(raw) ?? 'unknown';
}

/** `${identifier}:${date}`. A daily reminder reuses its identifier, so the delivery date tells the days apart. */
export function notificationResponseKey(r: { notification: { date: number; request: { identifier: string } } }): string {
    return `${r.notification.request.identifier}:${r.notification.date}`;
}

/**
 * What sent the notification, for analytics:
 * 'daily-log:*' → 'logging_reminder'; 'daily_checkin' → 'checkin';
 * data.type 'lifecycle' → `lifecycle:${touch}`; else data.action ?? data.type ?? 'unknown'.
 * Clipped to 40 characters.
 */
export function notificationKind(identifier: string, data: unknown): string {
    if (typeof identifier === 'string' && identifier.startsWith(REMINDER_PREFIX)) return 'logging_reminder';
    if (identifier === 'daily_checkin') return 'checkin';
    const d = asRecord(data);
    if (d?.type === 'lifecycle') return clip(`lifecycle:${nonEmptyString(d.touch) ?? 'unknown'}`);
    return clip(nonEmptyString(d?.action) ?? nonEmptyString(d?.type) ?? 'unknown');
}

interface ParsedResponse {
    key: string;
    identifier: string;
    data: unknown;
}

function parseResponse(response: unknown): ParsedResponse | null {
    const notification = asRecord(asRecord(response)?.notification);
    const request = asRecord(notification?.request);
    if (!notification || !request) return null;
    const identifier = typeof request.identifier === 'string' ? request.identifier : '';
    const date = typeof notification.date === 'number' && Number.isFinite(notification.date) ? notification.date : 0;
    return {
        key: notificationResponseKey({ notification: { date, request: { identifier } } }),
        identifier,
        data: asRecord(request.content)?.data ?? null,
    };
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
    return !!value && typeof (value as { then?: unknown }).then === 'function';
}

/**
 * The account a logging reminder was scheduled for, or null for any other
 * notification. One day's reminder is `daily-log:<uid>:<YYYY-MM-DD>`; the
 * legacy repeating one is `daily-log:<uid>`.
 */
function reminderOwner(identifier: string): string | null {
    if (!identifier.startsWith(REMINDER_PREFIX)) return null;
    const owner = identifier.slice(REMINDER_PREFIX.length).replace(/:\d{4}-\d{2}-\d{2}$/, '');
    return owner.length > 0 ? owner : null;
}

/**
 * The local day a logging reminder is about: the date at the end of
 * `daily-log:<uid>:<YYYY-MM-DD>`. Null for the legacy repeating reminder (no
 * date) and for anything that is not a real calendar date.
 */
function reminderDay(identifier: string): string | null {
    if (!identifier.startsWith(REMINDER_PREFIX)) return null;
    const match = /:(\d{4})-(\d{2})-(\d{2})$/.exec(identifier);
    if (!match) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
        ? `${match[1]}-${match[2]}-${match[3]}`
        : null;
}

/** A server push (`data.type`): carries the ids of the account it was sent to. */
function isServerPush(parsed: ParsedResponse): boolean {
    return decideNotificationRoute(parsed.data).kind === 'typed';
}

interface HeldTap {
    parsed: ParsedResponse;
    coldStart: boolean;
    heldAt: number;
}

/**
 * handle(): a user → process. No user → queue (max 5, deduped by key, oldest
 * dropped), except a server push once auth has settled, which is dropped.
 * flush(): drops held taps older than HELD_TAP_TTL_MS; with a user, processes
 * the rest; with no user and auth settled, drops held server pushes and keeps
 * the others.
 * Process: once-gate (remembers the last 50 keys) → deps.clearLast() → drop
 * another account's logging reminder → route → track once the destination is
 * known. A dropped tap is remembered and cleared but neither routed nor
 * tracked. Never throws.
 */
export function createResponseHandler(deps: TapDeps): ResponseHandler {
    const remembered: string[] = [];
    const rememberedSet = new Set<string>();
    let queue: HeldTap[] = [];

    const attempt = (fn: () => void) => {
        try {
            fn();
        } catch {
            // A failed side effect must not stop the tap being tracked.
        }
    };

    const currentUserId = (): string | null => {
        try {
            return deps.getUserId();
        } catch {
            return null;
        }
    };

    const authPending = (): boolean => {
        try {
            return deps.isAuthPending() === true;
        } catch {
            return false;
        }
    };

    const remember = (key: string) => {
        rememberedSet.add(key);
        remembered.push(key);
        while (remembered.length > MAX_REMEMBERED) {
            const evicted = remembered.shift();
            if (evicted !== undefined) rememberedSet.delete(evicted);
        }
    };

    // Remembered and cleared, so neither the listener nor a later cold-start
    // pickup can bring it back, but never routed or tracked.
    const drop = (parsed: ParsedResponse) => {
        if (rememberedSet.has(parsed.key)) return;
        remember(parsed.key);
        attempt(() => deps.clearLast());
    };

    const process = ({ parsed, coldStart }: { parsed: ParsedResponse; coldStart: boolean }) => {
        if (rememberedSet.has(parsed.key)) return;
        remember(parsed.key);
        attempt(() => deps.clearLast());

        // Another account's reminder (delivered before a sign-out) opens the
        // app and nothing more.
        const owner = reminderOwner(parsed.identifier);
        if (owner !== null && owner !== currentUserId()) return;

        const data = parsed.data;
        const base = {
            action: clip(nonEmptyString(asRecord(data)?.action) ?? 'none'),
            kind: notificationKind(parsed.identifier, data),
            cold_start: coldStart,
            touch_key: notificationTouchKey(data),
        };
        // Not named `track`: __tests__/analyticsFeatures.test.ts reads any
        // track('<literal>') call as an event name; these are destinations.
        const trackOpened = (destination: unknown) => {
            const where = nonEmptyString(destination) ?? 'none';
            attempt(() => deps.track({ ...base, destination: clip(where) }));
        };

        // Flag on: a logging reminder opens the spending catch-up on Home.
        if (owner !== null && isLoggingCatchUpEnabled()) {
            const day = reminderDay(parsed.identifier);
            attempt(() => requestCatchUpOpen(day ? { entry: 'reminder', day } : { entry: 'reminder' }));
            attempt(() => deps.openHome?.());
            trackOpened('catch_up');
            return;
        }

        const route = decideNotificationRoute(data);
        switch (route.kind) {
            case 'log': {
                let opened: Promise<string>;
                try {
                    opened = deps.openLog();
                } catch (err) {
                    opened = Promise.reject(err);
                }
                Promise.resolve(opened).then(
                    (target) => trackOpened(target),
                    () => {
                        // Unknown or error means quick add, never a paywall.
                        attempt(() => deps.openQuickAdd());
                        trackOpened('quick_add');
                    },
                );
                return;
            }
            case 'quick_add':
                attempt(() => deps.openQuickAdd());
                trackOpened('quick_add');
                return;
            case 'weekly_summary':
                attempt(() => deps.markWeeklyRecap());
                trackOpened('weekly_recap');
                return;
            case 'rate_app':
                attempt(() => deps.openReview());
                trackOpened('review');
                return;
            case 'hourly_hours_prompt':
                attempt(() => deps.hourlyPrompt());
                trackOpened('hourly_prompt');
                return;
            case 'typed': {
                let result: unknown;
                try {
                    result = deps.typed(asRecord(data) ?? {});
                } catch {
                    result = undefined;
                }
                if (isThenable(result)) {
                    result.then(
                        (dest) => trackOpened(nonEmptyString(dest) ?? 'typed'),
                        () => trackOpened('typed'),
                    );
                } else {
                    trackOpened(nonEmptyString(result) ?? 'typed');
                }
                return;
            }
            default:
                trackOpened('none');
        }
    };

    return {
        handle(response: unknown, coldStart: boolean) {
            const parsed = parseResponse(response);
            if (!parsed || rememberedSet.has(parsed.key)) return;
            if (currentUserId()) {
                process({ parsed, coldStart });
                return;
            }
            if (isServerPush(parsed) && !authPending()) {
                drop(parsed);
                return;
            }
            if (queue.some((item) => item.parsed.key === parsed.key)) return;
            queue.push({ parsed, coldStart, heldAt: Date.now() });
            if (queue.length > MAX_QUEUED) queue = queue.slice(queue.length - MAX_QUEUED);
        },
        flush() {
            if (queue.length === 0) return;
            const now = Date.now();
            const hasUser = !!currentUserId();
            const settledSignedOut = !hasUser && !authPending();
            const held = queue;
            const ready: HeldTap[] = [];
            queue = [];
            for (const item of held) {
                if (now - item.heldAt > HELD_TAP_TTL_MS) drop(item.parsed);
                else if (hasUser) ready.push(item);
                else if (settledSignedOut && isServerPush(item.parsed)) drop(item.parsed);
                else queue.push(item);
            }
            ready.forEach(process);
        },
    };
}

/**
 * A TapDeps that forwards every call to `ref.current` at call time, so one
 * handler (and its once-gate and queue) can outlive re-renders while still
 * calling the latest callbacks.
 */
export function forwardTapDeps(ref: { readonly current: TapDeps }): TapDeps {
    return {
        getUserId: () => ref.current.getUserId(),
        isAuthPending: () => ref.current.isAuthPending(),
        openLog: () => ref.current.openLog(),
        openQuickAdd: () => ref.current.openQuickAdd(),
        openHome: () => ref.current.openHome?.(),
        markWeeklyRecap: () => ref.current.markWeeklyRecap(),
        openReview: () => ref.current.openReview(),
        hourlyPrompt: () => ref.current.hourlyPrompt(),
        typed: (data) => ref.current.typed(data),
        clearLast: () => ref.current.clearLast(),
        track: (p) => ref.current.track(p),
    };
}
