// app/money-personality.tsx — full "Money Personality" profile (Phase 1)
//
// The deep view behind the dashboard card. Shows the learned archetype, a warm
// summary, savings posture + income stability, the situations that trip up the
// budget, and the per-category spending baselines with their trend. Pro-gated.

import { Stack, useRouter } from 'expo-router';
import {
    ArrowLeft,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    MessageCircle,
    Minus,
    RefreshCw,
    TrendingDown,
    TrendingUp,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoneyMetricSheet } from '../components/MoneyMetricSheet';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { ProGate } from '../components/ProGate';
import { ScoreRing } from '../components/ScoreRing';
import { useProStatus } from '../context/ProStatusContext';
import {
    archetypeMeta,
    clearAtlasPersonalityCache,
    fetchFinancialPersonality,
    fetchPersonalityDrift,
    getPersonalitySummaryAI,
    MONEY_FORM_BAND_META,
    moneyFormBand,
    moneyFormConfidenceLabel,
    refreshFinancialPersonality,
    type DriftEvent,
    type FinancialPersonality,
    type SpendingBaseline,
} from '../lib/financialPersonality';
import { useAuth } from '../context/AuthContext';
import { getLoggingStreak } from '../lib/loggingStreak';
import { fetchReviewQueueTransactions } from '../lib/reviewQueue';
import { deriveReinforcements, REINFORCEMENT_EXPLAINERS } from '../lib/operantConditioning';
import { Analytics } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import { loadDayPulseInputs, loadGoalsForMomentum } from '../lib/moneyFormPulseLoader';
import {
    computeDayPulse,
    computeGoalsMomentum,
    typicalDailyFromBaselines,
    type DayPulse,
    type DayPulseStatus,
    type GoalsMomentum,
} from '../lib/moneyFormPulse';
import {
    buildFormInsight,
    buildGoalsInsight,
    buildTodayInsight,
    fillTemplate,
    type MetricInsight,
    type MoneyMetricKey,
} from '../lib/moneyMetricInsight';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F59E0B',
};

const MONEY_FORM_HEADLINE: Record<string, string> = {
    peak: 'Your habits are working strongly together.',
    solid: 'Your habits are on steady ground.',
    building: 'You’re building a steadier money rhythm.',
    strained: 'A few habits are putting pressure on your month.',
    reset: 'Start with one small habit and build from there.',
};

const PILLAR_META = {
    savings: {
        label: 'Savings',
        description: 'How much of your income stays with you.',
        missing: 'Add income to unlock',
    },
    stability: {
        label: 'Stability',
        description: 'How predictable your spending and income are.',
        missing: 'Still learning',
    },
    control: {
        label: 'Control',
        description: 'How often triggers and impulse moments take over.',
        missing: 'Still learning',
    },
} as const;

// "Today" card status → label/color. Mirrors the palette used elsewhere on
// this screen (emerald = good, amber = caution, rose = over).
const TODAY_STATUS_META: Record<DayPulseStatus, { label: string; color: string }> = {
    fresh: { label: 'Fresh start', color: '#10B981' },
    onTrack: { label: 'On track', color: '#10B981' },
    stretched: { label: 'Stretched', color: '#F59E0B' },
    over: { label: 'Over the line', color: '#EF4444' },
};

const TODAY_SUBCOPY = {
    allowance: "{spent} spent · {remaining} left of today's allowance",
    typical: '{spent} spent · your typical day is {typical}',
    none: '{spent} spent today',
} as const;

const GOALS_SUMMARY_TEMPLATE = '{saved} of {target} saved across {n} goals';
const GOALS_SUMMARY_OTHER_CURRENCY_TEMPLATE = ' · +{n} in other currencies';

// "Ask Atlas" deep-dive seed templates — English source, filled with real
// numbers/labels via fill() before being sent to Atlas. Every template here
// has a matching entry in constants/i18n/supplementalStrings.ts.
// (The hero-ring seed moved to lib/moneyMetricInsight.ts when the rings gained
// their explainer sheet — its "Analyse with Atlas" CTA seeds it from there.)
export const ATLAS_SEED = {
    todayAllowance: "I've spent {spent} so far today against a daily allowance of {allowance}. How is my day going, and what should I watch for the rest of it?",
    todayGeneric: "I've spent {spent} so far today. Give me a quick read on my day and what to watch this evening.",
    identity: 'My money personality is {archetype}. What does that mean for how I should budget, save and spend?',
    pillars: 'My Money Form pillars are Savings {savings}, Stability {stability} and Control {control}, each out of 100. Which one should I work on first, and how?',
    drift: 'My spending habits changed this month: {changes}. Help me understand what happened and whether I should adjust anything.',
    triggers: 'My top overspending trigger is {trigger}. Give me a practical plan to stop it blowing up my budget.',
    goals: "I've saved {saved} of {target} across {count} savings goals. Am I pacing well, and how could I speed up without squeezing essentials?",
    baselines: 'My biggest monthly spending categories are {categories}. Where is the most realistic room to trim without making life miserable?',
} as const;

