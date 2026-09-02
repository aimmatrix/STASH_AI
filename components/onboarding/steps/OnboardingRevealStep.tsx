// components/onboarding/steps/OnboardingRevealStep.tsx
//
// The pre-signup payoff: "if you spend £X a week, you reach <date>" — real
// arithmetic on the user's own answers, computed on-device by
// lib/onboardingPreview. Tone rules from the student research, enforced here:
//
//   · PRESCRIPTIVE, never predictive — "if you spend…", never "you run out".
//   · Never red. Amber for the zone and the rent nudge; overdraft renders as
//     a cushion, never a warning.
//   · Dates from estimates say "around".
//
// No network, no auth — must render in airplane mode.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop, Line, Circle } from 'react-native-svg';
import { Text } from '../../Text';
import { accent, border, moneyFont, surface, text as textToken, radius } from '../../../constants/designTokens';
import { formatIsolatedAmount } from '../../../lib/currencyBidi';
import { translateUiString } from '../../../lib/i18n/translationStore';
import type { OnboardingPreview } from '../../../lib/onboardingPreview';

const CHART_W = 320;
const CHART_H = 110;

function formatDay(date: Date): string {
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatAmount(symbol: string, value: number): string {
    // Whole units from £10 up — "£31.21 a day" reads like a receipt, and the
    // plan-derived figure is an estimate anyway. Pennies only matter when
    // the number is genuinely small.
    const rounded = value >= 10 ? Math.round(value) : Math.round(value * 100) / 100;
    return formatIsolatedAmount(symbol, rounded.toLocaleString());
}

/** Downsample the series into an SVG path (line + filled area). */
function seriesPaths(series: number[]): { line: string; area: string; min: number; max: number } {
    const n = series.length;
    if (n < 2) return { line: '', area: '', min: 0, max: 1 };
    const max = Math.max(...series, 0);
    const min = Math.min(...series, 0);
    const span = max - min || 1;
    const x = (i: number) => (i / (n - 1)) * CHART_W;
    const y = (v: number) => CHART_H - 14 - ((v - min) / span) * (CHART_H - 24);
    let line = `M ${x(0)} ${y(series[0])}`;
    for (let i = 1; i < n; i++) line += ` L ${x(i).toFixed(1)} ${y(series[i]).toFixed(1)}`;
    const area = `${line} L ${CHART_W} ${CHART_H} L 0 ${CHART_H} Z`;
    return { line, area, min, max };
}

interface Props {
    preview: OnboardingPreview;
    currencySymbol: string;
    /** A statement is attached: the number gets sharpened post-wall. */
    statementAttached?: boolean;
}

export function OnboardingRevealStep({ preview, currencySymbol, statementAttached = false }: Props) {
    const { line, area, min, max } = seriesPaths(preview.expectedSeries);
    const span = max - min || 1;
    const zeroY = CHART_H - 14 - ((0 - min) / span) * (CHART_H - 24);

    // translateUiString + {placeholder} — a template literal can never match
    // the translation tables (see env_i18n_template_literals_never_translate).
    // Savings-first (2026-09-02): when the plan on income is the binding
    // number, say what stays in the bank — the whole point is NOT emptying
    // the account by payday.
    const headlineTail =
        preview.basis === 'budget' && preview.targetDate
            ? translateUiString('Built on what you earn, not on emptying your account — you’d still have {kept} in the bank on {date}.')
                .replace('{kept}', formatAmount(currencySymbol, preview.keptAtTarget))
                .replace('{date}', formatDay(preview.targetDate))
            : preview.basis === 'budget'
                ? translateUiString('Built on what you earn, not on emptying your account. Rent and bills come off first.')
                : preview.framing === 'per_week_until_instalment' && preview.targetDate
            ? translateUiString('…you reach your next instalment, due around {date}.')
                .replace('{date}', formatDay(preview.targetDate))
            : preview.framing === 'per_day_until_payday' && preview.targetDate
                ? translateUiString('…you reach payday on {date}.')
                    .replace('{date}', formatDay(preview.targetDate))
                : translateUiString('…what you’re holding lasts the {days} days you asked for. No payday is assumed.')
                    .replace('{days}', String(preview.days));

    return (
        <View style={{ gap: 18 }}>
            {/* The number — card-less and centered (canvas 2026-08-27): the
                figure IS the screen; chrome around it just competed with it. */}
            <View style={styles.hero}>
                <Text style={styles.eyebrow}>SAFE TO SPEND</Text>
                <View style={styles.heroRow}>
                    <Text style={styles.heroAmount}>{formatAmount(currencySymbol, preview.amount)}</Text>
                    <Text style={styles.heroUnit}>{preview.unit === 'per_week' ? 'a week' : 'a day'}</Text>
                </View>
                <Text style={styles.heroTail}>{headlineTail}</Text>
            </View>

            {/* A statement is attached: the real daily number comes from it. */}
            {statementAttached ? (
                <View style={styles.noteCard}>
                    <Text style={styles.noteText}>
                        Your statement sharpens this into a real daily number the moment you save your plan.
                    </Text>
                </View>
            ) : null}

            {/* The line */}
            {line ? (
                <View style={styles.chartCard}>
                    <Svg width="100%" height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
                        <Defs>
                            <SvgLinearGradient id="revealFill" x1="0" y1="0" x2="0" y2="1">
                                <Stop offset="0" stopColor={accent.base} stopOpacity="0.22" />
                                <Stop offset="1" stopColor={accent.base} stopOpacity="0" />
                            </SvgLinearGradient>
                        </Defs>
                        {min < 0 ? (
                            <Line x1="0" y1={zeroY} x2={CHART_W} y2={zeroY} stroke="rgba(148,163,184,0.25)" strokeWidth="1" strokeDasharray="3 3" />
                        ) : null}
                        <Path d={area} fill="url(#revealFill)" />
                        <Path d={line} stroke={accent.base} strokeWidth="2.5" fill="none" strokeLinejoin="round" strokeLinecap="round" />
                        <Circle cx={CHART_W} cy={CHART_H - 14 - ((preview.expectedSeries[preview.expectedSeries.length - 1] - min) / span) * (CHART_H - 24)} r="4" fill={accent.light} />
                    </Svg>
                    <View style={styles.chartLabels}>
                        <Text style={styles.chartLabel}>today</Text>
                        <Text style={styles.chartLabel}>
                            {preview.targetDate
                                ? formatDay(preview.targetDate)
                                : translateUiString('day {n}').replace('{n}', String(preview.days))}
                        </Text>
                    </View>
                </View>
            ) : null}

            {/* Honest zone — amber, a range, never a confident date */}
            {preview.zeroStart ? (
                <View style={styles.zoneCard}>
                    <Text style={styles.zoneText}>
                        {preview.zeroEnd
                            ? translateUiString('Could run low between {start} and {end} — the later date assumes expected money lands on time.')
                                .replace('{start}', formatDay(preview.zeroStart))
                                .replace('{end}', formatDay(preview.zeroEnd))
                            : translateUiString('Could run low around {date} — small tweaks now beat big ones later.')
                                .replace('{date}', formatDay(preview.zeroStart))}
                    </Text>
                </View>
            ) : null}

            {/* Rent re-timing — the single highest-leverage nudge in the research */}
            {preview.rentCrunch ? (
                <View style={styles.zoneCard}>
                    <Text style={styles.zoneTitle}>
                        Your rent lands before your next instalment
                    </Text>
                    <Text style={styles.zoneText}>
                        {translateUiString('{amount} is most of what you’re holding. Accommodation offices will often re-time the payment if you ask before the due date.')
                            .replace('{amount}', formatAmount(currencySymbol, preview.rentCrunch.amount))}
                    </Text>
                </View>
            ) : null}

            {/* Overdraft as cushion */}
            {preview.overdraftNote ? (
                <View style={styles.noteCard}>
                    <Text style={styles.noteText}>
                        {translateUiString('Your {amount} overdraft isn’t counted above. It’s there if things bite — at this pace it would carry you about {days} more days, and we’ll show what it costs before you lean on it.')
                            .replace('{amount}', formatAmount(currencySymbol, preview.overdraftNote.limit))
                            .replace('{days}', String(preview.overdraftNote.extraDays))}
                    </Text>
                </View>
            ) : null}

            {/* No-schedule honesty */}
            {preview.framing === 'per_day_for_horizon' ? (
                <View style={styles.noteCard}>
                    <Text style={styles.noteText}>
                        The line only goes down because you told us nothing is scheduled. When money does come
                        in, tell Stash and it redraws — we’ll ask, not assume.
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    hero: {
        alignItems: 'center',
        paddingTop: 24,
        paddingBottom: 6,
    },
    eyebrow: {
        fontSize: 11,
        lineHeight: 16,
        fontWeight: '600',
        letterSpacing: 2.2,
        color: accent.light,
        textTransform: 'uppercase',
    },
    heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 12, justifyContent: 'center' },
    heroAmount: {
        fontFamily: moneyFont,
        fontSize: 58,
        lineHeight: 64,
        letterSpacing: -1,
        color: textToken.bright,
    },
    heroUnit: { fontSize: 18, fontWeight: '600', color: textToken.secondary },
    heroTail: {
        fontSize: 15,
        lineHeight: 23,
        color: textToken.secondary,
        marginTop: 12,
        textAlign: 'center',
        maxWidth: 300,
    },
    // Borderless — the line floats on the screen background.
    chartCard: {
        paddingHorizontal: 2,
        paddingTop: 6,
        paddingBottom: 2,
    },
    chartLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
    chartLabel: { fontSize: 11, fontWeight: '500', color: textToken.weekday },
    zoneCard: {
        padding: 14,
        borderRadius: radius.control,
        backgroundColor: 'rgba(245,158,11,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.22)',
        gap: 4,
    },
    zoneTitle: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: textToken.primary },
    zoneText: { fontSize: 13, lineHeight: 19, color: textToken.secondary },
    noteCard: {
        padding: 14,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    noteText: { fontSize: 13, lineHeight: 19, color: textToken.secondary },
});
