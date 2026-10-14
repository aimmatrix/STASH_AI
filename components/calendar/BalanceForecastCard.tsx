import { formatUiMoney } from '../../lib/i18n/formatting';
// components/calendar/BalanceForecastCard.tsx
//
// The forward balance line on the calendar — the feature three unrelated
// user populations asked for by name (docs/STUDENT_RESEARCH_AND_STRATEGY_
// 2026-08-24.md §5.1). Dumb presentational card: all math lives in
// lib/forecastCard.ts / lib/balanceForecast.ts.
//
// Tone rules (research §9.2.4): never alarm-red — running out is a plan
// problem, not a character problem. Amber marks tension, emerald marks calm,
// and an uncertain zero date is shown as an honest range, never a confidently
// wrong single day.

import { Dimensions, StyleSheet, View } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import type { LanguageCode } from '../../constants/i18n/languages';
import { type CurrencyCode } from '../../constants/Currencies';
import { accent, border, moneyFont, surface, text as textToken } from '../../constants/designTokens';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ForecastCardModel } from '../../lib/forecastCard';
import { Text } from '../Text';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';

const CHART_HEIGHT = 140;
const AMBER = '#f59e0b';
const GUARANTEED_TRACK = 'rgba(148,163,184,0.45)';

interface Props {
    model: ForecastCardModel;
    currencyCode: string;
}

function shortDate(date: Date, language: string): string {
    return date.toLocaleDateString(language, { day: 'numeric', month: 'short' });
}

/** Bidi-safe money for text that can sit inside an RTL sentence (lib/currencyBidi). */
function iso(amount: string): string {
    return formatIsolatedAmount('', amount);
}

/**
 * Pixel offset of the £0 line inside chart-kit's LineChart. Derived from
 * chart-kit's real geometry (LineChart paddingTop defaults to 16 and the
 * drawable band is height * 3/4) — NOT the empirically tuned constants in
 * app/net-worth.tsx, which only hold at its 180px height.
 */
function zeroLineTop(values: readonly number[], outerHeight: number): number | null {
    if (!values.some((v) => v < 0)) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padTop = 16;
    const inner = outerHeight * 0.75;
    const span = max - min || 1;
    if (max > 0 && min < 0) return padTop + (max / span) * inner;
    if (max <= 0) return padTop + 6;
    return null;
}

function statusLine(model: ForecastCardModel, currencyCode: CurrencyCode, language: LanguageCode): string {
    switch (model.status) {
        case 'ok':
            return translateUiString('Still {amount} left on {date} at this pace.')
                .replace('{amount}', iso(formatUiMoney(Math.max(0, model.endExpected), currencyCode, language, true)))
                .replace('{date}', shortDate(model.endDate, language));
        case 'runs_out':
            return translateUiString('At this pace you hit zero around {date}. Small tweaks now beat big ones later.')
                .replace('{date}', model.zeroStart ? shortDate(model.zeroStart, language) : '—');
        case 'zone': {
            const start = model.zeroStart ? shortDate(model.zeroStart, language) : '—';
            const end = model.zeroEnd ? shortDate(model.zeroEnd, language) : null;
            if (end) {
                return translateUiString('Could run low between {start} and {end} — the later date assumes expected money lands on time.')
                    .replace('{start}', start)
                    .replace('{end}', end);
            }
            return translateUiString('Could run low around {start} if expected money is late.')
                .replace('{start}', start);
        }
        case 'below_zero':
        default:
            return translateUiString('Below zero right now — this is how the next few weeks are shaped.');
    }
}

