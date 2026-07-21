import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../constants/designTokens';
import { formatBalance } from '../../lib/banking/trueLayer';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Text } from '../Text';
import { formatUtilizationA11y } from './formatters';
import type { NetWorthHubResponse } from './types';

interface Props {
    data: NetWorthHubResponse;
}

function utilizationTone(util: number | null): string {
    if (util == null) return colors.textMuted;
    const p = util * 100;
    if (p < 30) return colors.emerald;
    if (p < 70) return colors.amber;
    if (p < 90) return colors.orange;
    return colors.rose;
}

function debtSectionTitle(data: NetWorthHubResponse): string {
    const hasLoan = data.breakdown.debt.some((r) => r.accountType === 'LOAN');
    const hasCard = data.breakdown.debt.some((r) => !r.accountType || r.accountType === 'CREDIT_CARD');
    if (hasLoan && hasCard) return 'Cards & loans';
    if (hasLoan) return 'Loans';
    return 'Cards';
}

export function NetWorthBreakdown({ data }: Props) {
    const liabilityTitle = debtSectionTitle(data);

    return (
        <View style={styles.root}>
            <View style={styles.section}>
                <View style={styles.head}>
                    <Text style={styles.sectionTitle}>Cash</Text>
                    <Text style={styles.sectionSum}>{formatBalance(data.liquidMinor, data.currency)}</Text>
                </View>
                {data.breakdown.liquid.length === 0 ? (
                    <Text style={styles.empty}>No cash accounts linked</Text>
                ) : (
                    data.breakdown.liquid.map((row, idx) => (
                        <View key={`${row.institutionName}-${row.accountName}-${idx}`} style={styles.row}>
                            <Text style={styles.left} numberOfLines={2} translate={false}>
                                {row.institutionName} · {row.accountName}
                            </Text>
                            <Text style={styles.amt}>{formatBalance(row.balanceMinor, row.currency)}</Text>
                        </View>
                    ))
                )}
            </View>

            <View style={styles.section}>
                <View style={styles.head}>
                    <Text style={styles.sectionTitle}>{liabilityTitle}</Text>
                    <Text style={[styles.sectionSum, styles.debtSum]}>
                        {formatBalance(data.debtMinor, data.currency)}
                    </Text>
                </View>
                {data.breakdown.debt.length === 0 ? (
                    <Text style={styles.empty}>No card or loan balances linked</Text>
                ) : (
                    data.breakdown.debt.map((row, idx) => {
                        const util = row.utilization != null ? Math.min(1, Math.max(0, row.utilization)) : null;
                        const pctNum = util != null ? String(Math.round(util * 100)) : null;
                        const fill = utilizationTone(util);
                        return (
                            <View key={`${row.institutionName}-${row.accountName}-${idx}`} style={styles.debtRow}>
                                <View style={styles.debtLeft}>
                                    <Text style={styles.left} numberOfLines={2} translate={false}>
                                        {row.institutionName} · {row.accountName}
                                    </Text>
                                    {pctNum ? (
                                        <Text style={styles.utilText} translate={false}>
                                            {translateUiString('{pct}% utilised').replace('{pct}', pctNum)}
                                        </Text>
                                    ) : null}
                                </View>
                                <View style={styles.debtRight}>
                                    <Text style={[styles.amt, styles.debtAmt]}>
                                        {formatBalance(row.balanceMinor, row.currency)}
                                    </Text>
                                    {util != null ? (
                                        <View
                                            style={styles.utilTrack}
                                            accessibilityRole="progressbar"
                                            accessibilityLabel={formatUtilizationA11y(
                                                util,
                                                row.limitMinor,
                                                row.currency,
                                            )}
                                            accessibilityValue={{
                                                min: 0,
                                                max: 100,
                                                now: Math.round(util * 100),
                                                text: pctNum ? `${pctNum}%` : undefined,
                                            }}
                                        >
                                            <View style={[styles.utilFill, { width: `${Math.round(util * 100)}%`, backgroundColor: fill }]} />
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                        );
                    })
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 20 },
    section: { paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    sectionSum: { color: colors.text, fontSize: 15, fontWeight: '700' },
    debtSum: { color: colors.rose },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        gap: 12,
    },
    debtRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        gap: 12,
    },
    left: { flex: 1, color: colors.text, fontSize: 14 },
    amt: { color: colors.text, fontSize: 14, fontWeight: '600' },
    debtAmt: { color: colors.rose, marginBottom: 6 },
    debtLeft: { flex: 1, marginRight: 8 },
    debtRight: { alignItems: 'flex-end', width: 108 },
    utilText: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
    utilTrack: {
        width: 96,
        height: 6,
        borderRadius: 3,
        backgroundColor: colors.surfaceAlt,
        overflow: 'hidden',
    },
    utilFill: { height: '100%', borderRadius: 3 },
    empty: { color: colors.textMuted, fontSize: 14, paddingVertical: 8 },
});
