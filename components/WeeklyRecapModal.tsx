import { useUiLanguage } from '../lib/i18n/useUiLanguage';
// components/WeeklyRecapModal.tsx
//
// The weekly report — the sheet that opens on Sunday, and from the dashboard's
// insight card.
//
// It answers one question, in this order: how much did I spend, was that
// alright, and what do I do about it. So the sheet is a hero figure, one line
// comparing it to the user's plan (or, for the many users with no plan set, to
// last week), one sentence, the three categories that made up the number, and
// one button that acts on it — cap the category that broke the week, bank what
// a good week left over, or record the first spend of an empty one.
//
// Deliberately absent, all of which this sheet used to carry:
//
//  • The net figure as the hero. Most weeks have no payday in them, so net was
//    negative on a perfectly normal week and the sheet opened by calling it a
//    loss. Spend is the number the user can act on.
//  • An In / Spent / Net row restating the hero three ways.
//  • A "+N more" drawer over the top three categories. The four smallest
//    categories in a week have never changed anyone's mind.
//  • Wins and nudge chips. A row of emoji pills is decoration; the one
//    suggestion worth making is now the button.
//  • The spend-by-day chart. It is a shape, not a decision.
//  • A "Got it" button, which only closed the sheet it was already easy to
//    dismiss.
//
// Design source: the "Weekly Report Redesign" canvas
// (claude.ai/artifact/BBX1j7isuFVYKNkATUNZnE). Colours, radii and type come
// from constants/designTokens rather than the sheet's old bespoke near-black.

import { ArrowUpRight, TrendingDown, TrendingUp, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, View } from 'react-native';
import { CurrencyCode, formatMoney, formatMoneyWhole } from '../constants/Currencies';
import { accent, border, moneyFont, radius, surface, text as textColor } from '../constants/designTokens';
import { iconForCategory } from '../lib/categoryIcon';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { supabase } from '../lib/supabase';
import {
    CategoryBudgetRow,
    RecapAction,
    WeeklyRecapData,
    WeeklyTxRow,
    aggregateWeeklyRecap,
    benchmarkLabel,
    benchmarkTone,
    buildRecapAction,
    buildRecapBenchmark,
    buildRecapHeadline,
    elapsedDaysFor,
    isWeekInProgress,
    recapWeekStart,
    rowsInWindow,
    weekEnd,
    weekRangeLabel,
    weeklyPlanFromRows,
} from '../lib/weeklyRecap';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    onClose: () => void;
    userId: string | undefined;
    currencyCode: string;
    /**
     * Open the budget editor with a weekly cap proposed for one category. The
     * sheet knows what to cap and by how much; it does not know how budgets are
     * stored, so the dashboard wires this to the editor.
     */
    onSetCap?: (category: string, weeklyCap: number) => void;
    /** Send the user to pots with this amount ready to put away. */
    onStash?: (amount: number) => void;
    /** Open the add-transaction sheet — the only useful action on an empty week. */
    onAddSpend?: () => void;
}

/**
 * Attention amber, for the one week where something needs doing. Not red: going
 * over a self-set weekly cap is a thing to adjust, not an emergency.
 */
const WARN = '#fbbf24';
const WARN_WASH = 'rgba(245,158,11,0.12)';

/** Emerald ramp for the category bars, loudest first. */
const BAR_GOOD = ['#10b981', 'rgba(16,185,129,0.55)', 'rgba(16,185,129,0.32)'];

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

