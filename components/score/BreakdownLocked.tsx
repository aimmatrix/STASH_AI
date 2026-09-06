// components/score/BreakdownLocked.tsx
//
// The Pro-gated breakdown — "Spending Score - Part 1 Locked", component
// `BreakdownLocked`, Direction B (word-shaped). Replaces five identical grey
// bars with a 🔒 emoji on each.
//
// The argument, so nobody optimises it back:
//
//   · WHAT SHIPPED BEFORE read as "content failed to load", not "content is
//     waiting for you". Nobody has ever wanted to buy a grey bar.
//   · Direction B veils each row with ONE BAR PER WORD, sized from the real
//     string. So the geometry is a function of the shipping copy: a row that
//     says "2 duplicate subscriptions detected — you may be paying twice for
//     the same thing." looks like that sentence, at three lines, with a long
//     word where the long word is. It is a shape, never a cipher — segments
//     carry word LENGTH only, quantised, capped at 3 lines.
//   · The give-away row is hoisted OUT of the list into its own card above the
//     boundary, so it reads as a gift rather than as the first row of a
//     partially-veiled group. One true readable sentence about their own money
//     is what makes the other eight believable.
//   · ONE lock mark, once, on the hairline between what we gave and what we
//     withheld. Never per row, never an emoji.
//   · Group headers stay FULLY LEGIBLE while their rows are veiled. Telling
//     someone the categories of what's hidden sells better than hiding the
//     categories too.
//   · The unlock is not a footer button competing with "Finish setup" — it is
//     the last row of this list, inside the card, directly under the sentence
//     that names the money. Two filled buttons are fine at different altitudes:
//     one is content on a card, one is chrome on the canvas.
//
// RN constraints honoured: no backdrop-filter, no live blur of live text. The
// veil is solid bars; the softening at the bottom is a two-stop, single-axis
// expo-linear-gradient over an opaque card colour.

import React, { memo, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, ArrowUpRight, Check, ChevronRight, Lock } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { translateUiString } from '../../lib/i18n/translationStore';
import { useProStatus } from '../../context/ProStatusContext';
import { Analytics } from '../../lib/analytics';
import {
    SCORE_AMBER_FILL,
    SCORE_AMBER_MARK,
    SCORE_EMERALD_MARK,
    SCORE_EMERALD_PILL,
    SCORE_HAIRLINE,
    SCORE_ROW_RULE,
    SCORE_STEPS_MARK,
    SCORE_SURFACE,
    SCORE_TEXT_MUTED,
    SCORE_TEXT_PRIMARY,
    SCORE_TEXT_SECONDARY,
    SCORE_VEIL_BAR,
} from './ScoreBlock';

export type BreakdownGroupKey = 'well' | 'watch' | 'steps';

export interface BreakdownGroup {
    key: BreakdownGroupKey;
    /** "Doing well" / "Watch out" / "Next steps", already localised. */
    label: string;
    /** The real strings. Veiled here; rendered verbatim by BreakdownUnlocked. */
    rows: string[];
}

/** Word-shape metrics, from the port spec. Changing these changes the veil. */
const CHAR_W = 6.15;
const SPACE_W = 5;
const MIN_SEG = 11;
const MAX_LINES = 3;
const SEG_HEIGHT = 9;
const SEG_RADIUS = 4;
const SEG_GAP = 5;
const LINE_GAP = 11;
const ICON_COL = 20;
const ICON_GAP = 10;
const CARD_PAD = 16;
const FADE_HEIGHT = 170;
/** Row-depth opacity ramp — the list recedes rather than stopping dead. */
const ROW_OPACITY = [1, 0.74, 0.54, 0.44];

const GROUP_PALETTE: Record<BreakdownGroupKey, { mark: string; tint: string }> = {
    well: { mark: SCORE_EMERALD_MARK, tint: 'rgba(52,211,153,0.20)' },
    watch: { mark: SCORE_AMBER_MARK, tint: 'rgba(251,191,36,0.20)' },
    steps: { mark: SCORE_STEPS_MARK, tint: 'rgba(147,164,187,0.20)' },
};

/**
 * Greedy word wrap in PIXELS, not characters — the same wrap the real text
 * would take, so the veil and the unlocked row occupy the same block.
 * Overflow past MAX_LINES is dropped rather than compressed: three lines of
 * shape is a sentence, five is a paragraph the row does not have room for.
 */
