/**
 * hooks/useKeyboardInset.ts
 *
 * How far the iOS keyboard overlaps a container, measured from the keyboard
 * event and the container's position in the window.
 *
 * Replaces KeyboardAvoidingView on the group chat. RN's KeyboardAvoidingView
 * returns a lift of 0 whenever iOS reports the keyboard at screenY 0 with
 * "Prefer Cross-Fade Transitions" on, and relies on parent-relative onLayout
 * coordinates; either way the composer ended up under the keyboard on some
 * phones (reported on iOS 27) while other members' phones were fine. Here a
 * keyboard frame we can't place falls back to its height instead of 0.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, Keyboard, KeyboardEvent, LayoutAnimation, Platform, View } from 'react-native';

export interface KeyboardOverlapInput {
    /** Keyboard top edge in window coordinates (endCoordinates.screenY). */
    screenY: number;
    /** Keyboard height (endCoordinates.height). */
    height: number;
    /** Container bottom edge in window coordinates; null when not measured. */
    containerBottom: number | null;
    windowHeight: number;
}

/** Points of the container hidden behind the keyboard. Pure — see the tests. */
export function computeKeyboardOverlap({ screenY, height, containerBottom, windowHeight }: KeyboardOverlapInput): number {
    if (!(height > 0) || !(windowHeight > 0)) return 0;
    // A keyboard whose top is at/below the window bottom is off screen
    // (the frame a dismiss reports) — nothing to avoid.
    if (screenY >= windowHeight) return 0;
    const bottom = containerBottom != null && containerBottom > 0 ? Math.min(containerBottom, windowHeight) : windowHeight;
    // Trust screenY when it sits inside the window; when it is 0 or missing
    // (cross-fade transitions, some OS builds) assume a docked keyboard.
    const top = screenY > 0 ? screenY : windowHeight - height;
    return Math.max(0, Math.round(bottom - top));
}

/**
 * iOS only: returns the bottom padding that keeps `containerRef`'s content
 * above the keyboard, plus whether the keyboard is up. Android returns 0 —
 * callers keep their existing Android handling.
 */
export function useKeyboardInset(containerRef: React.RefObject<View | null>): { inset: number; keyboardVisible: boolean } {
    const [inset, setInset] = useState(0);
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    const lastRef = useRef(0);

    const apply = useCallback((next: number, duration?: number) => {
        if (next === lastRef.current) return;
        lastRef.current = next;
        if (duration && duration > 10) {
            LayoutAnimation.configureNext({
                duration,
                update: { duration, type: LayoutAnimation.Types.keyboard },
            });
        }
        setInset(next);
    }, []);

    useEffect(() => {
        if (Platform.OS !== 'ios') return;

        const onHide = (e?: KeyboardEvent) => {
            setKeyboardVisible(false);
            apply(0, e?.duration);
        };
        const onShow = (e: KeyboardEvent) => {
            const { screenY, height } = e.endCoordinates ?? { screenY: 0, height: 0 };
            const windowHeight = Dimensions.get('window').height;
            if (screenY >= windowHeight || !(height > 0)) {
                onHide(e);
                return;
            }
            setKeyboardVisible(true);
            const node = containerRef.current;
            if (!node || typeof node.measureInWindow !== 'function') {
                apply(computeKeyboardOverlap({ screenY, height, containerBottom: null, windowHeight }), e.duration);
                return;
            }
            node.measureInWindow((_x, y, _w, h) => {
                const containerBottom = Number.isFinite(y) && Number.isFinite(h) && h > 0 ? y + h : null;
                apply(computeKeyboardOverlap({ screenY, height, containerBottom, windowHeight }), e.duration);
            });
        };

        // willShow + willChangeFrame cover the open and QuickType/emoji height
        // changes; didShow is a backstop in case a will-event never arrives.
        const subs = [
            Keyboard.addListener('keyboardWillShow', onShow),
            Keyboard.addListener('keyboardWillChangeFrame', onShow),
            Keyboard.addListener('keyboardDidShow', onShow),
            Keyboard.addListener('keyboardWillHide', onHide),
            Keyboard.addListener('keyboardDidHide', onHide),
        ];
        return () => subs.forEach((s) => s.remove());
    }, [apply, containerRef]);

    return { inset, keyboardVisible };
}
