// app/challenges/[id].tsx — the challenge screen.
//
// Roster with per-day ✅/❌ strips, group streak, days left, and the end-of-run
// podium. The one screen in the app that shows one user's behaviour to another
// user, so a few rules are non-negotiable here:
//
//  * No amounts, ever, for anyone — including yourself, because a number on
//    this screen is a number your friends might be looking over your shoulder
//    at. Your own figures live on the spending tab.
//  * A ❌ is stated, not editorialised. "Day 4 got Sam. It happens."
//  * Leaving is one tap with no confirmation dialog, no "are you sure", and no
//    announcement to the group. Someone who wants out is already having a bad
//    enough day.

import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MessageCircle, RotateCcw, Share2, UserPlus } from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChallengeDayStrip } from '../../components/ChallengeDayStrip';
import {
    InviteFriendsToChallengeSheet,
    type InviteFriendsToChallengeSheetRef,
} from '../../components/InviteFriendsToChallengeSheet';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../context/LanguageContext';
import { useChallenge } from '../../hooks/useChallenges';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { templateDef, toChallengeDate } from '../../lib/challenges';
import { buildShareMessage } from '../../lib/inviteLinks';
import { fillTemplate } from '../../lib/runway';

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(148,163,184,0.18)',
    borderLive: 'rgba(16,185,129,0.24)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    danger: '#EF4444',
};

