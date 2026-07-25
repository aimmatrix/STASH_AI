// App-wide Pressable that works around an RN 0.81 Fabric regression: when a
// Pressable's `style` prop is a function (the documented `({ pressed }) => [...]`
// form), the resolved container styles — backgroundColor, border, shadow — are
// never painted on the initial render. The view stays transparent until a press
// forces a repaint, so buttons render as bare text/icons on dark backgrounds.
//
// This wrapper tracks pressed state itself via onPressIn/onPressOut and resolves
// function styles (and function children) to plain values BEFORE they reach the
// native Pressable, which paints static styles correctly. Drop-in replacement:
// import { Pressable } from '../components/Pressable' instead of 'react-native'.

import React, { forwardRef, useCallback, useState } from 'react';
import {
    Pressable as RNPressable,
    type GestureResponderEvent,
    type PressableProps,
    type PressableStateCallbackType,
    type View,
} from 'react-native';
import { translateUiString } from '../lib/i18n/translationStore';

const trA11y = (s: string | undefined): string | undefined =>
    typeof s === 'string' ? translateUiString(s) : s;

export const Pressable = forwardRef<View, PressableProps>(
    ({ style, children, onPressIn, onPressOut, accessibilityLabel, ...props }, ref) => {
        const [pressed, setPressed] = useState(false);

        const handlePressIn = useCallback(
            (e: GestureResponderEvent) => {
                setPressed(true);
                onPressIn?.(e);
            },
            [onPressIn],
        );
        const handlePressOut = useCallback(
            (e: GestureResponderEvent) => {
                setPressed(false);
                onPressOut?.(e);
            },
            [onPressOut],
        );

        const state: PressableStateCallbackType = { pressed, hovered: false };
        // When the caller gives a plain (non-function) style, they haven't opted
        // into their own pressed-aware styling — apply a subtle default dim so
        // presses get visual feedback. Callers using the function form of
        // `style` are assumed to handle `pressed` themselves; leave them alone.
        const resolvedStyle =
            typeof style === 'function'
                ? style(state)
                : pressed
                    ? [style, { opacity: 0.7 }]
                    : style;
        const resolvedChildren = typeof children === 'function' ? children(state) : children;

        // NO `unstable_pressDelay` here — deliberately. This wrapper exists ONLY
        // for the Fabric style-painting workaround described at the top of the
        // file; the press delay was unrelated to that and actively harmful. A
        // delay means the press is only RECOGNISED 65ms after touch-down, so any
        // responder re-grant inside that window (which is what a render-heavy
        // commit stream causes) cancels the press before it ever counts. That is
        // what turned "the dashboard is slow" into "the app is completely frozen,
        // nothing I tap does anything" — every press died in the delay window.
        // Recognising presses immediately means a busy JS thread degrades into
        // "laggy but responsive" instead of "dead". See CLAUDE.md's render-budget
        // note and lib/blockingOverlayWatchdog.ts.
        return (
            <RNPressable
                ref={ref}
                {...props}
                accessibilityLabel={trA11y(accessibilityLabel)}
                style={resolvedStyle}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
            >
                {resolvedChildren}
            </RNPressable>
        );
    },
);

Pressable.displayName = 'Pressable';

export default Pressable;
