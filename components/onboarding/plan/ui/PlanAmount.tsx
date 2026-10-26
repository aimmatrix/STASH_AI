// components/onboarding/plan/ui/PlanAmount.tsx
//
// The journey's one hero-number component: big whole units, small pence on the
// SAME baseline, an optional quiet unit after it ("a day", "first month").
// Used for the Welcome example, the plan hero, the Save summary, the ending-soon
// banner price and the expiry stat tiles, so the figure looks the same wherever
// the person meets it.
//
// How it is built, and why:
//  · The whole part and the pence are ONE <Text> with the pence as a nested
//    <Text>. One text run means the baseline is shared by construction on iOS
//    and Android, the number can never break between pounds and pence, and the
//    bidi isolate that formatMoney wraps the amount in stays intact.
//  · Everything is derived from formatMoney (grouping, comma-decimal languages,
//    the minus sign, the Arabic-symbol bidi marks), so the figure on screen and
//    the accessible label can never disagree with the rest of the flow.
//  · The whole row is ONE accessible element labelled with the full amount (and
//    unit), so a screen reader says "£33.28 a day", never "33, point, 28".
//  · money stays in moneyFont (JetBrains Mono 700), the same face as Home, the
//    share cards and goals, so the figure matches from the plan to Home.
//  · RTL: the digits stay left-to-right inside the isolate; the amount/unit row
//    reverses so the amount leads from the right (the app does not force-mirror,
//    so the row does it, like StageHeader).
//  · Static: no animation lives here. The reveal's settle is the caller's.

import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { moneyFont, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { formatMoney, t } from './format';
import { useIsRtl } from './useIsRtl';

export type PlanAmountSize = 'hero' | 'large' | 'medium';

interface PlanAmountPreset {
    /** Whole units (and the symbol): fontSize / lineHeight / letterSpacing. */
    whole: { fontSize: number; lineHeight: number; letterSpacing: number };
    /** Decimal mark + pence, about 55% of the whole part. Inherits the line height of the run. */
    fraction: { fontSize: number; lineHeight: number };
    /** The quiet unit after the number. */
    unit: { fontSize: number; lineHeight: number };
    /** Gap between the number and the unit. */
    unitGap: number;
}

/**
 * The three sizes. `hero` 64/70 + 36/44 + unit 20/26 is the plan and Welcome
 * number; `large` 44/50 + 26/32 is the Save summary; `medium` 28/34 + 17/22 is
 * a banner price or a stat tile. (`fraction.lineHeight` is documentation of the
 * design: inside the nested run the line is the whole part's.)
 */
export const PLAN_AMOUNT_PRESETS: Readonly<Record<PlanAmountSize, PlanAmountPreset>> = {
    hero: {
        whole: { fontSize: 64, lineHeight: 70, letterSpacing: -1 },
        fraction: { fontSize: 36, lineHeight: 44 },
        unit: { fontSize: 20, lineHeight: 26 },
        unitGap: 10,
    },
    large: {
        whole: { fontSize: 44, lineHeight: 50, letterSpacing: -0.5 },
        fraction: { fontSize: 26, lineHeight: 32 },
        unit: { fontSize: 14, lineHeight: 20 },
        unitGap: 8,
    },
    medium: {
        whole: { fontSize: 28, lineHeight: 34, letterSpacing: 0 },
        fraction: { fontSize: 17, lineHeight: 22 },
        unit: { fontSize: 14, lineHeight: 20 },
        unitGap: 6,
    },
};

/** Largest the figure and its unit grow with the system text size. */
export const PLAN_AMOUNT_MAX_FONT_MULTIPLIER = 1.6;

/** U+2069 POP DIRECTIONAL ISOLATE — formatMoney's closing mark. */
const PDI = '\u2069';
/** Decimal marks formatMoney can produce: '.', ',' and the Arabic decimal separator. */
const DECIMAL_MARKS = ['.', ',', '\u066B'];

export interface MoneyParts {
    /** Symbol, sign and whole units, bidi-isolated: "£33" (or the whole string when there is no pence). */
    whole: string;
    /** Decimal mark and pence, with the closing isolate: ".28". Empty when there are no pence to show. */
    fraction: string;
    /** The full formatted amount, exactly formatMoney's output. */
    label: string;
}

/**
 * Split an amount the way PlanAmount draws it. Pure; exported so screens and
 * tests can reason about the same split.
 *
 * Follows formatMoney: a whole number has no pence ("£34"), anything else has
 * exactly two ("£33" + ".28"). `zeroDecimal` is for currencies with no minor
 * unit (JPY, KRW): the amount is rounded to whole units and never has pence.
 * A missing or non-finite amount is formatMoney's em dash with no pence.
 */
export function splitMoney(
    amount: number | null | undefined,
    symbol: string,
    language?: string,
    zeroDecimal = false,
): MoneyParts {
    const value = zeroDecimal && typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount) : amount;
    const label = formatMoney(value, symbol, language);
    if (typeof value !== 'number' || !Number.isFinite(value) || Number.isInteger(value)) {
        return { whole: label, fraction: '', label };
    }
    // Non-integers always carry ".dd" / ",dd" just inside the closing isolate.
    const closed = label.endsWith(PDI);
    const body = closed ? label.slice(0, -1) : label;
    const tail = body.slice(-3);
    if (body.length <= 3 || !DECIMAL_MARKS.includes(tail.charAt(0))) {
        // An unexpected shape: show it unsplit rather than guess.
        return { whole: label, fraction: '', label };
    }
    return { whole: body.slice(0, -3), fraction: closed ? tail + PDI : tail, label };
}

