import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { router } from 'expo-router';
import { ArrowRight, ChevronRight, Flame, RefreshCw } from 'lucide-react-native';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CategoryBudgetStatus } from '../hooks/useDashboardData';
import { useInFirstDays } from '../hooks/useInFirstDays';
import { Goal } from '../hooks/useGoals';
import { sortGoalsForDisplay } from '../lib/goalPriority';
import { Analytics } from '../lib/analytics';
import { DEMO_AI_INSIGHT, USE_DEMO_DATA } from '../lib/demoData';
import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS } from '../lib/featureNudges';
import { getFinancialAdvice, isGeminiClientErrorText, WHISPER_CLIENT_CAPS } from '../lib/gemini_v2';
import {
    buildStandardPrompt,
    parseWhisperReply,
    restoreCurrencySymbol,
    serializeWhisperReply,
    type WhisperAction,
    type WhisperReply,
} from '../lib/aiWhisperPrompt';
import { scrubAtlasReply } from '../lib/api/geminiWrapper';
import { requestBudgetModalOpen } from '../lib/dashboardEvents';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import type { WeeklyAiFigures } from '../lib/weeklySafeToSpend';
import { setQuickExpensePrefill } from '../lib/quickExpensePrefill';
import { ReplyFeedback } from './chat/ReplyFeedback';
import { ensureStashProSync, getSubscriptionStatus } from '../lib/subscription';
import { ProPaywallModal } from './ProPaywallModal';
import { useLanguage } from '../context/LanguageContext';
import { translateUiString } from '../lib/i18n/translationStore';

interface BudgetInsightCardProps {
    safeToSpend: number;
    /** The week the home hero headlines (lib/weeklySafeToSpend.ts); omitted with a runway hero. */
    weekly?: WeeklyAiFigures | null;
    totalLocked: number;
    recentTransactions: { description: string; amount: number }[];
    currencySymbol: string;
    currencyCode: string;
    monthlyBudget: number;
    weeklySpending: number;
    categoryBudgets: CategoryBudgetStatus[];
    goals?: Goal[];
    userId?: string;
    onPress?: () => void;
    /** The insight's "open_budgets" button. Falls back to the dashboard event. */
    onOpenBudgets?: () => void;
    /** Home "focused" look: "Today's tip", chevron in the header, no streak pill. */
    focused?: boolean;
    /** Hides the "Upgrade to Pro" line (the Pro banner is already showing). */
    hideUpgrade?: boolean;
    /** Today's catch-up is done: a "log a spend" nudge would contradict it, so the card stays out of the way. */
    quietLogNudge?: boolean;
}

/** The static line a brand-new user (no transactions) is shown. Also the text the
 *  focused look swaps for its own first-read copy. */
const FIRST_READ_WELCOME = "Start logging a few expenses — or import a bank statement — and I'll give you a useful first read.";
const FOCUSED_FIRST_READ = "Log a few expenses and I'll give you a useful first read.";

// Button text when the server sends an action without a usable label.
const DEFAULT_ACTION_LABEL: Record<WhisperAction['kind'], string> = {
    log_expense: 'Log a spend',
    open_atlas: 'Ask Atlas',
    open_budgets: 'Edit budget',
};

// Stable per-reply id for thumbs feedback (the card has no server row id).
function whisperReplyRef(text: string): string {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
}

const INSIGHT_STORAGE_KEY = 'budget_insight_cache_v2';
const WHISPER_REFRESH_COOLDOWN_MS = 60_000;
// Persistent daily-fetch marker — survives content cache eviction and sign-out/sign-in cycles.
// Key format: @stashai:whisper_free_lastFetch:{userId}:{YYYY-MM-DD}
// Value: '1' (just a flag — the insight itself is stored in the content cache key)
const WHISPER_FREE_MARKER_KEY = '@stashai:whisper_free_lastFetch';
// Once-per-install guard for the aha_cta_shown analytics event. The CTA itself is
// nudge-gated (DB), but a failed nudge write can re-show it across sessions; this
// keeps the "shown" funnel event counting unique users once (the right denominator).
const AHA_CTA_SHOWN_KEY = '@stashai:aha_cta_shown_v1';
// Daily-insight streak (growth plan #5): a day counts when the user opens the app
// and sees their Whisper. Stored per-user as { date, count }; AsyncStorage-only,
// so it resets on reinstall (acceptable for a habit nudge). Milestones fire once.
const INSIGHT_STREAK_KEY = '@stashai:insight_streak';
const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];


