/* eslint-disable import/first */
/**
 * hooks/useInViewport.ts: a dashboard card counts as seen once 60% of it has been
 * visible for 300ms, using the ScrollView's offset plus the card's measured place.
 * It leaves view when it scrolls away, the screen loses focus or the app goes to
 * the background. An entry is "fresh" (may react) at most once per 20s.
 */
import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

const mockFocus = { current: true };
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocus.current }));

import { useInViewport, useScrollViewport, visibleFraction, type ViewportChange, type ViewportFrame, type ViewportSource } from '../hooks/useInViewport';

// The viewport is 800 tall at window y 100; the card is 100 tall at content y 1000.
function makeSource(frame: Partial<ViewportFrame> = {}) {
    let f: ViewportFrame = { scrollY: 0, height: 800, top: 100, ...frame };
    const listeners = new Set<(c: ViewportChange) => void>();
    const source: ViewportSource = { get: () => f, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
    const scrollTo = (scrollY: number, change: ViewportChange = 'scroll') => act(() => { f = { ...f, scrollY }; listeners.forEach((fn) => fn(change)); });
    return { source, scrollTo, frame: () => f };
}
function makeCard(source: { frame: () => ViewportFrame }, contentTop = 1000, height = 100) {
    return {
        current: {
            // Window y of the card = its content top, minus the scroll, plus the viewport's top.
            measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(0, contentTop - source.frame().scrollY + source.frame().top, 300, height),
        } as any,
    };
}

let appListener: ((s: AppStateStatus) => void) | null = null;
beforeEach(() => {
    jest.useFakeTimers();
    mockFocus.current = true;
    appListener = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: AppStateStatus) => void) => {
        appListener = fn;
        return { remove: jest.fn() };
    }) as any);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

function setup(opts: { scrollY?: number } = {}) {
    const s = makeSource({ scrollY: opts.scrollY ?? 0 });
    const card = makeCard(s);
    const onEnter = jest.fn();
    const onLeave = jest.fn();
    const hook = renderHook(() => useInViewport(card, s.source, { onEnter, onLeave }));
    return { ...s, onEnter, onLeave, hook };
}

describe('visibleFraction', () => {
    it('is the share of the item inside the visible part of the scroll', () => {
        expect(visibleFraction({ top: 1000, height: 100 }, { scrollY: 0, height: 800 })).toBe(0);
        expect(visibleFraction({ top: 1000, height: 100 }, { scrollY: 260, height: 800 })).toBeCloseTo(0.6);
        expect(visibleFraction({ top: 1000, height: 100 }, { scrollY: 500, height: 800 })).toBe(1);
        expect(visibleFraction({ top: 1000, height: 100 }, { scrollY: 1060, height: 800 })).toBeCloseTo(0.4);
        expect(visibleFraction({ top: 0, height: 0 }, { scrollY: 0, height: 800 })).toBe(0);
    });
});

