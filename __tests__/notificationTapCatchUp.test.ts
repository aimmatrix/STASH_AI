/**
 * lib/notificationTap.ts with the logging habit pilot (loggingCatchUp) ON:
 * a `daily-log:*` reminder tap asks Home for the catch-up for the reminder's
 * own date, once, and only for the account that owns it. Flag off keeps the
 * balance check-in routing (also pinned in notificationTap.test.ts).
 */
const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => mockFlag.on) }));

import { requestCatchUpOpen, subscribeCatchUpOpen, takeCatchUpOpenRequest } from '../lib/catchUpEvents';
import { createResponseHandler, forwardTapDeps, type TapDeps } from '../lib/notificationTap';

type TrackCall = { action: string; kind: string; cold_start: boolean; destination: string; touch_key: string };
const DATA = { action: 'scan_expenses', mode: 'catch_up', v: 4 };
const response = (identifier: string, date: number, data: unknown = DATA) => ({ notification: { date, request: { identifier, content: { data } } } });

function makeDeps(overrides: Partial<TapDeps> = {}) {
    let userId: string | null = 'user-1';
    const tracked: TrackCall[] = [];
    const deps = {
        getUserId: jest.fn(() => userId),
        isAuthPending: jest.fn(() => false),
        openLog: jest.fn(async () => 'check_in'),
        openQuickAdd: jest.fn(),
        openHome: jest.fn(),
        markWeeklyRecap: jest.fn(),
        openReview: jest.fn(),
        hourlyPrompt: jest.fn(),
        typed: jest.fn(),
        clearLast: jest.fn(),
        track: jest.fn((p: TrackCall) => { tracked.push(p); }),
        ...overrides,
    };
    return { deps, tracked, setUser(id: string | null) { userId = id; } };
}

beforeEach(() => {
    mockFlag.on = true;
    takeCatchUpOpenRequest(); // drop anything a previous test left pending
});

describe('flag on', () => {
    it('opens the catch-up for the reminder\'s own date and brings Home forward, not the balance check-in', () => {
        const { deps, tracked } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-23', 100), false);
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder', day: '2026-10-23' });
        expect(deps.openHome).toHaveBeenCalledTimes(1);
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(tracked).toEqual([{ action: 'scan_expenses', kind: 'logging_reminder', cold_start: false, destination: 'catch_up', touch_key: 'unknown' }]);
    });

    it('a tap days late keeps the date the reminder was for', () => {
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-18', 5_000_000), false);
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder', day: '2026-10-18' });
    });

    it('a legacy repeating reminder (no date in its id) opens the catch-up for today', () => {
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1', 1), false);
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder' });
    });

    it('ignores an impossible date in the identifier', () => {
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-02-31', 1), false);
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder' });
    });

    it('a cold-start response arriving through both the pickup and the listener is handled once', () => {
        const { deps, tracked } = makeDeps();
        const handler = createResponseHandler(deps);
        const tap = response('daily-log:user-1:2026-10-23', 42);
        const seen: number[] = [];
        const unsubscribe = subscribeCatchUpOpen(() => { seen.push(1); });
        handler.handle(tap, true);
        handler.handle(tap, false);
        unsubscribe();
        expect(seen).toHaveLength(1);
        expect(deps.openHome).toHaveBeenCalledTimes(1);
        expect(tracked).toHaveLength(1);
        expect(deps.clearLast).toHaveBeenCalledTimes(1);
    });

    it('keeps a request made before Home mounted until Home takes it', () => {
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-23', 1), true);
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder', day: '2026-10-23' });
        expect(takeCatchUpOpenRequest()).toBeNull();
    });

    it('never routes another account\'s reminder', () => {
        const { deps, tracked } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:someone-else:2026-10-23', 1), true);
        expect(takeCatchUpOpenRequest()).toBeNull();
        expect(deps.openHome).not.toHaveBeenCalled();
        expect(deps.openLog).not.toHaveBeenCalled();
        expect(tracked).toEqual([]);
    });

    it('holds a tap that lands before sign-in and routes it for the owner afterwards', () => {
        const { deps, setUser } = makeDeps();
        setUser(null);
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1:2026-10-22', 9), true);
        expect(takeCatchUpOpenRequest()).toBeNull();
        setUser('user-1');
        handler.flush();
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder', day: '2026-10-22' });
        expect(deps.openHome).toHaveBeenCalledTimes(1);
    });

    it('a held tap for a different account is not routed when that other account signs in', () => {
        const { deps, setUser } = makeDeps();
        setUser(null);
        const handler = createResponseHandler(deps);
        handler.handle(response('daily-log:user-1:2026-10-22', 9), true);
        setUser('user-2');
        handler.flush();
        expect(takeCatchUpOpenRequest()).toBeNull();
        expect(deps.openHome).not.toHaveBeenCalled();
    });

    it('still works when the host passes no openHome (the request waits for Home)', () => {
        const { deps } = makeDeps({ openHome: undefined });
        expect(() => createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-23', 1), false)).not.toThrow();
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'reminder', day: '2026-10-23' });
    });

    it('leaves every other notification on its own route', async () => {
        const { deps, tracked } = makeDeps();
        const handler = createResponseHandler(deps);
        handler.handle(response('daily_checkin', 1, { action: 'scan_expenses' }), false);
        handler.handle(response('abc', 2, { action: 'quick_expense' }), false);
        await new Promise(resolve => setImmediate(resolve));
        expect(takeCatchUpOpenRequest()).toBeNull();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(deps.openQuickAdd).toHaveBeenCalledTimes(1);
        expect(tracked.map(t => t.destination)).toEqual(['quick_add', 'check_in']);
    });

    it('forwardTapDeps passes openHome through', () => {
        const openHome = jest.fn();
        const ref = { current: makeDeps({ openHome }).deps as TapDeps };
        forwardTapDeps(ref).openHome?.();
        expect(openHome).toHaveBeenCalledTimes(1);
    });
});

describe('flag off', () => {
    beforeEach(() => { mockFlag.on = false; });

    it('routes a dated reminder to the balance check-in exactly as before', async () => {
        const { deps, tracked } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-23', 100, { action: 'scan_expenses', v: 3 }), true);
        await new Promise(resolve => setImmediate(resolve));
        expect(takeCatchUpOpenRequest()).toBeNull();
        expect(deps.openHome).not.toHaveBeenCalled();
        expect(deps.openLog).toHaveBeenCalledTimes(1);
        expect(tracked).toEqual([{ action: 'scan_expenses', kind: 'logging_reminder', cold_start: true, destination: 'check_in', touch_key: 'unknown' }]);
    });

    it('still drops another account\'s reminder', () => {
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:someone-else:2026-10-23', 1, { action: 'scan_expenses', v: 3 }), true);
        expect(deps.openLog).not.toHaveBeenCalled();
    });

    it('an unrelated catch-up request made by Home is untouched by taps', () => {
        requestCatchUpOpen({ entry: 'home_row' });
        const { deps } = makeDeps();
        createResponseHandler(deps).handle(response('daily-log:user-1:2026-10-23', 1, { action: 'scan_expenses', v: 3 }), false);
        expect(takeCatchUpOpenRequest()).toEqual({ entry: 'home_row' });
    });
});
