// app/family/monitor/[linkId].tsx — family monitoring, one screen for both sides.
//
// The role comes off the link, not the route, so a parent and a member opening
// the same URL each get their own half:
//   PARENT  ask → waiting → summary + limits (Pro-gated on the ask and on
//           saving a limit; reading is worthless without one of those).
//   MEMBER  what is being shared, the limits set on them, and a one-tap exit.
//
// What is shared is deliberately narrow and stated on every state: period
// TOTALS and a category breakdown. The server has no RPC that returns a
// family member's individual transactions, so no amount of Pro buys one.

import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Clock, Eye, Plus, ShieldCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
import { DeleteButton } from '../../../components/ui/ActionButtons';
import { TextInput } from '../../../components/TextInput';
import { CATEGORY_COLORS, CATEGORY_EMOJIS, CATEGORY_NAMES } from '../../../constants/Categories';
import { formatMoneyAnyCurrency, SUPPORTED_CURRENCIES, type CurrencyCode } from '../../../constants/Currencies';
import { useCurrency } from '../../../context/CurrencyContext';
import { useProStatus } from '../../../context/ProStatusContext';
import { useFamily } from '../../../hooks/useFamily';
import { canonicalizeTransactionCategory } from '../../../lib/budgetCategories';
import {
    getFamilySpendingSummary,
    notifyFamilyLinkEvent,
    removeFamilySpendingLimit,
    requestFamilyMonitoring,
    respondFamilyMonitoring,
    setFamilySpendingLimit,
    stopFamilyMonitoring,
    type FamilyRpcResult,
    type FamilySpendingSummary,
} from '../../../lib/family';
import {
    computeLimitSpend,
    fetchFamilyLimits,
    limitStatus,
    type FamilySpendingLimit,
    type LimitPeriod,
} from '../../../lib/familyLimits';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { safeGoBack } from '../../../lib/navigation';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { withTimeout } from '../../../lib/subscription';

const COLORS = {
    bg: '#0B0F14',
    surface: '#111827',
    surfaceAlt: '#0F172A',
    border: '#1F2937',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textFaint: '#6B7280',
    emerald: '#10B981',
    amber: '#F59E0B',
    danger: '#EF4444',
};

const STATUS_COLOR: Record<'ok' | 'approaching' | 'over', string> = {
    ok: COLORS.emerald,
    approaching: COLORS.amber,
    over: COLORS.danger,
};

const PERIOD_LABEL: Record<LimitPeriod, string> = {
    weekly: 'Weekly',
    monthly: 'Monthly',
};

/**
 * Hard ceiling on every awaited call on this screen. supabase-js RPCs carry no
 * timeout of their own, so a stalled socket would otherwise leave `busy` /
 * `dataLoading` true forever — a screen with a spinner and no way out. On
 * timeout the promise rejects and the existing catch paths take over (the
 * error state for loads, the "Something went wrong" Alert for actions).
 */
const RPC_TIMEOUT_MS = 12000;

interface BreakdownLine {
    category: string;
    amount: number;
}

/**
 * Fold the server's RAW category→sum map onto the canonical 10, biggest
 * first. Uses the TRANSACTION canonicalizer (not the budget one) so the bars
 * agree with computeLimitSpend — a limit and the bar above it must never
 * disagree about which bucket a spend landed in.
 */
function foldBreakdown(categories: Record<string, number> | undefined): BreakdownLine[] {
    const folded: Record<string, number> = {};
    for (const [key, value] of Object.entries(categories ?? {})) {
        const amount = Number(value) || 0;
        if (amount <= 0) continue;
        const canonical = canonicalizeTransactionCategory(key);
        folded[canonical] = (folded[canonical] || 0) + amount;
    }
    return Object.entries(folded)
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount);
}

/**
 * "€45.20 · $12.00" — linked-account spend in other currencies, biggest
 * first. These sums are EXCLUDED from the window total (no conversion is
 * attempted server-side), so surfacing them is what keeps a kid spending
 * abroad from looking like a kid not spending. null → nothing to show.
 */
function foreignSpendLine(foreign: Record<string, number> | undefined): string | null {
    const entries = Object.entries(foreign ?? {})
        .map(([code, value]) => [code, Number(value) || 0] as const)
        .filter(([, value]) => value > 0)
        .sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return null;
    return entries.map(([code, value]) => formatMoneyAnyCurrency(value, code)).join(' · ');
}