export default function ChallengeDetailScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useAuth();
    const { id } = useLocalSearchParams<{ id: string }>();
    const inviteSheet = useRef<InviteFriendsToChallengeSheetRef>(null);

    const detail = useChallenge(id, user?.id);
    const {
        challenge, members, profiles, days, results, standings,
        groupStreak, dayIndex, daysLeft, totalDays, isOver,
        myToday, canSelfReportToday, loading, refresh, selfReport, leave,
    } = detail;

    const [reporting, setReporting] = useState(false);
    const [reported, setReported] = useState(false);

    useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

    const todayIso = toChallengeDate(new Date());
    const def = challenge ? templateDef(challenge.template) : null;

    const memberIds = useMemo(
        () => members.filter(m => m.status !== 'left').map(m => m.user_id),
        [members],
    );

    const displayName = useCallback((userId: string): string => {
        const profile = profiles.get(userId);
        return (
            profile?.nickname
            || profile?.username
            || profile?.full_name?.split(' ')[0]
            || profile?.email_prefix
            || '—'
        );
    }, [profiles]);

    const rule = useMemo(() => {
        if (!challenge) return '';
        switch (challenge.template) {
            case 'daily_cap':
                return fillTemplate(t('challenge_cap_rule'), {
                    amount: formatMoneyAnyCurrency(challenge.cap_amount ?? 0, challenge.currency),
                });
            case 'category_freeze':
                return fillTemplate(t('challenge_freeze_rule'), { category: challenge.category ?? '' });
            case 'make_it_last':
                return t('challenge_runway_rule');
            case 'no_spend':
            default:
                return t('challenge_no_spend_rule');
        }
    }, [challenge, t]);

    const progressLine = useMemo(() => {
        if (!challenge) return '';
        if (isOver) return t('challenges_past_label');
        if (dayIndex === 0) {
            return fillTemplate(t('challenge_starts_soon'), { date: challenge.start_date });
        }
        if (daysLeft === 1) return t('challenge_last_day');
        return `${fillTemplate(t('challenge_day_of'), {
            day: String(dayIndex),
            total: String(totalDays),
        })} · ${fillTemplate(t('challenge_days_left'), { days: String(daysLeft) })}`;
    }, [challenge, isOver, dayIndex, daysLeft, totalDays, t]);

    const handleSelfReport = useCallback(async (passed: boolean) => {
        if (reporting) return;
        setReporting(true);
        const ok = await selfReport(passed);
        setReporting(false);
        if (ok) setReported(true);
    }, [reporting, selfReport]);

    const handleShare = useCallback(async () => {
        if (!challenge) return;
        try {
            await Share.share({
                message: buildShareMessage({
                    kind: 'challenge',
                    code: challenge.invite_code,
                    title: challenge.name,
                }),
            });
        } catch {
            // Dismissed — nothing to report.
        }
    }, [challenge]);

    const handleLeave = useCallback(async () => {
        // Deliberately NO confirmation dialog. See the header note.
        const ok = await leave();
        if (ok) router.back();
    }, [leave, router]);

    const runItBack = useCallback(() => {
        if (!challenge) return;
        router.push({
            pathname: '/challenges/new',
            params: {
                template: challenge.template,
                name: challenge.name,
                ...(challenge.cap_amount != null ? { cap: String(challenge.cap_amount) } : {}),
                ...(challenge.category ? { category: challenge.category } : {}),
            },
        });
    }, [challenge, router]);

    const header = (
        // Every pushed screen renders its OWN back button.
        <View style={styles.header}>
            <Pressable
                onPress={() => router.back()}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('cancel')}
                style={styles.backBtn}
            >
                <ArrowLeft size={22} color={COLORS.text} />
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>
                {challenge?.name ?? t('challenges_title')}
            </Text>
            <View style={styles.backBtn} />
        </View>
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                {header}
                <ActivityIndicator color={COLORS.emerald} style={styles.loader} />
            </SafeAreaView>
        );
    }

    if (!challenge || !def) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                {header}
                <Text style={styles.notFound}>{t('challenge_err_not_found')}</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            {header}

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {/* Where the group is */}
                <View style={[styles.hero, !isOver && styles.heroLive]}>
                    <Text style={styles.heroEmoji}>{def.emoji}</Text>
                    <Text style={styles.heroRule}>{rule}</Text>
                    <Text style={styles.heroProgress}>{progressLine}</Text>
                    <Text style={styles.heroStreak}>
                        {groupStreak > 0
                            ? fillTemplate(t('challenge_group_streak'), { days: String(groupStreak) })
                            : t('challenge_group_streak_none')}
                    </Text>
                </View>

                {/* Self-report — only when we have nothing recorded for today */}
                {canSelfReportToday && !reported ? (
                    <View style={styles.reportBox}>
                        <Text style={styles.reportTitle}>{t('challenge_self_report_title')}</Text>
                        <View style={styles.reportRow}>
                            <Pressable
                                onPress={() => handleSelfReport(true)}
                                disabled={reporting}
                                accessibilityRole="button"
                                accessibilityLabel={t('challenge_self_report_yes')}
                                style={styles.reportBtnWrap}
                            >
                                <View style={[styles.reportBtn, styles.reportBtnYes]}>
                                    <Text style={styles.reportBtnYesText}>
                                        {t('challenge_self_report_yes')}
                                    </Text>
                                </View>
                            </Pressable>
                            <Pressable
                                onPress={() => handleSelfReport(false)}
                                disabled={reporting}
                                accessibilityRole="button"
                                accessibilityLabel={t('challenge_self_report_no')}
                                style={styles.reportBtnWrap}
                            >
                                <View style={styles.reportBtn}>
                                    <Text style={styles.reportBtnText}>
                                        {t('challenge_self_report_no')}
                                    </Text>
                                </View>
                            </Pressable>
                        </View>
                    </View>
                ) : null}
                {reported || (myToday?.self_reported && !canSelfReportToday) ? (
                    <Text style={styles.reportedNote}>{t('challenge_self_report_done')}</Text>
                ) : null}

                {/* Podium / roster. Ranks only appear once it is over — a live
                    leaderboard turns a group thing into a competition nobody
                    asked for. */}
                <Text style={styles.sectionLabel}>
                    {isOver ? t('challenge_podium_title') : t('challenge_roster_title')}
                </Text>

                {isOver && standings.every(s => s.passedDays === 0) ? (
                    <Text style={styles.hint}>{t('challenge_nobody_finished')}</Text>
                ) : null}

                <View style={styles.roster}>
                    {standings.map((standing, index) => (
                        <ChallengeDayStrip
                            key={standing.userId}
                            displayName={displayName(standing.userId)}
                            isYou={standing.userId === user?.id}
                            template={challenge.template}
                            days={days}
                            byDay={results.get(standing.userId)}
                            standing={standing}
                            todayIso={todayIso}
                            rank={isOver ? index + 1 : undefined}
                        />
                    ))}
                </View>

                <Text style={styles.hint}>{t('challenge_self_reported_hint')}</Text>

                {/* Actions */}
                <View style={styles.actions}>
                    <Pressable
                        onPress={() => router.push(`/challenge-chat/${challenge.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge_open_chat')}
                        style={styles.action}
                    >
                        <MessageCircle size={16} color={COLORS.text} strokeWidth={2.2} />
                        <Text style={styles.actionText}>{t('challenge_open_chat')}</Text>
                    </Pressable>

                    {!isOver ? (
                        <>
                            <Pressable
                                onPress={() => inviteSheet.current?.open()}
                                accessibilityRole="button"
                                accessibilityLabel={t('challenge_invite_more')}
                                style={styles.action}
                            >
                                <UserPlus size={16} color={COLORS.text} strokeWidth={2.2} />
                                <Text style={styles.actionText}>{t('challenge_invite_more')}</Text>
                            </Pressable>
                            <Pressable
                                onPress={handleShare}
                                accessibilityRole="button"
                                accessibilityLabel={t('challenge_share')}
                                style={styles.action}
                            >
                                <Share2 size={16} color={COLORS.text} strokeWidth={2.2} />
                                <Text style={styles.actionText}>{t('challenge_share')}</Text>
                            </Pressable>
                        </>
                    ) : (
                        <Pressable
                            onPress={runItBack}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_run_it_back')}
                            style={styles.action}
                        >
                            <RotateCcw size={16} color={COLORS.text} strokeWidth={2.2} />
                            <Text style={styles.actionText}>{t('challenge_run_it_back')}</Text>
                        </Pressable>
                    )}
                </View>

                <Text style={styles.code}>
                    {fillTemplate(t('challenge_code_label'), { code: challenge.invite_code })}
                </Text>

                {!isOver ? (
                    <Pressable
                        onPress={handleLeave}
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge_leave')}
                        style={styles.leaveBtn}
                    >
                        <Text style={styles.leaveText}>{t('challenge_leave')}</Text>
                    </Pressable>
                ) : null}

                <Text style={styles.privacy}>{t('challenge_privacy_footer')}</Text>
            </ScrollView>

            <InviteFriendsToChallengeSheet
                ref={inviteSheet}
                challengeId={challenge.id}
                challengeName={challenge.name}
                inviteCode={challenge.invite_code}
                existingMemberIds={memberIds}
                onInvitesSent={() => { void refresh(); }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerTitle: {
        color: COLORS.text,
        fontSize: 17,
        fontFamily: 'Inter_700Bold',
        flex: 1,
        textAlign: 'center',
    },
    loader: { marginTop: 32 },
    notFound: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 32,
    },
    content: { padding: 16, paddingBottom: 48, gap: 14 },
    hero: {
        backgroundColor: COLORS.surface,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 16,
        alignItems: 'center',
        gap: 6,
    },
    heroLive: { borderColor: COLORS.borderLive },
    heroEmoji: { fontSize: 30 },
    heroRule: { color: COLORS.text, fontSize: 16, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    heroProgress: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    heroStreak: { color: COLORS.emerald, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
    reportBox: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.borderLive,
        padding: 14,
        gap: 10,
    },
    reportTitle: { color: COLORS.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    reportRow: { flexDirection: 'row', gap: 10 },
    reportBtnWrap: { flex: 1, borderRadius: 12, overflow: 'hidden' },
    reportBtn: {
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.surfaceAlt,
    },
    reportBtnYes: { backgroundColor: COLORS.emerald },
    reportBtnYesText: { color: '#051310', fontSize: 14, fontFamily: 'Inter_700Bold' },
    reportBtnText: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    reportedNote: { color: COLORS.emerald, fontSize: 12, fontFamily: 'Inter_500Medium' },
    sectionLabel: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 4,
    },
    roster: { gap: 8 },
    hint: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        lineHeight: 16,
    },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    action: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        height: 40,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.surface,
    },
    actionText: { color: COLORS.text, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
    code: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
        letterSpacing: 1,
    },
    leaveBtn: { alignSelf: 'flex-start', paddingVertical: 8 },
    leaveText: { color: COLORS.danger, fontSize: 13, fontFamily: 'Inter_500Medium' },
    privacy: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 6,
    },
});
