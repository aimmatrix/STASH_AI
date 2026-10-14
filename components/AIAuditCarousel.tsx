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

import React, { memo, useCallback, useRef, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { ScoreRing } from './ScoreRing';
import { buildInsightDiscussion, renderInsightAskSeed, resolveInsightAction } from '../lib/insightActions';
import { useInsightAction } from '../hooks/useInsightAction';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import type { AIAudit, AIInsight, InsightSeverity } from '../lib/gemini_v2';
import { gradeForScore, type AuditBreakdownRow, type AuditComponentKey } from '../lib/auditFacts';

const { width } = Dimensions.get('window');
const CARD_WIDTH = Math.min(width * 0.8, 340);
const CARD_GAP = 12;

// ── Severity palette ─────────────────────────────────────────────────────────
const SEV: Record<InsightSeverity, { color: string; label: string }> = {
    good: { color: '#10B981', label: 'On track' },
    watch: { color: '#F59E0B', label: 'Heads up' },
    risk: { color: '#EF4444', label: 'Act now' },
};
const sevOf = (s?: InsightSeverity) => (s ? SEV[s] : SEV.watch);

// Grade → emerald/amber/red (the grade bands live in lib/auditFacts.ts).
function scoreColor(score: number): string {
    const grade = gradeForScore(score);
    if (grade === 'Excellent' || grade === 'Strong') return '#10B981';
    if (grade === 'At Risk') return '#EF4444';
    return '#F59E0B';
}

// The four parts of the score, in the words a person uses for them.
const COMPONENT_LABEL: Record<AuditComponentKey, string> = {
    savings: 'Savings',
    budget: 'Budget',
    runway: 'Cash runway',
    commitments: 'Subscriptions',
};

function barColor(points: number, max: number): string {
    const share = max > 0 ? points / max : 0;
    if (share >= 0.7) return '#10B981';
    if (share >= 0.4) return '#F59E0B';
    return '#EF4444';
}

// ── Score ring hero ──────────────────────────────────────────────────────────
const AuditScoreHero = memo(function AuditScoreHero({
    score,
    grade,
    headline,
    breakdown,
}: {
    score: number;
    grade: string | null;
    headline: string | null;
    breakdown: AuditBreakdownRow[] | null;
}) {
    const color = scoreColor(score);

    return (
        <View style={styles.hero}>
            <Text style={styles.eyebrow}>FINANCIAL HEALTH · LAST 30 DAYS</Text>
            <View style={styles.heroRow}>
                <ScoreRing
                    score={score}
                    color={color}
                    accessibilityLabel={translateUiString('Financial health score')}
                />

                <View style={styles.heroText}>
                    <Text style={[styles.gradeWord, { color }]}>{translateUiString(grade || gradeForScore(score))}</Text>
                    <Text style={styles.heroHeadline}>
                        {headline || 'Your financial health for the last 30 days.'}
                    </Text>
                </View>
            </View>

            {breakdown && breakdown.length > 0 ? (
                <View style={styles.breakdown}>
                    {breakdown.map((row) => (
                        <View key={row.key} style={styles.breakRow}>
                            <View style={styles.breakTop}>
                                <Text style={styles.breakLabel}>{translateUiString(COMPONENT_LABEL[row.key])}</Text>
                                <Text style={styles.breakPoints}>{`${row.points}/${row.max}`}</Text>
                            </View>
                            <View style={styles.barTrack}>
                                <View
                                    style={[
                                        styles.barFill,
                                        {
                                            width: `${Math.round((row.max > 0 ? row.points / row.max : 0) * 100)}%`,
                                            backgroundColor: barColor(row.points, row.max),
                                        },
                                    ]}
                                />
                            </View>
                            <Text style={styles.breakNote}>{fillTokens(translateUiString(row.template), row.vars)}</Text>
                        </View>
                    ))}
                </View>
            ) : null}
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
    const advice = item.action && item.action.trim() ? item.action.trim() : '';
    // A concrete in-app place (subscriptions, auto-save, a complaint) makes the
    // advice line itself the button. Otherwise the advice is just words, and the
    // one thing to tap is a plainly-labelled way to talk it through with Atlas:
    // a button reading "Cancel Netflix" that opens a chat would be a lie.
    const goesSomewhere = resolved.type !== 'ask_atlas';
    const actionLabel = translateUiString(goesSomewhere && advice ? advice : goesSomewhere ? resolved.label : 'Ask Atlas about this');

    return (
        <View style={styles.cardOuter}>
            <View style={styles.card}>
                <View style={[styles.rail, { backgroundColor: sev.color }]} />
                <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
                        <View style={styles.sevWrap}>
                            <View style={[styles.sevDot, { backgroundColor: sev.color }]} />
                            <Text style={[styles.sevText, { color: sev.color }]}>{translateUiString(sev.label)}</Text>
                        </View>
                    </View>

                    {item.metric ? (
                        <Text style={styles.cardMetric} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                            {item.metric}
                        </Text>
                    ) : null}
                    <Text style={styles.cardSummary} numberOfLines={4}>{item.summary}</Text>

                    {!goesSomewhere && advice ? (
                        <View style={styles.adviceRow}>
                            <Text style={[styles.actionArrow, { color: sev.color }]}>→</Text>
                            <Text style={styles.actionText} numberOfLines={2}>{advice}</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={styles.actionRow}
                        onPress={() => onAction(item)}
                        accessibilityRole="button"
                        accessibilityLabel={actionLabel}
                        hitSlop={6}
                    >
                        {goesSomewhere ? <Text style={[styles.actionArrow, { color: sev.color }]}>→</Text> : null}
                        <Text style={goesSomewhere ? styles.actionText : styles.askText} numberOfLines={2}>{actionLabel}</Text>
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
    /** The four parts of the score with their notes, shown under the ring. */
    breakdown?: AuditBreakdownRow[] | null;
}

function AIAuditCarousel({ audit, audits, breakdown }: AIAuditCarouselProps) {
    const insights = audit?.insights ?? audits ?? [];
    const score = audit?.score ?? null;
    const [currentIndex, setCurrentIndex] = useState(0);

    const dispatch = useInsightAction();
    const handleAction = useCallback(
        (item: AIInsight) => {
            const action = resolveInsightAction(item);
            if (action.type !== 'ask_atlas') {
                dispatch(action, 'audit_insight');
                return;
            }
            // Localized seed + localized wrapper; the template fields are dropped so the
            // hook sends this finished text instead of re-rendering the bare seed.
            const seed = renderInsightAskSeed(action, translateUiString);
            const { askTemplate: _t, askVars: _v, ...rest } = action;
            dispatch({ ...rest, askSeed: buildInsightDiscussion(item, seed, translateUiString) }, 'audit_insight');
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
                <AuditScoreHero score={score} grade={audit?.grade ?? null} headline={audit?.headline ?? null} breakdown={breakdown ?? null} />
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
    heroText: { flex: 1, gap: 6 },
    gradeWord: { fontSize: 22, fontWeight: '700', fontFamily: 'Inter_700Bold', letterSpacing: -0.4 },
    heroHeadline: { fontSize: 14, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 20 },

    breakdown: { gap: 14, paddingTop: 4, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
    breakRow: { gap: 6, paddingTop: 10 },
    breakTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    breakLabel: { fontSize: 13, color: '#E5E7EB', fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    breakPoints: { fontSize: 13, color: '#9CA3AF', fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    barTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
    barFill: { height: 6, borderRadius: 3 },
    breakNote: { fontSize: 12.5, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 18 },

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
    adviceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    askText: {
        flex: 1,
        fontSize: 12.5,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 19,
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
