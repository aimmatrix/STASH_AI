// app/join-challenge/[code].tsx
//
// Invite landing route — shows what the challenge is, then in / not now.
// Reached via https://stashai.co.uk/join/<CODE>?k=challenge, the legacy
// stashai://join-challenge/<CODE> scheme, or the challenge-invite push.
//
// Same shape as app/join-split/[code].tsx and for the same reason: RLS on
// `challenges` only lets members SELECT the row, so a brand-new invitee cannot
// see it. Everything on this screen comes from get_challenge_preview(code), a
// SECURITY DEFINER RPC that gates on the invite code rather than auth.uid().
//
// This route is the top of the growth funnel — an invited friend who does not
// have the app lands on the marketing page, installs, and arrives here. Keep it
// fast, keep it honest about what joining exposes (✅/❌, never amounts), and do
// not put anything in the way of "I'm in".

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../context/LanguageContext';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { Analytics } from '../../lib/analytics';
import { templateDef, type ChallengeTemplate } from '../../lib/challenges';
import type { StringKey } from '../../constants/i18n/strings';
import { errorKeyFor } from '../../lib/challengeErrors';
import {
    joinChallenge,
    previewChallenge,
    type ChallengePreview,
} from '../../lib/challengeStore';
import { fetchActiveRunway } from '../../lib/runwayStore';
import { fillTemplate } from '../../lib/runway';

/**
 * Where app/_layout.tsx stashes a challenge invite code that arrived by deep
 * link before the user was authenticated. The dashboard redeems it on first
 * mount after sign-in — a cold install → signup → land in the challenge is the
 * growth path this whole feature exists to create, and it must survive the auth
 * redirect that sits in the middle of it.
 */
export const PENDING_CHALLENGE_INVITE_KEY = 'pending_challenge_invite_code';

/**
 * Drop the stashed code once the user has dealt with THIS invite, so the
 * dashboard does not reopen a challenge they already joined, or said "Not now"
 * to, on the next cold start. Compare-then-remove: a different invite stashed
 * since must survive. Not on mount: a signed-in user who has not finished
 * onboarding can mount this screen briefly before the auth guard moves them on,
 * keeping the invite. Call it only once the invite is actually handled
 * (accepted, declined, or already in), never merely because the screen appeared.
 */
function clearPendingChallengeInvite(code: string): void {
    const upper = code.toUpperCase();
    AsyncStorage.getItem(PENDING_CHALLENGE_INVITE_KEY)
        .then((pending) => (
            pending === upper ? AsyncStorage.removeItem(PENDING_CHALLENGE_INVITE_KEY) : undefined
        ))
        .catch(() => {});
}

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    border: 'rgba(148,163,184,0.18)',
    borderLive: 'rgba(16,185,129,0.24)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    danger: '#EF4444',
};

