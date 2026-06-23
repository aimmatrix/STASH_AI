// components/AIAuditCarousel.tsx
//
// The Strategic Audit surface: a scored financial-health hero (SVG ring that
// sweeps to the score on mount, soft emerald-family glow behind it) above a
// horizontal deck of severity-coded insight cards. Each card leads with a real
// figure, explains it, and ends with one concrete action.
//
// Design notes: the screen header already says "Strategic Audit", so this
// component stays quiet — a small eyebrow label inside the hero, app-standard
// surfaces (#1F2937 on #111827), severity expressed by a thin rail + dot label
// only, metric kept white so the accent colors never shout.

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedProps,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { resolveInsightAction } from '../lib/insightActions';
import { useInsightAction } from '../hooks/useInsightAction';
import { translateUiString } from '../lib/i18n/translationStore';
import type { AIAudit, AIInsight, InsightSeverity } from '../lib/gemini_v2';

const { width } = Dimensions.get('window');
const CARD_WIDTH = Math.min(width * 0.8, 340);
const CARD_GAP = 12;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// ── Severity palette ─────────────────────────────────────────────────────────
const SEV: Record<InsightSeverity, { color: string; label: string }> = {
    good: { color: '#10B981', label: 'On track' },
    watch: { color: '#F59E0B', label: 'Watch' },
    risk: { color: '#EF4444', label: 'Act now' },
};
const sevOf = (s?: InsightSeverity) => (s ? SEV[s] : SEV.watch);

// Score → emerald/amber/red ramp + word grade fallback.
function scoreColor(score: number): string {
    if (score >= 75) return '#10B981';
    if (score >= 50) return '#F59E0B';
    return '#EF4444';
}
function scoreGrade(score: number): string {
    if (score >= 85) return 'Excellent';
    if (score >= 70) return 'Strong';
    if (score >= 50) return 'Steady';
    if (score >= 30) return 'Fragile';
    return 'At Risk';
}

// ── Score ring hero ──────────────────────────────────────────────────────────
const RING_SIZE = 124;
const STROKE = 10;
const R = (RING_SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

const ScoreRing = memo(function ScoreRing({
    score,
    grade,
    headline,
}: {
    score: number;
    grade: string | null;
    headline: string | null;
}) {
    const progress = useSharedValue(0);
    const [display, setDisplay] = useState(0);
    const color = scoreColor(score);

    useEffect(() => {
        progress.value = withTiming(score / 100, { duration: 1100, easing: Easing.out(Easing.cubic) });
        // Count the number up on the JS side in step with the sweep.
        const start = Date.now();
        const id = setInterval(() => {
            const t = Math.min(1, (Date.now() - start) / 1100);
            const eased = 1 - Math.pow(1 - t, 3);
            setDisplay(Math.round(eased * score));
            if (t >= 1) clearInterval(id);
        }, 32);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [score]);

    const animatedProps = useAnimatedProps(() => ({
        strokeDashoffset: CIRC * (1 - progress.value),
    }));

    return (
        <View style={styles.hero}>
            <Text style={styles.eyebrow}>FINANCIAL HEALTH · LAST 30 DAYS</Text>
            <View style={styles.heroRow}>
                <View style={styles.ringWrap}>
                    <Svg width={RING_SIZE} height={RING_SIZE}>
                        <Defs>
                            <RadialGradient id="auditGlow" cx="50%" cy="50%" r="50%">
                                <Stop offset="0%" stopColor={color} stopOpacity={0.22} />
                                <Stop offset="70%" stopColor={color} stopOpacity={0.06} />
                                <Stop offset="100%" stopColor={color} stopOpacity={0} />
                            </RadialGradient>
                        </Defs>
                        {/* Soft glow plate behind the ring */}
                        <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_SIZE / 2} fill="url(#auditGlow)" />
                        <Circle
                            cx={RING_SIZE / 2}
                            cy={RING_SIZE / 2}
                            r={R}
                            stroke="rgba(255,255,255,0.07)"
                            strokeWidth={STROKE}
                            fill="none"
                        />
                        <AnimatedCircle
                            cx={RING_SIZE / 2}
                            cy={RING_SIZE / 2}
                            r={R}
                            stroke={color}
                            strokeWidth={STROKE}
                            strokeLinecap="round"
                            fill="none"
                            strokeDasharray={CIRC}
                            animatedProps={animatedProps}
                            // Start the sweep at 12 o'clock.
                            transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
                        />
                    </Svg>
                    <View style={styles.ringCenter} pointerEvents="none">
                        <Text style={styles.scoreNum}>{display}</Text>
                        <Text style={styles.scoreOutOf}>of 100</Text>
                    </View>
                </View>

                <View style={styles.heroText}>
                    <Text style={[styles.gradeWord, { color }]}>{grade || scoreGrade(score)}</Text>
                    <Text style={styles.heroHeadline}>
                        {headline || 'Your financial health for the last 30 days.'}
                    </Text>
                </View>
            </View>
        </View>
    );
});

// ── Insight card ─────────────────────────────────────────────────────────────
const InsightCard = memo(function InsightCard({
    item,
    onAction,
}: {
    item: AIInsight;
    onAction: (item: AIInsight) => void;
}) {
    const sev = sevOf(item.severity);
    const resolved = resolveInsightAction(item);
    const actionLabel = translateUiString(item.action && item.action.trim() ? item.action.trim() : resolved.label);

    return (
        <View style={styles.cardOuter}>
            <View style={styles.card}>
                <View style={[styles.rail, { backgroundColor: sev.color }]} />
                <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
                        <View style={styles.sevWrap}>
                            <View style={[styles.sevDot, { backgroundColor: sev.color }]} />
                            <Text style={[styles.sevText, { color: sev.color }]}>{sev.label}</Text>
                        </View>
                    </View>

                    {item.metric ? (
                        <Text style={styles.cardMetric} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                            {item.metric}
                        </Text>
                    ) : null}
                    <Text style={styles.cardSummary} numberOfLines={4}>{item.summary}</Text>

                    <Pressable
                        style={styles.actionRow}
                        onPress={() => onAction(item)}
                        accessibilityRole="button"
                        accessibilityLabel={actionLabel}
                        hitSlop={6}
                    >
                        <Text style={[styles.actionArrow, { color: sev.color }]}>→</Text>
                        <Text style={styles.actionText} numberOfLines={2}>{actionLabel}</Text>
                        <Text style={[styles.actionChevron, { color: sev.color }]}>›</Text>
                    </Pressable>
                </View>
            </View>
        </View>
    );
});

export interface AIAuditCarouselProps {
    /** New scored shape. */
    audit?: AIAudit | null;
    /** Back-compat: a bare insight array still renders the deck (no hero). */
    audits?: AIInsight[];
}

function AIAuditCarousel({ audit, audits }: AIAuditCarouselProps) {
    const insights = audit?.insights ?? audits ?? [];
    const score = audit?.score ?? null;
    const [currentIndex, setCurrentIndex] = useState(0);

    const dispatch = useInsightAction();
    const handleAction = useCallback(
        (item: AIInsight) => {
            const action = resolveInsightAction(item);
            dispatch(action, 'audit_insight');
        },
        [dispatch],
    );

    const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
        if (viewableItems.length > 0 && viewableItems[0].index != null) {
            setCurrentIndex(viewableItems[0].index);
        }
    }).current;
    const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;
    const renderItem = useCallback(
        ({ item }: { item: AIInsight }) => <InsightCard item={item} onAction={handleAction} />,
        [handleAction],
    );

    if (insights.length === 0 && score === null) return null;

    return (
        <View style={styles.container}>
            {score !== null && (
                <ScoreRing score={score} grade={audit?.grade ?? null} headline={audit?.headline ?? null} />
            )}

            {insights.length > 0 && (
                <FlatList
                    data={insights}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    snapToInterval={CARD_WIDTH + CARD_GAP}
                    snapToAlignment="start"
                    decelerationRate="fast"
                    contentContainerStyle={styles.deck}
                    onViewableItemsChanged={onViewableItemsChanged}
                    viewabilityConfig={viewabilityConfig}
                />
            )}

            {insights.length > 1 && (
                <View style={styles.dots}>
                    {insights.map((_, i) => (
                        <View key={i} style={[styles.dot, currentIndex === i ? styles.dotActive : styles.dotIdle]} />
                    ))}
                </View>
            )}
        </View>
    );
}

