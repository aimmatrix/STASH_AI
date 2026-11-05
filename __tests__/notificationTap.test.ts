// Pilot flag off: pins the pre-pilot routing. __tests__/notificationTapCatchUp.test.ts covers it on.
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => false) }));
import {
    HELD_TAP_TTL_MS,
    createResponseHandler,
    decideNotificationRoute,
    forwardTapDeps,
    notificationKind,
    notificationResponseKey,
    notificationTouchKey,
    type TapDeps,
} from '../lib/notificationTap';

type TrackCall = { action: string; kind: string; cold_start: boolean; destination: string; touch_key: string };

function response(identifier: string, date: number, data: unknown) {
    return { notification: { date, request: { identifier, content: { data } } } };
}

function makeDeps(overrides: Partial<TapDeps> = {}) {
    let userId: string | null = 'user-1';
    let pending = false;
    const tracked: TrackCall[] = [];
    const deps = {
        getUserId: jest.fn(() => userId),
        isAuthPending: jest.fn(() => pending),
        openLog: jest.fn(async () => 'scanner' as const),
        openQuickAdd: jest.fn(),
        markWeeklyRecap: jest.fn(),
        openReview: jest.fn(),
        hourlyPrompt: jest.fn(),
        typed: jest.fn(),
        clearLast: jest.fn(),
        track: jest.fn((p: TrackCall) => { tracked.push(p); }),
        ...overrides,
    };
    return {
        deps,
        tracked,
        setUser(id: string | null) { userId = id; },
        setPending(value: boolean) { pending = value; },
    };
}

const flushPromises = () => new Promise((resolve) => setImmediate(resolve));

describe('decideNotificationRoute', () => {
    it.each([
        [{ action: 'scan_expenses' }, 'log'],
        [{ action: 'log_today' }, 'log'],
        [{ action: 'quick_expense' }, 'quick_add'],
        [{ action: 'weekly_summary' }, 'weekly_summary'],
        [{ action: 'rate_app' }, 'rate_app'],
        [{ action: 'hourly_hours_prompt' }, 'hourly_hours_prompt'],
        [{ type: 'card_due', accountId: 'a' }, 'typed'],
        [{ type: 'lifecycle', touch: 'd1_log', target: 'log' }, 'typed'],
        [{}, 'typed'],
        [{ action: '' }, 'typed'],
        [{ action: 'upgrade' }, 'none'],
        [{ action: 'streak_reminder' }, 'log'],
        [null, 'none'],
        [undefined, 'none'],
        ['scan_expenses', 'none'],
        [[{ action: 'scan_expenses' }], 'none'],
    ])('%j → %s', (data, kind) => {
        expect(decideNotificationRoute(data).kind).toBe(kind);
    });
});

describe('notificationKind', () => {
    it('names the logging reminder and the legacy check-in by identifier', () => {
        expect(notificationKind('daily-log:abc', { action: 'scan_expenses' })).toBe('logging_reminder');
        expect(notificationKind('daily_checkin', { action: 'scan_expenses' })).toBe('checkin');
    });

    it('names lifecycle pushes by touch', () => {
        expect(notificationKind('x', { type: 'lifecycle', touch: 'd1_log' })).toBe('lifecycle:d1_log');
        expect(notificationKind('x', { type: 'lifecycle' })).toBe('lifecycle:unknown');
    });

    it('falls back to action, then type, then unknown, clipped to 40', () => {
        expect(notificationKind('x', { action: 'rate_app', type: 'ignored' })).toBe('rate_app');
        expect(notificationKind('x', { type: 'card_due' })).toBe('card_due');
        expect(notificationKind('x', null)).toBe('unknown');
        expect(notificationKind('x', { type: 'y'.repeat(60) })).toHaveLength(40);
        expect(notificationKind('x', { type: 'lifecycle', touch: 't'.repeat(60) })).toHaveLength(40);
    });
});

it('notificationResponseKey is identifier:date', () => {
    expect(notificationResponseKey({ notification: { date: 1700000000, request: { identifier: 'daily-log:u' } } }))
        .toBe('daily-log:u:1700000000');
});

