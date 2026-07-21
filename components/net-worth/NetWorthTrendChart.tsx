import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';
import { colors, maxContentWidth } from '../../constants/designTokens';
import type { NetWorthHistoryPoint } from '../../hooks/useNetWorth';
import { Text } from '../Text';
import { buildChartA11ySummary, minorToMajor } from './formatters';

const CHART_HEIGHT = 180;
const PAD_LEFT = 4;
const PAD_RIGHT = 8;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;

interface Props {
    points: NetWorthHistoryPoint[];
    currency: string;
    loading?: boolean;
}

function buildPath(
    values: number[],
    width: number,
    height: number,
    min: number,
    max: number,
): string {
    if (values.length === 0) return '';
    const innerW = Math.max(1, width - PAD_LEFT - PAD_RIGHT);
    const innerH = Math.max(1, height - PAD_TOP - PAD_BOTTOM);
    const span = max - min || 1;
    const step = values.length > 1 ? innerW / (values.length - 1) : 0;
    return values
        .map((v, i) => {
            const x = PAD_LEFT + i * step;
            const y = PAD_TOP + ((max - v) / span) * innerH;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
}

function zeroLineY(min: number, max: number, height: number): number | null {
    if (max <= 0 || min >= 0) return null;
    const innerH = Math.max(1, height - PAD_TOP - PAD_BOTTOM);
    const span = max - min || 1;
    return PAD_TOP + ((max - 0) / span) * innerH;
}

export function NetWorthTrendChart({ points, currency, loading }: Props) {
    const { width: windowWidth } = useWindowDimensions();
    const chartWidth = Math.min(windowWidth - 32, maxContentWidth - 32);

    const majors = useMemo(
        () => points.map((p) => minorToMajor(p.netWorthMinor, currency)),
        [points, currency],
    );

    const { path, zeroY, startLabel, endLabel } = useMemo(() => {
        if (majors.length === 0) {
            return { path: '', zeroY: null, startLabel: '', endLabel: '' };
        }
        const lo = Math.min(...majors);
        const hi = Math.max(...majors);
        const pad = (hi - lo) * 0.08 || 1;
        const minV = lo - pad;
        const maxV = hi + pad;
        return {
            path: buildPath(majors, chartWidth, CHART_HEIGHT, minV, maxV),
            zeroY: zeroLineY(minV, maxV, CHART_HEIGHT),
            startLabel: points[0]?.date?.slice(5).replace('-', '/') ?? '',
            endLabel: points[points.length - 1]?.date?.slice(5).replace('-', '/') ?? '',
        };
    }, [majors, chartWidth, points]);

    const a11ySummary = buildChartA11ySummary(points, currency);

    if (points.length === 0) {
        return (
            <Text style={styles.empty}>
                {loading ? 'Loading trend…' : 'No history in this range yet.'}
            </Text>
        );
    }

    return (
        <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={a11ySummary}
        >
            <Svg width={chartWidth} height={CHART_HEIGHT} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {zeroY != null ? (
                    <Line
                        x1={PAD_LEFT}
                        x2={chartWidth - PAD_RIGHT}
                        y1={zeroY}
                        y2={zeroY}
                        stroke={colors.textMuted}
                        strokeWidth={1}
                        strokeDasharray="4 4"
                        opacity={0.55}
                    />
                ) : null}
                <Path d={path} stroke={colors.emerald} strokeWidth={2} fill="none" />
                <SvgText
                    x={PAD_LEFT}
                    y={CHART_HEIGHT - 6}
                    fill={colors.textMuted}
                    fontSize={11}
                >
                    {startLabel}
                </SvgText>
                <SvgText
                    x={chartWidth - PAD_RIGHT - 36}
                    y={CHART_HEIGHT - 6}
                    fill={colors.textMuted}
                    fontSize={11}
                >
                    {endLabel}
                </SvgText>
            </Svg>
            <View style={styles.srTable} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {points.map((p) => (
                    <Text key={p.date} style={styles.srRow} translate={false}>
                        {p.date}
                    </Text>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    empty: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    srTable: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
    srRow: { fontSize: 1, color: colors.bg },
});