export function BalanceForecastCard({ model, currencyCode }: Props) {
    const language = useUiLanguage();
    const code = (currencyCode || 'GBP') as CurrencyCode;
    const calm = model.status === 'ok';
    const lineColor = calm ? accent.base : AMBER;

    // Screen padding (20×2) + card padding (16×2) − chartWrap's −8 margins.
    const chartWidth = Dimensions.get('window').width - 40 - 32 + 16;
    const datasets = [
        {
            data: model.expectedSeries,
            color: (opacity = 1) => (calm ? `rgba(16, 185, 129, ${opacity})` : `rgba(245, 158, 11, ${opacity})`),
            strokeWidth: 2,
        },
        ...(model.guaranteedSeries
            ? [
                  {
                      data: model.guaranteedSeries,
                      color: () => GUARANTEED_TRACK,
                      strokeWidth: 1,
                  },
              ]
            : []),
    ];
    const allValues = model.guaranteedSeries
        ? [...model.expectedSeries, ...model.guaranteedSeries]
        : model.expectedSeries;
    const zeroTop = zeroLineTop(allValues, CHART_HEIGHT);

    const chartConfig = {
        backgroundGradientFrom: surface.card,
        backgroundGradientTo: surface.card,
        decimalPlaces: 0,
        color: (_opacity = 1) => lineColor,
        labelColor: () => textToken.muted,
        fillShadowGradientFrom: lineColor,
        fillShadowGradientFromOpacity: calm ? 0.25 : 0.18,
        fillShadowGradientTo: lineColor,
        fillShadowGradientToOpacity: 0.02,
    };

    return (
        <View style={styles.card} testID="balance-forecast-card">
            <View style={styles.headerRow}>
                <Text style={styles.title}>Cash forecast</Text>
                <Text style={styles.horizon}>
                    {model.student
                        ? translateUiString('until your next money arrives')
                        : translateUiString('next {weeks} weeks').replace('{weeks}', String(Math.round(model.horizonDays / 7)))}
                </Text>
            </View>

            {model.student && (
                <View style={styles.studentBlock}>
                    <Text style={styles.studentAmount} translate={false}>
                        {iso(formatUiMoney(model.student.perWeek, code, language, true))}
                        <Text style={styles.studentPerWeek}>{'/week'}</Text>
                    </Text>
                    <Text style={styles.studentCaption}>
                        {translateUiString('from current cash after bills, until {date}')
                            .replace('{date}', shortDate(model.student.instalmentDate, language))}
                    </Text>
                </View>
            )}

            <View style={styles.chartWrap}>
                <LineChart
                    data={{ labels: [], datasets }}
                    width={chartWidth}
                    height={CHART_HEIGHT}
                    chartConfig={chartConfig}
                    style={styles.chart}
                    withDots={false}
                    withInnerLines={false}
                    withOuterLines={false}
                    withVerticalLines={false}
                    withHorizontalLines={false}
                    withVerticalLabels={false}
                    withHorizontalLabels={false}
                    fromZero={false}
                />
                {zeroTop !== null && (
                    <View pointerEvents="none" style={[styles.zeroLine, { top: zeroTop }]}>
                        <View style={styles.zeroRule} />
                        <Text style={styles.zeroLabel} translate={false}>
                            {formatUiMoney(0, code, language, true)}
                        </Text>
                    </View>
                )}
            </View>

            {model.guaranteedSeries && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 8 }}>
                    <Text style={{ color: '#10B981', fontSize: 12 }}>With expected income</Text>
                    <Text style={{ color: '#94A3B8', fontSize: 12 }}>Without future income</Text>
                </View>
            )}
            {model.spendingBasis === 'scheduled_only' && (
                <Text style={styles.studentCaption}>Scheduled payments only. Everyday spending is not included.</Text>
            )}
            <Text style={styles.statusLine} translate={false}>
                {statusLine(model, code, language)}
            </Text>

            {model.upcoming.length > 0 && (
                <View style={styles.upcomingWrap}>
                    {model.upcoming.map((hit, index) => (
                        <View key={`${hit.label}-${hit.date.getTime()}-${index}`} style={styles.upcomingRow}>
                            <Text style={styles.upcomingDate} translate={false}>
                                {shortDate(hit.date, language)}
                            </Text>
                            {/* Provenance matters: a user can name an account or merchant 'Save'. */}
                            <Text style={styles.upcomingLabel} numberOfLines={1} translate={false}>
                                {hit.labelIsUiKey ? translateUiString(hit.label) : hit.label}
                            </Text>
                            <Text
                                style={[styles.upcomingAmount, hit.amount > 0 && styles.upcomingIncome]}
                                translate={false}
                            >
                                {iso(`${hit.amount > 0 ? '+' : '−'}${formatUiMoney(Math.abs(hit.amount), code, language, true)}`)}
                            </Text>
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 18,
        padding: 16,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    title: {
        color: textToken.primary,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    horizon: {
        color: textToken.muted,
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
    },
    studentBlock: {
        marginBottom: 8,
    },
    studentAmount: {
        color: textToken.primary,
        fontSize: 28,
        fontFamily: moneyFont,
    },
    studentPerWeek: {
        color: textToken.muted,
        fontSize: 15,
        fontFamily: moneyFont,
    },
    studentCaption: {
        color: textToken.secondary,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    chartWrap: {
        marginHorizontal: -8,
    },
    chart: {
        paddingRight: 0,
        borderRadius: 12,
    },
    zeroLine: {
        position: 'absolute',
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    zeroRule: {
        flex: 1,
        height: StyleSheet.hairlineWidth,
        backgroundColor: 'rgba(148,163,184,0.5)',
    },
    zeroLabel: {
        color: textToken.muted,
        fontSize: 10,
        fontFamily: moneyFont,
    },
    statusLine: {
        color: textToken.secondary,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    upcomingWrap: {
        marginTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: border.hairline,
        paddingTop: 10,
        gap: 8,
    },
    upcomingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    upcomingDate: {
        color: textToken.muted,
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
        width: 52,
    },
    upcomingLabel: {
        flex: 1,
        color: textToken.primary,
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    upcomingAmount: {
        color: textToken.secondary,
        fontSize: 13,
        fontFamily: moneyFont,
    },
    upcomingIncome: {
        color: accent.light,
    },
});