describe('notificationTouchKey', () => {
    it('prefers data.touch_key, then touch, then type, then kind, else unknown', () => {
        expect(notificationTouchKey({ touch_key: 'email_d3_trial', type: 'x', kind: 'y' })).toBe('email_d3_trial');
        expect(notificationTouchKey({ touch_key: 'd1_log', touch: 'inactive_2d' })).toBe('d1_log');
        expect(notificationTouchKey({ type: 'card_due', kind: 'y' })).toBe('card_due');
        expect(notificationTouchKey({ kind: 'trial_end_3d' })).toBe('trial_end_3d');
        expect(notificationTouchKey({})).toBe('unknown');
        expect(notificationTouchKey(null)).toBe('unknown');
        expect(notificationTouchKey({ touch_key: 42 })).toBe('unknown');
    });

    it('reads the live lifecycle shape from data.touch, not the type', () => {
        expect(notificationTouchKey({ type: 'lifecycle', touch: 'inactive_2d', target: 'log' })).toBe('inactive_2d');
        expect(notificationTouchKey({ type: 'lifecycle' })).toBe('lifecycle');
    });

    it('maps onto the known touch families and never forwards a handle or id', () => {
        expect(notificationTouchKey({ touch_key: 'renewal_3f2a9c1e-1111-2222-3333-444455556666' })).toBe('other');
        expect(notificationTouchKey({ touch_key: 'nudge_1234567' })).toBe('other');
        expect(notificationTouchKey({ touch_key: 'friend_request:alice.smith' })).toBe('friend_request');
        expect(notificationTouchKey({ touch_key: 'friend_request:alice_smith' })).toBe('friend_request');
        expect(
            notificationTouchKey({ touch_key: 'friend_request:3f2a9c1e-1111-2222-3333-444455556666:reminder' }),
        ).toBe('friend_request:reminder');
        expect(notificationTouchKey({ touch_key: 'adhoc:pro_ending:2026-09' })).toBe('adhoc:pro_ending');
        expect(notificationTouchKey({ touch_key: 'tips:sep2026_three_things' })).toBe('tips:sep2026_three_things');
        expect(notificationTouchKey({ touch_key: 'alice.smith' })).toBe('other');
        expect(notificationTouchKey({ touch_key: 'alice_smith' })).toBe('other');
        expect(notificationTouchKey({ touch_key: 'Email_D3_Trial' })).toBe('email_d3_trial');
        expect(notificationTouchKey({ touch_key: 'ammad@example.com' })).toBe('other');
        expect(notificationTouchKey({ touch_key: 'has space/and?query' })).toBe('other');
        expect(notificationTouchKey({ touch_key: 'k'.repeat(200) })).toBe('other');
        expect(notificationTouchKey({ type: 'lifecycle', touch: 'inactive_2d' })).toBe('inactive_2d');
    });
});

