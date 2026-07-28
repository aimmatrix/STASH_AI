// components/RunwayFinaleModal.tsx
//
// The full-screen moment when a runway ends. Two very different tones, one
// component:
//
//   made_it → celebration. Stats, and a nudge to stash whatever survived.
//   ran_out → ZERO shame, maximum use. Which day it went, what ate it, and one
//             concrete number that would have closed the gap. Never "you
//             overspent", never a lecture — the user already knows they ran out;
//             what they don't know is by how much per day.
//
// Rendered by RunwayWidget (and app/runway.tsx) from the `finale` useRunway
// hands back after it lazily resolves an expired runway.

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { PartyPopper, Sunrise } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { fillTemplate } from '../lib/runway';
import { bumpLoggingStreak } from '../lib/loggingStreak';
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
    /** "Start another one" — reopens the setup sheet on the surface that owns it. */
    onStartAnother?: () => void;
}

export default function RunwayFinaleModal({ finale, onDismiss, onStartAnother }: Props) {
    const { t } = useTranslation();
    const router = useRouter();

    const madeIt = finale?.outcome === 'made_it';

    // Surviving a stretch is a logging-streak-worthy day and a badge candidate.
    // Fire once per finale, best-effort — a failed streak bump must never block
    // the celebration.
    useEffect(() => {
        if (!finale) return;
        void Haptics.notificationAsync(
            madeIt ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
        ).catch(() => { });
        if (madeIt && finale.runway.user_id) {
            void bumpLoggingStreak(finale.runway.user_id).catch(() => { });
        }
    }, [finale, madeIt]);

    if (!finale) return null;

    const { state, leak, ranOutOnDay, tighterPerDay, leftOver } = finale;
    const money = (n: number) => formatMoneyAnyCurrency(n, state.currency);

    const handleStash = () => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        onDismiss();
        // Deep-link to goals so the leftover lands somewhere instead of being
        // absorbed back into day-to-day spending.
        router.push('/goals');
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

                    {madeIt ? (
                        <>
                            <Text style={styles.title}>{t('runway_made_it_title')}</Text>
                            <Text style={styles.body}>
                                {fillTemplate(t('runway_made_it_body'), {
                                    amount: money(state.available),
                                    days: state.totalDays,
                                })}
                            </Text>
                            {leftOver > 0 ? (
                                <View style={styles.statCard}>
                                    <Text style={styles.statText}>
                                        {fillTemplate(t('runway_made_it_leftover'), { amount: money(leftOver) })}
                                    </Text>
                                    <Pressable style={styles.primary} onPress={handleStash}>
                                        <Text style={styles.primaryText}>{t('runway_made_it_stash_cta')}</Text>
                                    </Pressable>
                                </View>
                            ) : null}
                        </>
                    ) : (
                        <>
                            <Text style={styles.title}>
                                {fillTemplate(t('runway_ran_out_title'), {
                                    day: ranOutOnDay ?? state.totalDays,
                                    total: state.totalDays,
                                })}
                            </Text>
                            <Text style={styles.body}>{t('runway_ran_out_body')}</Text>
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
                    <Pressable style={styles.primary} onPress={handleAnother}>
                        <Text style={styles.primaryText}>{t('runway_start_another')}</Text>
                    </Pressable>
                    <Pressable style={styles.secondary} onPress={onDismiss}>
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
