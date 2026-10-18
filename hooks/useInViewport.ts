// Is a card inside a ScrollView actually on screen?
//
// The screen that owns the ScrollView calls useScrollViewport() and spreads its
// scrollProps onto the ScrollView. Scrolling only updates a ref and tells the
// subscribers, so a long screen (the dashboard) never re-renders while it scrolls.
// A card then calls useInViewport(ref, source): it counts as in view once at least
// 60% of it has been visible for 300ms, and it is out of view the moment it
// scrolls away, the screen loses focus or the app leaves the foreground.
//
// The card's place in the scroll content is measured in window coordinates
// (card top - viewport top + scroll offset) when it lays out and whenever the
// scroll settles or the content changes size, so a banner appearing above the
// card can't leave a stale position behind.

import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
    AppState,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollView,
    type View,
} from 'react-native';

export interface ViewportFrame {
    /** Scroll offset of the content. */
    scrollY: number;
    /** Visible height of the ScrollView. */
    height: number;
    /** The ScrollView's top edge in window coordinates. */
    top: number;
}

/** 'scroll' = the offset moved; 'settle' and 'layout' = re-measure, things may have shifted. */
export type ViewportChange = 'scroll' | 'settle' | 'layout';

export interface ViewportSource {
    get(): ViewportFrame;
    subscribe(listener: (change: ViewportChange) => void): () => void;
}

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export interface ScrollViewportProps {
    ref: (node: ScrollView | null) => void;
    scrollEventThrottle: number;
    onScroll: (e: ScrollEvent) => void;
    onScrollEndDrag: (e: ScrollEvent) => void;
    onMomentumScrollEnd: (e: ScrollEvent) => void;
    onLayout: (e: LayoutChangeEvent) => void;
    onContentSizeChange: () => void;
}

/** Owned by the screen with the ScrollView. Never causes a re-render. */
export function useScrollViewport(): { source: ViewportSource; scrollProps: ScrollViewportProps } {
    const frame = useRef<ViewportFrame>({ scrollY: 0, height: 0, top: 0 });
    const listeners = useRef(new Set<(change: ViewportChange) => void>());
    const node = useRef<ScrollView | null>(null);

    return useMemo(() => {
        const notify = (change: ViewportChange) => listeners.current.forEach((fn) => fn(change));
        const fromEvent = (e: ScrollEvent, change: ViewportChange) => {
            const { contentOffset, layoutMeasurement } = e.nativeEvent;
            frame.current = { ...frame.current, scrollY: contentOffset.y, height: layoutMeasurement.height || frame.current.height };
            notify(change);
        };
        const source: ViewportSource = {
            get: () => frame.current,
            subscribe: (fn) => {
                listeners.current.add(fn);
                return () => { listeners.current.delete(fn); };
            },
        };
        const scrollProps: ScrollViewportProps = {
            ref: (n) => { node.current = n; },
            // The dwell is 300ms, so ~10 updates a second is plenty.
            scrollEventThrottle: 100,
            onScroll: (e) => fromEvent(e, 'scroll'),
            onScrollEndDrag: (e) => fromEvent(e, 'settle'),
            onMomentumScrollEnd: (e) => fromEvent(e, 'settle'),
            onLayout: (e) => {
                frame.current = { ...frame.current, height: e.nativeEvent.layout.height };
                const measured = node.current as unknown as View | null;
                if (measured?.measureInWindow) {
                    measured.measureInWindow((_x, y, _w, h) => {
                        frame.current = { ...frame.current, top: y, height: h || frame.current.height };
                        notify('layout');
                    });
                } else {
                    notify('layout');
                }
            },
            onContentSizeChange: () => notify('layout'),
        };
        return { source, scrollProps };
    }, []);
}

/** Share of an item (in content coordinates) that is inside the visible part of the scroll. */
export function visibleFraction(item: { top: number; height: number }, frame: Pick<ViewportFrame, 'scrollY' | 'height'>): number {
    if (item.height <= 0 || frame.height <= 0) return 0;
    const overlap = Math.min(item.top + item.height, frame.scrollY + frame.height) - Math.max(item.top, frame.scrollY);
    return Math.max(0, Math.min(1, overlap / item.height));
}

export interface InViewportOptions {
    /** Share of the item that must be visible. Default 0.6. */
    threshold?: number;
    /** How long it must stay visible before it counts. Default 300ms. */
    dwellMs?: number;
    /** An entry is "fresh" only this long after the last fresh one. Default 20s. */
    cooldownMs?: number;
    /** false = never in view (e.g. nothing to show yet). */
    enabled?: boolean;
    /** fresh = the cooldown has passed, so it may react; a quick scroll back is not fresh. */
    onEnter?: (entry: { fresh: boolean }) => void;
    onLeave?: () => void;
}

export function useInViewport(
    ref: RefObject<View | null>,
    source: ViewportSource | null | undefined,
    { threshold = 0.6, dwellMs = 300, cooldownMs = 20_000, enabled = true, onEnter, onLeave }: InViewportOptions = {},
): { inView: boolean; onLayout: () => void } {
    const focused = useIsFocused();
    // 'unknown' at launch counts as foreground; only background/inactive pause.
    const [appActive, setAppActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
    const [inView, setInView] = useState(false);

    const item = useRef<{ top: number; height: number } | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const inViewRef = useRef(false);
    const lastFresh = useRef<number | null>(null);
    const live = useRef({ active: false, threshold, dwellMs, cooldownMs, onEnter, onLeave });
    live.current = { active: focused && appActive && enabled && !!source, threshold, dwellMs, cooldownMs, onEnter, onLeave };

    const visibleNow = useCallback(() => {
        const l = live.current;
        return l.active && !!item.current && !!source && visibleFraction(item.current, source.get()) >= l.threshold;
    }, [source]);

    const clearTimer = () => {
        if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    };

    const evaluate = useCallback(() => {
        if (visibleNow()) {
            if (inViewRef.current || timer.current) return;
            timer.current = setTimeout(() => {
                timer.current = null;
                if (!visibleNow() || inViewRef.current) return;
                const now = Date.now();
                const fresh = lastFresh.current === null || now - lastFresh.current >= live.current.cooldownMs;
                if (fresh) lastFresh.current = now;
                inViewRef.current = true;
                setInView(true);
                live.current.onEnter?.({ fresh });
            }, live.current.dwellMs);
            return;
        }
        clearTimer();
        if (inViewRef.current) {
            inViewRef.current = false;
            setInView(false);
            live.current.onLeave?.();
        }
    }, [visibleNow]);

    const measure = useCallback(() => {
        const n = ref.current;
        if (!n?.measureInWindow || !source) return;
        n.measureInWindow((_x, y, _w, h) => {
            if (!h) return;
            const f = source.get();
            item.current = { top: y - f.top + f.scrollY, height: h };
            evaluate();
        });
    }, [ref, source, evaluate]);

    useEffect(() => {
        if (!source) return;
        return source.subscribe((change) => {
            if (change === 'scroll') evaluate();
            else measure();
        });
    }, [source, evaluate, measure]);

    useEffect(() => {
        const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
        return () => sub.remove();
    }, []);

    // Focus, foreground and enabled all feed `active`; coming back re-measures.
    useEffect(() => {
        if (focused && appActive && enabled) measure();
        else evaluate();
    }, [focused, appActive, enabled, measure, evaluate]);

    useEffect(() => () => clearTimer(), []);

    return { inView, onLayout: measure };
}