/**
 * Record today as a streak day. Idempotent per calendar day: the first call each
 * day increments (or resets if a day was missed), later calls return the same
 * count with isNewDay=false. Never throws.
 */
async function recordInsightStreakDay(userId: string): Promise<{ count: number; isNewDay: boolean }> {
    try {
        const key = `${INSIGHT_STREAK_KEY}:${userId}`;
        const todayStr = new Date().toDateString();
        const raw = await AsyncStorage.getItem(key);
        let count = 0;
        let last = '';
        if (raw) {
            try { const p = JSON.parse(raw); count = p.count ?? 0; last = p.date ?? ''; } catch { /* corrupt → reset */ }
        }
        if (last === todayStr) return { count, isNewDay: false };
        // Calendar-based yesterday — DST-safe (setDate-1 vs fixed 24 h subtraction).
        // Storage format remains toDateString() so existing streak data is unaffected.
        const yy = new Date();
        yy.setDate(yy.getDate() - 1);
        const yesterdayStr = yy.toDateString();
        const next = last === yesterdayStr ? count + 1 : 1; // continue or restart
        await AsyncStorage.setItem(key, JSON.stringify({ date: todayStr, count: next }));
        return { count: next, isNewDay: true };
    } catch {
        return { count: 0, isNewDay: false };
    }
}

// Marker is per-language so switching language lets the user pull a fresh insight
// in the new language the same day (otherwise the daily cap would keep serving the
// old-language cached text).
async function hasFreeWhisperBeenFetchedToday(userId: string, lang: string): Promise<boolean> {
    const key = `${WHISPER_FREE_MARKER_KEY}:${userId}:${lang}:${new Date().toDateString()}`;
    const value = await AsyncStorage.getItem(key);
    return value === '1';
}

async function markFreeWhisperFetched(userId: string, lang: string): Promise<void> {
    const key = `${WHISPER_FREE_MARKER_KEY}:${userId}:${lang}:${new Date().toDateString()}`;
    await AsyncStorage.setItem(key, '1');
}

async function pruneWhisperCacheKeys(keepKey: string): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const stale = keys.filter(
            k => k.startsWith(INSIGHT_STORAGE_KEY) && k !== keepKey,
        );
        if (stale.length > 0) await AsyncStorage.multiRemove(stale);
    } catch { /* best-effort */ }
}

export interface AIWhisperRef {
    /**
     * Force-refresh the whisper (pull-to-refresh, a new or edited
     * transaction). Pro only: a free user keeps today's cached insight and
     * never gets a paywall from a refresh. Only the "Upgrade to Pro" tap
     * opens it. Never rejects.
     */
    fetchAIWhisper: (forceRefetch?: boolean) => Promise<void>;
}

