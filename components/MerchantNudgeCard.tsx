/**
 * components/MerchantNudgeCard.tsx
 *
 * A severity-style insight card that surfaces a "smart swap" merchant nudge
 * (e.g. "You spend more at Waitrose than at Aldi — shopping at Aldi could
 * save you ~£18/month"). Gentle tone: observation + question, never a scold.
 *
 * Visual tokens mirror AIAuditCarousel.tsx InsightCard (dark bg #1F2937,
 * amber rail, card layout). Uses components/Pressable.tsx to work around
 * the RN 0.81 Fabric style regression.
 */

import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { Analytics } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import { MERCHANT_NUDGE_INTENT_ID } from '../lib/insightActions';
import type { MerchantNudgeCandidate } from '../lib/merchantInsights';

export interface MerchantNudgeCardProps {
    candidate: MerchantNudgeCandidate;
    currencySymbol: string;
    onDismiss: () => void;
    onOptOut: () => void;
    onPress?: () => void;
}

export function MerchantNudgeCard({
    candidate,
    currencySymbol,
    onDismiss,
    onOptOut,
    onPress,
}: MerchantNudgeCardProps) {
    const router = useRouter();
    const {
        category,
        pricier,
        cheaper,
        avgPricier,
        avgCheaper,
        estMonthlySaving,
    } = candidate;

    // Fire analytics once when the card mounts.
    useEffect(() => {
        Analytics.merchantNudgeShown({ category, est_saving: estMonthlySaving });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Build translated summary via JS template (placeholders replaced post-translate).
    const summaryTemplate = translateUiString(
        'Your average {category} trip is {symbol}{avgPricier} at {pricier} vs {symbol}{avgCheaper} at {cheaper}. Shopping more at {cheaper} could save about {symbol}{saving}/month — though there may be good reasons you prefer {pricier}.',
    );
    // Replace ALL occurrences of each placeholder (several appear more than once,
    // e.g. {cheaper} and {symbol}) — String.replace only hits the first match.
    const summary = summaryTemplate
        .split('{category}').join(translateUiString(category))
        .split('{avgPricier}').join(avgPricier.toFixed(2))
        .split('{avgCheaper}').join(avgCheaper.toFixed(2))
        .split('{pricier}').join(pricier)
        .split('{cheaper}').join(cheaper)
        .split('{saving}').join(estMonthlySaving.toFixed(2))
        .split('{symbol}').join(currencySymbol);

    const handleDismiss = () => {
        Analytics.merchantNudgeDismissed({ category, reason: 'dismiss' });
        onDismiss();
    };

    const handleOptOut = () => {
        Analytics.merchantNudgeDismissed({ category, reason: 'optout' });
        onOptOut();
    };

    const handlePress = () => {
        Analytics.merchantNudgeClicked({ category, intent_id: MERCHANT_NUDGE_INTENT_ID });
        if (onPress) onPress();
        else router.push({ pathname: '/assistant/atlas', params: { ask: `Help me assess this Smart Swap: ${summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.` } } as never);
    };

    return (
        <Pressable
            style={styles.cardOuter}
            onPress={handlePress}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('SMART SWAP')}
        >
            <View style={styles.card}>
                {/* Amber severity rail */}
                <View style={styles.rail} />
                <View style={styles.cardBody}>
                    {/* Header row: title + sev indicator */}
                    <View style={styles.cardTop}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                            🛒 {translateUiString('SMART SWAP')}
                        </Text>
                        <View style={styles.sevWrap}>
                            <View style={styles.sevDot} />
                            <Text style={styles.sevText}>Watch</Text>
                        </View>
                    </View>

                    {/* Metric */}
                    <Text style={styles.cardMetric} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                        ~{currencySymbol}{estMonthlySaving.toFixed(2)}/mo
                    </Text>

                    {/* Summary */}
                    <Text style={styles.cardSummary} numberOfLines={5}>{summary}</Text>

                    <Text style={styles.cardSummary}>Explore this swap with Atlas →</Text>

                    {/* Action row */}
                    <View style={styles.actionRow}>
                        <Pressable
                            style={styles.dismissBtn}
                            onPress={handleDismiss}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Dismiss')}
                        >
                            <Text style={styles.dismissText}>✕ {translateUiString('Dismiss')}</Text>
                        </Pressable>
                        <Pressable
                            style={styles.optOutBtn}
                            onPress={handleOptOut}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Not helpful')}
                        >
                            <Text style={styles.optOutText}>{translateUiString('Not helpful')}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Pressable>
    );
}

export default MerchantNudgeCard;

const AMBER = '#F59E0B';

const styles = StyleSheet.create({
    cardOuter: {
        marginBottom: 16,
    },
    card: {
        flexDirection: 'row',
        backgroundColor: '#1F2937',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#374151',
        overflow: 'hidden',
        minHeight: 188,
    },
    rail: {
        width: 3,
        backgroundColor: AMBER,
    },
    cardBody: {
        flex: 1,
        padding: 18,
        gap: 8,
    },
    cardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    cardTitle: {
        flex: 1,
        fontSize: 11,
        letterSpacing: 1,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    sevWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    sevDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: AMBER,
    },
    sevText: {
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        color: AMBER,
    },
    cardMetric: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.6,
    },
    cardSummary: {
        fontSize: 13.5,
        color: '#9CA3AF',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 'auto',
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
    },
    dismissBtn: {
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 8,
        backgroundColor: 'rgba(245,158,11,0.1)',
    },
    dismissText: {
        fontSize: 12,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        color: AMBER,
    },
    optOutBtn: {
        paddingVertical: 4,
    },
    optOutText: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
});
