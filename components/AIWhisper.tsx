import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { router } from 'expo-router';
import { RefreshCw, Sparkles } from 'lucide-react-native';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CategoryBudgetStatus, WeeklyBudgetSummary } from '../hooks/useDashboardData';
import { Goal } from '../hooks/useGoals';
import { Analytics } from '../lib/analytics';
import { DEMO_AI_INSIGHT, USE_DEMO_DATA } from '../lib/demoData';
import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS } from '../lib/featureNudges';
import { getFinancialAdvice } from '../lib/gemini_v2';
import { ensureStashProSync, getSubscriptionStatus } from '../lib/subscription';
import { ProPaywallModal } from './ProPaywallModal';
import { useLanguage } from '../context/LanguageContext';
import { translateUiString } from '../lib/i18n/translationStore';

interface BudgetInsightCardProps {
    safeToSpend: number;
    totalLocked: number;
    recentTransactions: { description: string; amount: number }[];
    currencySymbol: string;
    currencyCode: string;
    monthlyBudget: number;
    weeklySpending: number;
    /** When set, drives weekly coaching from the canonical dashboard summary
     *  instead of monthlyBudget ÷ 4. */
    weeklyBudget?: WeeklyBudgetSummary;
    categoryBudgets: CategoryBudgetStatus[];
    goals?: Goal[];
    primaryIntent?: string;
    userId?: string;
    onPress?: () => void;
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

/** Profile default is "General" — treat that as unset so we don't skip spending insights. */
function isMeaningfulPrimaryIntent(intent?: string): boolean {
    const trimmed = intent?.trim();
    return !!trimmed && trimmed !== 'General';
}

function hasSpendingData(
    weeklySpending: number,
    recentTransactions: { description: string; amount: number }[],
    categoryBudgets: CategoryBudgetStatus[],
): boolean {
    if (weeklySpending > 0) return true;
    if (categoryBudgets.some(c => c.spent > 0)) return true;
    return recentTransactions.some(t => t.description !== 'Starting Balance');
}

export interface AIWhisperRef {
    /**
     * Force-refresh the whisper. Pass `silent: true` for pull-to-refresh
     * style triggers so free users don't see a paywall just for swiping
     * down — the free-tier cap is handled quietly.
     */
    fetchAIWhisper: (forceRefetch?: boolean, options?: { silent?: boolean }) => void;
}

export const AIWhisper = React.memo(forwardRef<AIWhisperRef, BudgetInsightCardProps>(function AIWhisper({
    safeToSpend,
    totalLocked,
    recentTransactions,
    currencySymbol,
    currencyCode,
    monthlyBudget,
    weeklySpending,
    weeklyBudget,
    categoryBudgets = [],
    goals = [],
    primaryIntent = 'General',
    userId,
    onPress,
}, ref) {
    const [insight, setInsight] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [backgroundLoading, setBackgroundLoading] = useState(false);
    const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [refreshCooldownSec, setRefreshCooldownSec] = useState(0);
    const [isProUser, setIsProUser] = useState(false);
    const [pulseAnim] = useState(new Animated.Value(0.3));
    const { language } = useLanguage();
    const lastForceRefreshRef = useRef(0);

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

    // Only surface the CTA once a real insight is on screen (not while loading,
    // and not over the free upgrade prompt — both are poor moments to redirect).
    const showAskCta = askCtaEligible && !loading && !!insight && !showUpgradePrompt;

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
            weeklyBudget?.limit,
            weeklyBudget?.spent,
            weeklyBudget?.totalSpent,
            currencySymbol,
            primaryIntent,
            recentTransactions.length,
            categoryBudgets.length,
            goals.length,
            language,
        ])
    );

    useImperativeHandle(ref, () => ({
        fetchAIWhisper: async (forceRefetch = true, options?: { silent?: boolean }) => {
            if (forceRefetch) {
                const { isPro } = await getSubscriptionStatus({ forceSync: true });
                if (!isPro) {
                    // FIX (BUG-26-4b): pull-to-refresh callers pass silent=true
                    // so free users don't see an unexpected paywall when they
                    // swipe to refresh the dashboard. The whisper will simply
                    // keep serving today's cached insight.
                    if (options?.silent) return;
                    setPaywallVisible(true);
                    return;
                }
            }
            fetchInsight(forceRefetch);
        }
    }));