export const AIWhisper = React.memo(forwardRef<AIWhisperRef, BudgetInsightCardProps>(function AIWhisper({
    safeToSpend,
    weekly = null,
    totalLocked,
    recentTransactions,
    currencySymbol,
    currencyCode,
    monthlyBudget,
    weeklySpending,
    categoryBudgets = [],
    goals = [],
    userId,
    onPress,
    onOpenBudgets,
    focused = false,
    hideUpgrade = false,
    quietLogNudge = false,
}, ref) {
    const [insight, setInsight] = useState<string | null>(null);
    // The one button a v2 reply can carry. Always cleared with the text it
    // came with, so a button never outlives its insight.
    const [whisperAction, setWhisperAction] = useState<WhisperAction | null>(null);
    const [loading, setLoading] = useState(true);
    const [backgroundLoading, setBackgroundLoading] = useState(false);
    const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [refreshCooldownSec, setRefreshCooldownSec] = useState(0);
    const [isProUser, setIsProUser] = useState(false);
    // Drives the drained-grey header treatment on a failed/timed-out fetch, so a
    // failure reads as a failure rather than as a very short insight.
    const [fetchFailed, setFetchFailed] = useState(false);
    const [pulseAnim] = useState(new Animated.Value(0.3));
    const { language } = useLanguage();
    const lastForceRefreshRef = useRef(0);
    // In-flight dedup: focus effects, realtime-driven refetches and manual
    // refreshes can fire in bursts — only one fetchInsight runs at a time.
    const inFlightRef = useRef(false);
    // Quiet first days (D5): no Atlas redirect under the insight, and no Pro
    // upsell in place of it, in the first 72h.
    const inFirstDays = useInFirstDays();

    // Latest props/state snapshot. The focus effect's deps are deliberately
    // length-based (jitter fix — see the comment on useFocusEffect below), so
    // the fetchInsight instance it invokes can be a stale closure. Everything
    // fetchInsight needs is therefore read through this ref, refreshed on
    // every render.
    const latestRef = useRef({
        safeToSpend, weekly, totalLocked, recentTransactions, currencySymbol,
        currencyCode, monthlyBudget, weeklySpending, categoryBudgets, goals,
        userId, language, insight, inFirstDays,
    });
    latestRef.current = {
        safeToSpend, weekly, totalLocked, recentTransactions, currencySymbol,
        currencyCode, monthlyBudget, weeklySpending, categoryBudgets, goals,
        userId, language, insight, inFirstDays,
    };

    /** Show a reply (fresh or cached) with its button, if it has one. */
    const showReply = useCallback((reply: WhisperReply) => {
        setInsight(reply.text);
        setWhisperAction(reply.action);
    }, []);

    /** Show a line of our own (welcome, fallback, error): never a button. */
    const showText = useCallback((text: string) => {
        setInsight(text);
        setWhisperAction(null);
    }, []);

    useEffect(() => {
        if (refreshCooldownSec <= 0) return;
        const timer = setInterval(() => {
            setRefreshCooldownSec(s => Math.max(0, s - 1));
        }, 1000);
        return () => clearInterval(timer);
    }, [refreshCooldownSec]);

    // ── "Ask Atlas about this" aha CTA (growth plan #1) ──────────────────────
    // The funnel's biggest cliff is users who never reach the AI. This turns the
    // passive Whisper insight into a one-tap Atlas chat about THEIR numbers. It's
    // shown until the user taps it (nudge-gated), then retires.
    const [askCtaEligible, setAskCtaEligible] = useState(false);
    const ctaShownFiredRef = useRef(false);

    // ── Daily-insight streak (growth plan #5) ────────────────────────────────
    const [streakDays, setStreakDays] = useState(0);
    const streakCheckedRef = useRef(false);

    useEffect(() => {
        // Count one streak day the first time a real insight is on screen this
        // mount; recordInsightStreakDay is itself idempotent per calendar day.
        if (loading || !insight || !userId || streakCheckedRef.current) return;
        streakCheckedRef.current = true;
        (async () => {
            const { count, isNewDay } = await recordInsightStreakDay(userId);
            setStreakDays(count);
            if (isNewDay && STREAK_MILESTONES.includes(count)) {
                Analytics.insightStreakMilestone(count);
            }
        })();
    }, [loading, insight, userId]);

    useEffect(() => {
        let cancelled = false;
        if (!userId) { setAskCtaEligible(false); return; }
        hasSeenNudge(userId, NUDGE_KEYS.askAtlasInsight)
            .then((seen) => { if (!cancelled) setAskCtaEligible(!seen); })
            .catch(() => { /* fail-closed: leave CTA hidden */ });
        return () => { cancelled = true; };
    }, [userId]);

    // The insight's own button, once its text is on screen. It is the card's
    // one button, so it outranks the Ask-Atlas CTA below. In the quiet first
    // days (D5) an "Ask Atlas" button is the Atlas redirect D5 turns off; a
    // "Log a spend" or "Edit budget" button still shows.
    const actionButton = !loading && !fetchFailed && !!insight
        && !(inFirstDays && whisperAction?.kind === 'open_atlas') ? whisperAction : null;

    // Only surface the CTA once a real insight is on screen (not while loading,
    // and not beside the upgrade line or the insight's own button — the card
    // shows one button at most). Never in the quiet first days (D5).
    const showAskCta = !inFirstDays && askCtaEligible && !loading && !!insight && !showUpgradePrompt && !actionButton;

    useEffect(() => {
        if (!showAskCta || ctaShownFiredRef.current) return;
        ctaShownFiredRef.current = true; // within-session guard
        (async () => {
            try {
                if (await AsyncStorage.getItem(AHA_CTA_SHOWN_KEY)) return; // already counted
                await AsyncStorage.setItem(AHA_CTA_SHOWN_KEY, '1');
            } catch { /* best-effort: fall through and fire */ }
            Analytics.ahaCtaShown();
        })();
    }, [showAskCta]);

    const handleAskAtlas = useCallback(() => {
        setAskCtaEligible(false);
        if (userId) void markNudgeSeen(userId, NUDGE_KEYS.askAtlasInsight, 'acted');
        Analytics.ahaCtaTapped();
        // Auto-sent as the user's first Atlas message (the route's ?ask= handler
        // applies the usual gating, so a capped user still sees the paywall). The
        // seed is deliberately a question so Atlas opens with a personalised read.
        const seed = translateUiString(
            'Give me a quick read on my money — what stands out right now, and the one thing I should do about it?'
        );
        router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}`);
    }, [userId]);

    const handleWhisperAction = useCallback((action: WhisperAction) => {
        switch (action.kind) {
            case 'log_expense':
                // Opens the global Quick Expense sheet (app/_layout.tsx), with
                // the server's guess (amount / description / category) left for
                // the sheet to take as it opens (lib/quickExpensePrefill.ts).
                setQuickExpensePrefill(action.prefill);
                requestQuickExpenseOpen({ entry: 'whisper' });
                return;
            case 'open_atlas':
                router.push('/assistant/atlas');
                return;
            case 'open_budgets':
                if (onOpenBudgets) onOpenBudgets();
                else requestBudgetModalOpen();
                return;
        }
    }, [onOpenBudgets]);

    // Pulse animation for skeleton loader
    const startPulse = useCallback(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 0.3,
                    duration: 1000,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, [pulseAnim]);

    // Scalar-only deps: the recentTransactions / categoryBudgets / goals
    // arrays come in as fresh references on every dashboard refetch (real-time
    // listener fires dozens of times during a TrueLayer sync), so depending on
    // them directly caused the whisper to re-fetch and the dashboard to jitter
    // for several seconds after bank link. The actual content fetch reads the
    // current props out of closure at call time, which is what we want.
    useFocusEffect(
        useCallback(() => {
            fetchInsight(false);
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [
            monthlyBudget,
            weeklySpending,
            currencySymbol,
            recentTransactions.length,
            categoryBudgets.length,
            goals.length,
            language,
        ])
    );

    useImperativeHandle(ref, () => ({
        fetchAIWhisper: async (forceRefetch = true) => {
            if (forceRefetch) {
                // A refresh is never a sales moment. This used to open the
                // paywall unless the caller passed `silent`, and Home's realtime
                // transactions listener didn't, so a free user's first "Add a
                // spend" popped the paywall. A free user now just keeps today's
                // cached insight.
                let isPro = false;
                try {
                    ({ isPro } = await getSubscriptionStatus({ forceSync: true }));
                } catch {
                    return;
                }
                if (!isPro) return;
            }
            fetchInsight(forceRefetch);
        }
    }));

    async function fetchInsight(forceRefetch = false) {
        // ── Demo mode ──
        if (__DEV__ && USE_DEMO_DATA) {
            showText(DEMO_AI_INSIGHT);
            setLoading(false);
            return;
        }

        // Read the freshest props/state — this function may itself be a stale
        // closure (see latestRef above), so nothing below reads component scope.
        const {
            safeToSpend, weekly, totalLocked, recentTransactions, currencySymbol,
            currencyCode, monthlyBudget, weeklySpending, categoryBudgets, goals,
            userId, language, insight: currentInsight, inFirstDays: quietFirstDays,
        } = latestRef.current;

        // No signed-in user → nothing to fetch and no valid cache/marker key.
        // (Previously fell through with `userId ?? ''`, sharing keys across users.)
        if (!userId) {
            setLoading(false);
            return;
        }

        if (inFlightRef.current) return;
        inFlightRef.current = true;

        try {
            // Check subscription status — free users get 1 whisper per day
            const { isPro } = await getSubscriptionStatus({ forceSync: forceRefetch });
            setIsProUser(isPro);

            // Weekly figure from the monthly budget (true weeks-per-month, not /4).
            // NOTE: profiles.monthly_budget INCLUDES bills, so the "% used" pace
            // built on this is an upper bound on discretionary headroom.
            const weeklyAllowance = monthlyBudget > 0 ? (monthlyBudget * 12) / 52 : 0;

            const cur = currencyCode || '';
            const cacheKey = isPro
                ? `${INSIGHT_STORAGE_KEY}_${userId}_${language}_${cur}_pro_${new Date().toDateString()}`
                : `${INSIGHT_STORAGE_KEY}_${userId}_${language}_${cur}_free_${new Date().toDateString()}`;

            if (forceRefetch && isPro) {
                const elapsed = Date.now() - lastForceRefreshRef.current;
                if (lastForceRefreshRef.current > 0 && elapsed < WHISPER_REFRESH_COOLDOWN_MS) {
                    // Inside the cooldown window a force-refresh NEVER hits Gemini —
                    // even when the cache was pruned/evicted, fall through to the
                    // cached-or-nothing path rather than billing a fresh call.
                    const cachedDuringCooldown = await AsyncStorage.getItem(cacheKey);
                    if (cachedDuringCooldown) {
                        setFetchFailed(false);
                        showReply(parseWhisperReply(cachedDuringCooldown));
                        setShowUpgradePrompt(false);
                    }
                    setRefreshCooldownSec(Math.ceil((WHISPER_REFRESH_COOLDOWN_MS - elapsed) / 1000));
                    setLoading(false);
                    setBackgroundLoading(false);
                    return;
                }
            }

            // ── Persistent daily-fetch marker (free users only) ──
            // Uses a separate key from the insight content cache so the daily cap
            // survives cache eviction and sign-out/sign-in cycles.
            if (!isPro) {
                const alreadyFetchedToday = await hasFreeWhisperBeenFetchedToday(userId, language);
                if (alreadyFetchedToday) {
                    // Daily cap reached. Try to serve the cached insight first.
                    const cachedInsight = await AsyncStorage.getItem(cacheKey);
                    if (cachedInsight) {
                        showReply(parseWhisperReply(cachedInsight));
                    } else {
                        // Cache was evicted — show the "come back tomorrow" fallback.
                        // Do NOT call Gemini.
                        showText('Come back tomorrow for your next insight 🌙');
                    }
                    setFetchFailed(false);
                    // That's today's read. It stays on screen; a quiet upgrade
                    // line sits under it (never in its place). Not in the quiet
                    // first days (D5): this branch runs on every Home focus and
                    // every logged spend, so a day-0 student would get a sales
                    // line one tap from the paywall under their first insight.
                    setShowUpgradePrompt(!quietFirstDays);
                    setLoading(false);
                    setBackgroundLoading(false);
                    return;
                }
                // Marker missing → first fetch of the day. Fall through to content cache
                // check and then API call below.
            }

            const cachedInsight = await AsyncStorage.getItem(cacheKey);

            if (cachedInsight && !forceRefetch) {
                setFetchFailed(false);
                showReply(parseWhisperReply(cachedInsight));
                setShowUpgradePrompt(false);
                setLoading(false);
                setBackgroundLoading(false);
                return;
            }

            // Pro users: forceRefetch bypasses the content cache (existing behaviour).
            // Free users: by this point the marker was missing so this is their first
            // fetch of the day — forceRefetch is irrelevant for them here.

            // Start pulse animation while loading
            startPulse();
            if (currentInsight) {
                setBackgroundLoading(true);
            } else {
                setLoading(true);
            }

            // Construct Category Breakdown
            const categoryBreakdown = categoryBudgets
                .map(c => `- ${c.category}: Spent ${formatMoney(c.spent, currencyCode as CurrencyCode)} of ${formatMoney(c.limit, currencyCode as CurrencyCode)} limit`)
                .join('\n');

            // Build context for Gemini
            const weekProgress = weeklyAllowance > 0 ? (weeklySpending / weeklyAllowance) * 100 : 0;
            const dayOfWeek = new Date().toLocaleDateString('en-US', { weekday: 'long' });

            // Build goals context for AI
            let goalsContext = '';
            if (goals.length > 0) {
                // The app's display order (priority band, then nearest date), so
                // the three goals the model actually sees are the three the user
                // sees first — not just the three most recent.
                const goalLines = sortGoalsForDisplay(goals).slice(0, 3).map(g => {
                    const remaining = g.target_amount - g.current_amount;
                    let line = `- ${g.emoji} ${g.name} [${(g.priority ?? 'medium').toUpperCase()} priority]: ${g.percentage.toFixed(0)}% done, ${formatMoney(remaining, currencyCode as CurrencyCode)} remaining`;
                    if (g.target_date) {
                        const weeksLeft = Math.max(1, Math.ceil(
                            (new Date(g.target_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 7)
                        ));
                        const perWeek = remaining / weeksLeft;
                        line += ` (deadline: ${new Date(g.target_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}, need ${formatMoney(perWeek, currencyCode as CurrencyCode)}/week)`;
                    }
                    return line;
                }).join('\n');
                goalsContext = `Savings Goals:\n${goalLines}`;
            }

            // Zero-data guard: if user has no transactions at all, show a welcome
            // message — any tier. With nothing to read, a Gemini call only produces
            // generic filler.
            const hasOnlyStartingBalance =
                recentTransactions.length === 1 &&
                recentTransactions[0].description === 'Starting Balance';

            const hasNoTransactions = recentTransactions.length === 0;

            // Short-circuit with the static welcome whenever there's no real data,
            // regardless of tier. (This also covers every user the old
            // first-impression prompt was meant for, which is why it is gone.)
            if (hasOnlyStartingBalance || hasNoTransactions) {
                const welcome = FIRST_READ_WELCOME;
                setFetchFailed(false);
                showText(welcome);
                await AsyncStorage.setItem(cacheKey, welcome);
                // Free users: also write the daily-fetch marker so this path is gated
                // the same way. Pro users skip it — their next fetch re-checks data.
                if (!isPro) {
                    await markFreeWhisperFetched(userId, language);
                }
                return;
            }

            const { context: contextToUse, prompt } = buildStandardPrompt({
                weeklyAllowance,
                weeklySpending,
                weekProgress,
                safeToSpend,
                weekly,
                totalLocked,
                dayOfWeek,
                categoryBreakdown,
                goalsContext,
                recentTransactions,
                currencySymbol,
                currencyCode,
            });

            // Call Gemini with a 15-second timeout
            const timeoutPromise = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT')), 15000)
            );
            const response = await Promise.race([
                getFinancialAdvice([], contextToUse, prompt, { clientCaps: WHISPER_CLIENT_CAPS }),
                timeoutPromise,
            ]);

            // getFinancialAdvice never throws — failures come back as friendly
            // client error strings. Exact-membership check (not substring sniffing)
            // so an error is never cached as the day's insight and never burns the
            // free daily marker.
            if (!response || isGeminiClientErrorText(response)) {
                setFetchFailed(true);
                showText(response || "I couldn't refresh this one yet — try again in a moment.");
                return;
            }

            // v2 JSON {text, action} or plain text; either way the text gets
            // the usual envelope/markdown scrub.
            const parsedReply = parseWhisperReply(response);
            const reply: WhisperReply = { text: scrubAtlasReply(parsedReply.text), action: parsedReply.action };
            if (!reply.text) {
                setFetchFailed(true);
                showText("I couldn't refresh this one yet — try again in a moment.");
                return;
            }

            await AsyncStorage.setItem(cacheKey, serializeWhisperReply(reply));
            void pruneWhisperCacheKeys(cacheKey);
            if (forceRefetch && isPro) {
                lastForceRefreshRef.current = Date.now();
                setRefreshCooldownSec(WHISPER_REFRESH_COOLDOWN_MS / 1000);
            }
            // Write the persistent daily-fetch marker for free users so future
            // fetches (including after cache eviction or re-login) are gated.
            if (!isPro) {
                await markFreeWhisperFetched(userId, language);
            }

            setFetchFailed(false);
            setShowUpgradePrompt(false);
            showReply(reply);
        } catch (err: any) {
            // Fail silently to avoid spamming console with 429 errors
            const isTimeout = err?.message === 'TIMEOUT';
            setFetchFailed(true);
            showText(isTimeout
                ? 'Taking longer than expected — check back in a moment.'
                : "I couldn't refresh this one yet — try again in a moment."
            );
        } finally {
            inFlightRef.current = false;
            setLoading(false);
            setBackgroundLoading(false);
            pulseAnim.stopAnimation();
        }
    }

    const handleManualRefresh = useCallback(() => {
        if (refreshCooldownSec > 0) return;
        void fetchInsight(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchInsight is a plain function recreated each render; it reads current state at call time, so the cooldown is the only input that matters
    }, [refreshCooldownSec]);

    // Focused, brand-new user: the static first-read line, with no thumbs, no
    // chevron and no tap-through (there is no recap to open yet).
    const isFirstRead = focused && !loading && insight === FIRST_READ_WELCOME;
    const tappable = !!onPress && !isFirstRead;

    // The recap hint only when nothing else sits under the insight. Focused
    // mode puts the same affordance in the header as a chevron instead.
    const showFooter = !focused && tappable && !showUpgradePrompt && !showAskCta && !actionButton;

    const cardBody = (
        <>
            <View style={styles.header}>
                <Text style={[styles.headerText, fetchFailed && styles.headerTextMuted]}>
                    {focused ? "Today's tip" : 'AI Whisper'}
                </Text>
                {streakDays >= 2 && !focused ? (
                    <View
                        style={styles.streakPill}
                        accessible
                        accessibilityLabel={`${streakDays} day insight streak`}
                    >
                        <Flame size={11} color="#F59E0B" strokeWidth={2} />
                        <Text style={styles.streakText}>{streakDays}</Text>
                    </View>
                ) : null}
                {isProUser ? (
                    <Pressable
                        style={[styles.refreshBtn, refreshCooldownSec > 0 && styles.refreshBtnDisabled]}
                        onPress={handleManualRefresh}
                        disabled={refreshCooldownSec > 0 || backgroundLoading}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                            refreshCooldownSec > 0
                                ? `Refresh available in ${refreshCooldownSec} seconds`
                                : 'Refresh AI whisper'
                        }
                    >
                        {refreshCooldownSec > 0 && !backgroundLoading ? (
                            <Text style={styles.cooldownText}>{refreshCooldownSec}s</Text>
                        ) : (
                            <RefreshCw size={14} color="#9CA3AF" strokeWidth={2} />
                        )}
                    </Pressable>
                ) : null}
                {focused && tappable ? (
                    <ChevronRight
                        size={16}
                        color="#9CA3AF"
                        strokeWidth={2}
                        style={!isProUser ? styles.tipChevronEnd : undefined}
                    />
                ) : null}
            </View>

            {loading && !insight ? (
                <View style={styles.skeletonGroup}>
                    <Animated.View style={[styles.skeleton, { opacity: pulseAnim }]} />
                    <Animated.View style={[styles.skeleton, styles.skeletonShort, { opacity: pulseAnim }]} />
                </View>
            ) : (
                <Animated.Text
                    style={[
                        styles.insightText,
                        fetchFailed && styles.insightTextMuted,
                        backgroundLoading && { opacity: pulseAnim },
                    ]}
                >
                    {isFirstRead
                        ? translateUiString(FOCUSED_FIRST_READ)
                        : insight != null ? restoreCurrencySymbol(translateUiString(insight), currencySymbol) : insight}
                </Animated.Text>
            )}

            {insight && !fetchFailed && !showUpgradePrompt && !loading && !isFirstRead ? (
                <ReplyFeedback
                    surface="ai_whisper"
                    replyRef={`whisper:${whisperReplyRef(insight)}`}
                    replyExcerpt={insight}
                />
            ) : null}

            {showFooter ? (
                <View style={styles.footer}>
                    <Text style={styles.footerText}>Tap for weekly recap</Text>
                    <ChevronRight size={13} color="#6B7280" strokeWidth={2} />
                </View>
            ) : null}
        </>
    );

    // After "Nothing today" or a saved spend, "Nothing logged yet today… log it" says the opposite.
    if (quietLogNudge && !loading && whisperAction?.kind === 'log_expense') return null;

    return (
        <View style={styles.container}>
            {/* One card, sibling press targets — never nested. The recap target
                covers the header + insight; under it sit at most one button
                (the insight's own action, else the Ask-Atlas CTA) and, for a
                free user who has had today's read, one quiet upgrade line. */}
            <View style={styles.card}>
                {tappable ? (
                    <Pressable
                        ph-label={focused ? 'home.tip-open' : undefined}
                        onPress={onPress}
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel="Open weekly spending recap"
                    >
                        {cardBody}
                    </Pressable>
                ) : (
                    cardBody
                )}

                {actionButton ? (
                    <Pressable
                        onPress={() => handleWhisperAction(actionButton)}
                        style={styles.askCta}
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString(actionButton.label ?? DEFAULT_ACTION_LABEL[actionButton.kind])}
                    >
                        <Text style={styles.askCtaText}>
                            {translateUiString(actionButton.label ?? DEFAULT_ACTION_LABEL[actionButton.kind])}
                        </Text>
                        <ArrowRight size={15} color="#34D399" strokeWidth={2.5} />
                    </Pressable>
                ) : null}

                {showUpgradePrompt && !hideUpgrade ? (
                    <Pressable
                        style={styles.upgradeLine}
                        onPress={() => setPaywallVisible(true)}
                        hitSlop={6}
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Upgrade to Pro')}
                    >
                        <Text style={styles.upgradeLineText}>
                            {translateUiString("That's today's read — Pro gets you a fresh one whenever your numbers move.")}{' '}
                            <Text style={styles.upgradeLineLink}>{translateUiString('Upgrade to Pro')}</Text>
                        </Text>
                    </Pressable>
                ) : null}

                {showAskCta ? (
                    <Pressable
                        onPress={handleAskAtlas}
                        style={styles.askCta}
                        accessible
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Get your first money read from your coach')}
                    >
                        <Text style={styles.askCtaText}>{translateUiString('Get your first money read')}</Text>
                        <ArrowRight size={15} color="#34D399" strokeWidth={2.5} />
                    </Pressable>
                ) : null}
            </View>

            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
                trigger="ai_whisper"
                onSubscribe={async () => {
                    await ensureStashProSync();
                    setPaywallVisible(false);
                    fetchInsight(true);
                }}
            />
        </View>
    );
}));

const styles = StyleSheet.create({
    // No side padding: the dashboard's scroll content already insets every
    // card by 20, so adding it here made this one narrower than its neighbours.
    container: {
        marginBottom: 20,
    },
    card: {
        // The same surface as the runway, goal and quiet cards around it: one
        // fill, no border, no glow.
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        marginBottom: 8,
    },
    headerText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#9CA3AF',
        letterSpacing: -0.1,
        fontFamily: 'Inter_600SemiBold',
    },
    headerTextMuted: {
        color: '#9CA3AF',
    },
    skeletonGroup: {
        gap: 9,
    },
    skeleton: {
        height: 15,
        backgroundColor: 'rgba(148,163,184,0.13)',
        borderRadius: 7,
        width: '100%',
    },
    skeletonShort: {
        width: '62%',
    },
    insightText: {
        fontSize: 16,
        color: '#F3F4F6',
        lineHeight: 24,
        letterSpacing: -0.1,
        fontFamily: 'Inter_400Regular',
    },
    insightTextMuted: {
        fontSize: 15,
        color: '#9CA3AF',
    },
    streakPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(245,158,11,0.12)',
        borderRadius: 999,
        paddingLeft: 6,
        paddingRight: 8,
        paddingVertical: 3,
    },
    streakText: {
        fontSize: 11,
        color: '#F59E0B',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '700',
    },
    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(148,163,184,0.09)',
        minHeight: 20,
    },
    footerText: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
    },
    refreshBtn: {
        marginLeft: 'auto',
        backgroundColor: 'rgba(148,163,184,0.08)',
        paddingHorizontal: 7,
        height: 28,
        minWidth: 28,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
    },
    refreshBtnDisabled: {
        opacity: 0.55,
    },
    cooldownText: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
        paddingHorizontal: 3,
    },
    // Quiet by design: a free user's insight stays the headline, and this
    // hairline-separated line under it is the only upsell.
    upgradeLine: {
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(148,163,184,0.09)',
    },
    upgradeLineText: {
        fontSize: 12,
        lineHeight: 18,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
    },
    upgradeLineLink: {
        color: '#34D399',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    // A quiet text link: the dashboard's one green button is the goal's
    // "Add money", so this never competes with it.
    askCta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 8,
        minHeight: 44,
        alignSelf: 'flex-start',
    },
    askCtaText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#34D399',
        fontFamily: 'Inter_600SemiBold',
    },
    // Focused: the chevron sits at the header's right edge when there is no
    // refresh button (the refresh button already pushes itself right).
    tipChevronEnd: {
        marginLeft: 'auto',
    },
});