function wordShape(text: string, budget: number): number[][] {
    const lines: number[][] = [[]];
    let used = 0;
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
        const width = Math.max(MIN_SEG, word.length * CHAR_W);
        if (used > 0 && used + SPACE_W + width > budget) {
            if (lines.length >= MAX_LINES) break;
            lines.push([]);
            used = 0;
        }
        lines[lines.length - 1].push(width);
        used += (used > 0 ? SPACE_W : 0) + width;
    }
    return lines.filter((line) => line.length > 0);
}

const GroupMark = memo(function GroupMark({ groupKey, size }: { groupKey: BreakdownGroupKey; size: number }) {
    const color = GROUP_PALETTE[groupKey].mark;
    if (groupKey === 'watch') return <AlertTriangle size={size} color={color} strokeWidth={1.8} />;
    if (groupKey === 'steps') return <ArrowUpRight size={size} color={color} strokeWidth={1.7} />;
    return <Check size={size} color={color} strokeWidth={2} />;
});

const VeiledRow = memo(function VeiledRow({
    groupKey,
    index,
    text,
    budget,
}: {
    groupKey: BreakdownGroupKey;
    index: number;
    text: string;
    budget: number;
}) {
    const palette = GROUP_PALETTE[groupKey];
    const lines = useMemo(() => wordShape(text, budget), [text, budget]);

    return (
        <View style={[styles.veiledRow, { opacity: ROW_OPACITY[Math.min(index, ROW_OPACITY.length - 1)] }]}>
            <View style={styles.veiledIconCol}>
                {groupKey === 'steps' ? (
                    // Next steps has no colour of its own — a fourth hue would
                    // fight emerald and amber — so it is marked structurally.
                    <Text style={styles.veiledNumber}>{String(index + 1)}</Text>
                ) : (
                    <View style={[styles.veiledDot, { backgroundColor: palette.tint }]} />
                )}
            </View>
            <View style={styles.veiledLines}>
                {lines.map((segments, lineIdx) => (
                    <View key={lineIdx} style={styles.veiledLine}>
                        {segments.map((width, segIdx) => (
                            <View
                                key={segIdx}
                                style={[
                                    styles.veiledSegment,
                                    {
                                        width,
                                        // First line carries the group's colour;
                                        // the rest fall back to neutral so the
                                        // block reads as one row, not a stripe.
                                        backgroundColor: lineIdx === 0 ? palette.tint : SCORE_VEIL_BAR,
                                    },
                                ]}
                            />
                        ))}
                    </View>
                ))}
            </View>
        </View>
    );
});

export interface BreakdownLockedProps {
    /** "Your full breakdown". */
    title?: string;
    /** "9 insights · 1 free". */
    countLabel?: string | null;
    /** The give-away row's kind: 'watch' is the default and the stronger one. */
    freeKind?: 'watch' | 'well';
    /** "Your first insight" / "Something you're already getting right". */
    freeLabel: string;
    /** The one fully readable, genuinely personalised sentence. */
    freeText: string;
    /** "Counted from your statement, not estimated." */
    freeFootnote?: string | null;
    /** "8 more insights, in these three groups". */
    boundaryCaption?: string | null;
    /** The withheld rows, still grouped. Empty groups are dropped. */
    groups: BreakdownGroup[];
    /** The personalised sentence that names the money. This does the selling. */
    hook?: string | null;
    ctaLabel: string;
    /** Store price, e.g. "£3.99/mo". Omitted when RevenueCat hasn't resolved. */
    ctaPrice?: string | null;
    ctaFootnote?: string | null;
    onUnlock: () => void;
    /** Total horizontal space outside the card (page gutters). Onboarding: 48. */
    horizontalInset?: number;
}