describe('useInViewport', () => {
    it('enters only after 60% has been visible for 300ms', () => {
        const { scrollTo, onEnter, hook } = setup();
        expect(hook.result.current.inView).toBe(false);
        scrollTo(250); // 50% visible: not enough
        act(() => { jest.advanceTimersByTime(1000); });
        expect(onEnter).not.toHaveBeenCalled();
        scrollTo(270); // 70% visible
        act(() => { jest.advanceTimersByTime(299); });
        expect(onEnter).not.toHaveBeenCalled();
        act(() => { jest.advanceTimersByTime(1); });
        expect(onEnter).toHaveBeenCalledWith({ fresh: true });
        expect(hook.result.current.inView).toBe(true);
    });

    it('counts a card already on screen once it lays out', () => {
        const { onEnter, hook } = setup({ scrollY: 500 });
        act(() => { hook.result.current.onLayout(); });
        act(() => { jest.advanceTimersByTime(300); });
        expect(onEnter).toHaveBeenCalledTimes(1);
    });

    it('does not count a card scrolled past within 300ms', () => {
        const { scrollTo, onEnter } = setup();
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(200); });
        scrollTo(1500);
        act(() => { jest.advanceTimersByTime(1000); });
        expect(onEnter).not.toHaveBeenCalled();
    });

    it('leaves as soon as it scrolls out of view', () => {
        const { scrollTo, onEnter, onLeave, hook } = setup();
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(300); });
        expect(onEnter).toHaveBeenCalledTimes(1);
        scrollTo(1080);
        expect(onLeave).toHaveBeenCalledTimes(1);
        expect(hook.result.current.inView).toBe(false);
    });

    it('a quick scroll back is not fresh; after 20s it is', () => {
        const { scrollTo, onEnter } = setup();
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(300); });
        scrollTo(0);
        act(() => { jest.advanceTimersByTime(5000); });
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(300); });
        expect(onEnter).toHaveBeenLastCalledWith({ fresh: false });
        scrollTo(0);
        act(() => { jest.advanceTimersByTime(15000); }); // 20.6s since the fresh entry
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(300); });
        expect(onEnter).toHaveBeenLastCalledWith({ fresh: true });
        expect(onEnter).toHaveBeenCalledTimes(3);
    });

    it('leaves when the app goes to the background and comes back when it returns', () => {
        const { scrollTo, onEnter, onLeave } = setup();
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(300); });
        act(() => { appListener?.('background'); });
        expect(onLeave).toHaveBeenCalledTimes(1);
        act(() => { appListener?.('active'); });
        act(() => { jest.advanceTimersByTime(300); });
        expect(onEnter).toHaveBeenCalledTimes(2);
        expect(onEnter).toHaveBeenLastCalledWith({ fresh: false });
    });

    it('a background before the dwell ends cancels the entry', () => {
        const { scrollTo, onEnter } = setup();
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(100); appListener?.('inactive'); });
        act(() => { jest.advanceTimersByTime(1000); });
        expect(onEnter).not.toHaveBeenCalled();
    });

    it('leaves when the screen loses focus', () => {
        const { scrollTo, onLeave, hook } = setup();
        scrollTo(500);
        act(() => { jest.advanceTimersByTime(300); });
        mockFocus.current = false;
        hook.rerender({});
        expect(onLeave).toHaveBeenCalledTimes(1);
        expect(hook.result.current.inView).toBe(false);
    });

    it('re-measures when the content moves under the card', () => {
        const s = makeSource({ scrollY: 500 });
        let top = 1000;
        const card = { current: { measureInWindow: (cb: any) => cb(0, top - s.frame().scrollY + s.frame().top, 300, 100) } as any };
        const onEnter = jest.fn(); const onLeave = jest.fn();
        const hook = renderHook(() => useInViewport(card, s.source, { onEnter, onLeave }));
        act(() => { hook.result.current.onLayout(); jest.advanceTimersByTime(300); });
        expect(onEnter).toHaveBeenCalledTimes(1);
        top = 2000; // a banner opened above it
        s.scrollTo(500, 'layout');
        expect(onLeave).toHaveBeenCalledTimes(1);
    });

    it('is never in view while disabled', () => {
        const s = makeSource({ scrollY: 500 });
        const onEnter = jest.fn();
        const hook = renderHook(() => useInViewport(makeCard(s), s.source, { onEnter, enabled: false }));
        act(() => { hook.result.current.onLayout(); jest.advanceTimersByTime(1000); });
        expect(onEnter).not.toHaveBeenCalled();
    });
});

describe('useScrollViewport', () => {
    it('tracks the offset without re-rendering and tells subscribers', () => {
        let renders = 0;
        const { result } = renderHook(() => { renders += 1; return useScrollViewport(); });
        const seen: ViewportChange[] = [];
        result.current.source.subscribe((c) => seen.push(c));
        const ev = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 390, height: 700 } } }) as any;
        act(() => {
            result.current.scrollProps.onScroll(ev(120));
            result.current.scrollProps.onMomentumScrollEnd(ev(140));
            result.current.scrollProps.onContentSizeChange();
        });
        expect(result.current.source.get()).toMatchObject({ scrollY: 140, height: 700 });
        expect(seen).toEqual(['scroll', 'settle', 'layout']);
        expect(renders).toBe(1);
    });
});
