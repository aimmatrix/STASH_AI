import { SOLON_CALL_PUSH_SETTLE_MS, isSolonCallMounted, markSolonCallMounted, pushSolonCall, resetSolonCallMounts, solonCallPath } from '../lib/solonCallRoute';

beforeEach(() => { resetSolonCallMounts(); jest.useRealTimers(); });

describe('pushSolonCall — one call screen at a time', () => {
    it('pushes the free-call or paid path when no call is mounted', () => {
        const push = jest.fn();
        expect(pushSolonCall(push, true)).toBe(true);
        expect(push).toHaveBeenCalledWith('/solon-call?freeCall=1');
        resetSolonCallMounts();
        expect(pushSolonCall(push, false)).toBe(true);
        expect(push).toHaveBeenLastCalledWith('/solon-call');
    });

    it('REGRESSION: a double tap — two pushes before the screen has mounted — pushes once', () => {
        jest.useFakeTimers();
        const push = jest.fn();
        expect(pushSolonCall(push, false)).toBe(true);
        jest.advanceTimersByTime(200);
        expect(pushSolonCall(push, false)).toBe(false);
        expect(push).toHaveBeenCalledTimes(1);
        // the screen mounts, then unmounts: the door is open again
        markSolonCallMounted()();
        expect(pushSolonCall(push, false)).toBe(true);
    });

    it('a push that never lands (paywall intercepted it) releases after the settle window', () => {
        jest.useFakeTimers();
        const push = jest.fn();
        pushSolonCall(push, false);
        jest.advanceTimersByTime(SOLON_CALL_PUSH_SETTLE_MS - 1);
        expect(pushSolonCall(push, false)).toBe(false);
        jest.advanceTimersByTime(2);
        expect(pushSolonCall(push, false)).toBe(true);
    });

    it('REGRESSION: a second push while a call screen is mounted is ignored', () => {
        const push = jest.fn();
        const unmount = markSolonCallMounted();
        expect(pushSolonCall(push, false)).toBe(false);
        expect(push).not.toHaveBeenCalled();
        unmount();
        expect(pushSolonCall(push, false)).toBe(true);
    });

    it('mount tracking is reference-counted and unmount is idempotent', () => {
        const a = markSolonCallMounted();
        const b = markSolonCallMounted();
        a(); a();
        expect(isSolonCallMounted()).toBe(true);
        b();
        expect(isSolonCallMounted()).toBe(false);
    });

    it('solonCallPath mirrors the historic literals', () => {
        expect(solonCallPath(true)).toBe('/solon-call?freeCall=1');
        expect(solonCallPath(false)).toBe('/solon-call');
    });
});