export function WeeklyRecapModal({
    visible,
    onClose,
    userId,
    currencyCode,
    onSetCap,
    onStash,
    onAddSpend,
}: Props) {
    const memoLanguage = useUiLanguage();
    // Overlay-space insets: the tab bar under this overlay already consumed the
    // home-indicator inset, so raw useSafeAreaInsets() would double-pad.
    const insets = useScreenOverlaySafeInsets();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<WeeklyRecapData | null>(null);
    const [week, setWeek] = useState<Date>(() => recapWeekStart());
    const [lastWeekSpent, setLastWeekSpent] = useState<number | null>(null);
    const [budgetRows, setBudgetRows] = useState<CategoryBudgetRow[]>([]);
    // The reported week's rows, kept alongside the aggregate: the plan fold
    // needs raw rows to tell budgeted spend from the rest.
    const [planRows, setPlanRows] = useState<WeeklyTxRow[]>([]);

    useEffect(() => {
        if (!visible || !userId) return;
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            // The week that is ending, not always the one in progress — see
            // recapWeekStart. On a Monday that is the week just finished.
            const reported = recapWeekStart();
            const end = weekEnd(reported);
            const previous = new Date(
                reported.getFullYear(),
                reported.getMonth(),
                reported.getDate() - 7,
            );
            setWeek(reported);

            try {
                // Single authoritative source: the transactions log.
                //
                // Goal contributions are tagged `category = 'Goal'` by
                // useGoals.addSavings(). Pot stashes are tagged
                // `category = 'Manual Stash'` by lib/wallet.moveMoneyToPot().
                // Both insert a transaction row at the moment the action
                // happens, so a date-range query gives an accurate picture of
                // what the user actually did (instead of using goals.updated_at
                // / pots.updated_at, which can be touched for other reasons).
                //
                // Two weeks in one query: the week being reported, and the one
                // before it, which is the benchmark for a user who has set no
                // budget. Splitting in JS costs nothing and saves a round trip.
                const [{ data: txs }, { data: budgets }] = await Promise.all([
                    supabase
                        .from('transactions')
                        .select('amount, category, merchant, is_one_off, created_at')
                        .eq('user_id', userId)
                        .gte('created_at', previous.toISOString())
                        .lt('created_at', end.toISOString()),
                    supabase
                        .from('category_budgets')
                        .select('category_name, monthly_limit')
                        .eq('user_id', userId),
                ]);

                const rows = txs || [];
                const thisWeek = rowsInWindow(rows, reported, end);
                const priorWeek = rowsInWindow(rows, previous, reported);

                if (cancelled) return;
                setData(aggregateWeeklyRecap(thisWeek, reported));
                setLastWeekSpent(aggregateWeeklyRecap(priorWeek, previous).spent);
                setBudgetRows((budgets || []) as CategoryBudgetRow[]);
                // The plan is measured over the same rows the sheet aggregates,
                // so "over your plan" can never describe a different week.
                setPlanRows(thisWeek);
            } catch {
                if (!cancelled) {
                    setData(EMPTY_RECAP);
                    setLastWeekSpent(null);
                    setBudgetRows([]);
                    setPlanRows([]);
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
    /** Round-number money for proposed targets — "a £390 cap", not "£390.00". */
    const moneyWhole = (n: number) => formatMoneyWhole(n, currencyCode as CurrencyCode);
    /** Standalone figure — isolated so an Arabic-script symbol can't reorder it. */
    const figure = (s: string) => formatIsolatedAmount('', s);

    const view = useMemo(() => {
        if (!data) return null;

        const fmt = { money, moneyWhole, t: translateUiString };
        const elapsed = elapsedDaysFor(week);
        const plan = weeklyPlanFromRows(planRows, budgetRows);
        const benchmark = buildRecapBenchmark(data, plan, lastWeekSpent);
        const tone = benchmarkTone(benchmark);

        const top = data.allCategories.slice(0, 3);
        const topAmount = top[0]?.amount ?? 0;
        const over = tone === 'over';

        const saved = data.stashedInPots + data.goalContributions.reduce((s, g) => s + g.amount, 0);
        const savedInto = data.goalContributions.map((g) => g.name);

        return {
            weekLabel: weekRangeLabel(week),
            spent: figure(money(data.spent)),
            benchmark: benchmarkLabel(benchmark, fmt),
            tone,
            headline: buildRecapHeadline(data, benchmark, fmt, elapsed),
            action: buildRecapAction(data, benchmark, fmt),
            categories: top.map((c, i) => ({
                ...c,
                Icon: iconForCategory(c.category),
                // The category that broke the week is the one the button acts
                // on, so it is the one marked. Everything else stays emerald.
                warn: over && i === 0,
                bar: over && i === 0 ? WARN : (BAR_GOOD[i] ?? BAR_GOOD[BAR_GOOD.length - 1]),
                /** Percent of the largest category, floored so a tiny slice still reads. */
                widthPct: topAmount > 0 ? Math.max(4, (c.amount / topAmount) * 100) : 0,
            })),
            saved,
            savedLabel:
                saved > 0
                    ? fillTokens(translateUiString('Saved {amount}', memoLanguage), {
                          '{amount}': money(saved),
                      })
                    : null,
            savedInto:
                savedInto.length > 0
                    ? fillTokens(translateUiString('Into {names}', memoLanguage), {
                          '{names}': savedInto.join(', '),
                      })
                    : translateUiString('Into your pots', memoLanguage),
        };
        // `money` closes over currencyCode; everything else is state.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, week, currencyCode, lastWeekSpent, budgetRows, planRows, memoLanguage]);

    const onShare = async () => {
        if (!data || !view) return;
        const lines = [
            fillTokens(translateUiString('My week in money · {range}'), {
                '{range}': view.weekLabel,
            }),
            view.benchmark
                ? fillTokens(translateUiString('Spent {spent} — {benchmark}'), {
                      '{spent}': money(data.spent),
                      '{benchmark}': view.benchmark.toLowerCase(),
                  })
                : fillTokens(translateUiString('Spent {spent}'), { '{spent}': money(data.spent) }),
        ];
        try {
            await Share.share({ message: lines.join('\n') });
        } catch {
            // User cancelled, or no share sheet — nothing to recover from.
        }
    };

    const runAction = (action: RecapAction) => {
        switch (action.kind) {
            case 'cap':
                onClose();
                onSetCap?.(action.category, action.weeklyCap);
                return;
            case 'stash':
                onClose();
                onStash?.(action.amount);
                return;
            case 'add':
                onClose();
                onAddSpend?.();
                return;
            default:
                onClose();
        }
    };

    /** A long category name would push the label onto three lines. */
    const actionFontSize = view && view.action.label.length > 30 ? 15 : 17;

    const benchmarkColor = view?.tone === 'over' ? WARN : accent.light;
    const BenchmarkIcon = view?.tone === 'over' ? TrendingUp : TrendingDown;

    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx
        // (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <Pressable
                    style={StyleSheet.absoluteFill}
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Dismiss weekly report')}
                />

                <View style={styles.sheet}>
                    <View style={styles.grabberRow}>
                        <View style={styles.grabber} />
                    </View>

                    <View style={styles.headerRow}>
                        <View style={styles.headerText}>
                            {/* Named for the week being reported, which on a
                                Monday is the one that just finished. */}
                            <Text style={styles.eyebrow}>
                                {isWeekInProgress(week) ? 'This week' : 'Last week'}
                            </Text>
                            <Text style={styles.weekLabel} translate={false}>
                                {view ? view.weekLabel : weekRangeLabel(week)}
                            </Text>
                        </View>
                        <Pressable
                            style={styles.closeBtn}
                            onPress={onClose}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Close weekly report')}
                        >
                            <X size={18} color={textColor.primary} strokeWidth={2} />
                        </Pressable>
                    </View>

                    {loading || !data || !view ? (
                        <View style={styles.loadingBox}>
                            <ActivityIndicator color={accent.base} />
                        </View>
                    ) : (
                        <ScrollView
                            style={styles.bodyScroll}
                            contentContainerStyle={styles.body}
                            showsVerticalScrollIndicator={false}
                        >
                            <Text style={styles.heroLabel}>Spent</Text>
                            <Text style={styles.hero} translate={false}>
                                {view.spent}
                            </Text>

                            {view.benchmark && (
                                <View style={styles.benchmarkRow}>
                                    <BenchmarkIcon
                                        size={16}
                                        color={benchmarkColor}
                                        strokeWidth={2.2}
                                    />
                                    <Text
                                        style={[styles.benchmark, { color: benchmarkColor }]}
                                        translate={false}
                                    >
                                        {view.benchmark}
                                    </Text>
                                </View>
                            )}

                            <Text style={styles.headline} translate={false}>
                                {view.headline}
                            </Text>

                            {view.categories.length > 0 && (
                                <View style={styles.card}>
                                    <Text style={styles.eyebrow}>Where it went</Text>
                                    {view.categories.map((c) => (
                                        <View key={c.category} style={styles.catBlock}>
                                            <View style={styles.catRow}>
                                                <View
                                                    style={[
                                                        styles.iconDisc,
                                                        c.warn && { backgroundColor: WARN_WASH },
                                                    ]}
                                                >
                                                    <c.Icon
                                                        size={16}
                                                        color={c.warn ? WARN : accent.light}
                                                        strokeWidth={2}
                                                    />
                                                </View>
                                                <Text style={styles.catName} numberOfLines={1}>
                                                    {c.category}
                                                </Text>
                                                <Text style={styles.catAmount} translate={false}>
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
                                </View>
                            )}

                            {view.savedLabel && (
                                <View style={[styles.card, styles.savedCard]}>
                                    <View style={styles.iconDisc}>
                                        <PiggyBankIcon />
                                    </View>
                                    <View style={styles.savedText}>
                                        <Text style={styles.savedTitle} translate={false}>
                                            {view.savedLabel}
                                        </Text>
                                        <Text style={styles.savedInto} translate={false}>
                                            {view.savedInto}
                                        </Text>
                                    </View>
                                </View>
                            )}
                        </ScrollView>
                    )}

                    <View style={[styles.footer, { paddingBottom: 18 + insets.bottom }]}>
                        <Pressable
                            style={styles.primaryBtn}
                            onPress={() => (view ? runAction(view.action) : onClose())}
                            disabled={!view}
                            accessibilityRole="button"
                            accessibilityLabel={view ? view.action.label : translateUiString('Done')}
                        >
                            <Text
                                style={[styles.primaryBtnText, { fontSize: actionFontSize }]}
                                numberOfLines={2}
                                translate={false}
                            >
                                {view ? view.action.label : translateUiString('Done')}
                            </Text>
                        </Pressable>
                        <Pressable
                            style={styles.shareBtn}
                            onPress={onShare}
                            disabled={!view}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Share my week')}
                        >
                            <Text style={styles.shareText}>Share my week</Text>
                            <ArrowUpRight size={14} color={textColor.secondary} strokeWidth={2.5} />
                        </Pressable>
                    </View>
                </View>
            </View>
        </ScreenOverlay>
    );
}

/** The saved row's mark — the same pot icon the Savings category carries. */
function PiggyBankIcon() {
    const Icon = iconForCategory('Manual Stash');
    return <Icon size={16} color={accent.light} strokeWidth={2} />;
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: surface.screen,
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
        backgroundColor: 'rgba(148,163,184,0.25)',
    },

    // ─── Header ──────────────────────────────────────────────────────────────
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingTop: 18,
    },
    headerText: {
        gap: 4,
    },
    /** The sheet's one label style, used for the header and each card heading. */
    eyebrow: {
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 1.2,
        textTransform: 'uppercase',
        color: textColor.secondary,
    },
    weekLabel: {
        fontSize: 15,
        fontWeight: '500',
        color: textColor.primary,
    },
    closeBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: surface.subtle,
        alignItems: 'center',
        justifyContent: 'center',
    },

    loadingBox: {
        paddingVertical: 96,
        alignItems: 'center',
    },

    // ─── Body ────────────────────────────────────────────────────────────────
    bodyScroll: {
        flexShrink: 1,
    },
    body: {
        paddingHorizontal: 24,
        paddingTop: 24,
        paddingBottom: 24,
    },
    heroLabel: {
        fontSize: 13,
        fontWeight: '500',
        color: textColor.secondary,
        marginBottom: 8,
    },
    hero: {
        fontFamily: moneyFont,
        fontSize: 56,
        lineHeight: 60,
        letterSpacing: -1.5,
        color: textColor.primary,
    },
    benchmarkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 10,
    },
    benchmark: {
        fontSize: 15,
        fontWeight: '600',
    },
    headline: {
        marginTop: 18,
        fontSize: 15,
        lineHeight: 22,
        color: textColor.primary,
    },

    card: {
        marginTop: 20,
        padding: 18,
        borderRadius: radius.panel,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        gap: 16,
    },
    catBlock: {
        gap: 8,
    },
    catRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    iconDisc: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: accent.washStrong,
        alignItems: 'center',
        justifyContent: 'center',
    },
    catName: {
        flex: 1,
        fontSize: 15,
        fontWeight: '500',
        color: textColor.primary,
    },
    catAmount: {
        fontSize: 15,
        fontFamily: moneyFont,
        color: textColor.primary,
    },
    barTrack: {
        height: 5,
        borderRadius: 3,
        backgroundColor: surface.track,
    },
    barFill: {
        height: 5,
        borderRadius: 3,
    },

    savedCard: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 12,
    },
    savedText: {
        flex: 1,
        gap: 2,
    },
    savedTitle: {
        fontSize: 15,
        fontWeight: '500',
        color: textColor.primary,
    },
    savedInto: {
        fontSize: 13,
        color: textColor.secondary,
    },

    // ─── Footer ──────────────────────────────────────────────────────────────
    footer: {
        paddingTop: 14,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderTopColor: border.hairline,
        backgroundColor: surface.screen,
        gap: 6,
    },
    primaryBtn: {
        minHeight: 56,
        borderRadius: 16,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
    },
    primaryBtnText: {
        color: accent.onAccent,
        fontWeight: '600',
        textAlign: 'center',
    },
    shareBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        minHeight: 44,
    },
    shareText: {
        fontSize: 13,
        fontWeight: '500',
        color: textColor.secondary,
    },
});