    async function fetchInsight(forceRefetch = false) {
        // ── Demo mode ──
        if (__DEV__ && USE_DEMO_DATA) {
            setInsight(DEMO_AI_INSIGHT);
            setLoading(false);
            return;
        }

        try {
            // Check subscription status — free users get 1 whisper per day
            const { isPro } = await getSubscriptionStatus({ forceSync: forceRefetch });
            setIsProUser(isPro);

            // Determine time of day (used only for prompt context; no longer
            // drives the Pro cache key so refresh always generates fresh content)
            const hour = new Date().getHours();
            let timeOfDay = 'Day';
            if (hour < 12) timeOfDay = 'Morning';
            else if (hour >= 18) timeOfDay = 'Evening';

            // Weekly metrics — prefer the canonical dashboard summary when present
            // (sum of category weekly limits) over the legacy monthlyBudget ÷ 4.
            const weeklyAllowance = weeklyBudget?.limit != null && weeklyBudget.limit > 0
                ? weeklyBudget.limit
                : monthlyBudget > 0
                    ? monthlyBudget / 4
                    : 0;
            const budgetedWeekSpent = weeklyBudget?.spent ?? weeklySpending;
            const totalWeekSpent = weeklyBudget?.totalSpent ?? weeklySpending;
            const unbudgetedWeekSpent = Math.max(0, totalWeekSpent - budgetedWeekSpent);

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
                        setInsight(cachedDuringCooldown);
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
                const alreadyFetchedToday = await hasFreeWhisperBeenFetchedToday(userId ?? '', language);
                if (alreadyFetchedToday) {
                    // Daily cap reached. Try to serve the cached insight first.
                    const cachedInsight = await AsyncStorage.getItem(cacheKey);
                    if (cachedInsight) {
                        setInsight(cachedInsight);
                        setShowUpgradePrompt(false);
                    } else {
                        // Cache was evicted — show the "come back tomorrow" fallback.
                        // Do NOT call Gemini.
                        setInsight('Come back tomorrow for your next insight 🌙');
                        setShowUpgradePrompt(false);
                    }
                    setLoading(false);
                    setBackgroundLoading(false);
                    return;
                }
                // Marker missing → first fetch of the day. Fall through to content cache
                // check and then API call below.
            }

            const cachedInsight = await AsyncStorage.getItem(cacheKey);

            if (cachedInsight && !forceRefetch) {
                setInsight(cachedInsight);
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
            if (insight) {
                setBackgroundLoading(true);
            } else {
                setLoading(true);
            }

            // Construct Category Breakdown
            const categoryBreakdown = categoryBudgets
                .map(c => `- ${c.category}: Spent ${formatMoney(c.spent, currencyCode as CurrencyCode)} of ${formatMoney(c.limit, currencyCode as CurrencyCode)} limit`)
                .join('\n');

            // Build context for Gemini
            const weekProgress = weeklyAllowance > 0
                ? (budgetedWeekSpent / weeklyAllowance) * 100
                : 0;
            const dayOfWeek = new Date().toLocaleDateString('en-US', { weekday: 'long' });

            // Build goals context for AI
            let goalsContext = '';
            if (goals.length > 0) {
                const goalLines = goals.slice(0, 3).map(g => {
                    const remaining = g.target_amount - g.current_amount;
                    let line = `- ${g.emoji} ${g.name}: ${g.percentage.toFixed(0)}% done, ${formatMoney(remaining, currencyCode as CurrencyCode)} remaining`;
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

            // Zero-data guard: if user has no transactions at all, show a welcome message
            // for free users without a real onboarding goal.
            const hasOnlyStartingBalance =
                recentTransactions.length === 1 &&
                recentTransactions[0].description === 'Starting Balance';

            const hasNoTransactions = recentTransactions.length === 0;

            const meaningfulIntent = isMeaningfulPrimaryIntent(primaryIntent);
            const spendingData = hasSpendingData(weeklySpending, recentTransactions, categoryBudgets);

            // Only short-circuit with static welcome for free users with no real data
            if ((hasOnlyStartingBalance || hasNoTransactions) && !isPro && !meaningfulIntent) {
                const welcome =
                    'Welcome to Stash AI. Start logging your expenses or import your bank statement to get your first personalized audit.';
                setInsight(welcome);
                await AsyncStorage.setItem(cacheKey, welcome);
                // Also write the daily-fetch marker so this path is gated the same way
                await markFreeWhisperFetched(userId ?? '', language);
                return;
            }

            let prompt = '';
            let contextToUse = '';

            // First-impression whisper only for brand-new users with a real onboarding goal
            // and no spending yet. Pro users (and anyone with transactions) get spending insights.
            if (meaningfulIntent && !spendingData && !isPro) {
                contextToUse = `User joined with the goal "${primaryIntent}" and a weekly budget allowance of ${formatMoney(weeklyAllowance, currencyCode as CurrencyCode)} (budgeted categories).`;
                prompt = `
                            Act as a minimalist financial coach.
                            The user just joined Stash AI.
                            Context: ${contextToUse}

                            Task: Write a short, motivating first-impression whisper.
                            Guidelines:
                            1. Reference their specific goal ("${primaryIntent}") and weekly allowance.
                            2. Be confident and concise.
                            3. End with a motivating emoji (like 📈 or 🚀).
                            4. Keep it to exactly two sentences max.
                        `;
            } else {
                // STANDARD LOGIC
                const context = `
                            Role: Minimalist Auditor & Goal Coach
                            
                            Context:
                            - Weekly budget limit (budgeted categories only): ${formatMoney(weeklyAllowance, currencyCode as CurrencyCode)}
                            - Spent in budgeted categories this week: ${formatMoney(budgetedWeekSpent, currencyCode as CurrencyCode)} (${weekProgress.toFixed(0)}% of budgeted limit)
                            - Total spent this week (all categories): ${formatMoney(totalWeekSpent, currencyCode as CurrencyCode)}${unbudgetedWeekSpent > 0 ? `\n                            - Unbudgeted spend (categories without a weekly limit): ${formatMoney(unbudgetedWeekSpent, currencyCode as CurrencyCode)}` : ''}
                            - Current Day: ${dayOfWeek}
                            - Time of Day: ${timeOfDay}
                            
                            Category Budgets Breakdown:
                            ${categoryBreakdown}
                            
                            ${goalsContext}
                        `;

                contextToUse = context;

                const recentSpendLines = recentTransactions
                    .filter(t => t.description !== 'Starting Balance')
                    .slice(0, 5)
                    .map(t => `- ${t.description}: ${formatMoney(Math.abs(t.amount), currencyCode as CurrencyCode)}`)
                    .join('\n');

                if (recentSpendLines) {
                    contextToUse += `\n\nRecent transactions:\n${recentSpendLines}`;
                }

                prompt = `
                            Act as a minimalist spending analyst and goal coach. You have the user's weekly spending and savings goals above.
                            
                            Instructions:
                            1. Lead with a concrete insight about THIS user's spending — category pace, recent purchases, or budget headroom. Do not give generic onboarding advice.
                            2. If a specific category is >80% spent and it is mid-week (Wed-Fri), call it out specifically.
                            3. If they are well under budget, suggest moving the surplus to a "Pot" or towards their top goal.
                            4. If the user has savings goals with deadlines, occasionally give a practical tip on how much to save per week to hit their target on time.
                            5. Keep it to exactly ONE witty sentence.
                            6. Use the user's currency symbol (${currencySymbol}).
                        `;
            }

            // Call Gemini with a 15-second timeout
            const timeoutPromise = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT')), 15000)
            );
            const response = await Promise.race([
                getFinancialAdvice([], contextToUse, prompt),
                timeoutPromise,
            ]);

            // Cache the insight (but not error/fallback messages)
            const isErrorResponse = !response
                || response.includes('Time to wait')
                || response.includes('having trouble connecting')
                || response.includes('Rate Limit')
                || response.includes('brain is a bit tired')
                || response.includes('Keep your eyes on the prize');
            if (!isErrorResponse) {
                await AsyncStorage.setItem(cacheKey, response);
                void pruneWhisperCacheKeys(cacheKey);
                if (forceRefetch && isPro) {
                    lastForceRefreshRef.current = Date.now();
                    setRefreshCooldownSec(WHISPER_REFRESH_COOLDOWN_MS / 1000);
                }
                // Write the persistent daily-fetch marker for free users so future
                // fetches (including after cache eviction or re-login) are gated.
                if (!isPro) {
                    await markFreeWhisperFetched(userId ?? '', language);
                }
            }

            setInsight(response);
        } catch (err: any) {
            // Fail silently to avoid spamming console with 429 errors
            const isTimeout = err?.message === 'TIMEOUT';
            setInsight(isTimeout
                ? 'Taking longer than expected — check back in a moment.'
                : 'Keep your eyes on the prize.'
            );
        } finally {
            setLoading(false);
            setBackgroundLoading(false);
            pulseAnim.stopAnimation();
        }
    }

    const handleManualRefresh = useCallback(() => {
        if (refreshCooldownSec > 0) return;
        void fetchInsight(true);
    }, [refreshCooldownSec]);

    const cardInner = (
        <View style={styles.card}>
            <View style={styles.header}>
                <Sparkles size={16} color="#10B981" strokeWidth={2.5} />
                <Text style={styles.headerText}>AI Whisper</Text>
                {streakDays >= 2 ? (
                    <Text style={styles.streakChip} accessibilityLabel={`${streakDays} day insight streak`}>🔥 {streakDays}</Text>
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
                        {backgroundLoading ? (
                            <RefreshCw size={13} color="#666" />
                        ) : refreshCooldownSec > 0 ? (
                            <Text style={styles.cooldownText}>{refreshCooldownSec}s</Text>
                        ) : (
                            <RefreshCw size={13} color="#666" />
                        )}
                    </Pressable>
                ) : null}
                {onPress ? (
                    <Text style={styles.tapHint}>Tap for weekly recap</Text>
                ) : null}
            </View>

            {loading && !insight ? (
                <Animated.View style={[styles.skeleton, { opacity: pulseAnim }]} />
            ) : showUpgradePrompt ? (
                <Text style={styles.upgradeText}>Upgrade to Pro to get more insights ✨</Text>
            ) : (
                <Animated.Text style={[styles.insightText, backgroundLoading && { opacity: pulseAnim }]}>{insight != null ? translateUiString(insight) : insight}</Animated.Text>
            )}
        </View>
    );

    return (
        <View style={styles.container}>
            {onPress ? (
                <Pressable
                    onPress={onPress}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel="Open weekly spending recap"
                >
                    {cardInner}
                </Pressable>
            ) : (
                cardInner
            )}
            {showAskCta ? (
                <Pressable
                    onPress={handleAskAtlas}
                    style={styles.askCta}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Get your first money read from your coach')}
                >
                    <Sparkles size={14} color="#0a0a0a" strokeWidth={2.5} />
                    <Text style={styles.askCtaText}>{translateUiString('Get your first money read →')}</Text>
                </Pressable>
            ) : null}
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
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
    container: {
        paddingHorizontal: 20,
        marginBottom: 20,
    },
    card: {
        backgroundColor: '#0a0a0a',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        // Emerald glow effect
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 4,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    headerText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#10B981',
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontFamily: 'Inter_600SemiBold',
    },
    skeleton: {
        height: 18,
        backgroundColor: '#1A1A1A',
        borderRadius: 8,
        width: '90%',
    },
    insightText: {
        fontSize: 15,
        color: '#FFFFFF',
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    streakChip: {
        fontSize: 11,
        color: '#F59E0B',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textTransform: 'none',
        letterSpacing: 0,
    },
    tapHint: {
        marginLeft: 'auto',
        fontSize: 10,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        textTransform: 'none',
        letterSpacing: 0,
    },
    refreshBtn: {
        marginLeft: 'auto',
        backgroundColor: '#1A1A1A',
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 8,
        minWidth: 28,
        alignItems: 'center',
    },
    refreshBtnDisabled: {
        opacity: 0.55,
    },
    cooldownText: {
        fontSize: 10,
        color: '#666666',
        fontFamily: 'Inter_600SemiBold',
    },
    upgradeText: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    askCta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginTop: 10,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    askCtaText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0a0a0a',
        fontFamily: 'Inter_600SemiBold',
    },
});
