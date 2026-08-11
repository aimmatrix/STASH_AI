// app/challenges/index.tsx — the challenge hub.
//
// Two lists (running now / finished), a create CTA, and a code entry box for
// joining something a friend sent outside the app.
//
// The free-tier cap is surfaced here rather than at submit time: discovering
// you cannot create the thing you just spent a minute configuring is worse than
// being told up front. Joining is never capped, so nothing on the join path is
// gated.

import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { ArrowLeft, Plus, Trophy } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { ChallengeCard } from '../../components/ChallengeCard';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../context/LanguageContext';
import { useProStatus } from '../../context/ProStatusContext';
import { useChallenges } from '../../hooks/useChallenges';
import { Analytics } from '../../lib/analytics';
import { canCreateChallenge } from '../../lib/challenges';
import { joinChallenge, previewChallenge } from '../../lib/challengeStore';
import { errorKeyFor } from '../../lib/challengeErrors';

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    border: 'rgba(148,163,184,0.18)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    danger: '#EF4444',
};

export default function ChallengesHubScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useAuth();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const { active, past, activeCreatedCount, available, loading, refresh } = useChallenges(user?.id);

    const [code, setCode] = useState('');
    const [joining, setJoining] = useState(false);
    const [joinError, setJoinError] = useState<string | null>(null);

    // Coming back from create / join / a challenge screen should not show stale
    // rows, and the evaluator may have closed something while we were away.
    useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

    const canCreate = canCreateChallenge({ isPro: viewerIsPro, activeCreatedCount });

    const handleJoin = useCallback(async () => {
        const clean = code.trim().toUpperCase();
        if (!clean || joining) return;
        setJoining(true);
        setJoinError(null);

        // Preview first: a wrong code should say "we couldn't find that" rather
        // than dumping the user into a screen for a challenge that isn't there.
        const preview = await previewChallenge(clean);
        if (!preview.ok) {
            setJoinError(t(errorKeyFor(preview.code)));
            setJoining(false);
            return;
        }
        if (preview.data.already_in) {
            setJoining(false);
            setCode('');
            router.push(`/challenges/${preview.data.id}`);
            return;
        }

        const result = await joinChallenge(clean);
        setJoining(false);
        if (!result.ok) {
            setJoinError(t(errorKeyFor(result.code)));
            return;
        }
        Analytics.challengeJoined({ via: 'code', template: preview.data.template });
        setCode('');
        router.push(`/challenges/${result.data}`);
    }, [code, joining, router, t]);

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Every pushed screen renders its OWN back button. */}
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
                <Text style={styles.headerTitle}>{t('challenges_title')}</Text>
                <View style={styles.backBtn} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {/* The migration is applied by the user, not the client. Until
                    it lands, say so plainly instead of showing the ordinary
                    "no challenges yet" empty state next to a create button that
                    cannot succeed — "the feature isn't switched on" and "you
                    haven't joined anything" are different sentences and the
                    user can only act on one of them.

                    Reachable by deep link even though the Friends entry row is
                    hidden in this state, which is exactly why the hub repeats
                    the check rather than trusting its caller. */}
                {available === false ? (
                    <View style={styles.empty}>
                        <Trophy size={28} color={COLORS.textMuted} />
                        <Text style={styles.emptyTitle}>{t('challenges_unavailable_title')}</Text>
                        <Text style={styles.emptyBody}>{t('challenges_unavailable_body')}</Text>
                    </View>
                ) : (
                <>
                <Text style={styles.subtitle}>{t('challenges_subtitle')}</Text>

                <Pressable
                    onPress={() => router.push('/challenges/new')}
                    style={({ pressed }) => [styles.ctaWrap, pressed && styles.ctaPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={t('challenges_new_cta')}
                >
                    <View style={styles.cta}>
                        <Plus size={18} color="#051310" strokeWidth={2.6} />
                        <Text style={styles.ctaText}>{t('challenges_new_cta')}</Text>
                    </View>
                </Pressable>

                {/* Limit note only on a RESOLVED non-Pro — viewerIsPro reads
                    `false` while entitlement is still loading, and this must
                    not flash at a Pro member with active challenges. */}
                {!canCreate && !proStatusLoading ? (
                    <View style={styles.proNote}>
                        <Text style={styles.proNoteTitle}>{t('challenge_pro_limit_title')}</Text>
                        <Text style={styles.proNoteBody}>{t('challenge_pro_limit_body')}</Text>
                    </View>
                ) : null}

                {/* Join by code — the path for an invite that arrived as a text
                    message rather than a push. */}
                <View style={styles.joinBox}>
                    <Text style={styles.sectionLabel}>{t('challenges_join_cta')}</Text>
                    <View style={styles.joinRow}>
                        <TextInput
                            value={code}
                            onChangeText={value => {
                                setCode(value.toUpperCase());
                                setJoinError(null);
                            }}
                            placeholder={t('challenge_join_code_placeholder')}
                            placeholderTextColor={COLORS.textMuted}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            maxLength={6}
                            style={styles.codeInput}
                        />
                        <Pressable
                            onPress={handleJoin}
                            disabled={code.trim().length < 4 || joining}
                            style={({ pressed }) => [
                                styles.joinBtnWrap,
                                pressed && styles.ctaPressed,
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_join_cta')}
                        >
                            <View
                                style={[
                                    styles.joinBtn,
                                    (code.trim().length < 4 || joining) && styles.joinBtnDisabled,
                                ]}
                            >
                                {joining ? (
                                    <ActivityIndicator size="small" color="#051310" />
                                ) : (
                                    <Text style={styles.joinBtnText}>{t('challenge_join_cta')}</Text>
                                )}
                            </View>
                        </Pressable>
                    </View>
                    {joinError ? <Text style={styles.error}>{joinError}</Text> : null}
                </View>

                {loading ? (
                    <ActivityIndicator color={COLORS.emerald} style={styles.loader} />
                ) : active.length === 0 && past.length === 0 ? (
                    <View style={styles.empty}>
                        <Trophy size={28} color={COLORS.textMuted} />
                        <Text style={styles.emptyTitle}>{t('challenges_empty_title')}</Text>
                        <Text style={styles.emptyBody}>{t('challenges_empty_body')}</Text>
                    </View>
                ) : (
                    <>
                        {active.length > 0 ? (
                            <View style={styles.section}>
                                <Text style={styles.sectionLabel}>{t('challenges_active_label')}</Text>
                                {active.map(challenge => (
                                    <ChallengeCard
                                        key={challenge.id}
                                        challenge={challenge}
                                        onPress={() => router.push(`/challenges/${challenge.id}`)}
                                    />
                                ))}
                            </View>
                        ) : null}

                        {past.length > 0 ? (
                            <View style={styles.section}>
                                <Text style={styles.sectionLabel}>{t('challenges_past_label')}</Text>
                                {past.map(challenge => (
                                    <ChallengeCard
                                        key={challenge.id}
                                        challenge={challenge}
                                        onPress={() => router.push(`/challenges/${challenge.id}`)}
                                    />
                                ))}
                            </View>
                        ) : null}
                    </>
                )}

                <Text style={styles.privacy}>{t('challenge_privacy_footer')}</Text>
                </>
                )}
            </ScrollView>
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
    headerTitle: { color: COLORS.text, fontSize: 17, fontFamily: 'Inter_700Bold' },
    content: { padding: 16, paddingBottom: 40, gap: 16 },
    subtitle: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        lineHeight: 19,
    },
    ctaWrap: { borderRadius: 14, overflow: 'hidden' },
    ctaPressed: { opacity: 0.85 },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 50,
        backgroundColor: COLORS.emerald,
    },
    ctaText: { color: '#051310', fontSize: 15, fontFamily: 'Inter_700Bold' },
    proNote: {
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        gap: 4,
    },
    proNoteTitle: { color: COLORS.text, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
    proNoteBody: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    joinBox: { gap: 8 },
    joinRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    codeInput: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        color: COLORS.text,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 2,
    },
    joinBtnWrap: { borderRadius: 12, overflow: 'hidden' },
    joinBtn: {
        height: 46,
        paddingHorizontal: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    joinBtnDisabled: { backgroundColor: '#1F2937' },
    joinBtnText: { color: '#051310', fontSize: 14, fontFamily: 'Inter_700Bold' },
    error: { color: COLORS.danger, fontSize: 12, fontFamily: 'Inter_500Medium' },
    loader: { marginTop: 20 },
    section: { gap: 10 },
    sectionLabel: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    empty: {
        alignItems: 'center',
        gap: 8,
        paddingVertical: 28,
    },
    emptyTitle: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_700Bold' },
    emptyBody: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 19,
        paddingHorizontal: 20,
    },
    privacy: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 4,
    },
});