export interface PlanAmountProps {
    /** The amount in major units. null/undefined/NaN draws formatMoney's em dash. */
    amount: number | null | undefined;
    /** Currency symbol, as the rest of the flow passes it to formatMoney ("£"). */
    symbol: string;
    /** UI language for the decimal mark and grouping (same as formatMoney's third argument). */
    language?: string;
    /** 'hero' (default) 64/70, 'large' 44/50, 'medium' 28/34. */
    size?: PlanAmountSize;
    /**
     * Quiet text after the number: "a day", "first month". A fixed English
     * source string is translated here; an already-translated string (from tf())
     * passes through unchanged. Do not pass a template literal.
     */
    unit?: string;
    /** True for currencies with no minor unit: rounds to whole units, never draws pence. */
    zeroDecimal?: boolean;
    /** Overrides the colour of the figure (not the unit), e.g. amber for a warning state. */
    color?: string;
    /**
     * Overrides the spoken label. Default is the full formatted amount, then the
     * unit: "£33.28 a day". Pass one when the figure sits inside a longer sentence.
     */
    accessibilityLabel?: string;
    /** Layout of the row (alignment, margins). Never shadows. */
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

export function PlanAmount({
    amount,
    symbol,
    language,
    size = 'hero',
    unit,
    zeroDecimal = false,
    color,
    accessibilityLabel,
    style,
    testID,
}: PlanAmountProps) {
    const isRtl = useIsRtl();
    const preset = PLAN_AMOUNT_PRESETS[size];
    const parts = splitMoney(amount, symbol, language, zeroDecimal);
    const unitText = unit ? t(unit) : '';
    const label = accessibilityLabel ?? (unitText ? parts.label + ' ' + unitText : parts.label);

    const wholeStyle: TextStyle = {
        fontFamily: moneyFont,
        fontSize: preset.whole.fontSize,
        lineHeight: preset.whole.lineHeight,
        letterSpacing: preset.whole.letterSpacing,
        color: color ?? textToken.bright,
    };
    const fractionStyle: TextStyle = {
        fontFamily: moneyFont,
        fontSize: preset.fraction.fontSize,
        letterSpacing: 0,
        color: color ?? textToken.primary,
    };
    const unitStyle: TextStyle = {
        fontSize: preset.unit.fontSize,
        lineHeight: preset.unit.lineHeight,
        fontWeight: '400',
        color: textToken.secondary,
    };

    return (
        <View
            accessible
            accessibilityLabel={label}
            testID={testID}
            style={[styles.row, isRtl && styles.rowRtl, { columnGap: preset.unitGap }, style]}
        >
            <Text
                style={[styles.figure, wholeStyle]}
                translate={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                maxFontSizeMultiplier={PLAN_AMOUNT_MAX_FONT_MULTIPLIER}
            >
                {parts.whole}
                {parts.fraction ? (
                    <Text
                        style={fractionStyle}
                        translate={false}
                        maxFontSizeMultiplier={PLAN_AMOUNT_MAX_FONT_MULTIPLIER}
                    >
                        {parts.fraction}
                    </Text>
                ) : null}
            </Text>
            {unitText ? (
                <Text
                    style={unitStyle}
                    translate={false}
                    maxFontSizeMultiplier={PLAN_AMOUNT_MAX_FONT_MULTIPLIER}
                >
                    {unitText}
                </Text>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    // Baseline row: the unit sits on the figure's baseline and, when the system
    // text size leaves no room, drops to its own line as a block.
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
    rowRtl: { flexDirection: 'row-reverse' },
    // A long figure shrinks to fit rather than running off the screen.
    figure: { flexShrink: 1 },
});

export default PlanAmount;
