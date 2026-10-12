/**
 * ScreenOverlay — in-tree replacement for `<Modal transparent>`.
 *
 * Why this exists: on iOS a transparent RN `Modal` presented while the launch
 * splash / Face ID sheet is still up, or torn down across backgrounding, can be
 * orphaned as an invisible native window. Its children stop painting but the
 * window keeps swallowing every tap, so the screen underneath looks normal and
 * is frozen. The feature tour hit this (fix(tour) d5910e11) and CoachMarks
 * documented the same zombie. Rendering the overlay inside the screen's own
 * React tree removes the native window entirely — there is nothing to orphan,
 * and the overlay unmounts with the screen.
 *
 * Contract (mirrors the subset of Modal we used):
 *  - `visible=false` renders nothing. No hidden absolute view is left mounted.
 *    Deliberately NO exit animation: an overlay that lingers while animating
 *    out is exactly the "invisible thing eating taps" this file exists to kill.
 *  - Android hardware Back calls `onRequestClose` and is consumed while visible.
 *  - `accessibilityViewIsModal` keeps VoiceOver inside the overlay;
 *    accessibility-escape calls `onRequestClose`.
 *  - Children lay out exactly as inside a Modal: the container is a full-size
 *    box, so `flex: 1` backdrops and `justifyContent: 'flex-end'` sheets work
 *    unchanged.
 *
 * Trade-offs vs Modal (accepted): it covers the screen's content area only —
 * not the navigator header, tab bar or status bar. Render it as a direct child
 * of the screen root, after the scroll content, never inside a ScrollView.
 *
 * Because the overlay is offset from the window by whatever chrome surrounds
 * the screen, anything that reasons in WINDOW space needs a translation:
 *  - `useScreenOverlayFrame()` → the overlay's measured window frame
 *    (`measured=false` and zeros until the async measure lands).
 *  - `useScreenOverlaySafeInsets()` → safe-area insets minus the chrome that
 *    already consumed them (a tab bar eats the home-indicator inset, a header
 *    eats the status-bar inset). Use this instead of `useSafeAreaInsets()` for
 *    padding inside an overlay, or you double-pad.
 *  - `KeyboardAvoidingView` measures itself relative to its parent, so inside
 *    an overlay pass `keyboardVerticalOffset={frame.y}`.
 * Pass a `ref` when you need to measure the container yourself.
 */
