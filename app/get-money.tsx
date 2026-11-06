// app/get-money.tsx — "Get money in".
//
// The inflow side. Budgeting advice runs out fast when the real problem is that
// nothing is arriving, and that is the situation for most of the none /
// irregular / allowance / student cohort.
//
// V1 is CONTENT ONLY (constants/getMoney.ts): no marketplace APIs, no scraping,
// no affiliate links, no earnings claims. The only personalization is a
// client-side reorder of the "sell" list against the user's own categorized
// transactions.
//
// Deep links: stashai://get-money and stashai://get-money?section=sell|student|hustle
// (Atlas suggestions land here — see components/FindMoneyCard.tsx).

import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, ArrowLeft, Info, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import {
    GET_MONEY_SECTION_META,
    type EffortLevel,
    type GetMoneyIdea,
    type GetMoneySection,
} from '../constants/getMoney';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { useSWRQuery } from '../hooks/useSWRQuery';
import { useUserRegion } from '../hooks/useUserRegion';
import { Analytics } from '../lib/analytics';
import { buildKey } from '../lib/cache/persistentCache';
import { buildGetMoneyContent, type AffinityTxn } from '../lib/getMoneyContent';
import { translateUiString } from '../lib/i18n/translationStore';
import { safeGoBack } from '../lib/navigation';
import { supabase } from '../lib/supabase';

const COLORS = {
    bg: '#0B0F14',
    surface: '#111827',
    surfaceAlt: '#0F172A',
    border: '#1F2937',
    borderWarm: 'rgba(245,158,11,0.28)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textFaint: '#6B7280',
    emerald: '#10B981',
    amber: '#F59E0B',
};

const EFFORT_STRING_KEY: Record<EffortLevel, 'get_money_effort_low' | 'get_money_effort_medium' | 'get_money_effort_high'> = {
    low: 'get_money_effort_low',
    medium: 'get_money_effort_medium',
    high: 'get_money_effort_high',
};

/**
 * Affinity source. One small cached read (90 days, ids stripped) rather than a
 * live query on every open — and if it fails or returns nothing, the content
 * simply renders in its authored order. Personalization is never load-bearing.
 */
const AFFINITY_TTL_MS = 6 * 60 * 60 * 1000;

async function fetchAffinityTxns(userId: string): Promise<AffinityTxn[]> {
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
        .from('transactions')
        .select('category, merchant, description')
        .eq('user_id', userId)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(300);
    if (error || !Array.isArray(data)) return [];
    return data.map((row) => ({
        category: row.category ?? null,
        description: row.merchant ?? row.description ?? null,
    }));
}

/** Bands are written in the region's own currency and never converted. */
const BAND_SYMBOLS: Record<string, string> = { GBP: '£', USD: '$', EUR: '€' };

function formatBandRange(currency: string, min: number, max: number): string {
    const symbol = BAND_SYMBOLS[currency];
    if (symbol) return `${symbol}${min}–${symbol}${max}`;
    return `${min}–${max} ${currency}`;
}

