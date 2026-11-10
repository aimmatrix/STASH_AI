import { CreditCard } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatUiMoney } from '../../lib/i18n/formatting';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { translateUiString, fillTokens } from '../../lib/i18n/translationStore';
import {
    border,
    mark as markToken,
    moneyFont,
    surface,
    text as textToken,
} from '../../constants/designTokens';
import type { Subscription } from '../../lib/subscriptionDetector';
import { buildSubscriptionRows } from '../../lib/subscriptionRows';
import { Text } from '../Text';

interface SubscriptionsCardProps {
    subscriptions: Subscription[];
    currencyCode: string;
    /** Injectable for tests. */
    now?: Date;
}

export default function SubscriptionsCard({
    subscriptions,
    currencyCode,
    now,
}: SubscriptionsCardProps) {
    const language = useUiLanguage();
    const rows = useMemo(
        () => buildSubscriptionRows(subscriptions, currencyCode, now, language),
        [subscriptions, currencyCode, now, language],
    );

    if (rows.length === 0) return null;

    return (
        <View style={styles.card} testID="subscriptions-card">
            <Text style={styles.cardTitle}>Subscriptions</Text>

            {rows.map((row, i) => (
                <View key={row.id}>
                    {i > 0 && <View style={styles.divider} />}
                    <View
                        style={styles.row}
                        testID={`subscription-${row.id}`}
                        accessible
                        accessibilityLabel={
                            fillTokens(translateUiString('{merchant}, {amount} {cycle}, billing date {date}'), {
                                '{merchant}': row.merchant,
                                '{amount}': formatUiMoney(row.amount, row.currency, language),
                                '{cycle}': translateUiString(({ '/mo': 'monthly', '/wk': 'weekly', '/2wk': 'every 2 weeks', '/yr': 'yearly' } as Record<string, string>)[row.cycleSuffix] ?? row.cycleSuffix),
                                '{date}': row.dateLabel.startsWith('Day ') ? translateUiString('Day {day}').replace('{day}', row.dateLabel.slice(4)) : row.dateLabel,
                            }) + (row.isPro ? `, ${translateUiString('Pro plan')}` : '')
                            + (row.accountName ? `, ${translateUiString('from {account}').replace('{account}', row.accountName)}` : '')
                        }
                    >
                        <View style={styles.iconBox}>
                            <CreditCard size={19} color={markToken.subscription} />
                        </View>

                        <View style={styles.rowBody}>
                            <View style={styles.nameLine}>
                                <Text style={styles.subName} numberOfLines={2} translate={false}>
                                    {row.merchant}
                                </Text>
                                {row.isPro && (
                                    <View style={styles.proBadge}>
                                        <Text style={styles.proBadgeText}>PRO</Text>
                                    </View>
                                )}
                            </View>

                            <Text style={styles.subDate} numberOfLines={2} translate={false}>
                                {row.dateLabel.startsWith('Day ') ? translateUiString('Day {day}').replace('{day}', row.dateLabel.slice(4)) : row.dateLabel}
                                {row.daysLabel && (
                                    <Text style={row.urgent ? styles.daysUrgent : styles.daysNormal}>
                                        {' · '}
                                        {translateUiString(row.daysLabel).replace('{count}', String(row.daysLeft))}
                                    </Text>
                                )}
                                {row.accountName ? ` · ${row.accountName}` : ''}
                            </Text>
                        </View>

                        {/* Siblings rather than nested Text: a nested child would
                            inherit the monospace face meant only for the figure. */}
                        <View style={styles.amountWrap}>
                            <Text style={styles.subAmount} numberOfLines={1}>
                                {formatUiMoney(row.amount, row.currency, language)}
                            </Text>
                            <Text style={styles.subCycle}>{translateUiString(({ '/mo': 'monthly', '/wk': 'weekly', '/2wk': 'every 2 weeks', '/yr': 'yearly' } as Record<string, string>)[row.cycleSuffix] ?? row.cycleSuffix)}</Text>
                        </View>
                    </View>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 18,
        paddingTop: 13,
        paddingHorizontal: 16,
        paddingBottom: 6,
    },
    cardTitle: {
        fontSize: 11.5,
        fontWeight: '600',
        letterSpacing: 1.4,
        textTransform: 'uppercase',
        color: textToken.muted,
        paddingBottom: 2,
    },
    divider: {
        height: 1,
        backgroundColor: border.divider,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 7,
    },
    iconBox: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(245,158,11,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowBody: {
        flex: 1,
        minWidth: 0,
    },
    nameLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    subName: {
        flexShrink: 1,
        fontSize: 15,
        fontWeight: '600',
        color: textToken.primary,
    },
    proBadge: {
        paddingVertical: 1.5,
        paddingHorizontal: 6,
        borderRadius: 6,
        backgroundColor: 'rgba(251,191,36,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(251,191,36,0.35)',
    },
    proBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.7,
        color: markToken.goal,
    },
    subDate: {
        fontSize: 12.5,
        color: textToken.secondary,
        marginTop: 2,
    },
    daysNormal: {
        color: textToken.secondary,
    },
    daysUrgent: {
        color: markToken.subscription,
        fontWeight: '600',
    },
    amountWrap: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    subAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: markToken.subscription,
        fontFamily: moneyFont,
    },
    subCycle: {
        fontSize: 11.5,
        fontWeight: '400',
        color: textToken.muted,
    },
});
