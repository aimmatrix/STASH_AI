// components/RunwayFinaleModal.tsx
//
// The full-screen moment when a runway ends. Three honest states, one component:
//
//   made_it → celebration. Only shown with complete evidence (lib/runway.ts
//             assessRunwayEvidence). "You made £120 last 11 days", with money
//             that landed along the way noted SEPARATELY from the starting amount.
//   ran_out → ZERO shame, maximum use. Also only with complete evidence. Which
//             day it went (only if history establishes it), the biggest
//             category, and one concrete number that would have closed the gap.
//   unknown → "Your stretch ended. Check your balance to see how it went." The
//             spending evidence is incomplete, so we neither celebrate nor
//             blame: inactivity and assumed unlogged-day spend never decide it.
//
// One filled button in every state: "Plan my next stretch". "Check my balance"
// (unknown) and "Put it in a goal" (made_it, money left) are quiet secondary
// actions that only OPEN something; nothing moves automatically.
//
// Rendered by RunwayWidget (and app/runway.tsx) from the `finale` useRunway
// hands back after it resolves an ended runway.

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { PartyPopper, Sunrise } from 'lucide-react-native';
import React, { useEffect, useId } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { fillTemplate, topupTotal } from '../lib/runway';
import { requestBalanceCheckInOpen } from '../lib/balanceCheckInEvents';
import { bumpLoggingStreak } from '../lib/loggingStreak';
import { noteBusySurface } from '../lib/analyticsBus';
import type { RunwayFinale } from '../hooks/useRunway';

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    amber: '#F59E0B',
};

interface Props {
    finale: RunwayFinale | null;
    onDismiss: () => void;
    /** "Plan my next stretch" — reopens the setup sheet on the surface that owns it. */
    onStartAnother?: () => void;
    /**
     * "Check my balance": close WITHOUT recording the summary as seen, so the
     * result can be re-evaluated after the check-in (useRunway.deferFinale).
     * Falls back to onDismiss.
     */
    onCheckBalance?: () => void;
}

