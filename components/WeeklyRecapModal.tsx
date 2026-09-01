// components/WeeklyRecapModal.tsx
//
// "Your Week in Money" — the Monday recap sheet.
//
// Ported from the "Week in Money" Claude Design comp
// (claude.ai/design project 116a1e98-0c8a-436c-a0f4-cd655799486a).
//
// The comp's argument is that a recap is a *verdict*, not a report: one
// sentence, one big number, and only then the breakdown. So the sheet leads
// with a headline and a 52pt monospace net figure over a tinted gradient, and
// the whole header changes temperature with the week — emerald when the user
// kept money, muted red (#F87171, never alarm red) when they didn't. Below it
// the breakdown is ranked with bars rather than listed, and the week closes
// with either wins or exactly ONE suggestion. A losing week never gets a list
// of things you did wrong.
//
// Deltas from the web comp, and why:
//
//  • Percentage bar heights become pixel heights off a fixed CHART_HEIGHT.
//    A `height: '60%'` child needs a definite parent height in Yoga, and the
//    day columns are flex children — computing the pixels is one line and
//    removes the dependency entirely.
//
//  • Nothing relies on `overflow: hidden` to round a child: the category bar
//    fill carries its own borderRadius, because clipping an absolutely- or
//    fully-filled child is unreliable on iOS Fabric.
//
//  • Days that haven't happened yet render as a flat stub rather than a
//    zero-height bar, so Tuesday's chart doesn't look like a week of nothing.
//
//  • Interpolated copy is translated as a template (translateUiString) and
//    filled afterwards — <Text> can only auto-translate whole static strings.

import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, View } from 'react-native';
import { CurrencyCode, formatMoney, formatMoneyWhole } from '../constants/Currencies';
import { moneyFont } from '../constants/designTokens';
import { getWeekWindow } from '../lib/budgetPeriod';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { supabase } from '../lib/supabase';
import { emojiForCategory } from '../lib/transactionEmoji';
import {
    WeeklyRecapData,
    aggregateWeeklyRecap,
    buildWeekChips,
    buildWeekVerdict,
    isQuietWeek,
    recapTone,
    startOfWeek,
    weekRangeLabel,
} from '../lib/weeklyRecap';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    onClose: () => void;
    userId: string | undefined;
    currencyCode: string;
}

/** Height of the spend-by-day chart's plot area, in points. */
const CHART_HEIGHT = 48;
/** Height of the stub drawn for a zero-spend or not-yet-happened day. */
const STUB_HEIGHT = 2;

/** Ranked red ramp for the "where it went" bars — first place is the loudest. */
const BAR_COLORS = ['#EF4444', 'rgba(239,68,68,0.55)', 'rgba(239,68,68,0.32)'];

const EMPTY_RECAP: WeeklyRecapData = {
    spent: 0,
    income: 0,
    net: 0,
    topCategories: [],
    allCategories: [],
    dailySpend: [0, 0, 0, 0, 0, 0, 0],
    goalContributions: [],
    stashedInPots: 0,
    windfall: 0,
};

function dayOfWeek(weekStart: Date, index: number): Date {
    return new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index);
}