function SummaryBlock({
    title,
    total,
    lines,
    currencyCode,
    foreign,
}: {
    title: string;
    total: number;
    lines: BreakdownLine[];
    currencyCode: string;
    foreign?: Record<string, number>;
}) {
    const max = lines.length > 0 ? lines[0].amount : 0;
    const foreignLine = foreignSpendLine(foreign);
    return (
        <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>{title}</Text>
            <Text style={styles.summaryTotal}>{formatMoneyAnyCurrency(total, currencyCode)}</Text>
            {foreignLine ? (
                <Text style={styles.summaryForeign} translate={false}>
                    {`${translateUiString('Also, in other currencies (not in the total):')} ${foreignLine}`}
                </Text>
            ) : null}
            {lines.length === 0 ? (
                <Text style={styles.summaryEmpty}>Nothing spent yet.</Text>
            ) : (
                lines.map((line) => (
                    <View key={line.category} style={styles.barRow}>
                        <Text style={styles.barLabel} numberOfLines={1}>
                            {CATEGORY_EMOJIS[line.category] ?? '📦'} {line.category}
                        </Text>
                        <View style={styles.barTrack}>
                            <View
                                style={[
                                    styles.barFill,
                                    {
                                        width: `${max > 0 ? Math.max(4, Math.round((line.amount / max) * 100)) : 0}%`,
                                        backgroundColor: CATEGORY_COLORS[line.category] ?? COLORS.emerald,
                                    },
                                ]}
                            />
                        </View>
                        <Text style={styles.barValue}>{formatMoneyAnyCurrency(line.amount, currencyCode)}</Text>
                    </View>
                ))
            )}
        </View>
    );
}

