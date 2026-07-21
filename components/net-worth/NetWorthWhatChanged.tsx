import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../constants/designTokens';
import { formatBalance } from '../../lib/banking/trueLayer';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Text } from '../Text';
import { formatSignedChangeA11y } from './formatters';
import type { NetWorthChangeAttribution } from './insightSelectors';

interface Props {
    attribution: NetWorthChangeAttribution | null;
    currency: string;
    windowLabel: string;
}

export function NetWorthWhatChanged({ attribution, currency, windowLabel }: Props) {
    if (!attribution) {
        return (
            <View style={styles.section}>
                <Text style={styles.heading}>What changed</Text>
                <Text style={styles.muted}>Not enough history in this range yet.</Text>
            </View>
        );
    }

    const netSign = attribution.netDeltaMinor >= 0 ? '+' : '';
    const netColor = attribution.netDeltaMinor >= 0 ? colors.emerald : colors.rose;

    return (
        <View style={styles.section}>
            <Text style={styles.heading}>What changed</Text>
            <Text style={styles.sub}>{windowLabel}</Text>
            <Text
                style={[styles.delta, { color: netColor }]}
                accessibilityLabel={formatSignedChangeA11y(attribution.netDeltaMinor, currency)}
            >
                {netSign}
                {formatBalance(Math.abs(attribution.netDeltaMinor), currency)}
            </Text>
            {attribution.liquidDeltaMinor != null && attribution.debtDeltaMinor != null ? (
                <Text style={styles.split}>
                    {translateUiString('Cash {cash} · Debt {debt}')
                        .replace('{cash}', formatSignedMinor(attribution.liquidDeltaMinor, currency))
                        .replace('{debt}', formatSignedMinor(attribution.debtDeltaMinor, currency))}
                </Text>
            ) : null}
            {attribution.drivers.length > 0 ? (
                <View style={styles.drivers}>
                    {attribution.drivers.slice(0, 3).map((d) => (
                        <View key={`${d.accountId}-${d.effectMinor}`} style={styles.driverRow}>
                            <Text style={styles.driverName} numberOfLines={2} translate={false}>
                                {d.institutionName} · {d.accountName}
                            </Text>
                            <Text
                                style={[
                                    styles.driverAmt,
                                    { color: d.effectMinor >= 0 ? colors.emerald : colors.rose },
                                ]}
                                accessibilityLabel={formatSignedChangeA11y(d.effectMinor, currency)}
                            >
                                {d.effectMinor >= 0 ? '+' : ''}
                                {formatBalance(Math.abs(d.effectMinor), currency)}
                            </Text>
                        </View>
                    ))}
                </View>
            ) : null}
        </View>
    );
}

function formatSignedMinor(deltaMinor: number, currency: string): string {
    const sign = deltaMinor >= 0 ? '+' : '−';
    return `${sign}${formatBalance(Math.abs(deltaMinor), currency)}`;
}

const styles = StyleSheet.create({
    section: { marginBottom: 24, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    heading: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 4 },
    sub: { color: colors.textMuted, fontSize: 12, marginBottom: 8 },
    delta: { fontSize: 22, fontWeight: '700', marginBottom: 6 },
    split: { color: colors.textMuted, fontSize: 13, marginBottom: 10 },
    muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    drivers: { gap: 8, marginTop: 4 },
    driverRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' },
    driverName: { flex: 1, color: colors.text, fontSize: 14 },
    driverAmt: { fontSize: 14, fontWeight: '600' },
});
