import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../constants/designTokens';
import { formatBalance } from '../../lib/banking/trueLayer';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Text } from '../Text';
import { formatFreshnessLabel, getEmptyNetWorthState, hasNoLinkedAccounts, resolveTrustBanners } from './insightSelectors';
import type { NetWorthHubResponse } from './types';

interface Props {
    data: NetWorthHubResponse;
}

const BANNER_COPY: Record<string, string> = {
    history_building: 'History is still building across your linked accounts. Daily snapshots need a little time before trends are reliable.',
    incomplete_coverage: 'Some linked accounts are excluded from this total. Check your connections if a balance looks missing.',
    stale_sync: 'Your linked balances may be out of date. Open your bank connections to refresh.',
    fx_unconverted: 'Exchange rates are unavailable, so accounts in different currencies were added without converting. Treat the total as approximate — per-account amounts below are exact.',
};

export function NetWorthSummary({ data }: Props) {
    const empty = hasNoLinkedAccounts(data);
    const emptyState = getEmptyNetWorthState(data);
    const fxUnconverted = data.fx_converted === false;
    const banners = resolveTrustBanners(data).filter((b) => b !== 'no_accounts' && b !== 'fx_unconverted');
    const freshness = formatFreshnessLabel(data.asOfDate, data.coverage?.latestSyncedAt);

    if (empty) {
        const headline = emptyState === 'no_included'
            ? 'No supported accounts included'
            : 'No linked accounts yet';
        const scope = emptyState === 'no_included'
            ? 'None of your linked accounts are included in linked net worth yet. Review your connections or link a supported cash, card, or loan account.'
            : 'Linked net worth covers connected cash, card, and loan balances — not wallets, pots, investments, or property.';
        return (
            <View style={styles.section}>
                <Text style={styles.title}>Linked net worth</Text>
                <Text style={styles.emptyHeadline}>{headline}</Text>
                <Text style={styles.scope}>{scope}</Text>
                <Text style={styles.freshness} translate={false}>{freshness}</Text>
            </View>
        );
    }

    const tone = data.netWorthMinor >= 0 ? colors.emerald : colors.rose;
    const formula = translateUiString('{liquid} cash − {debt} cards & loans')
        .replace('{liquid}', formatBalance(data.liquidMinor, data.currency))
        .replace('{debt}', formatBalance(data.debtMinor, data.currency));

    return (
        <View style={styles.section}>
            <Text style={styles.title}>Linked net worth</Text>
            <Text
                style={[styles.amount, { color: tone }]}
                accessibilityLabel={translateUiString('Linked net worth {amount}')
                    .replace('{amount}', `${fxUnconverted ? 'approximately ' : ''}${formatBalance(data.netWorthMinor, data.currency)}`)}
                maxFontSizeMultiplier={1.4}
            >
                {fxUnconverted ? '≈ ' : ''}
                {formatBalance(data.netWorthMinor, data.currency)}
            </Text>
            <Text style={styles.formula} translate={false}>{formula}</Text>
            <Text style={styles.scope}>
                Based on linked cash, card, and loan accounts only — not wallets, pots, investments, or property.
            </Text>
            <Text style={styles.freshness} translate={false}>{freshness}</Text>
            {fxUnconverted ? <Text style={styles.warn}>{BANNER_COPY.fx_unconverted}</Text> : null}
            {banners.map((b) => (
                <Text key={b} style={styles.note}>
                    {BANNER_COPY[b]}
                </Text>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    section: { marginBottom: 8 },
    title: { color: colors.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 8 },
    amount: { fontSize: 38, fontWeight: '700', marginBottom: 8, flexShrink: 1 },
    formula: { color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 6 },
    scope: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginBottom: 4 },
    freshness: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
    emptyHeadline: { color: colors.text, fontSize: 22, fontWeight: '700', marginBottom: 8 },
    warn: { color: colors.amber, fontSize: 12, lineHeight: 17, marginTop: 10 },
    note: { color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 8 },
});
