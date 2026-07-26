import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText, PartyPopper, RefreshCw } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeGoBack } from '../../lib/navigation';
import AIAuditCarousel from '../../components/AIAuditCarousel';
import { MerchantNudgeCard } from '../../components/MerchantNudgeCard';
import { MonthlyAuditScan } from '../../components/animations/MonthlyAuditScan';
import { SubscriptionAuditCard } from '../../components/SubscriptionAuditCard';
import { WealthGrowthChart } from '../../components/WealthGrowthChart';
import { useCurrency } from '../../context/CurrencyContext';
import { useProStatus } from '../../context/ProStatusContext';
import { AIAudit, generateAIInsights } from '../../lib/gemini_v2';
import type { CurrencyCode } from '../../constants/Currencies';
import { ensureStashProSync, getSubscriptionStatus } from '../../lib/subscription';
import { fetchFinancialPersonality } from '../../lib/financialPersonality';
import { LAST_HEALTH_SCORE_KEY } from '../../lib/notificationService';
import { supabase } from '../../lib/supabase';
import { parseLocalDate } from '../../utils/paydayLogic';
import { useMerchantNudge } from '../../hooks/useMerchantNudge';
import { manualWalletFromProfile } from '../../lib/wallet';

/** ISO year-week (Monday-anchored) — matches card-alerts dedupe format. */
function isoYearWeekKey(date: Date): string {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const year = d.getUTCFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${year}-${week.toString().padStart(2, '0')}`;
}

async function pruneStrategicAuditCacheKeys(keepKey: string): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const stale = keys.filter(k => k.startsWith('strategic_audit_v') && k !== keepKey);
        if (stale.length > 0) await AsyncStorage.multiRemove(stale);
    } catch { /* best-effort */ }
}

interface PaydayBannerState {
    isPayday: boolean;
    incomeAmount: number;
    alreadyProcessed: boolean;
}

// Short-TTL client cache for the free-tier "Pro required" outcome. The audit
// tab refetches on every focus (see useFocusEffect below) — without this a
// free user pays an RC forceSync round trip + a doomed Gemini call on every
// single visit, not just the first.
const PRO_REQUIRED_TTL_MS = 6 * 60 * 60 * 1000; // 6h
const proRequiredCacheKey = (userId: string) => `strategic_audit_pro_required_${userId}`;
const UPGRADE_AUDIT: AIAudit = {
    score: null,
    grade: null,
    headline: null,
    insights: [{
        id: 'upgrade',
        icon: '⭐',
        title: 'Upgrade for Live Insights',
        summary: 'Free users get a monthly Strategic Audit. Upgrade to Stash Pro to refresh anytime.',
        severity: 'watch',
    }],
};

export default function AuditScreen() {
    const { currencySymbol, currencyCode } = useCurrency();
    const { section } = useLocalSearchParams<{ section?: string }>();
    const [loading, setLoading] = useState(true);
    const [audit, setAudit] = useState<AIAudit | null>(null);
    // Money Form — the app's one financial-health score (lib/financialPersonality).
    const [healthScore, setHealthScore] = useState<number | null>(null);
    const [healthReady, setHealthReady] = useState(false);
    const [allTransactions, setAllTransactions] = useState<any[]>([]);
    const [subAuditRefreshKey, setSubAuditRefreshKey] = useState(0);
    const [paydayBanner, setPaydayBanner] = useState<PaydayBannerState | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    // Ref (not a direct read) because fetchReportData is invoked from a
    // []-dep useFocusEffect closure — a plain context read would be stale
    // after an in-session upgrade and keep serving the Pro-required marker.
    const { viewerIsPro } = useProStatus();
    const viewerIsProRef = useRef(viewerIsPro);
    useEffect(() => { viewerIsProRef.current = viewerIsPro; }, [viewerIsPro]);

    // Scroll-to-subscriptions wiring (for open_audit_subscriptions action)
    const scrollRef = useRef<ScrollView>(null);
    const subAuditRef = useRef<View>(null);

    useEffect(() => {
        if (section === 'subscriptions') {
            const timer = setTimeout(() => {
                subAuditRef.current?.measureLayout(
                    scrollRef.current as any,
                    (_x: number, y: number) => scrollRef.current?.scrollTo({ y, animated: true }),
                    () => {},
                );
            }, 400);
            return () => clearTimeout(timer);
        }
    }, [section]);

    // Merchant savings nudge (Feature B)
    const { candidate: nudgeCandidate, dismiss: dismissNudge, optOut: optOutNudge } = useMerchantNudge(userId);

    // The financial-health score shown here IS Money Form — the same number the
    // Money Profile screen shows, from the same deterministic engine. The audit's
    // own AI-generated score is deliberately ignored (see AIAuditCarousel): two
    // rival 0–100 health numbers disagreed by up to 40 points on the same day.
    // Gemini still writes the verdict headline and the insight cards.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const bundle = await fetchFinancialPersonality();
            if (cancelled) return;
            // A null bundle means not-Pro or not-yet-computed. Both render the
            // "still learning" hero rather than an invented number.
            setHealthScore(bundle?.personality?.money_form_score ?? null);
            setHealthReady(true);
        })();
        return () => { cancelled = true; };
    }, []);

    // Persist the latest financial-health score so the Day-2 trial-ending push
    // can reference it (growth plan #9) — now the same figure the user sees.
    useEffect(() => {
        if (typeof healthScore === 'number') {
            AsyncStorage.setItem(LAST_HEALTH_SCORE_KEY, String(healthScore)).catch(() => {});
        }
    }, [healthScore]);

    const fetchReportData = async (forceRefresh = false) => {
        setLoading(true);
        try {
            // 1. Get User
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setUserId(user.id);

            // 2. Fetch Profile for Balance + payday fields
            const { data: profile } = await supabase
                .from('profiles')
                .select('manual_wallet_balance, wallet_balance, monthly_income, next_payday, last_income_processed_at, pay_day')
                .eq('id', user.id)
                .single();
            const balance = manualWalletFromProfile(profile);

            // ── Payday detection ─────────────────────────────────────────
            // Show the celebratory banner if EITHER:
            //   (a) next_payday is today (pay is landing right now), OR
            //   (b) last_income_processed_at is today (pay already landed).
            //
            // After checkAndProcessPayday runs, next_payday has rolled forward
            // to next month — so we rely on last_income_processed_at to still
            // recognise today as "the day the money came in".
            try {
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const isSameDay = (iso: string | null | undefined): boolean => {
                    if (!iso) return false;
                    // parseLocalDate keeps date-only strings (next_payday) on
                    // their stored calendar day in every timezone; full
                    // timestamps (last_income_processed_at) parse normally.
                    const d = parseLocalDate(iso);
                    d.setHours(0, 0, 0, 0);
                    return d.getTime() === today.getTime();
                };

                const paydayToday = isSameDay(profile?.next_payday);
                const alreadyProcessedToday = isSameDay(profile?.last_income_processed_at);

                if (paydayToday || alreadyProcessedToday) {
                    setPaydayBanner({
                        isPayday: true,
                        incomeAmount: Number(profile?.monthly_income) || 0,
                        alreadyProcessed: alreadyProcessedToday,
                    });
                } else {
                    setPaydayBanner(null);
                }
            } catch {
                setPaydayBanner(null);
            }

            // 3. Fetch Transactions (Last 6 Months for chart, last 30 days for report)
            const now = new Date();
            // Anchor to the 1st — setMonth() on a day-31 date overflows into the
            // following month and silently shifts the window.
            const last6Months = new Date(now.getFullYear(), now.getMonth() - 6, 1);
            const last30Days = new Date();
            last30Days.setDate(now.getDate() - 30);

            const { data: chartTransactions } = await supabase
                .from('transactions')
                .select('id, amount, description, created_at, category, merchant, is_one_off')
                .eq('user_id', user.id)
                .gte('created_at', last6Months.toISOString())
                .order('created_at', { ascending: false });

            setAllTransactions(chartTransactions || []);

            const { data: auditTransactions } = await supabase
                .from('transactions')
                .select('id, merchant, amount, category, created_at, description')
                .eq('user_id', user.id)
                .gte('created_at', last30Days.toISOString())
                .order('created_at', { ascending: false });

            const recentTransactions = (auditTransactions || []).filter(
                t => t.category !== 'Initial Setup' &&
                    t.merchant !== 'Starting Balance' &&
                    t.description !== 'Starting Balance'
            );

            // 4. Generate Insights with Gemini (with Caching + Pro gate)
            if (recentTransactions && recentTransactions.length > 0) {
                const lastTxId = recentTransactions[0]?.id || 'none';
                const txBucket = Math.floor(recentTransactions.length / 5);
                const cacheKey = `strategic_audit_v4_${isoYearWeekKey(now)}_${currencyCode}_${lastTxId}_${txBucket}`;

                // ALWAYS try to load from cache first (free and pro users get cached results)
                if (!forceRefresh) {
                    const cachedAudit = await AsyncStorage.getItem(cacheKey);
                    if (cachedAudit) {
                        try {
                            setAudit(JSON.parse(cachedAudit));
                            setLoading(false);
                            return; // Stop here if we have a cache hit
                        } catch { /* ignore parse error and re-fetch */ }
                    }

                    // Short-TTL "Pro required" outcome — skips the RC forceSync
                    // + Gemini round trip below entirely on repeat focuses.
                    const proReqRaw = viewerIsProRef.current
                        ? null // upgraded this session — never trust the stale marker
                        : await AsyncStorage.getItem(proRequiredCacheKey(user.id));
                    if (proReqRaw) {
                        try {
                            const { ts } = JSON.parse(proReqRaw);
                            if (typeof ts === 'number' && Date.now() - ts < PRO_REQUIRED_TTL_MS) {
                                setAudit(UPGRADE_AUDIT);
                                setLoading(false);
                                return;
                            }
                        } catch { /* stale/corrupt marker — fall through to a real check */ }
                    }
                }

                // Live entitlement check with a forced Supabase sync so the
                // server-side AI gate sees the upgraded profile immediately.
                const { isPro } = await getSubscriptionStatus({ forceSync: true });
                if (!isPro) {
                    await AsyncStorage.setItem(proRequiredCacheKey(user.id), JSON.stringify({ ts: Date.now() })).catch(() => {});
                    setAudit(UPGRADE_AUDIT);
                    setLoading(false);
                    return;
                }
                await AsyncStorage.removeItem(proRequiredCacheKey(user.id)).catch(() => {});

                // If no cache, generate for everyone (first load)
                const generated = await generateAIInsights(recentTransactions, balance, currencyCode as CurrencyCode);

                // Detect the "still paywalled even though RC says Pro" edge
                // case: the API returned the PRO_REQUIRED marker string. Retry
                // once after a short delay — the sync we just awaited may
                // still be propagating through Supabase's write-replicas.
                const onlyInsight = generated.insights.length === 1 ? generated.insights[0] : null;
                const isPaywalledSingle = !!onlyInsight
                    && typeof onlyInsight.summary === 'string'
                    && onlyInsight.summary.toLowerCase().includes('pro');
                let finalAudit = generated;
                if (isPro && isPaywalledSingle) {
                    await new Promise(r => setTimeout(r, 1500));
                    try {
                        await ensureStashProSync();
                    } catch { /* ignore */ }
                    finalAudit = await generateAIInsights(recentTransactions, balance, currencyCode as CurrencyCode);
                }

                setAudit(finalAudit);
                // Cache only a genuinely-generated audit (not the error fallback).
                const isErrorFallback = finalAudit.insights.length === 1 && finalAudit.insights[0].id === 'error';
                if (!isErrorFallback && (finalAudit.score !== null || finalAudit.insights.length > 0)) {
                    await AsyncStorage.setItem(cacheKey, JSON.stringify(finalAudit));
                    void pruneStrategicAuditCacheKeys(cacheKey);
                }
            } else {
                setAudit({ score: null, grade: null, headline: null, insights: [] });
            }

        } catch {
            // REMOVED console.error to prevent spamming
            setAudit({
                score: null,
                grade: null,
                headline: null,
                insights: [{ id: 'error', icon: '⚠️', title: 'Error', summary: 'Failed to generate report. Please try again.' }],
            });
        } finally {
            setLoading(false);
        }
    };

    // Refresh both AI insights and subscription audit every time the screen comes into focus.
    // fetchReportData uses smart caching — it only calls the AI if the cache is stale.
    //
    // Read through a ref rather than listed as a dependency: fetchReportData is
    // re-created on every render, and useFocusEffect re-runs its body whenever the
    // callback identity changes — not only on real focus transitions — so listing
    // it would fire a report request on every render while this screen is focused.
    const fetchReportDataRef = useRef(fetchReportData);
    fetchReportDataRef.current = fetchReportData;

    useFocusEffect(
        useCallback(() => {
            fetchReportDataRef.current();
            setSubAuditRefreshKey(k => k + 1);
        }, [])
    );

    // NOTE: `loading` only gates the AI insights slot below (Strategic Audit
    // carousel) — the chart, merchant nudge, and subscription audit render
    // immediately since they don't depend on the Gemini call finishing. A free
    // user hitting the short-TTL Pro-required cache above never even reaches a
    // network call, so gating the whole screen on `loading` cost them a blank
    // screen for no reason.
    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <Pressable onPress={() => safeGoBack('/(tabs)')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                        <ArrowLeft size={24} color="#FFFFFF" />
                    </Pressable>
                    <FileText color="#10B981" size={24} />
                    <Text style={styles.headerTitle}>Strategic Audit</Text>
                    <Pressable
                        style={styles.refreshBtn}
                        onPress={() => fetchReportData(true)}
                        hitSlop={10}
                     accessibilityRole="button" accessibilityLabel="Refresh strategic audit">
                        <RefreshCw size={16} color="#666" />
                    </Pressable>
                </View>

                {/* Payday banner — shown when today is payday or payday was
                    already processed today */}
                {paydayBanner?.isPayday && (
                    <View style={styles.paydayBanner}>
                        <View style={styles.paydayIconWrap}>
                            <PartyPopper color="#10B981" size={22} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.paydayTitle}>
                                🎉 It&apos;s your payday!
                            </Text>
                            <Text style={styles.paydaySubtitle}>
                                {paydayBanner.incomeAmount > 0
                                    ? (paydayBanner.alreadyProcessed
                                        ? `${currencySymbol}${paydayBanner.incomeAmount.toLocaleString()} has landed in your account. Start the month strong.`
                                        : `${currencySymbol}${paydayBanner.incomeAmount.toLocaleString()} is on the way today. Review your budget and plan the month.`)
                                    : (paydayBanner.alreadyProcessed
                                        ? 'Your pay has landed in your account. Start the month strong.'
                                        : 'Your pay is on the way today. Review your budget and plan the month.')}
                            </Text>
                        </View>
                    </View>
                )}

                {/* Wealth Growth Chart */}
                <WealthGrowthChart
                    transactions={allTransactions}
                    currencySymbol={currencySymbol}
                />

                {/* Merchant savings nudge — shown above the AI carousel when a candidate is available */}
                {nudgeCandidate != null && (
                    <MerchantNudgeCard
                        candidate={nudgeCandidate}
                        currencySymbol={currencySymbol}
                        onDismiss={dismissNudge}
                        onOptOut={optOutNudge}
                    />
                )}

                {/* Strategic Audit — scored hero + severity-coded insight deck.
                    Only THIS slot waits on the Gemini call; everything else on
                    the screen has already rendered above. */}
                {loading ? (
                    <View style={styles.auditScanWrap}>
                        <MonthlyAuditScan />
                        <Text style={styles.auditScanTitle}>Analysing Financial Data…</Text>
                        <Text style={styles.auditScanSub}>Finding leaks, scoring your month</Text>
                    </View>
                ) : (
                    /* Free viewers get the upgrade card, not a "still learning"
                       ring — their score isn't unknown, it's unentitled. */
                    <AIAuditCarousel
                        audit={audit}
                        healthScore={healthScore}
                        healthReady={healthReady && viewerIsPro}
                    />
                )}

                {/* AI Subscription Audit */}
                <View ref={subAuditRef}>
                    <SubscriptionAuditCard currencySymbol={currencySymbol} currencyCode={currencyCode} refreshKey={subAuditRefreshKey} />
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        padding: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 30,
        paddingTop: 10,
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    auditScanWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: 60,
    },
    auditScanTitle: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
        marginTop: 8,
    },
    auditScanSub: {
        color: '#9CA3AF',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    loadingDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#10B981',
    },
    loadingText: {
        color: '#10B981',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    skeletonContainer: {
        paddingHorizontal: 20,
        gap: 18,
    },
    skelHero: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
        backgroundColor: '#1F2937',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 20,
    },
    skelRing: {
        width: 110,
        height: 110,
        borderRadius: 55,
        borderWidth: 10,
        borderColor: 'rgba(255,255,255,0.07)',
        backgroundColor: 'transparent',
    },
    skelHeroText: { flex: 1, gap: 10 },
    skelCard: {
        height: 188,
        backgroundColor: '#1F2937',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#374151',
    },
    skeletonLine: {
        height: 13,
        backgroundColor: '#374151',
        borderRadius: 6,
    },
    refreshBtn: {
        backgroundColor: '#1A1A1A',
        padding: 8,
        borderRadius: 8,
        marginLeft: 'auto',
    },
    paydayBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
    },
    paydayIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'rgba(16, 185, 129, 0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    paydayTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 3,
    },
    paydaySubtitle: {
        fontSize: 13,
        color: '#AFBFCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
});