export default function RunwayFinaleModal({ finale, onDismiss, onStartAnother, onCheckBalance }: Props) {
    const { t } = useTranslation();
    const router = useRouter();

    const madeIt = finale?.outcome === 'made_it';
    const unknown = finale?.outcome === 'unknown';

    // Surviving a stretch is a logging-streak-worthy day and a badge candidate.
    // Fire once per finale, best-effort — a failed streak bump must never block
    // the celebration.
    useEffect(() => {
        if (!finale) return;
        if (!unknown) {
            void Haptics.notificationAsync(
                madeIt ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
            ).catch(() => { });
        }
        if (madeIt && finale.runway.user_id) {
            void bumpLoggingStreak(finale.runway.user_id).catch(() => { });
        }
    }, [finale, madeIt, unknown]);

    // An open finale is a busy surface, like ScreenOverlay: it is a native Modal, so
    // without this the Make-it-last sheet (and the feedback card) could record
    // "shown" behind it.
    const busyId = useId();
    const open = finale != null;
    useEffect(() => {
        if (!open) return;
        const name = `runway_finale:${busyId}`;
        try { noteBusySurface(name, true); } catch { /* analytics bus only */ }
        return () => {
            try { noteBusySurface(name, false); } catch { /* as above */ }
        };
    }, [open, busyId]);

    if (!finale) return null;

    const { state, leak, ranOutOnDay, tighterPerDay, leftOver } = finale;
    const money = (n: number) => formatMoneyAnyCurrency(n, state.currency);
    // The starting amount and the money that landed along the way are different
    // facts: "you made £120 last 11 days" must not silently become £160.
    const startingAmount = Number(finale.runway.starting_amount) || 0;
    const addedAlongTheWay = topupTotal(finale.runway);

    const handleStash = () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        onDismiss();
        // Deep-link to goals so the leftover lands somewhere instead of being
        // absorbed back into day-to-day spending.
        router.push('/goals');
    };

    // Close this moment first, then open the existing balance check-in (a root
    // overlay), so the sheet is never hidden behind this full-screen Modal.
    const handleCheckBalance = () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        (onCheckBalance ?? onDismiss)();
        requestBalanceCheckInOpen('link');
    };

    const handleAnother = () => {
        onDismiss();
        onStartAnother?.();
    };

    return (
        <Modal visible transparent={false} animationType="slide" onRequestClose={onDismiss}>
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <View style={styles.content}>
                    <View style={[styles.iconRing, !madeIt && styles.iconRingSoft]}>
                        {madeIt
                            ? <PartyPopper size={34} color={COLORS.emerald} />
                            : <Sunrise size={34} color={COLORS.amber} />}
                    </View>

                    {unknown ? (
                        <>
                            <Text style={styles.title} testID="runway-finale-title">{t('runway_unknown_title')}</Text>
                            {finale?.canCheckBalance ? <Text style={styles.body}>{t('runway_unknown_body')}</Text> : null}
                        </>
                    ) : madeIt ? (
                        <>
                            <Text style={styles.title} testID="runway-finale-title">{t('runway_made_it_title')}</Text>
                            <Text style={styles.body}>
                                {fillTemplate(t('runway_made_it_body'), {
                                    amount: money(startingAmount),
                                    days: state.totalDays,
                                })}
                            </Text>
                            {addedAlongTheWay > 0 ? (
                                <Text style={styles.body} testID="runway-finale-topups">
                                    {fillTemplate(t('runway_made_it_topups'), { topups: money(addedAlongTheWay) })}
                                </Text>
                            ) : null}
                            {leftOver > 0 ? (
                                <View style={styles.statCard}>
                                    <Text style={styles.statText}>
                                        {fillTemplate(t('runway_made_it_leftover'), { amount: money(leftOver) })}
                                    </Text>
                                </View>
                            ) : null}
                        </>
                    ) : (
                        <>
                            <Text style={styles.title} testID="runway-finale-title">
                                {ranOutOnDay != null
                                    ? fillTemplate(t('runway_ran_out_title'), { day: ranOutOnDay, total: state.totalDays })
                                    : t('runway_ran_out_title_plain')}
                            </Text>
                            <Text style={styles.body}>{t('runway_ran_out_body')}</Text>
                            {addedAlongTheWay > 0 ? (
                                <Text style={styles.body} testID="runway-finale-topups">
                                    {fillTemplate(t('runway_made_it_topups'), { topups: money(addedAlongTheWay) })}
                                </Text>
                            ) : null}
                            <View style={styles.statCard}>
                                {leak ? (
                                    <Text style={styles.statText}>
                                        {fillTemplate(t('runway_ran_out_leak'), {
                                            amount: money(leak.amount),
                                            category: leak.category,
                                        })}
                                    </Text>
                                ) : null}
                                {tighterPerDay > 0 ? (
                                    <Text style={styles.statText}>
                                        {fillTemplate(t('runway_ran_out_tighter'), {
                                            amount: money(tighterPerDay),
                                        })}
                                    </Text>
                                ) : null}
                            </View>
                        </>
                    )}
                </View>

                <View style={styles.actions}>
                    <Pressable
                        style={styles.primary}
                        onPress={handleAnother}
                        accessibilityRole="button"
                        testID="runway-finale-plan-next"
                    >
                        <Text style={styles.primaryText}>{t('runway_start_another')}</Text>
                    </Pressable>
                    {unknown && finale?.canCheckBalance ? (
                        <Pressable
                            style={styles.outlined}
                            onPress={handleCheckBalance}
                            accessibilityRole="button"
                            testID="runway-finale-check-balance"
                        >
                            <Text style={styles.outlinedText}>{t('runway_unknown_cta')}</Text>
                        </Pressable>
                    ) : null}
                    {madeIt && leftOver > 0 ? (
                        <Pressable
                            style={styles.secondary}
                            onPress={handleStash}
                            accessibilityRole="button"
                            testID="runway-finale-goal"
                        >
                            <Text style={styles.linkText}>{t('runway_made_it_stash_cta')}</Text>
                        </Pressable>
                    ) : null}
                    <Pressable style={styles.secondary} onPress={onDismiss} accessibilityRole="button" testID="runway-finale-done">
                        <Text style={styles.secondaryText}>{t('runway_finale_done')}</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.bg,
        paddingHorizontal: 24,
    },
    content: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    iconRing: {
        width: 76,
        height: 76,
        borderRadius: 38,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.12)',
        marginBottom: 8,
    },
    iconRingSoft: {
        backgroundColor: 'rgba(245,158,11,0.12)',
    },
    title: {
        color: COLORS.text,
        fontSize: 26,
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    body: {
        color: COLORS.textMuted,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    statCard: {
        marginTop: 16,
        width: '100%',
        padding: 16,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        gap: 10,
    },
    statText: {
        color: COLORS.text,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    actions: {
        gap: 10,
        paddingBottom: 12,
    },
    primary: {
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        backgroundColor: COLORS.emerald,
    },
    primaryText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    outlined: {
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.emerald,
    },
    outlinedText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    linkText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    secondary: {
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
    },
    secondaryText: {
        color: COLORS.textMuted,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
});
