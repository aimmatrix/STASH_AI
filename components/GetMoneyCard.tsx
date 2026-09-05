import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { HandCoins, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { effectiveIncomeMode } from '../lib/incomeMode';
import { NUDGE_KEYS, hasSeenNudge, markNudgeSeen } from '../lib/featureNudges';
import { isFeatureInNav } from '../lib/featureGates';

const COLORS = {
    surface: '#111827',
    border: 'rgba(245,158,11,0.24)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    amber: '#F59E0B',
};

/** The cohort whose real problem is that nothing is coming in. */
const SHOW_FOR_MODES = new Set(['none', 'irregular', 'allowance', 'student']);

interface Props {
    userId: string;
}

/**
 * Dashboard entry point to app/get-money.tsx.
 *
 * Deliberately NOT shown to salaried users (or to 'unset', which behaves as
 * salaried everywhere) — for them the inflow side is not the bottleneck, and
 * the hub would read as filler. They can still reach it from Profile.
 *
 * Dismissal goes through the shared nudge store, so it survives reinstalls and
 * second devices, same as IncomeModeCatchUpCard.
 */
export default function GetMoneyCard({ userId }: Props) {
    const { t } = useTranslation();
    const { incomeMode, loading } = useIncomeMode();
    const [dismissed, setDismissed] = useState<boolean | null>(null);

    const eligible = SHOW_FOR_MODES.has(effectiveIncomeMode(incomeMode));

    useEffect(() => {
        let cancelled = false;
        if (!userId) {
            setDismissed(true);
            return;
        }
        hasSeenNudge(userId, NUDGE_KEYS.getMoneyHubV1)
            .then((seen) => { if (!cancelled) setDismissed(seen); })
            // hasSeenNudge already fails closed; be explicit — never nag on error.
            .catch(() => { if (!cancelled) setDismissed(true); });
        return () => { cancelled = true; };
    }, [userId]);

    const handleDismiss = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        setDismissed(true);
        void markNudgeSeen(userId, NUDGE_KEYS.getMoneyHubV1, 'dismissed');
    }, [userId]);

    const handleOpen = useCallback(() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        // Tapping through retires the nudge — it has done its job.
        setDismissed(true);
        void markNudgeSeen(userId, NUDGE_KEYS.getMoneyHubV1, 'acted');
        router.push('/get-money?source=dashboard');
    }, [userId]);

    // Cut-to-the-spine: unproven, so no nudge in navigation. The route and
    // the deep link still work for anyone who already uses it.
    if (!isFeatureInNav('getMoney') || loading || !eligible || dismissed !== false) return null;

    return (
        <View style={styles.card} testID="get-money-card">
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <HandCoins size={18} color={COLORS.amber} />
                    <Text style={styles.title}>{t('get_money_card_title')}</Text>
                </View>
                <Pressable
                    onPress={handleDismiss}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('get_money_card_dismiss')}
                >
                    <X size={18} color={COLORS.textMuted} />
                </Pressable>
            </View>

            <Text style={styles.body}>{t('get_money_card_body')}</Text>

            <Pressable style={styles.cta} onPress={handleOpen} accessibilityRole="button">
                <Text style={styles.ctaText}>{t('get_money_card_cta')}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 20,
        marginBottom: 20,
        padding: 14,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexShrink: 1,
    },
    title: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        flexShrink: 1,
    },
    body: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    cta: {
        marginTop: 14,
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.amber,
    },
    ctaText: {
        color: '#000000',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
});