export default function FamilyMonitorScreen() {
    const params = useLocalSearchParams<{ linkId?: string | string[] }>();
    const linkId = Array.isArray(params.linkId) ? params.linkId[0] : params.linkId ?? '';

    const { currencyCode } = useCurrency();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const { links, loading: familyLoading, refresh: refreshFamily } = useFamily();

    const link = useMemo(() => links.find((l) => l.id === linkId) ?? null, [links, linkId]);
    const role = link?.myRole ?? null;
    const name = link?.counterpart.name || 'Family member';
    const isActive = !!link?.monitoringConsentedAt;
    const isPending = !!link?.monitoringRequestedAt && !link?.monitoringConsentedAt;

    const [summary, setSummary] = useState<FamilySpendingSummary | null>(null);
    const [limits, setLimits] = useState<FamilySpendingLimit[]>([]);
    const [dataLoading, setDataLoading] = useState(false);
    const [dataError, setDataError] = useState(false);
    /**
     * The summary RPC refused for a reason that is a STATE, not a failure:
     * the parent's Pro lapsed. Distinct from dataError so the screen can say
     * "resubscribe" instead of a misleading "pull to refresh".
     */
    const [summaryBlocked, setSummaryBlocked] = useState<'pro_required' | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [busy, setBusy] = useState(false);

    // ── Limit editor ─────────────────────────────────────────────────────
    const [limitModalVisible, setLimitModalVisible] = useState(false);
    const [editingLimit, setEditingLimit] = useState<FamilySpendingLimit | null>(null);
    const [limitCategory, setLimitCategory] = useState<string | null>(null);
    const [limitPeriod, setLimitPeriod] = useState<LimitPeriod>('weekly');
    const [limitAmount, setLimitAmount] = useState('');
    const [limitSaving, setLimitSaving] = useState(false);

    // Everything is quoted in the MEMBER's money — a limit the parent reads in
    // their own currency but the member spends in theirs would be a lie.
    const displayCurrency = summary?.currency_code || limits[0]?.currencyCode || currencyCode;
    const displaySymbol = SUPPORTED_CURRENCIES[displayCurrency as CurrencyCode]?.symbol ?? displayCurrency;

    // The family re-read is a supabase call too. It is best-effort here — the
    // action it follows has already landed — so a stall is swallowed rather
    // than surfaced, but it still has to resolve or `busy`/`refreshing` wedge.
    const refreshFamilySafe = useCallback(
        () => withTimeout(refreshFamily(), RPC_TIMEOUT_MS, 'family refresh').catch(() => {}),
        [refreshFamily],
    );

    const loadData = useCallback(async () => {
        if (!linkId || !isActive) {
            setSummary(null);
            setLimits([]);
            setDataError(false);
            setSummaryBlocked(null);
            return;
        }
        setDataLoading(true);
        try {
            const limitRows = await withTimeout(fetchFamilyLimits([linkId]), RPC_TIMEOUT_MS, 'family limits');
            setLimits(limitRows);
            // BOTH sides fetch the summary now: the parent to monitor, the
            // member to see their own usage against the limits (the RPC lets
            // either participant read since 2026-08-23 — it is the member's
            // own data, and one server fold beats a second client one that
            // could drift from what the parent is shown).
            const res = await withTimeout(getFamilySpendingSummary(linkId), RPC_TIMEOUT_MS, 'family summary');
            if (!res.error && res.week && res.month) {
                setSummary({
                    currency_code: res.currency_code ?? '',
                    week: res.week,
                    month: res.month,
                });
                setSummaryBlocked(null);
            } else if (res.error === 'pro_required') {
                // A refusal, not a failure — surface the resubscribe path
                // instead of a blank where the summary used to be.
                setSummary(null);
                setSummaryBlocked('pro_required');
            } else if (
                (role === 'member' && res.error === 'not_authorized')
                || res.error === 'not_consented'
                || res.error === 'link_not_found'
            ) {
                // Pre-2026-08-23 backend (member reads not supported yet), or
                // a link whose state moved under us (consent revoked, link
                // removed) — the family refresh will re-render the right
                // branch. Absence of data, not an error.
                setSummary(null);
                setSummaryBlocked(null);
            } else if (res.error) {
                throw new Error(res.error);
            } else {
                setSummary(null);
                setSummaryBlocked(null);
            }
            setDataError(false);
        } catch {
            // Keep whatever was last loaded — a flaky refresh must not read as
            // "they spent nothing this week" (or, on the limits list, "no
            // limits exist").
            setDataError(true);
        } finally {
            setDataLoading(false);
        }
    }, [linkId, isActive, role]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    // Coming BACK to this screen refetches: consent may have landed, a limit
    // may have been added from the other side, spend moves all day. The first
    // focus is skipped — the mount effect above already loaded.
    const focusedOnceRef = useRef(false);
    useFocusEffect(
        useCallback(() => {
            if (!focusedOnceRef.current) {
                focusedOnceRef.current = true;
                return;
            }
            void refreshFamilySafe();
            void loadData();
        }, [refreshFamilySafe, loadData]),
    );

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refreshFamilySafe();
            await loadData();
        } finally {
            setRefreshing(false);
        }
    }, [refreshFamilySafe, loadData]);

    // ── Pro gate + RPC result helpers (same shape as the family hub) ─────
    const requirePro = useCallback((): boolean => {
        if (proStatusLoading) return false;
        if (viewerIsPro) return false;
        openPaywall('familyMonitoring');
        return true;
    }, [proStatusLoading, viewerIsPro, openPaywall]);

    const handleRpcResult = useCallback((res: FamilyRpcResult): boolean => {
        if (res.error === 'pro_required') {
            openPaywall('familyMonitoring');
            return false;
        }
        if (res.error === 'declined_recently') {
            // Server-side 72h anti-pestering cooldown after a decline. Say so
            // plainly instead of the generic failure Alert — nothing is broken.
            Alert.alert('They said no recently', `You can ask ${name} again in a few days.`);
            return false;
        }
        if (res.error) {
            Alert.alert('Something went wrong', res.message || 'Please try again.');
            return false;
        }
        return true;
    }, [openPaywall, name]);

    // ── Parent actions ───────────────────────────────────────────────────
    const handleAsk = useCallback(async () => {
        if (!linkId) return;
        if (requirePro()) return;
        setBusy(true);
        try {
            const res = await withTimeout(requestFamilyMonitoring(linkId), RPC_TIMEOUT_MS, 'request monitoring');
            if (!handleRpcResult(res)) return;
            notifyFamilyLinkEvent(linkId, 'monitor_requested');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            await refreshFamilySafe();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setBusy(false);
        }
    }, [linkId, requirePro, handleRpcResult, refreshFamilySafe]);

    const handleStop = useCallback((confirmTitle: string, confirmBody: string, confirmCta: string) => {
        if (!linkId) return;
        Alert.alert(confirmTitle, confirmBody, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: confirmCta,
                style: 'destructive',
                onPress: async () => {
                    setBusy(true);
                    try {
                        const res = await withTimeout(stopFamilyMonitoring(linkId), RPC_TIMEOUT_MS, 'stop monitoring');
                        if (!handleRpcResult(res)) return;
                        notifyFamilyLinkEvent(linkId, 'monitor_stopped');
                        setSummary(null);
                        setLimits([]);
                        await refreshFamilySafe();
                    } catch {
                        Alert.alert('Something went wrong', 'Please try again.');
                    } finally {
                        setBusy(false);
                    }
                },
            },
        ]);
    }, [linkId, handleRpcResult, refreshFamilySafe]);

    // ── Member actions ───────────────────────────────────────────────────
    const handleRespond = useCallback(async (accept: boolean) => {
        if (!linkId) return;
        setBusy(true);
        try {
            const res = await withTimeout(respondFamilyMonitoring(linkId, accept), RPC_TIMEOUT_MS, 'respond monitoring');
            if (!handleRpcResult(res)) return;
            notifyFamilyLinkEvent(linkId, accept ? 'monitor_accepted' : 'monitor_declined');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            await refreshFamilySafe();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setBusy(false);
        }
    }, [linkId, handleRpcResult, refreshFamilySafe]);

    // ── Limits ───────────────────────────────────────────────────────────
    const openNewLimit = useCallback(() => {
        setEditingLimit(null);
        setLimitCategory(null);
        setLimitPeriod('weekly');
        setLimitAmount('');
        setLimitModalVisible(true);
    }, []);

    const openEditLimit = useCallback((limit: FamilySpendingLimit) => {
        setEditingLimit(limit);
        setLimitCategory(limit.category);
        setLimitPeriod(limit.period);
        setLimitAmount(String(limit.limitAmount));
        setLimitModalVisible(true);
    }, []);

    const handleSaveLimit = useCallback(async () => {
        if (!linkId) return;
        const amount = parseMoneyInput(limitAmount, displayCurrency);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Add an amount', 'Enter how much they can spend.');
            return;
        }
        if (requirePro()) return;
        setLimitSaving(true);
        try {
            const res = await withTimeout(
                setFamilySpendingLimit(linkId, limitCategory, limitPeriod, amount),
                RPC_TIMEOUT_MS,
                'save limit',
            );
            if (!handleRpcResult(res)) return;
            setLimitModalVisible(false);
            await loadData();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setLimitSaving(false);
        }
    }, [linkId, limitAmount, limitCategory, limitPeriod, displayCurrency, requirePro, handleRpcResult, loadData]);

    const handleDeleteLimit = useCallback((limit: FamilySpendingLimit) => {
        Alert.alert(
            'Remove this limit?',
            'They will no longer have a cap on this.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const res = await withTimeout(
                                removeFamilySpendingLimit(limit.id),
                                RPC_TIMEOUT_MS,
                                'remove limit',
                            );
                            if (!handleRpcResult(res)) return;
                            await loadData();
                        } catch {
                            Alert.alert('Something went wrong', 'Please try again.');
                        }
                    },
                },
            ],
        );
    }, [handleRpcResult, loadData]);

    const weekLines = useMemo(() => foldBreakdown(summary?.week.categories), [summary]);
    const monthLines = useMemo(() => foldBreakdown(summary?.month.categories), [summary]);
    const categorySums = useMemo(
        () => ({
            week: summary?.week.categories ?? {},
            month: summary?.month.categories ?? {},
        }),
        [summary],
    );

    const header = (
        <View style={styles.header}>
            <Pressable
                onPress={() => safeGoBack('/family')}
                style={styles.backBtn}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Go back')}
            >
                <ArrowLeft color={COLORS.text} size={22} />
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>Monitoring</Text>
            <View style={styles.backBtn} />
        </View>
    );

    if (familyLoading && !link) {
        return (
            <SafeAreaView style={styles.safe}>
                <Stack.Screen options={{ headerShown: false }} />
                {header}
                <View style={styles.loadingWrap}>
                    <ActivityIndicator size="small" color={COLORS.emerald} />
                </View>
            </SafeAreaView>
        );
    }

    if (!link) {
        return (
            <SafeAreaView style={styles.safe}>
                <Stack.Screen options={{ headerShown: false }} />
                {header}
                <View style={styles.loadingWrap}>
                    <Text style={styles.notFoundText}>This family link isn't available anymore.</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safe}>
            <Stack.Screen options={{ headerShown: false }} />
            {header}

            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.emerald} />}
            >
                {/* ── PARENT ─────────────────────────────────────────────── */}
                {role === 'parent' && !isActive && !isPending && (
                    <View style={styles.heroWrap}>
                        <View style={styles.heroIconRing}>
                            <Eye size={28} color={COLORS.emerald} />
                        </View>
                        <Text style={styles.heroTitle}>See how {name} is doing</Text>
                        <Text style={styles.heroSubtitle}>
                            See {name}'s spending summary — totals and categories only, never individual transactions. They have to agree first.
                        </Text>
                        <Pressable
                            style={[styles.primaryCta, busy && styles.btnDisabled]}
                            onPress={handleAsk}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Ask to monitor')}
                            testID="family-monitor-ask-btn"
                        >
                            {busy ? <ActivityIndicator size="small" color="#000000" /> : (
                                <Text style={styles.primaryCtaText}>Ask {name}</Text>
                            )}
                        </Pressable>
                    </View>
                )}

                {role === 'parent' && isPending && (
                    <View style={styles.heroWrap}>
                        <View style={styles.heroIconRing}>
                            <Clock size={28} color={COLORS.amber} />
                        </View>
                        <Text style={styles.heroTitle}>Waiting on {name}</Text>
                        <Text style={styles.heroSubtitle}>
                            We've asked {name} to share their spending summary. You'll see it here as soon as they agree.
                        </Text>
                        <Pressable
                            style={[styles.secondaryCta, busy && styles.btnDisabled]}
                            onPress={() => handleStop(
                                'Cancel the request?',
                                `${name} won't be asked again unless you ask.`,
                                'Cancel request',
                            )}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Cancel request')}
                            testID="family-monitor-cancel-btn"
                        >
                            <Text style={styles.secondaryCtaText}>Cancel request</Text>
                        </Pressable>
                    </View>
                )}

                {role === 'parent' && isActive && (
                    <>
                        <View style={styles.noticeCard}>
                            <ShieldCheck size={16} color={COLORS.emerald} />
                            <Text style={styles.noticeText}>
                                {name} is sharing their spending summary — totals and categories only, never individual transactions.
                            </Text>
                        </View>

                        {summaryBlocked === 'pro_required' ? (
                            // A lapsed subscription is a state with a way
                            // forward, not a load failure — this used to
                            // render as an unexplained blank.
                            <View style={styles.summaryCard}>
                                <Text style={styles.summaryLabel}>Summary paused</Text>
                                <Text style={styles.emptyText}>
                                    Your Stash Pro has ended, so spending summaries and limit alerts are paused. The limits you set are kept and pick up where they left off when you resubscribe.
                                </Text>
                                <Pressable
                                    style={styles.primaryCta}
                                    onPress={() => openPaywall('familyMonitoring')}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('See Stash Pro plans')}
                                    testID="family-monitor-resubscribe-btn"
                                >
                                    <Text style={styles.primaryCtaText}>See Stash Pro plans</Text>
                                </Pressable>
                            </View>
                        ) : dataLoading && !summary ? (
                            <View style={styles.loadingWrap}>
                                <ActivityIndicator size="small" color={COLORS.emerald} />
                            </View>
                        ) : dataError && !summary ? (
                            <Text style={styles.notFoundText}>Couldn't load their summary. Pull to refresh.</Text>
                        ) : summary ? (
                            <>
                                <SummaryBlock
                                    title="This week"
                                    total={summary.week.total}
                                    lines={weekLines}
                                    currencyCode={displayCurrency}
                                    foreign={summary.week.foreign}
                                />
                                <SummaryBlock
                                    title="This month"
                                    total={summary.month.total}
                                    lines={monthLines}
                                    currencyCode={displayCurrency}
                                    foreign={summary.month.foreign}
                                />
                            </>
                        ) : null}

                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Spending limits</Text>
                            <Pressable
                                onPress={openNewLimit}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Add a limit')}
                                testID="family-monitor-add-limit-btn"
                            >
                                <Plus size={20} color={COLORS.text} />
                            </Pressable>
                        </View>

                        {limits.length === 0 ? (
                            // A failed fetch is UNKNOWN, not "no limits" —
                            // asserting an empty list on a flaky network told
                            // the parent their caps were gone.
                            <Text style={styles.emptyText}>
                                {dataError
                                    ? "Couldn't load the limits. Pull to refresh."
                                    : 'No limits yet — add one to cap what they spend.'}
                            </Text>
                        ) : (
                            limits.map((limit) => {
                                // No summary (failed fetch, or not loaded yet) means the SPEND
                                // is unknown — not zero. Folding that into a green "On track"
                                // bar at 0% would assert the opposite of a limit that may well
                                // be blown, so the ceiling is shown on its own until the
                                // summary lands: no bar, no status chip.
                                const spent = summary ? computeLimitSpend(limit, categorySums) : null;
                                const status = spent == null ? null : limitStatus(spent, limit.limitAmount);
                                const color = status ? STATUS_COLOR[status] : COLORS.textFaint;
                                const pct = spent != null && limit.limitAmount > 0
                                    ? Math.min(100, Math.round((spent / limit.limitAmount) * 100))
                                    : 0;
                                return (
                                    <View key={limit.id} style={styles.limitCard} testID={`family-limit-${limit.id}`}>
                                        <Pressable
                                            style={styles.limitMain}
                                            onPress={() => openEditLimit(limit)}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Edit limit')}
                                        >
                                            <View style={styles.limitTopRow}>
                                                <Text style={styles.limitTitle} numberOfLines={1}>
                                                    {limit.category
                                                        ? `${CATEGORY_EMOJIS[limit.category] ?? '📦'} ${limit.category}`
                                                        : 'Overall'}
                                                </Text>
                                                {status ? (
                                                    <Text style={[styles.limitStatusText, { color }]}>
                                                        {status === 'over'
                                                            ? 'Over limit'
                                                            : status === 'approaching'
                                                                ? 'Close to limit'
                                                                : 'On track'}
                                                    </Text>
                                                ) : null}
                                            </View>
                                            {spent != null ? (
                                                <View style={styles.barTrack}>
                                                    <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
                                                </View>
                                            ) : null}
                                            <Text style={styles.limitMeta}>
                                                {spent != null
                                                    ? `${formatMoneyAnyCurrency(spent, limit.currencyCode || displayCurrency)} of `
                                                    : ''}
                                                {formatMoneyAnyCurrency(limit.limitAmount, limit.currencyCode || displayCurrency)}
                                                {' · '}{PERIOD_LABEL[limit.period]}
                                            </Text>
                                        </Pressable>
                                        <DeleteButton
                                            onPress={() => handleDeleteLimit(limit)}
                                            variant="bare"
                                            color={COLORS.textFaint}
                                            style={styles.limitDeleteBtn}
                                            accessibilityLabel={translateUiString('Remove limit')}
                                        />
                                    </View>
                                );
                            })
                        )}

                        <Pressable
                            style={[styles.dangerBtn, busy && styles.btnDisabled]}
                            onPress={() => handleStop(
                                'Stop monitoring?',
                                `You'll stop seeing ${name}'s spending summary, and their limits will be removed.`,
                                'Stop monitoring',
                            )}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Stop monitoring')}
                            testID="family-monitor-stop-btn"
                        >
                            <Text style={styles.dangerBtnText}>Stop monitoring</Text>
                        </Pressable>
                    </>
                )}

                {/* ── MEMBER ─────────────────────────────────────────────── */}
                {role === 'member' && isPending && (
                    <View style={styles.heroWrap}>
                        <View style={styles.heroIconRing}>
                            <Eye size={28} color={COLORS.amber} />
                        </View>
                        <Text style={styles.heroTitle}>{name} wants to see your spending summary</Text>
                        <Text style={styles.heroSubtitle}>
                            They'd see your weekly and monthly totals and which categories you spend in — never your individual transactions. You can stop any time.
                        </Text>
                        <Pressable
                            style={[styles.primaryCta, busy && styles.btnDisabled]}
                            onPress={() => handleRespond(true)}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Accept')}
                            testID="family-monitor-accept-btn"
                        >
                            {busy ? <ActivityIndicator size="small" color="#000000" /> : (
                                <Text style={styles.primaryCtaText}>Accept</Text>
                            )}
                        </Pressable>
                        <Pressable
                            style={[styles.secondaryCta, busy && styles.btnDisabled]}
                            onPress={() => handleRespond(false)}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Decline')}
                            testID="family-monitor-decline-btn"
                        >
                            <Text style={styles.secondaryCtaText}>Decline</Text>
                        </Pressable>
                    </View>
                )}

                {role === 'member' && isActive && (
                    <>
                        <View style={styles.noticeCard}>
                            <ShieldCheck size={16} color={COLORS.emerald} />
                            <Text style={styles.noticeText}>
                                You're sharing your spending summary with {name} — totals and categories only, never individual transactions.
                            </Text>
                        </View>

                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Limits set on you</Text>
                        </View>

                        {dataLoading && limits.length === 0 ? (
                            <View style={styles.loadingWrap}>
                                <ActivityIndicator size="small" color={COLORS.emerald} />
                            </View>
                        ) : limits.length === 0 ? (
                            // Same discipline as the parent side: a failed
                            // fetch must never read as "you're uncapped".
                            <Text style={styles.emptyText}>
                                {dataError
                                    ? "Couldn't load your limits. Pull to refresh."
                                    : 'No limits set on you.'}
                            </Text>
                        ) : (
                            limits.map((limit) => {
                                // The member's own usage against the limit —
                                // same fold, same summary payload the parent
                                // sees, so the two sides can never disagree.
                                // No summary (pre-migration backend, or a
                                // failed fetch) → ceiling only, no bar: the
                                // spend is unknown, not zero.
                                const spent = summary ? computeLimitSpend(limit, categorySums) : null;
                                const status = spent == null ? null : limitStatus(spent, limit.limitAmount);
                                const color = status ? STATUS_COLOR[status] : COLORS.textFaint;
                                const pct = spent != null && limit.limitAmount > 0
                                    ? Math.min(100, Math.round((spent / limit.limitAmount) * 100))
                                    : 0;
                                const remaining = Math.max(0, limit.limitAmount - (spent ?? 0));
                                return (
                                    <View key={limit.id} style={styles.limitCard} testID={`family-limit-${limit.id}`}>
                                        <View style={styles.limitMain}>
                                            <View style={styles.limitTopRow}>
                                                <Text style={styles.limitTitle} numberOfLines={1}>
                                                    {limit.category
                                                        ? `${CATEGORY_EMOJIS[limit.category] ?? '📦'} ${limit.category}`
                                                        : 'Overall'}
                                                </Text>
                                                {status ? (
                                                    <Text style={[styles.limitStatusText, { color }]} translate={false}>
                                                        {status === 'over'
                                                            ? translateUiString('Limit reached')
                                                            : translateUiString('{amount} left')
                                                                .replace('{amount}', formatMoneyAnyCurrency(remaining, limit.currencyCode || displayCurrency))}
                                                    </Text>
                                                ) : null}
                                            </View>
                                            {spent != null ? (
                                                <View style={styles.barTrack}>
                                                    <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
                                                </View>
                                            ) : null}
                                            <Text style={styles.limitMeta}>
                                                {spent != null
                                                    ? `${formatMoneyAnyCurrency(spent, limit.currencyCode || displayCurrency)} of `
                                                    : ''}
                                                {formatMoneyAnyCurrency(limit.limitAmount, limit.currencyCode || displayCurrency)}
                                                {' · '}{PERIOD_LABEL[limit.period]}
                                            </Text>
                                        </View>
                                    </View>
                                );
                            })
                        )}

                        {/* What the parent actually sees — shown to the member
                            verbatim. Transparency is the product here: consent
                            given to an unknown quantity gets revoked; consent
                            given to a visible, bounded summary sticks. */}
                        {summary ? (
                            <>
                                <View style={styles.sectionHeader}>
                                    <Text style={styles.sectionTitle} translate={false}>
                                        {`${translateUiString('What they see')} — ${name}`}
                                    </Text>
                                </View>
                                <SummaryBlock
                                    title="This week"
                                    total={summary.week.total}
                                    lines={weekLines}
                                    currencyCode={displayCurrency}
                                    foreign={summary.week.foreign}
                                />
                                <SummaryBlock
                                    title="This month"
                                    total={summary.month.total}
                                    lines={monthLines}
                                    currencyCode={displayCurrency}
                                    foreign={summary.month.foreign}
                                />
                            </>
                        ) : null}

                        <Pressable
                            style={[styles.dangerBtn, busy && styles.btnDisabled]}
                            onPress={() => handleStop(
                                'Stop sharing?',
                                `${name} will stop seeing your spending summary.`,
                                'Stop sharing',
                            )}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Stop sharing')}
                            testID="family-monitor-stop-sharing-btn"
                        >
                            <Text style={styles.dangerBtnText}>Stop sharing</Text>
                        </Pressable>
                    </>
                )}

                {role === 'member' && !isActive && !isPending && (
                    <View style={styles.heroWrap}>
                        <View style={styles.heroIconRing}>
                            <Eye size={28} color={COLORS.textFaint} />
                        </View>
                        <Text style={styles.heroTitle}>Nothing is being shared</Text>
                        <Text style={styles.heroSubtitle}>
                            {name} isn't seeing your spending summary. If they ask, you'll get to decide here.
                        </Text>
                    </View>
                )}

                <View style={styles.footerSpacer} />
            </ScrollView>

            {/* Add / edit a limit (parent) */}
            <Modal
                visible={limitModalVisible}
                animationType="slide"
                transparent
                statusBarTranslucent
                onRequestClose={() => setLimitModalVisible(false)}
            >
                <Pressable style={() => styles.backdrop} onPress={() => setLimitModalVisible(false)} />
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                    <View style={styles.handle} />
                    <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>{editingLimit ? 'Edit limit' : 'New limit'}</Text>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>What for?</Text>
                            {editingLimit ? (
                                // The category is the limit's identity server-side (one row per
                                // link+category), so editing it here would leave the old row
                                // behind. Change the category by removing and re-adding.
                                <Text style={styles.staticValue}>
                                    {editingLimit.category
                                        ? `${CATEGORY_EMOJIS[editingLimit.category] ?? '📦'} ${editingLimit.category}`
                                        : 'Overall'}
                                </Text>
                            ) : (
                                <View style={styles.chipsRow}>
                                    <Pressable
                                        style={[styles.chip, limitCategory === null && styles.chipActive]}
                                        onPress={() => setLimitCategory(null)}
                                        accessibilityRole="button"
                                    >
                                        <Text style={[styles.chipText, limitCategory === null && styles.chipTextActive]}>Overall</Text>
                                    </Pressable>
                                    {CATEGORY_NAMES.map((cat) => {
                                        const active = limitCategory === cat;
                                        return (
                                            <Pressable
                                                key={cat}
                                                style={[styles.chip, active && styles.chipActive]}
                                                onPress={() => setLimitCategory(cat)}
                                                accessibilityRole="button"
                                            >
                                                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                                                    {CATEGORY_EMOJIS[cat] ?? '📦'} {cat}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            )}
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>How often?</Text>
                            <View style={styles.chipsRow}>
                                {(['weekly', 'monthly'] as LimitPeriod[]).map((p) => {
                                    const active = limitPeriod === p;
                                    return (
                                        <Pressable
                                            key={p}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() => setLimitPeriod(p)}
                                            accessibilityRole="button"
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>{PERIOD_LABEL[p]}</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Limit</Text>
                            <View style={styles.amountRow}>
                                <Text style={styles.currencyPrefix}>{displaySymbol}</Text>
                                <TextInput
                                    style={[styles.input, styles.amountInput]}
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textFaint}
                                    value={limitAmount}
                                    onChangeText={setLimitAmount}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                            <Text style={styles.helperText}>They'll see this limit on their side.</Text>
                        </View>

                        <Pressable
                            style={[styles.submitBtn, limitSaving && styles.btnDisabled]}
                            onPress={handleSaveLimit}
                            disabled={limitSaving}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Save limit')}
                            testID="family-monitor-save-limit-btn"
                        >
                            {limitSaving ? <ActivityIndicator size="small" color="#000000" /> : (
                                <Text style={styles.submitBtnText}>Save limit</Text>
                            )}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: { padding: 4, width: 30 },
    headerTitle: { flex: 1, fontSize: 16, color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    loadingWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
    notFoundText: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingVertical: 20 },
    content: { padding: 16, paddingBottom: 40 },
    footerSpacer: { height: 20 },

    heroWrap: { alignItems: 'center', paddingVertical: 24, gap: 8 },
    heroIconRing: {
        width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.10)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)',
        marginBottom: 4,
    },
    heroTitle: { fontSize: 19, color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    heroSubtitle: { fontSize: 13.5, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20, fontFamily: 'Inter_400Regular', maxWidth: 320 },

    primaryCta: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch',
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 14, marginTop: 14,
    },
    primaryCtaText: { color: '#000000', fontSize: 15, fontFamily: 'Inter_700Bold' },
    secondaryCta: {
        alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 14, marginTop: 10, alignSelf: 'stretch',
        borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface,
    },
    secondaryCtaText: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
    btnDisabled: { opacity: 0.7 },

    noticeCard: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 14,
        backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
    },
    noticeText: { flex: 1, color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_400Regular' },

    summaryCard: {
        padding: 16, borderRadius: 16, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
    },
    summaryLabel: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_700Bold', textTransform: 'uppercase', letterSpacing: 0.5 },
    summaryTotal: { color: COLORS.text, fontSize: 26, fontFamily: 'Inter_700Bold', marginTop: 4, marginBottom: 10 },
    summaryEmpty: { color: COLORS.textFaint, fontSize: 12.5, fontFamily: 'Inter_400Regular' },
    summaryForeign: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 2, marginBottom: 4 },

    barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
    barLabel: { width: 108, color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_600SemiBold' },
    barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: COLORS.surfaceAlt, overflow: 'hidden' },
    barFill: { height: 8, borderRadius: 4 },
    barValue: { width: 76, textAlign: 'right', color: COLORS.text, fontSize: 12, fontFamily: 'Inter_600SemiBold' },

    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 8 },
    sectionTitle: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_700Bold', textTransform: 'uppercase', letterSpacing: 0.5 },
    emptyText: { color: COLORS.textFaint, fontSize: 13, fontFamily: 'Inter_400Regular', paddingVertical: 12 },

    limitCard: {
        flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12, marginBottom: 8,
    },
    limitMain: { flex: 1, gap: 6 },
    limitTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    limitTitle: { flex: 1, color: COLORS.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    limitStatusText: { fontSize: 11, fontFamily: 'Inter_700Bold' },
    limitMeta: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular' },
    limitDeleteBtn: { padding: 6 },

    dangerBtn: {
        alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 14, marginTop: 20,
        borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.10)',
    },
    dangerBtnText: { color: COLORS.danger, fontSize: 15, fontFamily: 'Inter_600SemiBold' },

    // Modal / sheet
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheet: {
        position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '85%',
        backgroundColor: COLORS.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22,
        borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 0,
    },
    handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginTop: 10 },
    sheetContent: { padding: 20, paddingBottom: 36 },
    sheetHeader: { marginBottom: 16 },
    sheetTitle: { color: COLORS.text, fontSize: 18, fontFamily: 'Inter_700Bold' },

    inputGroup: { marginBottom: 16 },
    label: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', marginBottom: 6 },
    staticValue: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
    input: {
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12,
        paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text, fontSize: 15, fontFamily: 'Inter_400Regular',
    },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    currencyPrefix: { color: COLORS.textMuted, fontSize: 18, fontFamily: 'Inter_700Bold' },
    amountInput: { flex: 1 },
    helperText: { color: COLORS.textFaint, fontSize: 11.5, marginTop: 6, fontFamily: 'Inter_400Regular' },

    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1, borderColor: COLORS.border, maxWidth: 160,
    },
    chipActive: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    chipText: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold' },
    chipTextActive: { color: '#000000' },

    submitBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 14, marginTop: 6,
    },
    submitBtnText: { color: '#000000', fontSize: 15, fontFamily: 'Inter_700Bold' },
});
