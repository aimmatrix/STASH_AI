// app/challenges/new.tsx — create a challenge and invite the group in one pass.
//
// Friends are picked here rather than on the detail screen because a challenge
// with one member is not a challenge: making the invite part of creation is what
// turns this into the engagement engine rather than another private tracker.
//
// The free-tier cap is checked before the form renders (see the hub) AND again
// by create_challenge() server-side — client and server gates ship together.

import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Check, Lock } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FriendPicker } from '../../components/FriendPicker';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useTranslation } from '../../context/LanguageContext';
import { useProStatus } from '../../context/ProStatusContext';
import { useChallenges } from '../../hooks/useChallenges';
import { Analytics } from '../../lib/analytics';
import {
    CHALLENGE_TEMPLATES,
    FREEZABLE_CATEGORIES,
    addDays,
    canCreateChallenge,
    parseChallengeDate,
    templateDef,
    toChallengeDate,
    validateDraft,
    type ChallengeTemplate,
} from '../../lib/challenges';
import { errorKeyFor } from '../../lib/challengeErrors';
import { createChallenge, notifyChallengeInvite } from '../../lib/challengeStore';
import { dismissModal, leaveModalTo } from '../../lib/navigation';
import { fetchActiveRunway } from '../../lib/runwayStore';
import { fillTemplate } from '../../lib/runway';
import { trackFriendsUsed } from '../../lib/friendsTracking';

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(148,163,184,0.18)',
    borderActive: '#10B981',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    danger: '#EF4444',
};

// The challenges hub — the screen this modal always dismisses back onto.
const HUB_ROUTE = '/challenges' as const;

