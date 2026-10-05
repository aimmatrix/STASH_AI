// How the two root-mounted plan sheets are asked to open (lib/planDaySheetEvents.ts and
// lib/comebackSheetEvents.ts): one pending request, taken at most once, expired quickly so
// a request nobody took can't leak into a later open, and re-delivered to a sheet that
// subscribes after a request was made (a request made before the root layout mounts it).

import { requestComebackSheet, subscribeToComebackSheetRequests, takeComebackSheetRequest } from '../lib/comebackSheetEvents';
import { requestPlanDaySheet, subscribeToPlanDaySheetRequests, takePlanDaySheetRequest } from '../lib/planDaySheetEvents';

afterEach(() => {
    takePlanDaySheetRequest();
    takeComebackSheetRequest();
    jest.useRealTimers();
});

describe.each([
    ['plan sheet', requestPlanDaySheet, takePlanDaySheetRequest, subscribeToPlanDaySheetRequests, { source: 'atlas', date: '2026-09-19', amount: 40, label: 'Birthday' }],
    ['comeback sheet', requestComebackSheet, takeComebackSheetRequest, subscribeToComebackSheetRequests, { source: 'toast', view: 'offer' }],
] as const)('%s requests', (_name, request, take, subscribe, sample) => {
    it('taking with nothing requested returns null', () => {
        expect(take()).toBeNull();
    });

    it('is taken once, with the request exactly as made', () => {
        (request as (r: unknown, now?: number) => void)(sample);
        expect(take()).toEqual(sample);
        expect(take()).toBeNull();
    });

    it('keeps its own copy of the request', () => {
        const mutable = { ...sample };
        (request as (r: unknown, now?: number) => void)(mutable);
        (mutable as { source: string }).source = 'hero-changed';
        expect((take() as { source: string }).source).toBe(sample.source);
    });

    it('is still fresh exactly at the 15s TTL, and gone just past it', () => {
        const t0 = 1_000_000;
        (request as (r: unknown, now?: number) => void)(sample, t0);
        expect(take(t0 + 15_000)).toEqual(sample);
        (request as (r: unknown, now?: number) => void)(sample, t0);
        expect(take(t0 + 15_001)).toBeNull();
    });

    it('tells every subscriber, and stops telling one that unsubscribed', () => {
        const a = jest.fn();
        const b = jest.fn();
        const offA = subscribe(a);
        const offB = subscribe(b);
        (request as (r: unknown) => void)(sample);
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(1);
        offA();
        (request as (r: unknown) => void)(sample);
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(2);
        offB();
    });

    it('re-delivers a request made BEFORE the sheet subscribed (on the next tick)', () => {
        jest.useFakeTimers();
        (request as (r: unknown) => void)(sample);
        const late = jest.fn();
        const off = subscribe(late);
        expect(late).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(late).toHaveBeenCalledTimes(1);
        expect(take()).toEqual(sample);
        off();
    });

    it('does not re-deliver once the request was taken', () => {
        jest.useFakeTimers();
        (request as (r: unknown) => void)(sample);
        take();
        const late = jest.fn();
        const off = subscribe(late);
        jest.advanceTimersByTime(5);
        expect(late).not.toHaveBeenCalled();
        off();
    });
});
