// components/CascadeCard.tsx
//
// Visualises an Atlas cascade response inside the chat — top-down envelope
// flow showing where each pound goes from income to safe-to-spend. Renders
// when gemini_v2 parses a `type: "cascade"` response.

import { ArrowDown, AlertTriangle, CheckCircle2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
// Shared dark-surface palette — see the note in PotBottomSheet.
import { C } from './chat/chatTokens';
import {
    CascadeData,
    envelopeColor,
    envelopeLabel,
    normaliseCascade,
} from '../lib/cascade/cascadeLogic';

interface Props {
    data: Partial<CascadeData>;
    currencySymbol?: string;
}

export function CascadeCard({ data, currencySymbol = '£' }: Props) {
    const cascade = normaliseCascade(data);

    const fmt = (n: number) =>
        `${currencySymbol}${n.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

    return (
        <View style={styles.card}>
            {cascade.scenario_label && (
                <Text style={styles.scenarioLabel}>{cascade.scenario_label}</Text>
            )}

            {/* Income block */}
            <View style={[styles.block, { borderLeftColor: envelopeColor('income') }]}>
                <Text style={styles.blockLabel}>{envelopeLabel('income')}</Text>
                <Text style={styles.blockAmount}>{fmt(cascade.total_income)}</Text>
            </View>

            {/* Allocation steps */}
            {cascade.steps.map((step, i) => (
                <View key={`${step.envelope}-${i}`}>
                    <ArrowDown size={16} color="#4B5563" style={styles.arrow} />
                    <View style={[styles.block, { borderLeftColor: envelopeColor(step.envelope) }]}>
                        <View style={styles.blockTextWrap}>
                            <Text style={styles.blockLabel}>{step.label}</Text>
                            {step.delta != null && step.delta !== 0 && (
                                <Text style={[
                                    styles.blockDelta,
                                    { color: step.delta > 0 ? '#EF4444' : '#10B981' },
                                ]}>
                                    {step.delta > 0 ? '+' : ''}{fmt(step.delta)}
                                </Text>
                            )}
                        </View>
                        <Text style={[styles.blockAmount, styles.blockAmountSpend]}>
                            −{fmt(step.amount)}
                        </Text>
                    </View>
                </View>
            ))}

            {/* Remaining → safe-to-spend */}
            <ArrowDown size={16} color="#4B5563" style={styles.arrow} />
            <View style={[
                styles.block,
                styles.remainingBlock,
                { borderLeftColor: envelopeColor('safe-to-spend') },
            ]}>
                <View style={styles.blockTextWrap}>
                    {/* NOT "Safe to spend" — that name is reserved for the
                        canonical daily headline (lib/safeToSpend.ts); this is
                        the income-waterfall remainder (audit F12). */}
                    <Text style={styles.blockLabel}>Left to spend</Text>
                    {cascade.is_sustainable ? (
                        <View style={styles.badgeOk}>
                            <CheckCircle2 size={11} color="#10B981" />
                            <Text style={styles.badgeOkText}>Sustainable</Text>
                        </View>
                    ) : (
                        <View style={styles.badgeWarn}>
                            <AlertTriangle size={11} color="#F59E0B" />
                            <Text style={styles.badgeWarnText}>Tight</Text>
                        </View>
                    )}
                </View>
                <Text style={[styles.blockAmount, styles.remainingAmount]}>
                    {fmt(cascade.remaining)}
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: C.aiBubble,
        borderRadius: 14,
        padding: 14,
        marginVertical: 4,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: C.hairline,
    },
    scenarioLabel: {
        color: C.muted,
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 10,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    block: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: C.bg,
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderLeftWidth: 4,
    },
    remainingBlock: {
        backgroundColor: '#064E3B22',
    },
    blockTextWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    blockLabel: {
        color: C.onSurface,
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    blockAmount: {
        color: C.onSurface,
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    blockAmountSpend: {
        color: C.muted,
        fontSize: 15,
    },
    blockDelta: {
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
    },
    remainingAmount: {
        color: C.mint,
    },
    arrow: {
        alignSelf: 'center',
        marginVertical: 4,
    },
    badgeOk: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#10B98122',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    badgeOkText: {
        color: C.mint,
        fontSize: 10,
        fontFamily: 'Inter_600SemiBold',
    },
    badgeWarn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F59E0B22',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    badgeWarnText: {
        color: '#F59E0B',
        fontSize: 10,
        fontFamily: 'Inter_600SemiBold',
    },
});
