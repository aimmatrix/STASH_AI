// Hides the part of a screen that is still sorting itself out, then lifts once.
//
// Home decides what goes under the hero in steps: the runway read, the plan, then one
// candidate card at a time. Each step used to land on screen, so a cold launch showed
// the tip, then a card above it, then a line pushing both down. Everything still mounts
// and measures underneath (those steps depend on it); this only covers it until it has
// stopped moving. It covers, rather than wraps, so nothing below changes parent.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, type DimensionValue } from 'react-native';

/** A step can land just after `ready`: wait this long for it before lifting. */
const SETTLE_MS = 150;
const FADE_MS = 220;

export function SettleCover({
    ready,
    top,
    color,
    maxWaitMs = 1800,
}: {
    /** Nothing more is known to be on its way. */
    ready: boolean;
    /** Where the cover starts, in the parent. */
    top: DimensionValue;
    /** The screen's own background. */
    color: string;
    /** Lifts by then whatever is still loading: a slow read must not hide the screen. */
    maxWaitMs?: number;
}) {
    const opacity = useRef(new Animated.Value(1)).current;
    // Already settled when it mounts (Home leaving edit mode): there is nothing to hide.
    const lifted = useRef(ready);
    const [gone, setGone] = useState(ready);

    const lift = useCallback(() => {
        if (lifted.current) return;
        lifted.current = true;
        Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => setGone(true));
    }, [opacity]);

    useEffect(() => {
        const timer = setTimeout(lift, maxWaitMs);
        return () => clearTimeout(timer);
    }, [lift, maxWaitMs]);

    useEffect(() => {
        if (!ready) return undefined;
        const timer = setTimeout(lift, SETTLE_MS);
        return () => clearTimeout(timer);
    }, [ready, lift]);

    if (gone) return null;
    return (
        <Animated.View
            testID="settle-cover"
            // Takes taps, so nobody presses a card they can't see. The ScrollView still drags.
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top, backgroundColor: color, opacity }}
        />
    );
}
