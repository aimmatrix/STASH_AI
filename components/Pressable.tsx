/** @jsxImportSource stash-keep-colours */ // passes styles on; callers are already translated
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

import React, { forwardRef, useCallback, useState, useSyncExternalStore } from 'react';
import {
    Pressable as RNPressable,
    type GestureResponderEvent,
    type PressableProps,
    type PressableStateCallbackType,
    type View,
} from 'react-native';
import { translateUiString, subscribeActiveLanguage, getActiveTranslationLanguage } from '../lib/i18n/translationStore';

const trA11y = (s: string | undefined): string | undefined =>
    typeof s === 'string' ? translateUiString(s) : s;

export const Pressable = forwardRef<View, PressableProps>(
    ({ style, children, onPressIn, onPressOut, onHoverIn, onHoverOut, accessibilityLabel, accessibilityHint, ...props }, ref) => {
        useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
        const [pressed, setPressed] = useState(false);
        const [hovered, setHovered] = useState(false);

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

        const state: PressableStateCallbackType = { pressed, hovered };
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

        // Deliberately no `unstable_pressDelay`. It maps to Pressability's
        // `delayPressIn`, which defers _activate() — and therefore the dim above
        // — past the end of any tap shorter than the delay. RN then runs
        // _activate() and _deactivate() back-to-back at RELEASE, and _deactivate
        // defers onPressOut by minPressDuration (130ms), so the dim only starts
        // painting once the finger is already up: a fast tap reads as a dead
        // button. A delay is also NOT what stops a button firing mid-scroll —
        // the scroll view steals the responder, and RESPONDER_TERMINATED exits
        // every press-in state without reaching the onPress branch. A brief dim
        // at drag-start is the intended RN trade-off: RN sets
        // delaysContentTouches = NO on iOS scroll views precisely so that
        // children receive touches immediately.
        return (
            <RNPressable
                ref={ref}
                {...props}
                accessibilityLabel={trA11y(accessibilityLabel)}
                accessibilityHint={trA11y(accessibilityHint)}
                style={resolvedStyle}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                onHoverIn={event => { setHovered(true); onHoverIn?.(event); }}
                onHoverOut={event => { setHovered(false); onHoverOut?.(event); }}
            >
                {resolvedChildren}
            </RNPressable>
        );
    },
);

Pressable.displayName = 'Pressable';

export default Pressable;
