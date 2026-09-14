// components/onboarding/plan/ui/Chip.tsx
//
// The one selectable pill used by the date screen's income context, the payment
// kind picker and the locale sheet.
//
// Selection is shown by fill, border AND a check glyph — never colour alone
// (StyleSheet.dc.html, accessibility). The chip itself is 40px tall per the
// design; `hitSlop` lifts the touch target past 44 so the visual rhythm of a
// wrapping chip row survives without failing the minimum target.

import { Check } from 'lucide-react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import {
    accent,
    border,
    radius,
    surface,
    text as textToken,
    type as typeToken,
} from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { useReducedMotion } from './useReducedMotion';

/** Half out, half back — the whole acknowledgement is 260ms. */
const POP_MS = 130;
const POP_SCALE = 1.04;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface ChipProps {
    label: string;
    selected: boolean;
    onPress: () => void;
    /** Suppress the check glyph where the row is a single-choice list already. */
    hideCheck?: boolean;
    /** The label is data (a currency code, a native language name), not UI copy. */
    rawLabel?: boolean;
    accessibilityLabel?: string;
}

export function Chip({ label, selected, onPress, hideCheck = false, rawLabel = false, accessibilityLabel }: ChipProps) {
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const wasSelected = React.useRef(selected);

    // Pop only on the transition INTO selected, never on mount or on re-render
    // of an already-chosen chip.
    React.useEffect(() => {
        const justChosen = selected && !wasSelected.current;
        wasSelected.current = selected;
        if (!justChosen || reduceMotion) return;
        scale.value = withSequence(
            withTiming(POP_SCALE, { duration: POP_MS }),
            withTiming(1, { duration: POP_MS }),
        );
    }, [selected, reduceMotion, scale]);

    const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

    return (
        <AnimatedPressable
            style={[styles.chip, selected && styles.chipOn, popStyle]}
            onPress={onPress}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={accessibilityLabel ?? label}
        >
            {selected && !hideCheck ? (
                <Check size={14} color={accent.light} strokeWidth={2.5} />
            ) : null}
            <Text style={[styles.label, selected && styles.labelOn]} translate={!rawLabel}>{label}</Text>
        </AnimatedPressable>
    );
}

const styles = StyleSheet.create({
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 40,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    chipOn: {
        backgroundColor: accent.washStrong,
        borderColor: 'rgba(16,185,129,0.35)',
    },
    label: { ...typeToken.label, color: textToken.primary },
    labelOn: { color: accent.light },
});

export default Chip;