export default memo(AIAuditCarousel);

const styles = StyleSheet.create({
    container: { marginVertical: 8 },

    // Hero
    hero: {
        backgroundColor: '#1F2937',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        paddingVertical: 18,
        paddingHorizontal: 20,
        marginBottom: 16,
        gap: 14,
    },
    eyebrow: {
        fontSize: 10,
        letterSpacing: 1.2,
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
    ringWrap: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
    ringCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    scoreNum: {
        fontSize: 36,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
        lineHeight: 40,
    },
    scoreOutOf: { fontSize: 11, color: '#6B7280', fontFamily: 'Inter_500Medium', fontWeight: '500', marginTop: -1 },
    heroText: { flex: 1, gap: 6 },
    gradeWord: { fontSize: 22, fontWeight: '700', fontFamily: 'Inter_700Bold', letterSpacing: -0.4 },
    heroHeadline: { fontSize: 14, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 20 },

    // Deck
    deck: { paddingHorizontal: 2, paddingVertical: 2 },
    cardOuter: { width: CARD_WIDTH, marginRight: CARD_GAP },
    card: {
        flexDirection: 'row',
        backgroundColor: '#1F2937',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#374151',
        overflow: 'hidden',
        minHeight: 188,
    },
    rail: { width: 3 },
    cardBody: { flex: 1, padding: 18, gap: 8 },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    cardTitle: {
        flex: 1,
        fontSize: 11,
        letterSpacing: 1,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    sevWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    sevDot: { width: 6, height: 6, borderRadius: 3 },
    sevText: { fontSize: 11, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    cardMetric: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.6,
    },
    cardSummary: { fontSize: 13.5, color: '#9CA3AF', lineHeight: 20, fontFamily: 'Inter_400Regular' },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        marginTop: 'auto',
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
    },
    actionArrow: { fontSize: 14, fontWeight: '700', fontFamily: 'Inter_700Bold', lineHeight: 19 },
    actionText: {
        flex: 1,
        fontSize: 13,
        color: '#E5E7EB',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 19,
    },
    actionChevron: {
        fontSize: 18,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 19,
        opacity: 0.7,
    },

    // Dots
    dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 12, gap: 6 },
    dot: { height: 6, borderRadius: 3 },
    dotActive: { width: 20, backgroundColor: '#10B981' },
    dotIdle: { width: 6, backgroundColor: '#374151' },
});