export const BreakdownLocked = memo(function BreakdownLocked({
    title,
    countLabel,
    freeKind = 'watch',
    freeLabel,
    freeText,
    freeFootnote,
    boundaryCaption,
    groups,
    hook,
    ctaLabel,
    ctaPrice,
    ctaFootnote,
    onUnlock,
    horizontalInset = 48,
}: BreakdownLockedProps) {
    const { width } = useWindowDimensions();
    // Derived, not measured: an onLayout→setState here would put a
    // child→parent callback on every layout pass of a tab-visible screen.
    const budget = Math.max(
        140,
        width - horizontalInset - CARD_PAD * 2 - (ICON_COL + ICON_GAP),
    );
    const filled = groups.filter((group) => group.rows.length > 0);

    return (
        <View style={styles.wrap}>
            <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                    <Text style={styles.headerTitle}>
                        {title ?? translateUiString('YOUR FULL BREAKDOWN')}
                    </Text>
                    <ProBadge isPro size="sm" interactive={false} />
                </View>
                {countLabel ? <Text style={styles.headerCount}>{countLabel}</Text> : null}
            </View>

            {/* The give-away. Its own card, above the boundary. */}
            <View style={styles.freeCard}>
                <View style={styles.freeTop}>
                    <View style={styles.freePill}>
                        <Text style={styles.freePillText}>{translateUiString('FREE')}</Text>
                    </View>
                    <Text style={styles.freeLabel}>{freeLabel}</Text>
                </View>
                <View style={styles.freeBody}>
                    <View
                        style={[
                            styles.freeIconChip,
                            {
                                backgroundColor:
                                    freeKind === 'watch' ? 'rgba(251,191,36,0.14)' : SCORE_EMERALD_PILL,
                            },
                        ]}
                    >
                        {freeKind === 'watch' ? (
                            <AlertTriangle size={12} color={SCORE_AMBER_MARK} strokeWidth={1.8} />
                        ) : (
                            <Check size={12} color={SCORE_EMERALD_MARK} strokeWidth={2} />
                        )}
                    </View>
                    <Text style={styles.freeText}>{freeText}</Text>
                </View>
                {freeFootnote ? <Text style={styles.freeFootnote}>{freeFootnote}</Text> : null}
            </View>

            {/* The one lock on the screen, on the line between given and withheld. */}
            <View style={styles.boundary}>
                <View style={styles.boundaryRule} />
                <View style={styles.boundaryChip}>
                    <Lock size={14} color={SCORE_TEXT_SECONDARY} strokeWidth={1.5} />
                </View>
                <View style={styles.boundaryRule} />
            </View>
            {boundaryCaption ? <Text style={styles.boundaryCaption}>{boundaryCaption}</Text> : null}

            <View style={styles.veiledCard}>
                <View style={styles.veiledGroups}>
                    {filled.map((group) => (
                        <View key={group.key}>
                            <View style={styles.groupHeader}>
                                <GroupMark groupKey={group.key} size={14} />
                                <Text style={[styles.groupLabel, { color: GROUP_PALETTE[group.key].mark }]}>
                                    {group.label}
                                </Text>
                                <View style={styles.groupCountPill}>
                                    <Text style={styles.groupCountText}>{String(group.rows.length)}</Text>
                                </View>
                            </View>
                            {group.rows.map((row, idx) => (
                                <VeiledRow
                                    key={`${group.key}-${idx}`}
                                    groupKey={group.key}
                                    index={idx}
                                    text={row}
                                    budget={budget}
                                />
                            ))}
                        </View>
                    ))}
                </View>
                <LinearGradient
                    colors={['rgba(18,27,44,0)', SCORE_SURFACE]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={styles.fade}
                    pointerEvents="none"
                />
            </View>

            <View style={styles.ctaCard}>
                {hook ? <Text style={styles.hook}>{hook}</Text> : null}
                <Pressable
                    style={({ pressed }) => [styles.ctaBar, pressed && styles.pressed]}
                    onPress={onUnlock}
                    accessibilityRole="button"
                    accessibilityLabel={ctaLabel}
                >
                    <Text style={styles.ctaLabel}>{ctaLabel}</Text>
                    <View style={styles.ctaRight}>
                        {ctaPrice ? <Text style={styles.ctaPrice}>{ctaPrice}</Text> : null}
                        <ChevronRight size={17} color="#1a1200" strokeWidth={2} />
                    </View>
                </Pressable>
                {ctaFootnote ? <Text style={styles.ctaFootnote}>{ctaFootnote}</Text> : null}
            </View>
        </View>
    );
});

/**
 * The same groups, readable — for a Pro viewer and for the in-app Money Scan.
 * Shares every token with the locked card so unlocking reads as the veil
 * lifting off the same list rather than as a different screen.
 */
function fill(translated: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce((acc, [token, value]) => acc.split(token).join(value), translated);
}

export const BreakdownUnlocked = memo(function BreakdownUnlocked({
    title,
    groups,
    horizontalInset,
}: {
    title?: string;
    groups: BreakdownGroup[];
    /** Forwarded to the locked card (page gutters); see BreakdownLockedProps. */
    horizontalInset?: number;
}) {
    // Pro gate (2026-09-05). The headline score is free; the pillar-by-pillar
    // breakdown is the paywall's aha moment for the statement-first flow, so a
    // RESOLVED non-Pro viewer gets the locked card here — one genuinely
    // personalised row free, the rest veiled, Keep-Pro CTA into the paywall
    // (trigger 'scoreBreakdown', copy in lib/proFeatures.ts GATE_COPY). Gating
    // inside the component means every caller (onboarding, bank import) is
    // covered without each screen wiring its own lock. While Pro status is
    // still loading, or for Pro/promo users, this renders exactly as before.
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const filled = groups.filter((group) => group.rows.length > 0);
    const rowCount = filled.reduce((n, g) => n + g.rows.length, 0);
    // A single finding has nothing to withhold — the one row is the free one.
    const locked = viewerIsPro === false && !proStatusLoading && rowCount >= 2;

    const gateFiredRef = React.useRef(false);
    React.useEffect(() => {
        if (locked && !gateFiredRef.current) {
            gateFiredRef.current = true;
            Analytics.proGateViewed({ gated_feature: 'scoreBreakdown' });
        }
    }, [locked]);

    if (filled.length === 0) return null;

    if (locked) {
        // Always offer a practical next step before the paid detail.
        const giveKey = filled.some(g => g.key === 'steps') ? 'steps' : filled.some(g => g.key === 'watch') ? 'watch' : 'well';
        const giveGroup = filled.find((g) => g.key === giveKey);
        const freeText = giveGroup?.rows[0] ?? filled[0].rows[0];
        const withheld = filled
            .map((g) => (g === giveGroup ? { ...g, rows: g.rows.slice(1) } : g))
            .filter((g) => g.rows.length > 0);
        const withheldCount = withheld.reduce((n, g) => n + g.rows.length, 0);
        const total = withheldCount + 1;
        return (
            <BreakdownLocked
                title={title}
                countLabel={fill(translateUiString('{total} insights · 1 free'), { '{total}': String(total) })}
                freeKind={giveKey === 'watch' ? 'watch' : 'well'}
                freeLabel={translateUiString(giveKey === 'steps' ? 'Your next step' : giveKey === 'watch' ? 'Your first insight' : "Something you're already getting right")}
                freeText={freeText}
                freeFootnote={translateUiString(giveKey === 'steps' ? 'A practical action you can take now.' : 'Counted from your statement, not estimated.')}
                boundaryCaption={fill(
                    translateUiString(withheld.length === 3 ? '{count} more insights, in these three groups' : '{count} more insights'),
                    { '{count}': String(withheldCount) },
                )}
                groups={withheld}
                ctaLabel={translateUiString('See the full breakdown')}
                ctaFootnote={translateUiString('The headline score stays free.')}
                onUnlock={() => openPaywall('scoreBreakdown')}
                horizontalInset={horizontalInset}
            />
        );
    }

    return (
        <View style={styles.wrap}>
            <View style={styles.headerRow}>
                <Text style={styles.headerTitle}>
                    {title ?? translateUiString('YOUR FULL BREAKDOWN')}
                </Text>
            </View>
            <View style={styles.veiledCard}>
                <View style={styles.veiledGroups}>
                    {filled.map((group) => (
                        <View key={group.key}>
                            <View style={styles.groupHeader}>
                                <GroupMark groupKey={group.key} size={14} />
                                <Text style={[styles.groupLabel, { color: GROUP_PALETTE[group.key].mark }]}>
                                    {group.label}
                                </Text>
                                <View style={styles.groupCountPill}>
                                    <Text style={styles.groupCountText}>{String(group.rows.length)}</Text>
                                </View>
                            </View>
                            {group.rows.map((row, idx) => (
                                <View key={`${group.key}-${idx}`} style={styles.readRow}>
                                    <View style={styles.veiledIconCol}>
                                        {group.key === 'steps' ? (
                                            <Text style={styles.veiledNumber}>{String(idx + 1)}</Text>
                                        ) : (
                                            <View
                                                style={[
                                                    styles.veiledDot,
                                                    { backgroundColor: GROUP_PALETTE[group.key].mark },
                                                ]}
                                            />
                                        )}
                                    </View>
                                    <Text style={styles.readText}>{row}</Text>
                                </View>
                            ))}
                        </View>
                    ))}
                </View>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: { width: '100%', gap: 12 },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        paddingHorizontal: 2,
    },
    headerLeft: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerTitle: {
        flexShrink: 1,
        fontFamily: 'Inter_700Bold',
        fontSize: 11,
        letterSpacing: 0.9,
        color: SCORE_TEXT_SECONDARY,
    },
    headerCount: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 10.5,
        color: SCORE_TEXT_MUTED,
    },

    freeCard: {
        backgroundColor: SCORE_SURFACE,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 18,
        padding: CARD_PAD,
        gap: 14,
    },
    freeTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    freePill: {
        backgroundColor: SCORE_EMERALD_PILL,
        borderRadius: 999,
        paddingVertical: 3,
        paddingHorizontal: 8,
    },
    freePillText: {
        fontFamily: 'Inter_800ExtraBold',
        fontSize: 9,
        letterSpacing: 0.7,
        color: SCORE_EMERALD_MARK,
    },
    freeLabel: {
        flexShrink: 1,
        fontFamily: 'Inter_700Bold',
        fontSize: 10.5,
        letterSpacing: 0.8,
        color: SCORE_TEXT_SECONDARY,
    },
    freeBody: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
    freeIconChip: {
        width: 20,
        height: 20,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 1,
    },
    freeText: {
        flex: 1,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15,
        lineHeight: 22,
        letterSpacing: -0.15,
        color: SCORE_TEXT_PRIMARY,
    },
    freeFootnote: {
        fontFamily: 'Inter_400Regular',
        fontSize: 11.5,
        lineHeight: 16,
        color: SCORE_TEXT_MUTED,
    },

    boundary: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 6,
        paddingHorizontal: 2,
    },
    boundaryRule: { flex: 1, height: 1, backgroundColor: SCORE_HAIRLINE },
    boundaryChip: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: SCORE_SURFACE,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        alignItems: 'center',
        justifyContent: 'center',
    },
    boundaryCaption: {
        marginTop: -6,
        marginBottom: 2,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 12.5,
        lineHeight: 18,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'center',
    },

    veiledCard: {
        backgroundColor: SCORE_SURFACE,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 18,
        padding: CARD_PAD,
        overflow: 'hidden',
    },
    veiledGroups: { gap: 22 },
    groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
    groupLabel: {
        fontFamily: 'Inter_700Bold',
        fontSize: 11,
        letterSpacing: 0.85,
    },
    groupCountPill: {
        backgroundColor: SCORE_ROW_RULE,
        borderRadius: 999,
        paddingVertical: 2,
        paddingHorizontal: 6,
    },
    groupCountText: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 10,
        color: SCORE_TEXT_MUTED,
    },
    veiledRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: ICON_GAP,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: SCORE_ROW_RULE,
    },
    veiledIconCol: { width: ICON_COL, alignItems: 'center', marginTop: 1 },
    veiledNumber: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 11,
        color: SCORE_STEPS_MARK,
    },
    veiledDot: { width: 9, height: 9, borderRadius: 5, marginTop: 1 },
    veiledLines: { flex: 1, gap: LINE_GAP },
    veiledLine: { flexDirection: 'row', gap: SEG_GAP },
    veiledSegment: { height: SEG_HEIGHT, borderRadius: SEG_RADIUS },
    fade: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: FADE_HEIGHT,
    },

    readRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: ICON_GAP,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: SCORE_ROW_RULE,
    },
    readText: {
        flex: 1,
        fontFamily: 'Inter_400Regular',
        fontSize: 13.5,
        lineHeight: 20,
        color: SCORE_TEXT_PRIMARY,
    },

    ctaCard: {
        marginTop: 2,
        backgroundColor: SCORE_SURFACE,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 18,
        padding: CARD_PAD,
        gap: 14,
    },
    hook: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 14,
        lineHeight: 20,
        letterSpacing: -0.15,
        color: SCORE_TEXT_PRIMARY,
    },
    ctaBar: {
        height: 52,
        borderRadius: 14,
        backgroundColor: SCORE_AMBER_FILL,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        gap: 10,
    },
    ctaLabel: {
        flexShrink: 1,
        fontFamily: 'Inter_700Bold',
        fontSize: 15,
        letterSpacing: -0.2,
        color: '#1a1200',
    },
    ctaRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ctaPrice: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 12.5,
        color: '#402d00',
    },
    ctaFootnote: {
        fontFamily: 'Inter_400Regular',
        fontSize: 11.5,
        lineHeight: 16,
        color: SCORE_TEXT_MUTED,
        textAlign: 'center',
    },
    pressed: { opacity: 0.85 },
});