export default function JoinChallengeScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useAuth();
    const { code } = useLocalSearchParams<{ code: string }>();

    const [preview, setPreview] = useState<ChallengePreview | null>(null);
    const [loading, setLoading] = useState(true);
    const [joining, setJoining] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!code) { setLoading(false); return; }
        let cancelled = false;
        (async () => {
            const result = await previewChallenge(String(code));
            if (cancelled) return;
            if (!result.ok) {
                setError(t(errorKeyFor(result.code)));
                // The server has no such challenge: this code can never work, so
                // stop offering it on every launch. A failed call keeps it.
                if (result.code === 'challenge_not_found') clearPendingChallengeInvite(String(code));
            } else setPreview(result.data);
            setLoading(false);
        })();
        return () => { cancelled = true; };
    }, [code, t]);

    const handleJoin = useCallback(async () => {
        if (!preview || joining) return;
        setJoining(true);
        setError(null);

        // make_it_last members each bring their own runway. If they already have
        // an active one we link it silently; if not, they still join and the
        // challenge screen prompts them — blocking the join on a setup flow at
        // the top of the growth funnel would be the wrong trade.
        let runwayId: string | null = null;
        if (templateDef(preview.template as ChallengeTemplate).needsRunway && user?.id) {
            runwayId = (await fetchActiveRunway(user.id))?.id ?? null;
        }

        const result = await joinChallenge(String(code), runwayId);
        setJoining(false);
        if (!result.ok) {
            setError(t(errorKeyFor(result.code)));
            return;
        }
        clearPendingChallengeInvite(String(code));
        Analytics.challengeJoined({ via: 'link', template: preview.template });
        router.replace(`/challenges/${result.data}`);
    }, [preview, joining, code, user?.id, router, t]);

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
            <Text style={styles.headerTitle}>{t('challenge_join_title')}</Text>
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

    if (!preview) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                {header}
                <Text style={styles.notFound}>{error ?? t('challenge_err_not_found')}</Text>
            </SafeAreaView>
        );
    }

    const def = templateDef(preview.template as ChallengeTemplate);
    const rule = ruleFor(preview, t);

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            {header}

            <View style={styles.content}>
                <View style={styles.card}>
                    <Text style={styles.emoji}>{def.emoji}</Text>
                    <Text style={styles.name}>{preview.name}</Text>
                    {preview.creator_name ? (
                        <Text style={styles.invitedBy}>
                            {fillTemplate(t('challenge_join_invited_by'), { name: preview.creator_name })}
                        </Text>
                    ) : null}
                    <Text style={styles.rule}>{rule}</Text>
                    <Text style={styles.dates}>{`${preview.start_date} → ${preview.end_date}`}</Text>
                    <Text style={styles.members}>
                        {fillTemplate(t('challenge_join_members'), {
                            count: String(preview.member_count),
                        })}
                    </Text>
                </View>

                <Text style={styles.privacy}>{t('challenge_join_privacy')}</Text>
                {error ? <Text style={styles.error}>{error}</Text> : null}

                {preview.already_in ? (
                    <>
                        <Text style={styles.already}>{t('challenge_join_already')}</Text>
                        <Pressable
                            onPress={() => {
                                clearPendingChallengeInvite(String(code));
                                router.replace(`/challenges/${preview.id}`);
                            }}
                            style={({ pressed }) => [styles.ctaWrap, pressed && styles.ctaPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_join_open')}
                        >
                            <View style={styles.cta}>
                                <Text style={styles.ctaText}>{t('challenge_join_open')}</Text>
                            </View>
                        </Pressable>
                    </>
                ) : (
                    <>
                        {/* Green fill lives on the inner View, not the Pressable:
                            a Pressable's own backgroundColor does not paint on
                            iOS Fabric (RN 0.81 New Arch). */}
                        <Pressable
                            onPress={handleJoin}
                            disabled={joining}
                            style={({ pressed }) => [styles.ctaWrap, pressed && styles.ctaPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_join_cta')}
                        >
                            <View style={[styles.cta, joining && styles.ctaDisabled]}>
                                {joining ? (
                                    <ActivityIndicator color="#051310" />
                                ) : (
                                    <Text style={styles.ctaText}>{t('challenge_join_cta')}</Text>
                                )}
                            </View>
                        </Pressable>
                        <Pressable
                            onPress={() => {
                                clearPendingChallengeInvite(String(code));
                                router.back();
                            }}
                            style={styles.declineBtn}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_join_decline')}
                        >
                            <Text style={styles.declineText}>{t('challenge_join_decline')}</Text>
                        </Pressable>
                    </>
                )}
            </View>
        </SafeAreaView>
    );
}

function ruleFor(preview: ChallengePreview, t: (key: StringKey) => string): string {
    switch (preview.template) {
        case 'daily_cap':
            return fillTemplate(t('challenge_cap_rule'), {
                amount: formatMoneyAnyCurrency(preview.cap_amount ?? 0, preview.currency),
            });
        case 'category_freeze':
            return fillTemplate(t('challenge_freeze_rule'), { category: preview.category ?? '' });
        case 'make_it_last':
            return t('challenge_runway_rule');
        case 'no_spend':
        default:
            return t('challenge_no_spend_rule');
    }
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
    loader: { marginTop: 32 },
    notFound: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 32,
        paddingHorizontal: 24,
    },
    content: { flex: 1, padding: 16, gap: 14 },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: COLORS.borderLive,
        padding: 20,
        alignItems: 'center',
        gap: 6,
    },
    emoji: { fontSize: 34 },
    name: { color: COLORS.text, fontSize: 19, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    invitedBy: { color: COLORS.emerald, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
    rule: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
        marginTop: 4,
    },
    dates: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular' },
    members: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    privacy: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 18,
        paddingHorizontal: 8,
    },
    error: { color: COLORS.danger, fontSize: 12, fontFamily: 'Inter_500Medium', textAlign: 'center' },
    already: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
    },
    ctaWrap: { borderRadius: 14, overflow: 'hidden', marginTop: 'auto' },
    ctaPressed: { opacity: 0.85 },
    cta: {
        alignItems: 'center',
        justifyContent: 'center',
        height: 52,
        backgroundColor: COLORS.emerald,
    },
    ctaDisabled: { backgroundColor: '#1F2937' },
    ctaText: { color: '#051310', fontSize: 16, fontFamily: 'Inter_700Bold' },
    declineBtn: { alignItems: 'center', paddingVertical: 12 },
    declineText: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_500Medium' },
});
