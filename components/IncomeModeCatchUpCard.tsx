import * as Haptics from 'expo-haptics';
import { Wallet, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import IncomeSourceSheet from './IncomeSourceSheet';
import { useTranslation } from '../context/LanguageContext';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { NUDGE_KEYS, hasSeenNudge, markNudgeSeen } from '../lib/featureNudges';

const COLORS = {
    surface: '#111827',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
};

interface Props {
    userId: string;
    /** Home "focused" look: plain copy, outlined "Answer now", X. False = today's card. */
    focused?: boolean;
}

/**
 * One-time dashboard card for users who onboarded before income mode existed
 * (profiles.income_mode = 'unset'). Those users are treated as salary-like until
 * they answer, so this is the only thing that changes for them.
 *
 * Dismissal is persisted through the shared nudge store (same mechanism as
 * FirstWinsCard), so it survives reinstalls and second devices.
 */
export default function IncomeModeCatchUpCard({ userId, focused = false }: Props) {
    const { t } = useTranslation();
    const { needsAnswer, loading } = useIncomeMode();
    const [dismissed, setDismissed] = useState<boolean | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);

    useEffect(() => {
        let cancelled = false;
        if (!userId) {
            setDismissed(true);
            return;
        }
        hasSeenNudge(userId, NUDGE_KEYS.incomeModeCatchUpV1)
            .then((seen) => { if (!cancelled) setDismissed(seen); })
            // hasSeenNudge already fails closed, but be explicit: never nag on error.
            .catch(() => { if (!cancelled) setDismissed(true); });
        return () => { cancelled = true; };
    }, [userId]);

    const handleDismiss = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        setDismissed(true);
        void markNudgeSeen(userId, NUDGE_KEYS.incomeModeCatchUpV1, 'dismissed');
    }, [userId]);

    const handleOpen = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        setSheetOpen(true);
    }, []);

    const handleSaved = useCallback(() => {
        setDismissed(true);
        void markNudgeSeen(userId, NUDGE_KEYS.incomeModeCatchUpV1, 'acted');
    }, [userId]);

    // Hidden while the mode is still loading, once answered, and once retired.
    if (loading || !needsAnswer || dismissed !== false) return null;

    if (focused) {
        return (
            <View style={styles.focusedCard} testID="income-mode-catch-up-card">
                <View style={styles.header}>
                    <Text style={[styles.focusedTitle, styles.focusedTitleGrow]}>
                        {"Tell us how money reaches you"}
                    </Text>
                    <Pressable
                        ph-label="home.income-catch-up-dismiss"
                        onPress={handleDismiss}
                        hitSlop={8}
                        style={styles.dismissButton}
                        accessibilityRole="button"
                        accessibilityLabel={t('income_mode_catchup_dismiss')}
                    >
                        <X size={18} color={COLORS.textMuted} />
                    </Pressable>
                </View>

                <Text style={styles.body}>
                    {"Stash assumes a monthly paycheck until you tell us. It takes 10 seconds."}
                </Text>

                <Pressable
                    ph-label="home.income-catch-up-answer"
                    style={styles.focusedCta}
                    onPress={handleOpen}
                    accessibilityRole="button"
                >
                    <Text style={styles.focusedCtaText}>{"Answer now"}</Text>
                </Pressable>

                <IncomeSourceSheet
                    visible={sheetOpen}
                    onClose={() => setSheetOpen(false)}
                    surface="catch_up_card"
                    onSaved={handleSaved}
                />
            </View>
        );
    }

    return (
        <View style={styles.card} testID="income-mode-catch-up-card">
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <Wallet size={18} color={COLORS.emerald} />
                    <Text style={styles.title}>{t('income_mode_catchup_title')}</Text>
                </View>
                <Pressable
                    onPress={handleDismiss}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('income_mode_catchup_dismiss')}
                >
                    <X size={18} color={COLORS.textMuted} />
                </Pressable>
            </View>

            <Text style={styles.body}>{t('income_mode_catchup_body')}</Text>

            <Pressable style={styles.cta} onPress={handleOpen}>
                <Text style={styles.ctaText}>{t('income_mode_catchup_cta')}</Text>
            </Pressable>

            <IncomeSourceSheet
                visible={sheetOpen}
                onClose={() => setSheetOpen(false)}
                surface="catch_up_card"
                onSaved={handleSaved}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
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
        backgroundColor: COLORS.emerald,
    },
    ctaText: {
        color: '#000000',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    // ─── Focused Home look (focused prop only) ──────────────────────────────
    focusedCard: {
        marginBottom: 20,
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#1F2937',
    },
    focusedTitle: {
        color: '#FFFFFF',
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_600SemiBold',
    },
    focusedTitleGrow: {
        flexShrink: 1,
    },
    dismissButton: {
        width: 44,
        height: 44,
        marginTop: -12,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    focusedCta: {
        marginTop: 14,
        height: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: COLORS.emerald,
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
    },
    focusedCtaText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
});
