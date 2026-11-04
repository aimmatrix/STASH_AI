/**
 * lib/notificationTap.ts with the catch-up reminder (slice R): the new
 * `catch_up` payload routes to Home `?catchUp=1`, every OLD payload still routes
 * exactly as before, a launch tap is handled once, and another account's
 * reminder opens nothing.
 */
import {
    createResponseHandler,
    decideNotificationRoute,
    forwardTapDeps,
    notificationKind,
    type TapDeps,
} from '../lib/notificationTap';

type TrackCall = { action: string; kind: string; cold_start: boolean; destination: string; touch_key: string };
const response = (identifier: string, date: number, data: unknown) => ({ notification: { date, request: { identifier, content: { data } } } });
const flush = () => new Promise(resolve => setImmediate(resolve));

function makeDeps(overrides: Partial<TapDeps> = {}) {
    const tracked: TrackCall[] = [];
    let userId: string | null = 'user-1';
    const deps = {
        getUserId: jest.fn(() => userId),
        isAuthPending: jest.fn(() => false),
        openLog: jest.fn(async () => 'check_in'),
        openCatchUp: jest.fn(async () => 'catch_up'),
        openQuickAdd: jest.fn(),
        markWeeklyRecap: jest.fn(),
        openReview: jest.fn(),
        hourlyPrompt: jest.fn(),
        typed: jest.fn(),
        clearLast: jest.fn(),
        track: jest.fn((p: TrackCall) => { tracked.push(p); }),
        ...overrides,
    } as TapDeps & { openCatchUp: jest.Mock; openLog: jest.Mock; openQuickAdd: jest.Mock };
    return { deps, tracked, setUser: (id: string | null) => { userId = id; } };
}

const NEW_DATA = { action: 'catch_up', v: 4, cadence: 'daily' };
const OLD_DATA = { action: 'scan_expenses', v: 3 };

describe('routing', () => {
    it('catch_up is its own route; the old reminder payload still opens the balance check-in', () => {
        expect(decideNotificationRoute(NEW_DATA).kind).toBe('catch_up');
        expect(decideNotificationRoute(OLD_DATA).kind).toBe('log');
        expect(decideNotificationRoute({ action: 'log_today' }).kind).toBe('log');
        expect(decideNotificationRoute({ action: 'streak_reminder' }).kind).toBe('log');
    });

    it('names both shapes a logging reminder', () => {
        expect(notificationKind('daily-log:user-1:2026-10-21', NEW_DATA)).toBe('logging_reminder');
        expect(notificationKind('daily-log:user-1:2026-10-21', OLD_DATA)).toBe('logging_reminder');
    });
});

describe('a delivered catch-up reminder', () => {
    it('opens the catch-up entry and tracks where it went', async () => {
        const { deps, tracked } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-21', 100, NEW_DATA), false);
        await flush();
        expect(deps.openCatchUp).toHaveBeenCalledTimes(1);
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(tracked).toEqual([expect.objectContaining({ action: 'catch_up', kind: 'logging_reminder', destination: 'catch_up', cold_start: false })]);
    });

    it('an OLD payload delivered after the pilot started (scheduled before migration) still routes safely to the check-in', async () => {
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-21', 100, OLD_DATA), false);
        await flush();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(deps.openCatchUp).not.toHaveBeenCalled();
    });

    it('a cold-start tap that also arrives through the listener is handled exactly once', async () => {
        const { deps } = makeDeps();
        const handler = createResponseHandler(deps);
        const r = response('daily-log:user-1:2026-10-21', 100, NEW_DATA);
        handler.handle(r, true);
        handler.handle(r, false);
        handler.flush();
        await flush();
        expect(deps.openCatchUp).toHaveBeenCalledTimes(1);
        expect(deps.clearLast).toHaveBeenCalledTimes(1);
    });

    it('two different days’ reminders are two taps (the delivery date tells them apart)', async () => {
        const { deps } = makeDeps();
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1:2026-10-21', 100, NEW_DATA), false);
        handler.handle(response('daily-log:user-1:2026-10-22', 200, NEW_DATA), false);
        await flush();
        expect(deps.openCatchUp).toHaveBeenCalledTimes(2);
    });

    it('a cold-start tap with no user yet is held, then opens once for the right account', async () => {
        const { deps, setUser } = makeDeps();
        setUser(null);
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1:2026-10-21', 100, NEW_DATA), true);
        expect(deps.openCatchUp).not.toHaveBeenCalled();
        setUser('user-1');
        handler.flush();
        handler.flush();
        await flush();
        expect(deps.openCatchUp).toHaveBeenCalledTimes(1);
    });

    it('another account’s reminder (delivered before a sign-out) opens nothing', async () => {
        const { deps, tracked } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-2:2026-10-21', 100, NEW_DATA), true);
        await flush();
        expect(deps.openCatchUp).not.toHaveBeenCalled();
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(tracked).toEqual([]);
    });

    it('a failed open falls back to quick add, never a paywall and never a lost tap', async () => {
        const { deps, tracked } = makeDeps({ openCatchUp: jest.fn(async () => { throw new Error('nav not ready'); }) });
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-21', 100, NEW_DATA), false);
        await flush();
        expect(deps.openQuickAdd).toHaveBeenCalledTimes(1);
        expect(tracked[0].destination).toBe('quick_add');
    });

    it('a dep set without openCatchUp falls back to the balance check-in', async () => {
        const { deps } = makeDeps();
        delete (deps as Partial<TapDeps>).openCatchUp;
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-21', 100, NEW_DATA), false);
        await flush();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
    });
});

describe('forwardTapDeps', () => {
    it('forwards openCatchUp, and falls back to openLog when the latest deps have none', async () => {
        const { deps } = makeDeps();
        const ref = { current: deps as TapDeps };
        const forwarded = forwardTapDeps(ref);
        await forwarded.openCatchUp!();
        expect(deps.openCatchUp).toHaveBeenCalledTimes(1);
        const without = { ...deps } as TapDeps;
        delete (without as Partial<TapDeps>).openCatchUp;
        ref.current = without;
        await forwarded.openCatchUp!();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
    });
});