export function WeeklyRecapModal({ visible, onClose, userId, currencyCode }: Props) {
    // Overlay-space insets: the tab bar under this overlay already consumed the
    // home-indicator inset, so raw useSafeAreaInsets() would double-pad.
    const insets = useScreenOverlaySafeInsets();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<WeeklyRecapData | null>(null);
    const [weekStart, setWeekStart] = useState<Date>(() => startOfWeek());
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        if (!visible || !userId) return;
        let cancelled = false;

        // Collapse the "+N more" drawer between openings — the sheet is a
        // summary first every time it appears.
        setExpanded(false);

        const load = async () => {
            setLoading(true);
            const week = startOfWeek();
            setWeekStart(week);
            try {
                // Single authoritative source: the transactions log.
                //
                // Goal contributions are tagged `category = 'Goal'` by
                // useGoals.addSavings(). Pot stashes are tagged
                // `category = 'Manual Stash'` by lib/wallet.moveMoneyToPot().
                // Both insert a transaction row at the moment the action
                // happens, so a date-range query gives an accurate picture
                // of what the user actually did this week (instead of using
                // goals.updated_at / pots.updated_at which can be touched
                // for other reasons).
                const { data: txs } = await supabase
                    .from('transactions')
                    .select('amount, category, merchant, is_one_off, created_at')
                    .eq('user_id', userId)
                    .gte('created_at', week.toISOString());

                // Delegate to the shared pure aggregation — same logic as the
                // weekly push notification body so the two surfaces always agree.
                const result = aggregateWeeklyRecap(txs || [], week);

                if (!cancelled) {
                    setData(result);
                }
            } catch {
                if (!cancelled) {
                    setData(EMPTY_RECAP);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [visible, userId]);

    const money = (n: number) => formatMoney(n, currencyCode as CurrencyCode);
    /** Round-number money for suggested targets — "try a £390 cap", not "£390.00". */
    const moneyWhole = (n: number) => formatMoneyWhole(n, currencyCode as CurrencyCode);
    /** Standalone figure — isolated so an Arabic-script symbol can't reorder it. */
    const figure = (s: string) => formatIsolatedAmount('', s);

    const view = useMemo(() => {
        if (!data) return null;

        const elapsed = getWeekWindow(new Date(), 1).daysElapsed;
        const positive = recapTone(data) === 'positive';
        const fmt = { money, moneyWhole, t: translateUiString };

        const netStr = data.net >= 0 ? `+${money(data.net)}` : money(data.net);
        const top = data.allCategories.slice(0, 3);
        const rest = data.allCategories.slice(3);
        const topAmount = top[0]?.amount ?? 0;

        // Scale and pick the peak from the part of the week that has happened.
        // Mid-week, a bar scaled against a day still in the future would read as
        // a quiet day, and "peak Friday" on a Tuesday is nonsense.
        const soFar = data.dailySpend.slice(0, elapsed);
        const max = Math.max(0, ...soFar);
        const peakIndex = max > 0 ? soFar.indexOf(max) : -1;

        return {
            positive,
            weekLabel: weekRangeLabel(weekStart),
            verdict: buildWeekVerdict(data, fmt),
            netStr,
            netColor: data.net >= 0 ? '#10B981' : '#F87171',
            chips: buildWeekChips(data, fmt, elapsed),
            quiet: isQuietWeek(data),
            top: top.map((c, i) => ({
                ...c,
                emoji: emojiForCategory(c.category) ?? '🏷️',
                bar: BAR_COLORS[i] ?? BAR_COLORS[BAR_COLORS.length - 1],
                /** Percent of the largest category, floored so a tiny slice still reads. */
                widthPct: topAmount > 0 ? Math.max(4, (c.amount / topAmount) * 100) : 0,
            })),
            rest: rest.map((c) => ({
                ...c,
                emoji: emojiForCategory(c.category) ?? '🏷️',
            })),
            peakDay:
                peakIndex >= 0
                    ? new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(
                          dayOfWeek(weekStart, peakIndex),
                      )
                    : null,
            days: data.dailySpend.map((amount, i) => {
                const future = i >= elapsed;
                const height =
                    future || max <= 0
                        ? STUB_HEIGHT
                        : Math.max(STUB_HEIGHT, Math.round((amount / max) * CHART_HEIGHT));
                return {
                    key: i,
                    height,
                    color: future
                        ? 'rgba(148,163,184,0.14)'
                        : amount > 0 && amount === max
                          ? '#10B981'
                          : amount > 0
                            ? 'rgba(16,185,129,0.28)'
                            : 'rgba(16,185,129,0.16)',
                    label: new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(
                        dayOfWeek(weekStart, i),
                    ),
                };
            }),
        };
        // `money` closes over currencyCode; everything else is state.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, weekStart, currencyCode]);

    const onShare = async () => {
        if (!data || !view) return;
        const lines = [
            fillTokens(translateUiString('My week in money · {range}'), {
                '{range}': view.weekLabel,
            }),
            view.verdict,
            fillTokens(translateUiString('In {income} · Spent {spent} · Net {net}'), {
                '{income}': money(data.income),
                '{spent}': money(data.spent),
                '{net}': view.netStr,
            }),
        ];
        try {
            await Share.share({ message: lines.join('\n') });
        } catch {
            // User cancelled, or no share sheet — nothing to recover from.
        }
    };

    const netFontSize = view
        ? view.netStr.length > 12
            ? 36
            : view.netStr.length > 9
              ? 44
              : 52
        : 52;

    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <Pressable
                    style={StyleSheet.absoluteFill}
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss weekly recap"
                />

                <View style={styles.sheet}>
                    <View style={styles.grabberRow}>
                        <View style={styles.grabber} />
                    </View>

                    <LinearGradient
                        colors={
                            view && !view.positive ? ['#2b1a1a', '#0a0a0a'] : ['#0f3d2e', '#0a0a0a']
                        }
                        style={styles.header}
                    >
                        <View style={styles.headerRow}>
                            <Text
                                style={[
                                    styles.eyebrow,
                                    { color: view && !view.positive ? '#F87171' : '#34D399' },
                                ]}
                                translate={false}
                            >
                                {view ? view.weekLabel : weekRangeLabel(weekStart)}
                            </Text>
                            <Pressable
                                style={styles.closeBtn}
                                onPress={onClose}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Close weekly recap"
                            >
                                <X size={14} color="#9CA3AF" strokeWidth={2.5} />
                            </Pressable>
                        </View>

                        <Text style={styles.verdict}>
                            {view ? view.verdict : 'Crunching the numbers…'}
                        </Text>

                        <Text
                            style={[
                                styles.netBig,
                                {
                                    fontSize: netFontSize,
                                    lineHeight: netFontSize,
                                    color: view ? view.netColor : '#4B5563',
                                },
                            ]}
                            translate={false}
                        >
                            {view ? figure(view.netStr) : '—'}
                        </Text>
                        <Text style={styles.netCaption}>Net for the week · 7 days</Text>
                    </LinearGradient>

                    {loading || !data || !view ? (
                        <View style={styles.loadingBox}>
                            <ActivityIndicator color="#10B981" />
                        </View>
                    ) : (
                        <ScrollView
                            style={styles.bodyScroll}
                            contentContainerStyle={styles.body}
                            showsVerticalScrollIndicator={false}
                        >
                            {/* In / Spent / Net */}
                            <View style={styles.summaryRow}>
                                <View style={styles.summaryBox}>
                                    <Text style={styles.eyebrow}>In</Text>
                                    <Text
                                        style={[styles.summaryValue, { color: '#10B981' }]}
                                        translate={false}
                                    >
                                        {figure(money(data.income))}
                                    </Text>
                                </View>
                                <View style={styles.summaryBox}>
                                    <Text style={styles.eyebrow}>Spent</Text>
                                    <Text
                                        style={[styles.summaryValue, { color: '#EF4444' }]}
                                        translate={false}
                                    >
                                        {figure(money(data.spent))}
                                    </Text>
                                </View>
                                <View style={styles.summaryBox}>
                                    <Text style={styles.eyebrow}>Net</Text>
                                    <Text
                                        style={[styles.summaryValue, { color: view.netColor }]}
                                        translate={false}
                                    >
                                        {figure(view.netStr)}
                                    </Text>
                                </View>
                            </View>

                            {/* Where it went */}
                            <View style={styles.section}>
                                <Text style={styles.eyebrow}>Where it went</Text>

                                {view.top.length === 0 ? (
                                    <Text style={styles.emptyText}>
                                        No spending recorded this week — nicely done!
                                    </Text>
                                ) : (
                                    <>
                                        {view.top.map((c) => (
                                            <View key={c.category} style={styles.catBlock}>
                                                <View style={styles.catRow}>
                                                    <Text style={styles.catEmoji} translate={false}>
                                                        {c.emoji}
                                                    </Text>
                                                    <Text style={styles.catName} numberOfLines={1}>
                                                        {c.category}
                                                    </Text>
                                                    <Text
                                                        style={styles.catAmount}
                                                        translate={false}
                                                    >
                                                        {figure(money(c.amount))}
                                                    </Text>
                                                </View>
                                                <View style={styles.barTrack}>
                                                    <View
                                                        style={[
                                                            styles.barFill,
                                                            {
                                                                width: `${c.widthPct}%`,
                                                                backgroundColor: c.bar,
                                                            },
                                                        ]}
                                                    />
                                                </View>
                                            </View>
                                        ))}

                                        {expanded && view.rest.length > 0 && (
                                            <View style={styles.restList}>
                                                {view.rest.map((r) => (
                                                    <View key={r.category} style={styles.restRow}>
                                                        <Text
                                                            style={styles.restEmoji}
                                                            translate={false}
                                                        >
                                                            {r.emoji}
                                                        </Text>
                                                        <Text
                                                            style={styles.restName}
                                                            numberOfLines={1}
                                                        >
                                                            {r.category}
                                                        </Text>
                                                        <Text
                                                            style={styles.restAmount}
                                                            translate={false}
                                                        >
                                                            {figure(money(r.amount))}
                                                        </Text>
                                                    </View>
                                                ))}
                                            </View>
                                        )}

                                        {view.rest.length > 0 && (
                                            <Pressable
                                                style={styles.moreBtn}
                                                onPress={() => setExpanded((e) => !e)}
                                                hitSlop={8}
                                                accessibilityRole="button"
                                                accessibilityState={{ expanded }}
                                                accessibilityLabel={
                                                    expanded
                                                        ? translateUiString('Show less')
                                                        : fillTokens(
                                                              translateUiString(
                                                                  'Show {count} more categories',
                                                              ),
                                                              { '{count}': String(view.rest.length) },
                                                          )
                                                }
                                            >
                                                <Text style={styles.moreLabel} translate={false}>
                                                    {expanded
                                                        ? translateUiString('Show less')
                                                        : fillTokens(
                                                              translateUiString('+{count} more'),
                                                              {
                                                                  '{count}': String(
                                                                      view.rest.length,
                                                                  ),
                                                              },
                                                          )}
                                                </Text>
                                            </Pressable>
                                        )}
                                    </>
                                )}
                            </View>

                            {/* Wins, or the one thing to try */}
                            <View style={styles.section}>
                                <Text style={styles.eyebrow} translate={false}>
                                    {view.chips.label}
                                </Text>
                                <View style={styles.chipWrap}>
                                    {view.chips.chips.map((chip) => (
                                        <View
                                            key={chip.key}
                                            style={[
                                                styles.chip,
                                                view.chips.tone === 'good'
                                                    ? styles.chipGood
                                                    : styles.chipNudge,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    {
                                                        color:
                                                            view.chips.tone === 'good'
                                                                ? '#34D399'
                                                                : '#FBBF24',
                                                    },
                                                ]}
                                                translate={false}
                                            >
                                                {chip.label}
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            </View>

                            {/* Spend by day */}
                            {!view.quiet && (
                                <View style={styles.chartCard}>
                                    <View style={styles.chartHeader}>
                                        <Text style={styles.eyebrow}>Spend by day</Text>
                                        {view.peakDay && (
                                            <Text style={styles.peakLabel} translate={false}>
                                                {fillTokens(translateUiString('peak {day}'), {
                                                    '{day}': view.peakDay,
                                                })}
                                            </Text>
                                        )}
                                    </View>
                                    <View style={styles.chartPlot}>
                                        {view.days.map((d) => (
                                            <View key={d.key} style={styles.chartColumn}>
                                                <View
                                                    style={[
                                                        styles.chartBar,
                                                        {
                                                            height: d.height,
                                                            backgroundColor: d.color,
                                                        },
                                                    ]}
                                                />
                                            </View>
                                        ))}
                                    </View>
                                    <View style={styles.chartLabels}>
                                        {view.days.map((d) => (
                                            <Text
                                                key={d.key}
                                                style={styles.chartLabel}
                                                translate={false}
                                            >
                                                {d.label}
                                            </Text>
                                        ))}
                                    </View>
                                </View>
                            )}
                        </ScrollView>
                    )}

                    <View style={[styles.footer, { paddingBottom: 18 + insets.bottom }]}>
                        <Pressable
                            style={styles.primaryBtn}
                            onPress={onClose}
                            accessibilityRole="button"
                        >
                            <Text style={styles.primaryBtnText}>Got it</Text>
                        </Pressable>
                        <Pressable
                            style={styles.shareBtn}
                            onPress={onShare}
                            disabled={!view}
                            accessibilityRole="button"
                            accessibilityLabel="Share my week"
                        >
                            <Text style={styles.shareText}>Share my week</Text>
                            <ArrowUpRight size={14} color="#9CA3AF" strokeWidth={2.5} />
                        </Pressable>
                    </View>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: '#0a0a0a',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '92%',
        overflow: 'hidden',
    },
    grabberRow: {
        paddingTop: 10,
        alignItems: 'center',
    },
    grabber: {
        width: 36,
        height: 4,
        borderRadius: 999,
        backgroundColor: '#2A2A2A',
    },

    // ─── Header ──────────────────────────────────────────────────────────────
    header: {
        paddingTop: 14,
        paddingHorizontal: 20,
        paddingBottom: 22,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    /**
     * The sheet's one label style: 11pt, heavy, wide-tracked, uppercase. Used
     * for the week range, the summary boxes and every section heading, so the
     * eye learns it once.
     */
    eyebrow: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        color: '#666666',
    },
    closeBtn: {
        width: 26,
        height: 26,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.06)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    verdict: {
        marginTop: 16,
        fontSize: 20,
        lineHeight: 26,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
        letterSpacing: -0.2,
        maxWidth: 280,
    },
    netBig: {
        marginTop: 14,
        fontFamily: moneyFont,
        letterSpacing: -1.5,
    },
    netCaption: {
        marginTop: 8,
        fontSize: 12,
        fontWeight: '500',
        color: '#666666',
    },

    loadingBox: {
        paddingVertical: 48,
        alignItems: 'center',
    },

    // ─── Body ────────────────────────────────────────────────────────────────
    bodyScroll: {
        flexShrink: 1,
    },
    body: {
        paddingTop: 18,
        paddingHorizontal: 20,
        paddingBottom: 24,
    },
    section: {
        marginTop: 22,
        gap: 12,
    },

    summaryRow: {
        flexDirection: 'row',
        gap: 8,
    },
    summaryBox: {
        flex: 1,
        backgroundColor: '#0f0f0f',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        gap: 6,
    },
    summaryValue: {
        fontSize: 15,
        fontFamily: moneyFont,
    },

    catBlock: {
        gap: 7,
    },
    catRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    catEmoji: {
        fontSize: 15,
        width: 20,
        textAlign: 'center',
    },
    catName: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        color: '#F9FAFB',
    },
    catAmount: {
        fontSize: 14,
        fontFamily: moneyFont,
        color: '#F9FAFB',
    },
    barTrack: {
        height: 5,
        borderRadius: 999,
        backgroundColor: '#141414',
        marginLeft: 30,
    },
    barFill: {
        height: 5,
        borderRadius: 999,
    },

    restList: {
        gap: 10,
        paddingTop: 2,
    },
    restRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    restEmoji: {
        fontSize: 13,
        width: 20,
        textAlign: 'center',
        opacity: 0.8,
    },
    restName: {
        flex: 1,
        fontSize: 13,
        fontWeight: '500',
        color: '#9CA3AF',
    },
    restAmount: {
        fontSize: 13,
        fontFamily: moneyFont,
        color: '#9CA3AF',
    },
    moreBtn: {
        alignSelf: 'flex-start',
        marginLeft: 30,
        paddingVertical: 4,
    },
    moreLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#34D399',
    },
    emptyText: {
        fontSize: 13,
        color: '#666666',
        fontStyle: 'italic',
    },

    chipWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingVertical: 8,
        paddingHorizontal: 13,
        borderRadius: 999,
        borderWidth: 1,
    },
    chipGood: {
        backgroundColor: 'rgba(16,185,129,0.10)',
        borderColor: 'rgba(16,185,129,0.20)',
    },
    chipNudge: {
        backgroundColor: 'rgba(245,158,11,0.12)',
        borderColor: 'rgba(245,158,11,0.22)',
    },
    chipText: {
        fontSize: 12.5,
        fontWeight: '600',
    },

    chartCard: {
        marginTop: 22,
        backgroundColor: '#0f0f0f',
        borderWidth: 1,
        borderColor: '#1A1A1A',
        borderRadius: 12,
        paddingTop: 14,
        paddingHorizontal: 14,
        paddingBottom: 12,
        gap: 12,
    },
    chartHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
    },
    peakLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#666666',
    },
    chartPlot: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
        height: CHART_HEIGHT,
    },
    chartColumn: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    chartBar: {
        width: '100%',
        borderRadius: 4,
    },
    chartLabels: {
        flexDirection: 'row',
        gap: 8,
    },
    chartLabel: {
        flex: 1,
        textAlign: 'center',
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.4,
        color: '#4B5563',
    },

    // ─── Footer ──────────────────────────────────────────────────────────────
    footer: {
        paddingTop: 14,
        paddingHorizontal: 20,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
        backgroundColor: '#0a0a0a',
        gap: 12,
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 15,
        alignItems: 'center',
        shadowColor: '#10B981',
        shadowOpacity: 0.22,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 8 },
    },
    primaryBtnText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    shareBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 4,
    },
    shareText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#9CA3AF',
    },
});