export default function NewChallengeScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const { activeCreatedCount } = useChallenges(user?.id);

    // "Run it back" from a finished challenge arrives with the old setup in the
    // params. Dates are deliberately NOT carried over — the rerun starts today,
    // and a prefilled date in the past would fail create_challenge()'s guard.
    const params = useLocalSearchParams<{
        template?: string;
        name?: string;
        cap?: string;
        category?: string;
    }>();
    const initialTemplate = CHALLENGE_TEMPLATES.some(item => item.id === params.template)
        ? (params.template as ChallengeTemplate)
        : 'no_spend';

    const [template, setTemplate] = useState<ChallengeTemplate>(initialTemplate);
    const [name, setName] = useState(params.name ?? '');
    const [cap, setCap] = useState(params.cap ?? '');
    const [category, setCategory] = useState<string | null>(params.category ?? null);
    const [startDate, setStartDate] = useState(() => toChallengeDate(new Date()));
    const [endDate, setEndDate] = useState(() =>
        addDays(toChallengeDate(new Date()), Math.max(1, templateDef(initialTemplate).defaultDays - 1)),
    );
    const [picking, setPicking] = useState<'start' | 'end' | null>(null);
    const [invitees, setInvitees] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // make_it_last needs the member's own runway. Everyone brings their own —
    // that is what makes ranking on % fair across very different amounts.
    const [runwayId, setRunwayId] = useState<string | null>(null);
    const [runwayChecked, setRunwayChecked] = useState(false);

    const def = templateDef(template);

    useEffect(() => {
        if (!user?.id || !def.needsRunway) {
            setRunwayChecked(true);
            return;
        }
        let cancelled = false;
        setRunwayChecked(false);
        fetchActiveRunway(user.id)
            .then(row => { if (!cancelled) setRunwayId(row?.id ?? null); })
            .finally(() => { if (!cancelled) setRunwayChecked(true); });
        return () => { cancelled = true; };
    }, [user?.id, def.needsRunway]);

    // Switching template re-proposes that template's natural length, but never
    // stomps a name the user already typed.
    const selectTemplate = useCallback((next: ChallengeTemplate) => {
        setTemplate(next);
        setError(null);
        const nextDef = templateDef(next);
        setEndDate(addDays(startDate, Math.max(1, nextDef.defaultDays - 1)));
        if (!nextDef.needsCategory) setCategory(null);
        if (!nextDef.needsCap) setCap('');
    }, [startDate]);

    const draft = useMemo(() => ({
        template,
        name,
        capAmount: cap ? Number(cap) : null,
        category,
        startDate,
        endDate,
    }), [template, name, cap, category, startDate, endDate]);

    const validationKey = useMemo(() => validateDraft(draft), [draft]);
    const needsRunwaySetup = def.needsRunway && runwayChecked && !runwayId;
    const canCreate = canCreateChallenge({ isPro: viewerIsPro, activeCreatedCount });

    // This screen is a modal INSIDE the challenges stack (see _layout). Pushing
    // or replacing from in here lands the target screen *behind* the modal — the
    // modal stays up, nothing appears to happen, and the app reads as frozen.
    // Every exit therefore dismisses the modal first and navigates after; see
    // lib/navigation.ts for why no await is needed.

    // Back arrow: pop exactly this modal, so the user returns wherever they came
    // from — the hub, or the challenge they tapped "run it back" on.
    const closeModal = useCallback(() => dismissModal(HUB_ROUTE), []);

    // Exits that go somewhere else afterwards. Anchor on the hub rather than
    // popping one screen: a challenge you just created belongs on top of the
    // hub, not on top of the old one you cloned it from.
    const leaveModalThen = useCallback((go: () => void) => leaveModalTo(HUB_ROUTE, go), []);

    const submit = useCallback(async () => {
        if (submitting) return;
        if (!canCreate) {
            // viewerIsPro reads `false` while entitlement is still loading —
            // don't paywall a Pro member for tapping fast; the next tap (or
            // this one, once resolved) goes through.
            if (!proStatusLoading) openPaywall('challengeSlots');
            return;
        }
        const problem = validateDraft(draft);
        if (problem) {
            setError(t(problem));
            return;
        }
        if (needsRunwaySetup) {
            setError(t('challenge_new_needs_runway'));
            return;
        }

        setSubmitting(true);
        setError(null);
        // try/finally, not a bare await chain: `submitting` disables the submit
        // Pressable, so ANY throw between here and the end would leave the button
        // dead for the life of the screen. createChallenge and
        // notifyChallengeInvite both swallow their own failures today, but the
        // Analytics calls and the date maths do not — and a dead button is a
        // worse bug than the one that caused it.
        try {
            const result = await createChallenge({
                template,
                name,
                currency: currencyCode,
                startDate,
                endDate,
                capAmount: def.needsCap ? Number(cap) : null,
                category: def.needsCategory ? category : null,
                runwayId: def.needsRunway ? runwayId : null,
            });
            if (!result.ok) {
                // The server's own cap check is the authority; if it fired, show
                // the paywall rather than a dead-end error.
                if (result.code === 'free_challenge_limit') {
                    openPaywall('challengeSlots');
                    return;
                }
                setError(t(errorKeyFor(result.code)));
                return;
            }

            const challenge = result.data;
            const days = Math.max(
                1,
                Math.round(
                    ((parseChallengeDate(endDate)?.getTime() ?? 0) -
                        (parseChallengeDate(startDate)?.getTime() ?? 0)) / 86_400_000,
                ) + 1,
            );
            Analytics.challengeCreated({
                template,
                days,
                member_target: invitees.length + 1,
                cap_amount: def.needsCap ? Number(cap) : null,
            });

            if (invitees.length > 0) {
                await notifyChallengeInvite(challenge.id, invitees);
                Analytics.challengeInviteShared({ channel: 'friends', count: invitees.length });
                trackFriendsUsed('challenge_create', invitees.length);
            }

            // Dismiss first, then push the detail onto the hub: backing out of a
            // challenge you just made should land on the hub, not on a create
            // form with stale values.
            leaveModalThen(() => router.push(`/challenges/${challenge.id}`));
        } catch {
            setError(t(errorKeyFor('network_error')));
        } finally {
            setSubmitting(false);
        }
    }, [
        submitting, canCreate, proStatusLoading, draft, needsRunwaySetup, template, name, currencyCode,
        startDate, endDate, cap, category, runwayId, def, invitees, openPaywall, router,
        leaveModalThen, t,
    ]);

    const toggleInvitee = useCallback((userId: string) => {
        setInvitees(prev =>
            prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId],
        );
    }, []);

    const onDateChange = useCallback((_: unknown, picked?: Date) => {
        const which = picking;
        if (Platform.OS !== 'ios') setPicking(null);
        if (!picked || !which) return;
        const iso = toChallengeDate(picked);
        if (which === 'start') {
            setStartDate(iso);
            // Keep the window valid: the DB CHECK requires end > start.
            if (iso >= endDate) setEndDate(addDays(iso, Math.max(1, def.defaultDays - 1)));
        } else {
            setEndDate(iso);
        }
        setError(null);
    }, [picking, endDate, def.defaultDays]);

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Every pushed screen renders its OWN back button. */}
            <View style={styles.header}>
                <Pressable
                    onPress={closeModal}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={t('cancel')}
                    style={styles.backBtn}
                >
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{t('challenge_new_title')}</Text>
                <View style={styles.backBtn} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardAvoider}
            >
                <ScrollView
                    contentContainerStyle={styles.content}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Template */}
                    <Text style={styles.sectionLabel}>{t('challenge_new_pick_template')}</Text>
                    <View style={styles.templateList}>
                        {CHALLENGE_TEMPLATES.map(item => {
                            const selected = item.id === template;
                            return (
                                <Pressable
                                    key={item.id}
                                    onPress={() => selectTemplate(item.id)}
                                    accessibilityRole="button"
                                    accessibilityLabel={t(item.titleKey)}
                                    style={[styles.templateCard, selected && styles.templateCardActive]}
                                >
                                    <Text style={styles.templateEmoji}>{item.emoji}</Text>
                                    <View style={styles.templateBody}>
                                        <Text style={styles.templateTitle}>{t(item.titleKey)}</Text>
                                        <Text style={styles.templateBlurb}>{t(item.blurbKey)}</Text>
                                    </View>
                                    {selected ? <Check size={18} color={COLORS.emerald} strokeWidth={2.6} /> : null}
                                </Pressable>
                            );
                        })}
                    </View>

                    {/* Name */}
                    <Text style={styles.sectionLabel}>{t('challenge_new_name_label')}</Text>
                    <TextInput
                        value={name}
                        onChangeText={value => { setName(value); setError(null); }}
                        placeholder={t('challenge_new_name_placeholder')}
                        placeholderTextColor={COLORS.textMuted}
                        maxLength={60}
                        style={styles.input}
                    />

                    {/* Daily cap */}
                    {def.needsCap ? (
                        <>
                            <Text style={styles.sectionLabel}>{t('challenge_new_cap_label')}</Text>
                            <TextInput
                                value={cap}
                                onChangeText={value => {
                                    setCap(value.replace(/[^0-9.]/g, ''));
                                    setError(null);
                                }}
                                placeholder="5"
                                placeholderTextColor={COLORS.textMuted}
                                keyboardType="decimal-pad"
                                style={styles.input}
                            />
                        </>
                    ) : null}

                    {/* Category freeze */}
                    {def.needsCategory ? (
                        <>
                            <Text style={styles.sectionLabel}>{t('challenge_new_category_label')}</Text>
                            <View style={styles.chipRow}>
                                {FREEZABLE_CATEGORIES.map(item => {
                                    const selected = item === category;
                                    return (
                                        <Pressable
                                            key={item}
                                            onPress={() => { setCategory(item); setError(null); }}
                                            accessibilityRole="button"
                                            accessibilityLabel={item}
                                            style={[styles.chip, selected && styles.chipActive]}
                                        >
                                            <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                                                {item}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </>
                    ) : null}

                    {/* Runway requirement */}
                    {def.needsRunway ? (
                        <View style={styles.note}>
                            <Text style={styles.noteText}>{t('challenge_new_runway_note')}</Text>
                            {needsRunwaySetup ? (
                                <Pressable
                                    // /runway lives on the ROOT stack — pushing
                                    // it from inside this modal hides it behind
                                    // the modal. Dismiss out to the hub first.
                                    onPress={() => leaveModalThen(() => router.push('/runway'))}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('challenge_new_runway_cta')}
                                    style={styles.linkBtn}
                                >
                                    <Text style={styles.linkBtnText}>{t('challenge_new_runway_cta')}</Text>
                                </Pressable>
                            ) : null}
                        </View>
                    ) : null}

                    {/* Dates */}
                    <Text style={styles.sectionLabel}>{t('challenge_new_dates_label')}</Text>
                    <View style={styles.dateRow}>
                        <Pressable
                            onPress={() => setPicking('start')}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_new_start')}
                            style={styles.dateBtn}
                        >
                            <Text style={styles.dateLabel}>{t('challenge_new_start')}</Text>
                            <Text style={styles.dateValue}>{startDate}</Text>
                        </Pressable>
                        <Pressable
                            onPress={() => setPicking('end')}
                            accessibilityRole="button"
                            accessibilityLabel={t('challenge_new_end')}
                            style={styles.dateBtn}
                        >
                            <Text style={styles.dateLabel}>{t('challenge_new_end')}</Text>
                            <Text style={styles.dateValue}>{endDate}</Text>
                        </Pressable>
                    </View>

                    {picking ? (
                        <DateTimePicker
                            value={parseChallengeDate(picking === 'start' ? startDate : endDate) ?? new Date()}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'inline' : 'default'}
                            themeVariant="dark"
                            onChange={onDateChange}
                        />
                    ) : null}
                    {picking && Platform.OS === 'ios' ? (
                        <Pressable
                            onPress={() => setPicking(null)}
                            accessibilityRole="button"
                            accessibilityLabel={t('done')}
                            style={styles.linkBtn}
                        >
                            <Text style={styles.linkBtnText}>{t('done')}</Text>
                        </Pressable>
                    ) : null}

                    {/* Invite */}
                    <Text style={styles.sectionLabel}>{t('challenge_new_invite_label')}</Text>
                    <Text style={styles.hint}>{t('challenge_new_invite_hint')}</Text>
                    <FriendPicker
                        selectedUserIds={invitees}
                        onToggle={toggleInvitee}
                        searchQuery=""
                    />

                    <Text style={styles.privacy}>{t('challenge_new_privacy_note')}</Text>
                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    {/* Green fill lives on the inner View, not the Pressable: a
                        Pressable's own backgroundColor does not paint on iOS Fabric
                        (RN 0.81 New Arch). */}
                    <Pressable
                        onPress={submit}
                        disabled={submitting}
                        style={({ pressed }) => [styles.ctaWrap, pressed && styles.ctaPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge_new_submit')}
                    >
                        <View style={[styles.cta, (submitting || !!validationKey) && styles.ctaDisabled]}>
                            {submitting ? (
                                <ActivityIndicator color="#051310" />
                            ) : (
                                <>
                                    {!canCreate && !proStatusLoading ? <Lock size={16} color="#9CA3AF" strokeWidth={2.4} /> : null}
                                    <Text
                                        style={[
                                            styles.ctaText,
                                            (submitting || !!validationKey) && styles.ctaTextDisabled,
                                        ]}
                                    >
                                        {t('challenge_new_submit')}
                                    </Text>
                                </>
                            )}
                        </View>
                    </Pressable>

                    {invitees.length > 0 ? (
                        <Text style={styles.hint}>
                            {fillTemplate(t('challenge_join_members'), {
                                count: String(invitees.length + 1),
                            })}
                        </Text>
                    ) : null}
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    keyboardAvoider: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontFamily: 'Inter_700Bold' },
    content: { padding: 16, paddingBottom: 60, gap: 10 },
    sectionLabel: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 6,
    },
    templateList: { gap: 8 },
    templateCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
    },
    templateCardActive: { borderColor: COLORS.borderActive },
    templateEmoji: { fontSize: 22 },
    templateBody: { flex: 1, gap: 2 },
    templateTitle: { color: COLORS.text, fontSize: 14, fontFamily: 'Inter_700Bold' },
    templateBlurb: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    input: {
        height: 46,
        borderRadius: 12,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    chipActive: { borderColor: COLORS.borderActive },
    chipText: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    chipTextActive: { color: COLORS.emerald },
    note: {
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        gap: 8,
    },
    noteText: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    linkBtn: { alignSelf: 'flex-start', paddingVertical: 6 },
    linkBtnText: { color: COLORS.emerald, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
    dateRow: { flexDirection: 'row', gap: 10 },
    dateBtn: {
        flex: 1,
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        gap: 3,
    },
    dateLabel: { color: COLORS.textMuted, fontSize: 11, fontFamily: 'Inter_500Medium' },
    dateValue: { color: COLORS.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    hint: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    privacy: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
    error: { color: COLORS.danger, fontSize: 12, fontFamily: 'Inter_500Medium' },
    ctaWrap: { borderRadius: 14, overflow: 'hidden', marginTop: 8 },
    ctaPressed: { opacity: 0.85 },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 52,
        backgroundColor: COLORS.emerald,
    },
    ctaDisabled: { backgroundColor: COLORS.surfaceAlt },
    ctaText: { color: '#051310', fontSize: 15, fontFamily: 'Inter_700Bold' },
    ctaTextDisabled: { color: COLORS.textMuted },
});