export default function GetMoneyScreen() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { incomeMode } = useIncomeMode();
    const { region } = useUserRegion();
    const params = useLocalSearchParams<{ section?: string; source?: string }>();

    const scrollRef = useRef<ScrollView>(null);
    // State, not a ref: the ?section= scroll below has to re-run when a section
    // finally reports its offset, and a ref mutation would never wake it.
    const [sectionOffsets, setSectionOffsets] = useState<Partial<Record<GetMoneySection, number>>>({});
    const scrolledToSectionRef = useRef(false);

    const { data: txns } = useSWRQuery<AffinityTxn[]>({
        key: user?.id ? buildKey(user.id, 'get-money-affinity') : null,
        ttlMs: AFFINITY_TTL_MS,
        enabled: Boolean(user?.id),
        fetcher: () => fetchAffinityTxns(user!.id),
    });

    const sections = useMemo(
        () => buildGetMoneyContent(region, txns),
        [region, txns],
    );

    // Fires once per open. `income_mode` is the whole point of the event: this
    // screen exists for the non-salary cohort and we need to know who lands here.
    const trackedRef = useRef(false);
    useEffect(() => {
        if (trackedRef.current) return;
        trackedRef.current = true;
        Analytics.getMoneyOpened({
            income_mode: incomeMode,
            source: typeof params.source === 'string' && params.source ? params.source : 'direct',
        });
        // Deliberately not reacting to later incomeMode resolution — one event per open.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ?section= deep link (Atlas suggestions). Scrolls once, after layout has
    // reported the offset, so a late measurement can't leave the user at the top.
    const targetSection = typeof params.section === 'string' ? params.section : '';
    useEffect(() => {
        if (scrolledToSectionRef.current || !targetSection) return;
        const offset = sectionOffsets[targetSection as GetMoneySection];
        if (offset === undefined) return;
        scrolledToSectionRef.current = true;
        scrollRef.current?.scrollTo({ y: Math.max(0, offset - 12), animated: true });
    }, [targetSection, sectionOffsets]);

    const handleSectionLayout = useCallback((section: GetMoneySection) => (e: LayoutChangeEvent) => {
        const y = e.nativeEvent.layout.y;
        setSectionOffsets((prev) => (prev[section] === y ? prev : { ...prev, [section]: y }));
    }, []);

    const handleIdeaPress = useCallback((idea: GetMoneyIdea) => {
        void Haptics.selectionAsync().catch(() => { });
        Analytics.getMoneyIdeaTapped({ section: idea.section, idea_id: idea.id });
    }, []);

    const handleAskAtlas = useCallback(() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        router.push('/assistant/atlas?findMoney=1');
    }, []);

    const renderIdea = (idea: GetMoneyIdea) => {
        const bandKey = idea.band?.cadence === 'week' ? 'get_money_band_week' : 'get_money_band_one_off';
        return (
            <Pressable
                key={idea.id}
                style={styles.ideaCard}
                onPress={() => handleIdeaPress(idea)}
                accessibilityRole="button"
                accessibilityLabel={translateUiString(idea.title)}
                testID={`get-money-idea-${idea.id}`}
            >
                <View style={styles.ideaHeader}>
                    <Text style={styles.ideaTitle}>{translateUiString(idea.title)}</Text>
                    {idea.effort ? (
                        <View style={styles.effortChip}>
                            <Text style={styles.effortChipText}>{t(EFFORT_STRING_KEY[idea.effort])}</Text>
                        </View>
                    ) : null}
                </View>

                <Text style={styles.ideaBlurb}>{translateUiString(idea.blurb)}</Text>

                {idea.band ? (
                    <Text style={styles.ideaBand}>
                        {t(bandKey).replace(
                            '{range}',
                            formatBandRange(idea.band.currency, idea.band.min, idea.band.max),
                        )}
                    </Text>
                ) : null}

                <View style={styles.firstStepBlock}>
                    <Text style={styles.firstStepLabel}>{t('get_money_first_step_label')}</Text>
                    <Text style={styles.firstStepText}>{translateUiString(idea.firstStep)}</Text>
                </View>

                {idea.ageNote ? (
                    <View style={styles.ageNoteRow}>
                        <AlertTriangle size={13} color={COLORS.amber} />
                        <Text style={styles.ageNoteText}>
                            <Text style={styles.ageNoteLabel}>{t('get_money_age_note_label')}: </Text>
                            {translateUiString(idea.ageNote)}
                        </Text>
                    </View>
                ) : null}

                {/* Visa caveat — compliance, not tone: see the visaNote docblock
                    in constants/getMoney.ts. Same visual weight as ageNote. */}
                {idea.visaNote ? (
                    <View style={styles.ageNoteRow}>
                        <AlertTriangle size={13} color={COLORS.amber} />
                        <Text style={styles.ageNoteText}>
                            <Text style={styles.ageNoteLabel}>{translateUiString('Visa check')}: </Text>
                            {translateUiString(idea.visaNote)}
                        </Text>
                    </View>
                ) : null}
            </Pressable>
        );
    };

    return (
        <SafeAreaView style={styles.safe}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Every pushed screen renders its own back button. */}
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack()}
                    style={styles.backBtn}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft color={COLORS.text} size={22} />
                </Pressable>
                <Text style={styles.headerTitle}>{t('get_money_title')}</Text>
            </View>

            <ScrollView
                ref={scrollRef}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                <Text style={styles.subtitle}>{t('get_money_subtitle')}</Text>

                {/* The single most important element on this screen. */}
                <View style={styles.disclaimer} testID="get-money-disclaimer">
                    <Info size={15} color={COLORS.amber} />
                    <Text style={styles.disclaimerText}>{t('get_money_disclaimer')}</Text>
                </View>

                <Pressable
                    style={styles.atlasCta}
                    onPress={handleAskAtlas}
                    accessibilityRole="button"
                    accessibilityLabel={t('get_money_atlas_cta')}
                    testID="get-money-ask-atlas"
                >
                    <Sparkles size={16} color="#000000" />
                    <View style={styles.atlasCtaCopy}>
                        <Text style={styles.atlasCtaText}>{t('get_money_atlas_cta')}</Text>
                        <Text style={styles.atlasCtaHint}>{t('get_money_atlas_cta_hint')}</Text>
                    </View>
                </Pressable>

                {sections.map(({ section, ideas }) => {
                    const meta = GET_MONEY_SECTION_META[section];
                    return (
                        <View
                            key={section}
                            style={styles.section}
                            onLayout={handleSectionLayout(section)}
                            testID={`get-money-section-${section}`}
                        >
                            <Text style={styles.sectionTitle}>
                                {meta.emoji} {translateUiString(meta.title)}
                            </Text>
                            <Text style={styles.sectionSubtitle}>{translateUiString(meta.subtitle)}</Text>
                            {ideas.map(renderIdea)}
                        </View>
                    );
                })}

                <View style={styles.footerSpacer} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: COLORS.bg,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
    },
    content: {
        padding: 16,
    },
    subtitle: {
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
    },
    disclaimer: {
        flexDirection: 'row',
        gap: 10,
        alignItems: 'flex-start',
        marginTop: 16,
        padding: 12,
        borderRadius: 14,
        backgroundColor: 'rgba(245,158,11,0.08)',
        borderWidth: 1,
        borderColor: COLORS.borderWarm,
    },
    disclaimerText: {
        flex: 1,
        color: '#FCD9A0',
        fontSize: 12.5,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    atlasCta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 16,
        padding: 14,
        borderRadius: 14,
        backgroundColor: COLORS.emerald,
    },
    atlasCtaCopy: {
        flex: 1,
    },
    atlasCtaText: {
        color: '#000000',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    atlasCtaHint: {
        color: 'rgba(0,0,0,0.66)',
        fontSize: 11.5,
        lineHeight: 16,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    section: {
        marginTop: 28,
    },
    sectionTitle: {
        color: COLORS.text,
        fontSize: 17,
        fontFamily: 'Inter_700Bold',
    },
    sectionSubtitle: {
        color: COLORS.textFaint,
        fontSize: 12.5,
        lineHeight: 18,
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },
    ideaCard: {
        marginTop: 12,
        padding: 14,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    ideaHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 10,
    },
    ideaTitle: {
        flex: 1,
        color: COLORS.text,
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_700Bold',
    },
    effortChip: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    effortChipText: {
        color: COLORS.textMuted,
        fontSize: 10.5,
        fontFamily: 'Inter_600SemiBold',
    },
    ideaBlurb: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        marginTop: 8,
        fontFamily: 'Inter_400Regular',
    },
    ideaBand: {
        color: COLORS.emerald,
        fontSize: 12.5,
        marginTop: 10,
        fontFamily: 'Inter_600SemiBold',
    },
    firstStepBlock: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    firstStepLabel: {
        color: COLORS.textFaint,
        fontSize: 10.5,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        fontFamily: 'Inter_600SemiBold',
    },
    firstStepText: {
        color: COLORS.text,
        fontSize: 13,
        lineHeight: 19,
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },
    ageNoteRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        marginTop: 12,
    },
    ageNoteText: {
        flex: 1,
        color: '#D6A75F',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    ageNoteLabel: {
        fontFamily: 'Inter_600SemiBold',
    },
    footerSpacer: {
        height: 40,
    },
});