import React, { createContext, forwardRef, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
    Animated,
    BackHandler,
    Easing,
    KeyboardAvoidingView,
    StyleSheet,
    useWindowDimensions,
    View,
    type KeyboardAvoidingViewProps,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { noteBusySurface } from '../lib/analyticsBus';

export type ScreenOverlayAnimation = 'none' | 'fade' | 'slide';

export interface ScreenOverlayFrame {
    x: number;
    y: number;
    width: number;
    height: number;
    /** False until the async measureInWindow has landed (values are zeros). */
    measured: boolean;
}

export interface ScreenOverlayProps {
    visible: boolean;
    /** Required, like Modal on Android: hardware Back and a11y-escape land here. */
    onRequestClose: () => void;
    animationType?: ScreenOverlayAnimation;
    /** Extra style for the full-size container (e.g. a backdrop colour). */
    style?: StyleProp<ViewStyle>;
    testID?: string;
    accessibilityLabel?: string;
    children?: React.ReactNode;
}

const UNMEASURED: ScreenOverlayFrame = { x: 0, y: 0, width: 0, height: 0, measured: false };
const FrameContext = createContext<ScreenOverlayFrame>(UNMEASURED);

/** The overlay's window frame (zeros + measured=false until measured). */
export function useScreenOverlayFrame(): ScreenOverlayFrame {
    return useContext(FrameContext);
}

/**
 * Safe-area insets in overlay space. Pure so it can be unit-tested; see
 * `useScreenOverlaySafeInsets` for the hook form.
 */
export function translateSafeInsetsToFrame(
    insets: EdgeInsets,
    frame: ScreenOverlayFrame,
    window: { width: number; height: number },
): EdgeInsets {
    if (!frame.measured) return insets; // Modal parity until we know better
    const chromeAbove = Math.max(0, frame.y);
    const chromeBelow = Math.max(0, window.height - (frame.y + frame.height));
    const chromeLeft = Math.max(0, frame.x);
    const chromeRight = Math.max(0, window.width - (frame.x + frame.width));
    return {
        top: Math.max(0, insets.top - chromeAbove),
        bottom: Math.max(0, insets.bottom - chromeBelow),
        left: Math.max(0, insets.left - chromeLeft),
        right: Math.max(0, insets.right - chromeRight),
    };
}

/** `useSafeAreaInsets()` minus whatever chrome around the overlay already ate. */
export function useScreenOverlaySafeInsets(): EdgeInsets {
    const insets = useSafeAreaInsets();
    const frame = useScreenOverlayFrame();
    const window = useWindowDimensions();
    return useMemo(
        () => translateSafeInsetsToFrame(insets, frame, window),
        [insets, frame, window],
    );
}

const FADE_MS = 180;
const SLIDE_MS = 260;
const SLIDE_DISTANCE = 40;

export const ScreenOverlay = forwardRef<View, ScreenOverlayProps>(function ScreenOverlay(
    { visible, onRequestClose, animationType = 'fade', style, testID, accessibilityLabel, children },
    ref,
) {
    const progress = useRef(new Animated.Value(animationType === 'none' ? 1 : 0)).current;
    const onRequestCloseRef = useRef(onRequestClose);
    onRequestCloseRef.current = onRequestClose;
    const innerRef = useRef<View | null>(null);
    const [frame, setFrame] = useState<ScreenOverlayFrame>(UNMEASURED);

    const setRefs = useCallback((node: View | null) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) (ref as React.MutableRefObject<View | null>).current = node;
    }, [ref]);

    // Measure our own window origin once laid out. Async; consumers must treat
    // `measured=false` as "assume Modal parity" rather than wait on it.
    const handleLayout = useCallback(() => {
        const node = innerRef.current;
        if (!node || typeof node.measureInWindow !== 'function') return;
        node.measureInWindow((x, y, width, height) => {
            if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return;
            setFrame((prev) =>
                prev.measured && prev.x === x && prev.y === y && prev.width === width && prev.height === height
                    ? prev
                    : { x, y, width, height, measured: true },
            );
        });
    }, []);

    // An open overlay is a busy surface: the optional feedback card never shows over it.
    const busyId = useId();
    useEffect(() => {
        if (!visible) return;
        const name = `screen_overlay:${busyId}`;
        try {
            noteBusySurface(name, true);
        } catch {
            // analytics bus only; never reaches the overlay
        }
        return () => {
            try {
                noteBusySurface(name, false);
            } catch {
                // as above
            }
        };
    }, [visible, busyId]);

    // Modal owned the hardware Back button for us; keep that behaviour, and
    // keep consuming the event so Back can't navigate underneath the overlay.
    useEffect(() => {
        if (!visible) return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            onRequestCloseRef.current();
            return true;
        });
        return () => sub.remove();
    }, [visible]);

    useEffect(() => {
        if (!visible) {
            progress.setValue(animationType === 'none' ? 1 : 0);
            setFrame(UNMEASURED);
            return;
        }
        if (animationType === 'none') {
            progress.setValue(1);
            return;
        }
        progress.setValue(0);
        const anim = Animated.timing(progress, {
            toValue: 1,
            duration: animationType === 'slide' ? SLIDE_MS : FADE_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [visible, animationType, progress]);

    if (!visible) return null;

    const animatedStyle: Animated.WithAnimatedObject<ViewStyle> =
        animationType === 'slide'
            ? {
                opacity: progress,
                transform: [{
                    translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [SLIDE_DISTANCE, 0] }),
                }],
            }
            : { opacity: progress };

    return (
        <FrameContext.Provider value={frame}>
            <Animated.View
                ref={setRefs}
                onLayout={handleLayout}
                // Consumer style first so it can never override the stacking or
                // fight the native-driven opacity.
                style={[styles.container, style, animatedStyle]}
                accessibilityViewIsModal
                onAccessibilityEscape={onRequestClose}
                testID={testID}
                accessibilityLabel={accessibilityLabel}
            >
                {children}
            </Animated.View>
        </FrameContext.Provider>
    );
});

const styles = StyleSheet.create({
    container: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 10_000,
        elevation: 10_000,
    },
});

export default ScreenOverlay;

/**
 * KeyboardAvoidingView for use INSIDE a ScreenOverlay. RN's KAV measures itself
 * relative to its parent, and the overlay sits below whatever chrome surrounds
 * the screen, so the overlay's window offset is added to keyboardVerticalOffset.
 */
export function OverlayKeyboardAvoidingView({ keyboardVerticalOffset = 0, ...props }: KeyboardAvoidingViewProps) {
    const frame = useScreenOverlayFrame();
    return <KeyboardAvoidingView {...props} keyboardVerticalOffset={keyboardVerticalOffset + frame.y} />;
}
