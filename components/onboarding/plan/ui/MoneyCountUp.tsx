// components/onboarding/plan/ui/MoneyCountUp.tsx
//
// The weekly figure on the reveal counts up from zero instead of appearing.
// It is the one number the whole flow was building towards, so it gets the one
// piece of motion that draws the eye to a value rather than to a surface.
//
// Deliberately plain React state rather than Reanimated: the animated thing is
// a STRING (formatted money), and driving text from the UI thread needs
// react-native-redash, which this app does not carry. The component owns its
// own state so a frame only re-renders this Text, never the screen.

import React from 'react';
import type { TextStyle, StyleProp } from 'react-native';
import { Text } from '../../../Text';
import { useReducedMotion } from './useReducedMotion';

/** Long enough to read as counting, short enough not to delay the next tap. */
const COUNT_MS = 900;
/** Let the card's own rise land first. */
const COUNT_DELAY_MS = 200;

export interface MoneyCountUpProps {
    /** The final value. `null` renders the format's own empty state, unanimated. */
    value: number | null;
    /** Turns a value into what is shown — normally `formatMoney`. */
    format: (value: number | null) => string;
    style?: StyleProp<TextStyle>;
    accessibilityLabel?: string;
}

export function MoneyCountUp({ value, format, style, accessibilityLabel }: MoneyCountUpProps) {
    const reduceMotion = useReducedMotion();
    const [shown, setShown] = React.useState<number | null>(reduceMotion ? value : 0);

    React.useEffect(() => {
        if (reduceMotion || value === null || !Number.isFinite(value)) { setShown(value); return; }

        let frame: number | null = null;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let start: number | null = null;

        const step = (now: number) => {
            if (start === null) start = now;
            const k = Math.min(1, (now - start) / COUNT_MS);
            // Cubic ease-out: fast first, settling onto the real number.
            const eased = 1 - Math.pow(1 - k, 3);
            setShown(value * eased);
            if (k < 1) frame = requestAnimationFrame(step);
        };

        setShown(0);
        timer = setTimeout(() => { frame = requestAnimationFrame(step); }, COUNT_DELAY_MS);

        return () => {
            if (timer !== null) clearTimeout(timer);
            if (frame !== null) cancelAnimationFrame(frame);
        };
    }, [value, reduceMotion]);

    return (
        <Text
            style={style}
            translate={false}
            // The count is decoration; a screen reader should hear the answer.
            accessibilityLabel={accessibilityLabel ?? format(value)}
        >
            {format(shown)}
        </Text>
    );
}

export default MoneyCountUp;