function money(cs: string, n: number): string {
    return `${cs}${Math.round(n).toLocaleString('en-US')}`;
}

// Fill a translateUiString template with live JS values — same token pattern
// as components/AffordabilityCard.tsx's fill(). Implementation lives in
// lib/moneyMetricInsight.ts so the ring-explainer sheet shares one copy.
// Re-exported (alongside ATLAS_SEED/pillarSeedToken below) purely so
// __tests__/moneyPersonalityAtlasSeeds.test.ts can verify every seed template
// fills to a token-free string without mounting the full screen.
export const fill = fillTemplate;

function driftMessageText(d: DriftEvent): string {
    return d.message ?? `Your ${d.category} is ${d.direction === 'up' ? 'above' : 'below'} your usual this month.`;
}

export function pillarSeedToken(v: number | null): string {
    return v == null ? translateUiString('unknown') : String(Math.round(v));
}

function TrendIcon({ trend }: { trend: SpendingBaseline['trend'] }) {
    if (trend === 'up') return <TrendingUp size={15} color={COLORS.rose} />;
    if (trend === 'down') return <TrendingDown size={15} color={COLORS.emerald} />;
    return <Minus size={15} color={COLORS.textMuted} />;
}

// Subtle "Ask Atlas about this" pill dropped into each card's title row. Seeds
// a personalised Atlas question (already filled with real numbers) as the
// user's first auto-sent message — same pattern as AIWhisper's handleAskAtlas.
function AskAtlas({ section, seed }: { section: string; seed: string }) {
    const router = useRouter();
    return (
        <Pressable
            onPress={() => {
                Analytics.moneyFormAtlasDeepDive({ section });
                router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}`);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('Ask Atlas about this')}
            style={styles.askAtlasPill}
        >
            <MessageCircle size={13} color={COLORS.emerald} />
            <Text style={styles.askAtlasText}>{translateUiString('Ask Atlas')}</Text>
        </Pressable>
    );
}

// One WHOOP-style hero stat: a ring sitting directly on the screen background
// with an uppercase label + chevron underneath. Tapping it opens the metric
// explainer sheet (what it measures, what your number means, Ask Atlas) —
// always tappable, since an empty ring is exactly when the explainer helps most.
function RingStat({ label, score, color, caption, onPress }: {
    label: string;
    score: number | null;
    color?: string;
    caption?: string;
    onPress: () => void;
}) {
    return (
        <Pressable
            style={({ pressed }) => [styles.ringStat, pressed && { opacity: 0.85 }]}
            onPress={onPress}
            accessibilityRole="button"
            // The accessible Pressable absorbs the inner ring's progressbar
            // value, so the score must live in this label for VoiceOver.
            accessibilityLabel={
                score != null
                    ? `${translateUiString(label)}, ${Math.round(score)} ${translateUiString(caption ?? 'of 100')}. ${translateUiString('See what this means')}`
                    : `${translateUiString(label)}. ${translateUiString('See what this means')}`
            }
        >
            <ScoreRing
                score={score}
                color={color}
                size={98}
                strokeWidth={8}
                caption={caption}
                accessibilityLabel={translateUiString(label)}
            />
            <View style={styles.ringLabelRow}>
                <Text style={styles.ringLabel}>{label}</Text>
                <ChevronRight size={13} color="#6B7280" />
            </View>
        </Pressable>
    );
}

export default function MoneyPersonalityScreen() {
    const router = useRouter();
    const { viewerIsPro } = useProStatus();
    const { user } = useAuth();

    const [personality, setPersonality] = useState<FinancialPersonality | null>(null);
    const [baselines, setBaselines] = useState<SpendingBaseline[]>([]);
    const [aiSummary, setAiSummary] = useState<string | null>(null);
    const [drift, setDrift] = useState<DriftEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showAllBaselines, setShowAllBaselines] = useState(false);
    const [showHowStashHelps, setShowHowStashHelps] = useState(false);
    // Live behavioural signals for the "How Stash keeps you on track" section.
    const [streakDays, setStreakDays] = useState(0);
    const [reviewCount, setReviewCount] = useState(0);
    // "Today" pulse + "Your goals" momentum — live signals loaded alongside
    // the rest of the profile (see lib/moneyFormPulseLoader.ts).
    const [pulse, setPulse] = useState<DayPulse | null>(null);
    const [pulseAllowance, setPulseAllowance] = useState(0);
    const [goalsMomentum, setGoalsMomentum] = useState<GoalsMomentum | null>(null);
    // Which hero ring's explainer sheet is open (null = closed).
    const [openMetric, setOpenMetric] = useState<MoneyMetricKey | null>(null);
    const mounted = useRef(true);
    const viewedTracked = useRef(false);
    const scoreViewedTracked = useRef(false);

    const load = useCallback(async (recompute: boolean) => {
        if (recompute) {
            setRefreshing(true);
            setAiSummary(null);
        }
        else setLoading(true);
        try {
            const bundle = recompute ? await refreshFinancialPersonality() : await fetchFinancialPersonality();
            let p = bundle?.personality ?? null;
            let bl = bundle?.baselines ?? [];
            // First-ever open: entitled but nothing computed yet → compute now.
            if (
                !recompute
                && bundle != null
                && (p == null || (p.archetype !== 'getting_started' && p.money_form_score == null))
            ) {
                const fresh = await refreshFinancialPersonality();
                if (fresh) {
                    p = fresh.personality;
                    bl = fresh.baselines;
                    clearAtlasPersonalityCache();
                }
            } else if (recompute && bundle) {
                clearAtlasPersonalityCache();
            }
            if (!mounted.current) return;
            setPersonality(p);
            setBaselines(bl);
            if (recompute && p) {
                Analytics.moneyFormRecomputed({
                    band: moneyFormBand(p.money_form_score),
                    has_score: p.money_form_score != null,
                });
            }
            fetchPersonalityDrift().then((d) => {
                if (mounted.current && d) setDrift(d);
            });
            if (p && p.archetype !== 'getting_started') {
                getPersonalitySummaryAI(p).then((s) => {
                    if (mounted.current && s) setAiSummary(s);
                });
            }
            // "Today" pulse + goals momentum — fetched in parallel alongside
            // the effects above, and re-fetched on every recompute so
            // pull-to-refresh keeps them current.
            if (user && p) {
                void Promise.all([loadDayPulseInputs(user.id), loadGoalsForMomentum()]).then(
                    ([pulseInputs, goalRows]) => {
                        if (!mounted.current) return;
                        if (pulseInputs) {
                            setPulseAllowance(pulseInputs.dailyAllowance);
                            setPulse(computeDayPulse({
                                todaySpending: pulseInputs.todaySpending,
                                dailyAllowance: pulseInputs.dailyAllowance,
                                typicalDailySpend: typicalDailyFromBaselines(bl),
                            }));
                        } else {
                            setPulseAllowance(0);
                            setPulse(null);
                        }
                        setGoalsMomentum(computeGoalsMomentum(goalRows, pulseInputs?.currencyCode ?? null));
                    },
                ).catch(() => {
                    // A network-level rejection just hides the live cards.
                    if (!mounted.current) return;
                    setPulse(null);
                    setPulseAllowance(0);
                    setGoalsMomentum(null);
                });
            } else {
                setPulse(null);
                setPulseAllowance(0);
                setGoalsMomentum(null);
            }
        } finally {
            if (mounted.current) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, [user]);

    useEffect(() => {
        mounted.current = true;
        if (viewerIsPro) void load(false);
        else setLoading(false);
        return () => {
            mounted.current = false;
        };
    }, [viewerIsPro, load]);

    useEffect(() => {
        if (!viewerIsPro || viewedTracked.current) return;
        viewedTracked.current = true;
        Analytics.moneyPersonalityViewed();
    }, [viewerIsPro]);

    useEffect(() => {
        if (!viewerIsPro || scoreViewedTracked.current || personality?.money_form_score == null) return;
        scoreViewedTracked.current = true;
        Analytics.moneyFormScoreViewed({
            band: moneyFormBand(personality.money_form_score),
            confidence: moneyFormConfidenceLabel(personality),
        });
    }, [personality, viewerIsPro]);

    // Pull the two cheap live signals that personalise the reinforcement section:
    // the current logging streak (positive) and the review-queue size (negative).
    useEffect(() => {
        if (!viewerIsPro || !user) return;
        let alive = true;
        void getLoggingStreak(user.id).then((n) => { if (alive) setStreakDays(n); }).catch(() => {});
        void fetchReviewQueueTransactions(user.id)
            .then(({ data }) => { if (alive) setReviewCount(data?.length ?? 0); })
            .catch(() => {});
        return () => { alive = false; };
    }, [viewerIsPro, user]);

    const Header = (
        <View style={styles.header}>
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={styles.headerSide}>
                <ArrowLeft size={24} color={COLORS.text} />
            </Pressable>
            <Text style={styles.headerTitle}>Money Profile</Text>
            {viewerIsPro ? (
                <Pressable
                    onPress={() => void load(true)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Refresh my Money Form and money profile')}
                    style={styles.headerSide}
                >
                    <RefreshCw size={18} color={COLORS.textMuted} />
                </Pressable>
            ) : (
                <View style={styles.headerSide} />
            )}
        </View>
    );

    if (!viewerIsPro) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                {Header}
                <ProGate featureKey="moneyPersonality" />
            </SafeAreaView>
        );
    }

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                {Header}
                <View style={styles.fullBleed}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                    <Text style={styles.loadingText}>Reading how you spend…</Text>
                </View>
            </SafeAreaView>
        );
    }

    const meta = archetypeMeta(personality?.archetype);
    const isLearning = !personality || personality.archetype === 'getting_started';
    const cs = personality?.currency_symbol ?? '$';
    const summary = aiSummary ?? personality?.summary ?? meta.tagline;
    const triggers = personality?.overspend_triggers ?? [];
    const formScore = personality?.money_form_score ?? null;
    const formBandKey = moneyFormBand(formScore);
    const formBand = MONEY_FORM_BAND_META[formBandKey];
    const confidenceLabel = personality ? moneyFormConfidenceLabel(personality) : 'Early read';
    const displayedBaselines = showAllBaselines ? baselines : baselines.slice(0, 5);
    const pillars = (['savings', 'stability', 'control'] as const).map((key) => ({
        key,
        ...PILLAR_META[key],
        value: personality?.money_form_components[key] ?? null,
    }));

    // Operant-conditioning levers, personalised with the user's real signals:
    // streak (positive), review queue (negative), #1 budget-tripper (punishment).
    const reinforcements = deriveReinforcements({
        loggingStreakDays: streakDays,
        reviewQueueCount: reviewCount,
        topOverspendTrigger: triggers[0]?.label ?? null,
        formatMoney: (n: number) => money(cs, n),
    });

    // Ask-Atlas seeds for the section cards' pills. (The hero rings seed their
    // own question from the explainer sheet — see lib/moneyMetricInsight.ts.)
    const todaySeed = pulse
        ? (pulse.reference === 'allowance'
            ? fill(ATLAS_SEED.todayAllowance, {
                '{spent}': money(cs, pulse.spent),
                '{allowance}': money(cs, pulseAllowance),
            })
            : fill(ATLAS_SEED.todayGeneric, { '{spent}': money(cs, pulse.spent) }))
        : null;
    const goalsSeed = goalsMomentum
        ? fill(ATLAS_SEED.goals, {
            '{saved}': money(cs, goalsMomentum.totalSaved),
            '{target}': money(cs, goalsMomentum.totalTarget),
            '{count}': String(goalsMomentum.activeCount),
        })
        : null;

    // Explainer content for whichever hero ring is open. Built on demand so the
    // copy always reflects the freshest pulse/momentum in state.
    const metricInsights: Record<MoneyMetricKey, MetricInsight> = {
        form: buildFormInsight({
            score: formScore,
            components: personality?.money_form_components ?? { savings: null, stability: null, control: null },
            confidenceLabel,
        }),
        today: buildTodayInsight({
            pulse,
            currencySymbol: cs,
            dailyAllowance: pulseAllowance,
            typicalDaily: typicalDailyFromBaselines(baselines),
        }),
        goals: buildGoalsInsight({ momentum: goalsMomentum, currencySymbol: cs }),
    };
    const openInsight = openMetric ? metricInsights[openMetric] : null;

    const openMetricSheet = (key: MoneyMetricKey) => {
        setOpenMetric(key);
        Analytics.moneyFormMetricExplained({
            metric: key,
            has_score: metricInsights[key].score != null,
        });
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            {Header}
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollInner}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={COLORS.emerald} />
                }
            >
                {isLearning ? (
                    <View style={styles.heroCard}>
                        <View style={[styles.heroEmoji, { backgroundColor: `${meta.color}26` }]}>
                            <Text style={styles.heroEmojiText}>{meta.emoji}</Text>
                        </View>
                        <Text style={styles.heroEyebrow}>MONEY FORM · YOUR HABITS</Text>
                        <Text style={styles.learnTitle}>Still getting to know you</Text>
                        <Text style={styles.learnBody}>
                            {"Keep logging your spending and I'll reveal your Money Form, personality, and the habits that can make the biggest difference."}
                        </Text>
                    </View>
                ) : (
                    <>
                        {/* WHOOP-style hero: three rings straight on the background,
                            each deep-linking into its Ask-Atlas conversation. */}
                        <View style={styles.ringsRow}>
                            <RingStat
                                label="Form"
                                score={formScore}
                                color={formScore != null ? formBand.color : undefined}
                                onPress={() => openMetricSheet('form')}
                            />
                            <RingStat
                                label="Today"
                                score={pulse?.score ?? null}
                                color={pulse && pulse.score != null ? TODAY_STATUS_META[pulse.status].color : undefined}
                                caption="day score"
                                onPress={() => openMetricSheet('today')}
                            />
                            <RingStat
                                label="Goals"
                                score={goalsMomentum ? Math.round(goalsMomentum.pct * 100) : null}
                                color={COLORS.emerald}
                                caption="saved"
                                onPress={() => openMetricSheet('goals')}
                            />
                        </View>

                        <View style={styles.insightCard}>
                            <View style={styles.insightHeadRow}>
                                <View style={[styles.identityEmoji, { backgroundColor: `${meta.color}26` }]}>
                                    <Text style={styles.identityEmojiText}>{meta.emoji}</Text>
                                </View>
                                <View style={styles.flex1}>
                                    <Text style={styles.identityEyebrow}>Your money personality</Text>
                                    <Text style={[styles.identityTitle, { color: meta.color }]}>{meta.label}</Text>
                                </View>
                                <AskAtlas
                                    section="identity"
                                    seed={fill(ATLAS_SEED.identity, { '{archetype}': meta.label })}
                                />
                            </View>
                            <Text style={styles.insightTitle}>
                                {formScore == null ? 'Your score is nearly ready' : MONEY_FORM_HEADLINE[formBandKey]}
                            </Text>
                            {formScore == null && (
                                <Text style={styles.insightBody}>
                                    Refresh your profile to calculate Money Form from your latest habits.
                                </Text>
                            )}
                            <Text style={styles.insightBody}>{summary}</Text>
                            {formScore != null && (
                                <View style={styles.confidenceRow}>
                                    <View style={styles.confidenceChip}>
                                        <Text style={styles.confidenceText}>{confidenceLabel}</Text>
                                    </View>
                                </View>
                            )}
                        </View>

                        {pulse && (
                            <View style={styles.card}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>{"Today's spending"}</Text>
                                    <AskAtlas section="today" seed={todaySeed!} />
                                </View>
                                {pulse.pctUsed != null && (
                                    <View style={styles.pillarTrack}>
                                        <View
                                            style={[
                                                styles.pillarFill,
                                                {
                                                    width: `${Math.min(100, pulse.pctUsed * 100)}%`,
                                                    backgroundColor: TODAY_STATUS_META[pulse.status].color,
                                                },
                                            ]}
                                        />
                                    </View>
                                )}
                                <View style={styles.todayStatusRow}>
                                    <Text style={[styles.todaySubcopy, styles.flex1]}>
                                        {pulse.reference === 'allowance'
                                            ? fill(TODAY_SUBCOPY.allowance, {
                                                '{spent}': money(cs, pulse.spent),
                                                '{remaining}': money(cs, pulse.remaining ?? 0),
                                            })
                                            : pulse.reference === 'typical'
                                                ? fill(TODAY_SUBCOPY.typical, {
                                                    '{spent}': money(cs, pulse.spent),
                                                    '{typical}': money(cs, typicalDailyFromBaselines(baselines)),
                                                })
                                                : fill(TODAY_SUBCOPY.none, { '{spent}': money(cs, pulse.spent) })}
                                    </Text>
                                    {/* No reference → no verdict; a green "On track"
                                        pill with nothing to judge against would overclaim. */}
                                    {pulse.score != null && (
                                        <View style={[styles.todayStatusPill, { backgroundColor: `${TODAY_STATUS_META[pulse.status].color}26` }]}>
                                            <Text style={[styles.todayStatusPillText, { color: TODAY_STATUS_META[pulse.status].color }]}>
                                                {translateUiString(TODAY_STATUS_META[pulse.status].label)}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            </View>
                        )}

                        {formScore != null && (
                        <View style={styles.card}>
                            <View style={styles.cardTitleRow}>
                                <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>What shapes your Money Form</Text>
                                <AskAtlas
                                    section="pillars"
                                    seed={fill(ATLAS_SEED.pillars, {
                                        '{savings}': pillarSeedToken(pillars[0].value),
                                        '{stability}': pillarSeedToken(pillars[1].value),
                                        '{control}': pillarSeedToken(pillars[2].value),
                                    })}
                                />
                            </View>
                            {pillars.map((pillar) => (
                                <View
                                    key={pillar.key}
                                    style={styles.pillarRow}
                                    accessible
                                    accessibilityLabel={`${translateUiString(pillar.label)}. ${pillar.value == null ? translateUiString(pillar.missing) : `${Math.round(pillar.value)} / 100`}. ${translateUiString(pillar.description)}`}
                                >
                                    <View style={styles.pillarTop}>
                                        <View style={styles.flex1}>
                                            <Text style={styles.pillarLabel}>{pillar.label}</Text>
                                            <Text style={styles.pillarDescription}>{pillar.description}</Text>
                                        </View>
                                        <Text style={[styles.pillarValue, pillar.value == null && styles.pillarValueMissing]}>
                                            {pillar.value == null ? pillar.missing : Math.round(pillar.value)}
                                        </Text>
                                    </View>
                                    {pillar.value != null && (
                                        <View style={styles.pillarTrack}>
                                            <View
                                                style={[
                                                    styles.pillarFill,
                                                    {
                                                        width: `${Math.round(pillar.value)}%`,
                                                        backgroundColor: MONEY_FORM_BAND_META[moneyFormBand(pillar.value)].color,
                                                    },
                                                ]}
                                            />
                                        </View>
                                    )}
                                </View>
                            ))}
                        </View>
                        )}

                        {drift.length > 0 && (
                            <View style={styles.card}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>What&apos;s changed this month</Text>
                                    <AskAtlas
                                        section="drift"
                                        seed={fill(ATLAS_SEED.drift, {
                                            '{changes}': drift.slice(0, 2).map(driftMessageText).join('; '),
                                        })}
                                    />
                                </View>
                                {drift.map((d) => (
                                    <View key={d.id} style={styles.driftRow}>
                                        {d.direction === 'up' ? (
                                            <TrendingUp size={16} color={d.severity === 'high' ? COLORS.rose : COLORS.amber} />
                                        ) : (
                                            <TrendingDown size={16} color={COLORS.emerald} />
                                        )}
                                        <Text style={styles.driftMsg}>{driftMessageText(d)}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* Overspend triggers */}
                        {triggers.length > 0 && (
                            <View style={styles.card}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>What trips up your budget</Text>
                                    <AskAtlas
                                        section="triggers"
                                        seed={fill(ATLAS_SEED.triggers, { '{trigger}': triggers[0].label })}
                                    />
                                </View>
                                {triggers.map((t, i) => (
                                    <View key={`${t.type}-${i}`} style={styles.triggerRow}>
                                        <View style={styles.triggerDot} />
                                        <View style={styles.flex1}>
                                            <Text style={styles.triggerLabel}>{t.label}</Text>
                                            <Text style={styles.triggerDetail}>{t.detail}</Text>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        {goalsMomentum && (
                            <View style={styles.card}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>Your goals</Text>
                                    <AskAtlas section="goals" seed={goalsSeed!} />
                                </View>
                                {goalsMomentum.topGoal && (
                                    <View style={styles.goalTopRow}>
                                        <Text style={styles.goalTopEmoji}>{goalsMomentum.topGoal.emoji}</Text>
                                        <View style={styles.flex1}>
                                            <Text style={styles.goalTopName} numberOfLines={1}>{goalsMomentum.topGoal.name}</Text>
                                            <View style={styles.pillarTrack}>
                                                <View
                                                    style={[
                                                        styles.pillarFill,
                                                        {
                                                            width: `${Math.round(goalsMomentum.topGoal.pct * 100)}%`,
                                                            backgroundColor: COLORS.emerald,
                                                        },
                                                    ]}
                                                />
                                            </View>
                                        </View>
                                        <Text style={styles.goalTopPct}>{Math.round(goalsMomentum.topGoal.pct * 100)}%</Text>
                                    </View>
                                )}
                                <Text style={styles.goalsSummary}>
                                    {fill(GOALS_SUMMARY_TEMPLATE, {
                                        '{saved}': money(cs, goalsMomentum.totalSaved),
                                        '{target}': money(cs, goalsMomentum.totalTarget),
                                        '{n}': String(goalsMomentum.activeCount),
                                    })}
                                    {goalsMomentum.otherCurrencyCount > 0
                                        ? fill(GOALS_SUMMARY_OTHER_CURRENCY_TEMPLATE, {
                                            '{n}': String(goalsMomentum.otherCurrencyCount),
                                        })
                                        : ''}
                                </Text>
                            </View>
                        )}

                        {baselines.length > 0 && (
                            <View style={styles.card}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>Your usual monthly spend</Text>
                                    <AskAtlas
                                        section="baselines"
                                        seed={fill(ATLAS_SEED.baselines, {
                                            '{categories}': baselines.slice(0, 3)
                                                .map((b) => `${b.category} ${money(cs, b.mean_monthly)}/mo`)
                                                .join(', '),
                                        })}
                                    />
                                </View>
                                {displayedBaselines.map((b) => (
                                    <View key={b.category} style={styles.baselineRow}>
                                        <Text style={styles.baselineCat} numberOfLines={1}>
                                            {b.category}
                                        </Text>
                                        <View style={styles.baselineRight}>
                                            <Text style={styles.baselineAmt}>{money(cs, b.mean_monthly)}/mo</Text>
                                            <View style={styles.trendWrap}>
                                                <TrendIcon trend={b.trend} />
                                                {b.trend !== 'flat' && (
                                                    <Text
                                                        style={[
                                                            styles.trendPct,
                                                            { color: b.trend === 'up' ? COLORS.rose : COLORS.emerald },
                                                        ]}
                                                    >
                                                        {Math.abs(Math.round(b.trend_pct))}%
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    </View>
                                ))}
                                {baselines.length > 5 && (
                                    <Pressable
                                        style={styles.showAllButton}
                                        onPress={() => setShowAllBaselines((shown) => !shown)}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString(showAllBaselines ? 'Show less' : 'Show all')}
                                        accessibilityState={{ expanded: showAllBaselines }}
                                    >
                                        <Text style={styles.showAllText}>{showAllBaselines ? 'Show less' : 'Show all'}</Text>
                                        {showAllBaselines
                                            ? <ChevronUp size={16} color={COLORS.emerald} />
                                            : <ChevronDown size={16} color={COLORS.emerald} />}
                                    </Pressable>
                                )}
                            </View>
                        )}

                    </>
                )}

                {!isLearning && (
                    <>
                        <View style={styles.card}>
                            <Pressable
                                style={styles.collapsibleHeader}
                                onPress={() => setShowHowStashHelps((shown) => !shown)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('How Stash helps')}
                                accessibilityState={{ expanded: showHowStashHelps }}
                            >
                                <View style={styles.flex1}>
                                    <Text style={styles.collapsibleTitle}>How Stash helps</Text>
                                    <Text style={styles.collapsibleSubtitle}>The nudges behind your healthier habits</Text>
                                </View>
                                {showHowStashHelps
                                    ? <ChevronUp size={18} color={COLORS.textMuted} />
                                    : <ChevronDown size={18} color={COLORS.textMuted} />}
                            </Pressable>
                            {showHowStashHelps && (
                                <View style={styles.collapsibleBody}>
                                    <Text style={styles.reinforceIntro}>
                                        Good money habits cost effort, so your brain resists them. Stash leans on three
                                        nudges from behavioural science — here&apos;s how they&apos;re showing up for you.
                                    </Text>
                                    {reinforcements.map((r) => {
                                        const e = REINFORCEMENT_EXPLAINERS[r.type];
                                        return (
                                            <View key={r.type} style={styles.reinforceRow}>
                                                <View style={[styles.reinforceDot, { backgroundColor: r.accent }]} />
                                                <View style={styles.flex1}>
                                                    <Text style={[styles.reinforceLabel, { color: r.accent }]}>{r.label}</Text>
                                                    <Text style={styles.reinforcePrinciple}>{e.principle}</Text>
                                                    <View style={[styles.reinforceExample, { borderLeftColor: r.accent }]}>
                                                        <Text
                                                            style={[
                                                                styles.reinforceTag,
                                                                r.active ? styles.reinforceTagLive : styles.reinforceTagExample,
                                                            ]}
                                                        >
                                                            {r.active ? 'YOU, NOW' : 'EXAMPLE'}
                                                        </Text>
                                                        <Text style={styles.reinforceExampleText}>{r.headline}</Text>
                                                    </View>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>

                        <Text style={styles.footnote}>
                            Based on {personality!.data_points} transactions
                            {personality!.months_observed > 0
                                ? ` over ${personality!.months_observed} month${personality!.months_observed === 1 ? '' : 's'}`
                                : ''}
                            . Updates automatically as you spend.{'\n'}
                            Educational insight from your Stash activity. Not financial advice.
                        </Text>
                    </>
                )}

                <View style={{ height: 28 }} />
            </ScrollView>

            <MoneyMetricSheet
                insight={openInsight}
                onClose={() => setOpenMetric(null)}
                onAnalyse={(insight) => {
                    setOpenMetric(null);
                    Analytics.moneyFormAtlasDeepDive({ section: insight.key });
                    router.push(`/assistant/atlas?ask=${encodeURIComponent(insight.atlasSeed)}`);
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    headerSide: { width: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { flex: 1, color: COLORS.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
    fullBleed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
    loadingText: { color: COLORS.textMuted, fontSize: 14 },
    scroll: { flex: 1 },
    scrollInner: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
    flex1: { flex: 1 },
    heroCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 20,
        padding: 22,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
        alignItems: 'center',
    },
    heroEmoji: {
        width: 64,
        height: 64,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    heroEmojiText: { fontSize: 32 },
    heroEyebrow: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    // WHOOP-style hero: rings straight on the background, labels underneath.
    ringsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginTop: 6,
        marginBottom: 18,
        paddingHorizontal: 2,
    },
    ringStat: { alignItems: 'center', gap: 8 },
    ringLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    ringLabel: {
        color: '#D1D5DB',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.2,
        textTransform: 'uppercase',
    },
    // The coaching card under the rings ("Reaching Optimal Strain" analog).
    insightCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 20,
        padding: 18,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
        gap: 10,
    },
    insightHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    insightTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800', lineHeight: 23 },
    insightBody: { color: COLORS.text, fontSize: 14, lineHeight: 21 },
    confidenceChip: {
        backgroundColor: 'rgba(255,255,255,0.07)',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
        marginTop: 2,
    },
    confidenceText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
    confidenceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    // Reusable card title row: title flex-fills, AskAtlas pill sits right-aligned.
    cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
    sectionTitleInRow: { flex: 1, marginBottom: 0 },
    askAtlasPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: 'rgba(16,185,129,0.1)',
    },
    askAtlasText: { color: COLORS.emerald, fontSize: 12, fontWeight: '600' },
    // "Today's spending" card
    todayStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
    todayStatusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
    todayStatusPillText: { fontSize: 12, fontWeight: '700' },
    todaySubcopy: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
    // "Your goals" card
    goalTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
    goalTopEmoji: { fontSize: 22 },
    goalTopName: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginBottom: 6 },
    goalTopPct: { color: COLORS.text, fontSize: 13, fontWeight: '700', minWidth: 36, textAlign: 'right' },
    goalsSummary: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
    identityEmoji: {
        width: 48,
        height: 48,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    identityEmojiText: { fontSize: 25 },
    identityEyebrow: {
        color: COLORS.textMuted,
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
    },
    identityTitle: { fontSize: 20, fontWeight: '800', marginTop: 3 },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    learnTitle: { color: COLORS.text, fontSize: 20, fontWeight: '800', marginTop: 8, marginBottom: 8 },
    learnBody: { color: COLORS.textMuted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
    sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginBottom: 12 },
    pillarRow: {
        paddingVertical: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
        gap: 9,
    },
    pillarTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    pillarLabel: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
    pillarDescription: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17, marginTop: 2 },
    pillarValue: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
    pillarValueMissing: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600', maxWidth: 76, textAlign: 'right' },
    pillarTrack: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' },
    pillarFill: { height: 5, borderRadius: 3 },
    reinforceIntro: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 12, marginTop: -4 },
    reinforceRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, alignItems: 'flex-start' },
    reinforceDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
    reinforceLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
    reinforcePrinciple: { color: COLORS.text, fontSize: 14, lineHeight: 20, marginTop: 3 },
    reinforceExample: {
        marginTop: 8,
        paddingLeft: 10,
        borderLeftWidth: 2,
        gap: 3,
    },
    reinforceTag: {
        alignSelf: 'flex-start',
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 5,
        overflow: 'hidden',
    },
    reinforceTagLive: { color: COLORS.emerald, backgroundColor: 'rgba(16,185,129,0.15)' },
    reinforceTagExample: { color: COLORS.textMuted, backgroundColor: 'rgba(156,163,175,0.12)' },
    reinforceExampleText: { color: COLORS.text, fontSize: 13, lineHeight: 19, fontWeight: '600' },
    triggerRow: { flexDirection: 'row', gap: 12, paddingVertical: 8, alignItems: 'flex-start' },
    triggerDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.amber,
        marginTop: 5,
    },
    triggerLabel: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
    triggerDetail: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, marginTop: 2 },
    driftRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
    driftMsg: { flex: 1, color: COLORS.text, fontSize: 14, lineHeight: 20 },
    baselineRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
        gap: 12,
    },
    baselineCat: { color: COLORS.text, fontSize: 14, flex: 1 },
    baselineRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    baselineAmt: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    trendWrap: { flexDirection: 'row', alignItems: 'center', gap: 3, minWidth: 48, justifyContent: 'flex-end' },
    trendPct: { fontSize: 12, fontWeight: '700' },
    showAllButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingTop: 12,
        marginTop: 2,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    showAllText: { color: COLORS.emerald, fontSize: 13, fontWeight: '700' },
    collapsibleHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    collapsibleTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
    collapsibleSubtitle: { color: COLORS.textMuted, fontSize: 12, marginTop: 3 },
    collapsibleBody: {
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    footnote: {
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 18,
        textAlign: 'center',
        marginTop: 4,
        marginBottom: 8,
    },
});