describe('createResponseHandler', () => {
    it('routes a reminder tap to the log target and tracks the destination after it resolves', async () => {
        let resolveLog!: (t: 'scanner' | 'quick_add') => void;
        const { deps, tracked } = makeDeps({
            openLog: jest.fn(() => new Promise<'scanner' | 'quick_add'>((r) => { resolveLog = r; })),
        });
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1', 100, { action: 'scan_expenses' }), true);

        expect(deps.clearLast).toHaveBeenCalledTimes(1);
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([]);

        resolveLog('quick_add');
        await flushPromises();
        expect(tracked).toEqual([
            { action: 'scan_expenses', kind: 'logging_reminder', cold_start: true, destination: 'quick_add', touch_key: 'unknown' },
        ]);
        expect(deps.openQuickAdd).not.toHaveBeenCalled();
    });

    it('routes the streak nudge to the log target, like the 8:30pm reminder', async () => {
        const { deps, tracked } = makeDeps({ openLog: jest.fn(async () => 'scanner' as const) });
        createResponseHandler(deps).handle(response('streak_reminder', 7, { action: 'streak_reminder' }), false);
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([{ action: 'streak_reminder', kind: 'streak_reminder', cold_start: false, destination: 'scanner', touch_key: 'unknown' }]);
    });

    it('falls back to quick add when opening the log target fails', async () => {
        const { deps, tracked } = makeDeps({ openLog: jest.fn(async () => { throw new Error('offline'); }) });
        createResponseHandler(deps).handle(response('daily_checkin', 5, { action: 'scan_expenses' }), false);
        await flushPromises();
        expect(deps.openQuickAdd).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([{ action: 'scan_expenses', kind: 'checkin', cold_start: false, destination: 'quick_add', touch_key: 'unknown' }]);
    });

    it('tracks every branch with its destination', async () => {
        const { deps, tracked } = makeDeps();
        const handler = createResponseHandler(deps);
        handler.handle(response('a', 1, { action: 'quick_expense' }), false);
        handler.handle(response('b', 1, { action: 'weekly_summary' }), false);
        handler.handle(response('c', 1, { action: 'rate_app' }), false);
        handler.handle(response('d', 1, { action: 'hourly_hours_prompt' }), false);
        handler.handle(response('e', 1, { type: 'card_due', accountId: 'acc' }), false);
        handler.handle(response('f', 1, { action: 'upgrade' }), false);
        handler.handle(response('g', 1, { action: 'log_today' }), false);
        await flushPromises();

        expect(deps.openQuickAdd).toHaveBeenCalledTimes(1);
        expect(deps.markWeeklyRecap).toHaveBeenCalledTimes(1);
        expect(deps.openReview).toHaveBeenCalledTimes(1);
        expect(deps.hourlyPrompt).toHaveBeenCalledTimes(1);
        expect(deps.typed).toHaveBeenCalledWith({ type: 'card_due', accountId: 'acc' });
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(deps.clearLast).toHaveBeenCalledTimes(7);
        expect(tracked.map((t) => [t.kind, t.destination])).toEqual([
            ['quick_expense', 'quick_add'],
            ['weekly_summary', 'weekly_recap'],
            ['rate_app', 'review'],
            ['hourly_hours_prompt', 'hourly_prompt'],
            ['card_due', 'typed'],
            ['upgrade', 'none'],
            ['log_today', 'scanner'],
        ]);
        expect(tracked[4].action).toBe('none');
    });

    it('uses the destination a typed handler resolves to (lifecycle target log)', async () => {
        const { deps, tracked } = makeDeps({ typed: jest.fn(async () => 'quick_add') });
        createResponseHandler(deps).handle(
            response('push-1', 9, { type: 'lifecycle', touch: 'd1_log', target: 'log' }),
            true,
        );
        await flushPromises();
        expect(tracked).toEqual([{ action: 'none', kind: 'lifecycle:d1_log', cold_start: true, destination: 'quick_add', touch_key: 'd1_log' }]);
    });

    it('still tracks when a side effect throws', () => {
        const { deps, tracked } = makeDeps({
            openReview: jest.fn(() => { throw new Error('native'); }),
            clearLast: jest.fn(() => { throw new Error('unavailable'); }),
        });
        createResponseHandler(deps).handle(response('r', 1, { action: 'rate_app' }), false);
        expect(tracked).toHaveLength(1);
        expect(tracked[0].destination).toBe('review');
    });

    it('handles the launch tap once when both the cold-start pickup and the listener deliver it', async () => {
        const { deps, tracked } = makeDeps();
        const handler = createResponseHandler(deps);
        const tap = response('daily-log:user-1', 42, { action: 'scan_expenses' });
        handler.handle(tap, false);
        handler.handle(tap, true);
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toHaveLength(1);
    });

    it('treats the same daily reminder on another day as a new tap', async () => {
        const { deps } = makeDeps();
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1', 1000, { action: 'scan_expenses' }), false);
        handler.handle(response('daily-log:user-1', 1000 + 86400, { action: 'scan_expenses' }), false);
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(2);
    });

    it('remembers the last 50 keys and evicts the oldest', () => {
        const { deps } = makeDeps();
        const handler = createResponseHandler(deps);
        for (let i = 0; i < 51; i += 1) handler.handle(response(`n${i}`, 1, { action: 'rate_app' }), false);
        expect(deps.openReview).toHaveBeenCalledTimes(51);

        // n50 is still remembered; n0 was evicted, so it routes again.
        handler.handle(response('n50', 1, { action: 'rate_app' }), false);
        expect(deps.openReview).toHaveBeenCalledTimes(51);
        handler.handle(response('n0', 1, { action: 'rate_app' }), false);
        expect(deps.openReview).toHaveBeenCalledTimes(52);
    });

    it('queues taps while auth resolves, then routes them on flush', async () => {
        const { deps, tracked, setUser, setPending } = makeDeps();
        setUser(null);
        setPending(true);
        const handler = createResponseHandler(deps);
        const tap = response('daily-log:user-1', 7, { action: 'scan_expenses' });
        handler.handle(tap, true);
        handler.handle(tap, false); // same tap via the listener: deduped in the queue
        handler.flush(); // still resolving: stays queued

        expect(deps.openLog).not.toHaveBeenCalled();
        expect(deps.clearLast).not.toHaveBeenCalled();
        expect(tracked).toEqual([]);

        setUser('user-1');
        setPending(false);
        handler.flush();
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(deps.clearLast).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([
            { action: 'scan_expenses', kind: 'logging_reminder', cold_start: true, destination: 'scanner', touch_key: 'unknown' },
        ]);

        handler.flush();
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
    });

    it('keeps at most 5 queued taps, dropping the oldest', () => {
        const { deps, tracked, setUser, setPending } = makeDeps();
        setUser(null);
        setPending(true);
        const handler = createResponseHandler(deps);
        // q0..q6, each with its own type so the tracked kind names the tap.
        for (let i = 0; i < 7; i += 1) handler.handle(response(`q${i}`, 1, { type: `q${i}` }), false);
        setUser('user-1');
        setPending(false);
        handler.flush();
        const routed = (deps.typed as jest.Mock).mock.calls.map(([data]) => (data as { type: string }).type);
        expect(routed).toEqual(['q2', 'q3', 'q4', 'q5', 'q6']);
        expect(tracked.map((t) => t.kind)).toEqual(['q2', 'q3', 'q4', 'q5', 'q6']);
        expect(deps.clearLast).toHaveBeenCalledTimes(5);
    });

    it('drops a server push once auth has settled with no real account (signed out or anonymous)', async () => {
        const { deps, tracked, setUser } = makeDeps();
        setUser(null); // settled: nothing pending
        const handler = createResponseHandler(deps);
        const tap = response('push-9', 3, { type: 'card_due', accountId: 'acc-of-old-account' });
        handler.handle(tap, true);
        expect(deps.clearLast).toHaveBeenCalledTimes(1); // cleared so a later cold start can't replay it

        // The next account to sign in never receives it, even if the listener delivers it again.
        setUser('user-2');
        handler.flush();
        handler.handle(tap, false);
        await flushPromises();
        expect(deps.typed).not.toHaveBeenCalled();
        expect(tracked).toEqual([]);
    });

    it('holds action taps while signed out and routes them after sign-in (they carry no account data)', async () => {
        const { deps, tracked, setUser } = makeDeps();
        setUser(null); // settled signed out
        const handler = createResponseHandler(deps);
        handler.handle(response('daily_checkin', 1, { action: 'scan_expenses' }), true);
        handler.handle(response('push-2', 2, { action: 'quick_expense' }), false);
        handler.flush();
        expect(deps.clearLast).not.toHaveBeenCalled();

        setUser('user-2');
        handler.flush();
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(deps.openQuickAdd).toHaveBeenCalledTimes(1);
        // The log tap is tracked once its target resolves, so it lands second.
        expect(tracked.map((t) => [t.kind, t.destination])).toEqual([
            ['quick_expense', 'quick_add'],
            ['checkin', 'scanner'],
        ]);
    });

    it('keeps a reminder held when an offline cold start settles signed out, and routes it when its owner comes back', async () => {
        const { deps, tracked, setUser, setPending } = makeDeps();
        setUser(null);
        setPending(true); // cold start: restoring
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1', 20, { action: 'scan_expenses' }), true);

        // Offline with an expired token: INITIAL_SESSION(null) settles auth signed out.
        setPending(false);
        handler.flush();
        expect(deps.clearLast).not.toHaveBeenCalled();
        expect(deps.openLog).not.toHaveBeenCalled();

        // The network returns and the token refresh restores the same account.
        setUser('user-1');
        handler.flush();
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([
            { action: 'scan_expenses', kind: 'logging_reminder', cold_start: true, destination: 'scanner', touch_key: 'unknown' },
        ]);
    });

    it('drops a held reminder when a different account signs in', async () => {
        const { deps, tracked, setUser } = makeDeps();
        setUser(null);
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1', 21, { action: 'scan_expenses' }), true);
        setUser('user-2');
        handler.flush();
        await flushPromises();
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(deps.clearLast).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([]);
    });

    it('after a timed-out restore, a different account gets only what is safe: no server push, no other reminder', async () => {
        const { deps, tracked, setUser, setPending } = makeDeps();
        setUser(null);
        setPending(true); // cold start: restoring user-1's session
        const handler = createResponseHandler(deps);
        handler.handle(response('push-card', 30, { type: 'card_due', accountId: 'acc-of-user-1' }), true);
        handler.handle(response('daily-log:user-1', 30, { action: 'scan_expenses' }), false);
        handler.handle(response('push-review', 30, { action: 'rate_app' }), false);

        // Restore timed out: settled with nobody signed in (the retry banner is up).
        setPending(false);
        handler.flush();
        expect(deps.clearLast).toHaveBeenCalledTimes(1); // the server push, dropped

        // Someone signs in to another account.
        setUser('user-2');
        handler.flush();
        await flushPromises();
        expect(deps.typed).not.toHaveBeenCalled();
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(deps.openReview).toHaveBeenCalledTimes(1);
        expect(tracked.map((t) => t.kind)).toEqual(['rate_app']);
    });

    it('routes a server push held while the launch restores the session', async () => {
        const { deps, tracked, setUser, setPending } = makeDeps();
        setUser(null);
        setPending(true);
        const handler = createResponseHandler(deps);
        handler.handle(response('push-card', 31, { type: 'card_due', accountId: 'acc' }), true);
        handler.flush(); // still restoring: kept
        setUser('user-1');
        setPending(false);
        handler.flush();
        await flushPromises();
        expect(deps.typed).toHaveBeenCalledWith({ type: 'card_due', accountId: 'acc' });
        expect(tracked).toEqual([{ action: 'none', kind: 'card_due', cold_start: true, destination: 'typed', touch_key: 'card_due' }]);
    });

    it(`drops a held tap older than ${HELD_TAP_TTL_MS / 60000} minutes instead of opening it out of the blue`, async () => {
        const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
        try {
            const { deps, tracked, setUser } = makeDeps();
            setUser(null);
            const handler = createResponseHandler(deps);
            handler.handle(response('old', 1, { action: 'quick_expense' }), true);
            now.mockReturnValue(1_000_000 + HELD_TAP_TTL_MS - 1);
            handler.handle(response('fresh', 2, { action: 'rate_app' }), false);

            now.mockReturnValue(1_000_000 + HELD_TAP_TTL_MS + 1);
            setUser('user-1');
            handler.flush();
            await flushPromises();
            expect(deps.openQuickAdd).not.toHaveBeenCalled();
            expect(deps.openReview).toHaveBeenCalledTimes(1);
            expect(deps.clearLast).toHaveBeenCalledTimes(2); // dropped + routed, both cleared
            expect(tracked.map((t) => t.kind)).toEqual(['rate_app']);
        } finally {
            now.mockRestore();
        }
    });

    it("never routes another account's logging reminder", async () => {
        const { deps, tracked, setUser, setPending } = makeDeps();
        const handler = createResponseHandler(deps);

        // Live: user-1 is signed in and taps a reminder that was scheduled for user-0.
        handler.handle(response('daily-log:user-0', 10, { action: 'scan_expenses' }), false);
        await flushPromises();
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(deps.clearLast).toHaveBeenCalledTimes(1);

        // Queued while auth resolved, flushed into a different account.
        setUser(null);
        setPending(true);
        handler.handle(response('daily-log:user-0', 11, { action: 'scan_expenses' }), true);
        handler.handle(response('daily-log:user-1', 11, { action: 'scan_expenses' }), true);
        setUser('user-1');
        setPending(false);
        handler.flush();
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([
            { action: 'scan_expenses', kind: 'logging_reminder', cold_start: true, destination: 'scanner', touch_key: 'unknown' },
        ]);
    });

    // The daily reminder is one notification per local day
    // (lib/loggingReminder.ts reminderSlotId): the date suffix is not part of
    // the owner.
    it("reads the owner of one day's reminder, and never routes it for another account", async () => {
        const { deps, tracked, setUser } = makeDeps();
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1:2026-09-28', 30, { action: 'scan_expenses' }), false);
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([
            { action: 'scan_expenses', kind: 'logging_reminder', cold_start: false, destination: 'scanner', touch_key: 'unknown' },
        ]);

        setUser('user-2');
        handler.handle(response('daily-log:user-1:2026-09-29', 31, { action: 'scan_expenses' }), false);
        await flushPromises();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
    });

    it('ignores responses without a notification request', () => {
        const { deps, tracked } = makeDeps();
        const handler = createResponseHandler(deps);
        handler.handle(null, true);
        handler.handle({ notification: {} }, true);
        handler.handle('nope', false);
        expect(deps.clearLast).not.toHaveBeenCalled();
        expect(tracked).toEqual([]);
    });
});

it('forwardTapDeps calls whatever the ref holds at call time', async () => {
    const first = makeDeps();
    const second = makeDeps();
    const ref: { current: TapDeps } = { current: first.deps };
    const handler = createResponseHandler(forwardTapDeps(ref));
    ref.current = second.deps;
    handler.handle(response('z', 1, { action: 'quick_expense' }), false);
    expect(first.deps.openQuickAdd).not.toHaveBeenCalled();
    expect(second.deps.openQuickAdd).toHaveBeenCalledTimes(1);
    expect(second.tracked).toHaveLength(1);

    // isAuthPending is forwarded too: with no user, the latest deps decide whether a server push is held.
    second.setUser(null);
    second.setPending(true);
    handler.handle(response('y', 1, { type: 'card_due', accountId: 'acc' }), false);
    expect(second.deps.isAuthPending).toHaveBeenCalled();
    expect(first.deps.isAuthPending).not.toHaveBeenCalled();
    expect(second.deps.clearLast).toHaveBeenCalledTimes(1); // held, not dropped
});
