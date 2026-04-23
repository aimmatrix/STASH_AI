import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { FileText, PartyPopper, RefreshCw } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AIAuditCarousel from '../../components/AIAuditCarousel';
import { SubscriptionAuditCard } from '../../components/SubscriptionAuditCard';
import { WealthGrowthChart } from '../../components/WealthGrowthChart';
import { useCurrency } from '../../context/CurrencyContext';
import { AIInsight, generateAIInsights } from '../../lib/gemini_v2';
import { ensureStashProSync, getSubscriptionStatus } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';

// FIX (BUG-26-4a): resolve Pro status from three sources so a Pro user
// whose RevenueCat→Supabase sync is momentarily out of date doesn't hit
// a "Subscribe to Pro" wall on the audit screen.
//   1. RevenueCat (canonical but can 5s-timeout on slow networks)
//   2. profiles.is_pro in Supabase (updated by syncToSupabase)
//   3. @stashai:last_known_pro AsyncStorage cache (from any prior Pro check)
async function resolveProStatus(userId: string | undefined): Promise<boolean> {
    try {
        const { isPro } = await getSubscriptionStatus();
        if (isPro) {
            AsyncStorage.setItem('@stashai:last_known_pro', '1').catch(() => {});
            return true;
        }
    } catch { /* fall through */ }

    if (userId) {
        try {
            const { data } = await supabase
                .from('profiles')
                .select('is_pro')
                .eq('id', userId)
                .maybeSingle();
            if (data?.is_pro) {
                AsyncStorage.setItem('@stashai:last_known_pro', '1').catch(() => {});
                return true;
            }
        } catch { /* fall through */ }
    }

    try {
        const cached = await AsyncStorage.getItem('@stashai:last_known_pro');
        if (cached === '1') return true;
    } catch { /* ignore */ }

    return false;
}



interface PaydayBannerState {
    isPayday: boolean;
    incomeAmount: number;
    alreadyProcessed: boolean;
}

export default function AuditScreen() {
    const { currencySymbol, currencyCode } = useCurrency();
    const [loading, setLoading] = useState(true);
    const [insights, setInsights] = useState<AIInsight[] | null>(null);
    const [allTransactions, setAllTransactions] = useState<any[]>([]);
    const [subAuditRefreshKey, setSubAuditRefreshKey] = useState(0);
    const [paydayBanner, setPaydayBanner] = useState<PaydayBannerState | null>(null);


    // Animation for skeleton
    const pulseAnim = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 0.6,
                    duration: 1000,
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

    const fetchReportData = async (forceRefresh = false) => {
        setLoading(true);
        try {
            // 1. Get User
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // 2. Fetch Profile for Balance + payday fields
            const { data: profile } = await supabase
                .from('profiles')
                .select('manual_wallet_balance, monthly_income, next_payday, last_income_processed_at, pay_day')
                .eq('id', user.id)
                .single();
            const balance = profile?.manual_wallet_balance || 0;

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
                    const d = new Date(iso);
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
            const last6Months = new Date();
            last6Months.setMonth(now.getMonth() - 6);
            const last30Days = new Date();
            last30Days.setDate(now.getDate() - 30);

            const { data: transactions } = await supabase
                .from('transactions')
                .select('*, is_one_off')
                .eq('user_id', user.id)
                .gte('created_at', last6Months.toISOString())
                .order('created_at', { ascending: false });

            // Store all transactions for chart
            setAllTransactions(transactions || []);

            // Filter for last 30 days for report, excluding setup/balance entries
            const recentTransactions = (transactions || []).filter(
                t => new Date(t.created_at) >= last30Days &&
                    t.category !== 'Initial Setup' &&
                    t.merchant !== 'Starting Balance' &&
                    t.description !== 'Starting Balance'
            );

            // 4. Generate Insights with Gemini (with Caching + Pro gate)
            if (recentTransactions && recentTransactions.length > 0) {
                // Create a cache key based on Month + Year + LastTransactionID (to detect new data)
                const reportMonth = now.toLocaleString('default', { month: 'long', year: 'numeric' });
                const lastTxId = recentTransactions[0]?.id || 'none';
                const cacheKey = `monthly_audit_insights_v2_${reportMonth}_${lastTxId}`;

                // ALWAYS try to load from cache first (free and pro users get cached results)
                if (!forceRefresh) {
                    const cachedInsights = await AsyncStorage.getItem(cacheKey);
                    if (cachedInsights) {
                        try {
                            setInsights(JSON.parse(cachedInsights));
                            setLoading(false);
                            return; // Stop here if we have a cache hit
                        } catch { /* ignore parse error and re-fetch */ }
                    }
                }

                // FIX (BUG-26-4a): use the layered Pro fallback so that a
                // Pro user whose sync is stale isn't shown the paywall copy.
                const isPro = await resolveProStatus(user.id);
                if (!isPro && forceRefresh) {
                    setInsights([{
                        id: 'upgrade',
                        icon: '⭐',
                        title: 'Upgrade for Live Insights',
                        summary: 'Free users get monthly AI insights. Upgrade to Stash Pro to refresh anytime.',
                    }]);
                    setLoading(false);
                    return;
                }

                // FIX (BUG-26-4a): before hitting a PRO-gated Gemini action,
                // force a RevenueCat→Supabase sync so the server-side
                // requireProUser() check reads a fresh `profiles.is_pro`.
                // This prevents the "server paywalled the Pro user" race
                // that was still biting users in Build #25.
                if (isPro) {
                    try {
                        await ensureStashProSync();
                    } catch { /* non-fatal — server will still respect RC cache */ }
                }

                // If no cache, generate for everyone (first load)
                const generatedInsights = await generateAIInsights(recentTransactions, balance);

                // Detect the "still paywalled even though RC says Pro" edge
                // case: the API returned the PRO_REQUIRED marker string. Retry
                // once after a short delay — the sync we just awaited may
                // still be propagating through Supabase's write-replicas.
                const isPaywalledSingle = generatedInsights
                    && generatedInsights.length === 1
                    && typeof generatedInsights[0]?.summary === 'string'
                    && generatedInsights[0].summary.toLowerCase().includes('pro');
                let finalInsights = generatedInsights;
                if (isPro && isPaywalledSingle) {
                    await new Promise(r => setTimeout(r, 1500));
                    try {
                        await ensureStashProSync();
                    } catch { /* ignore */ }
                    finalInsights = await generateAIInsights(recentTransactions, balance);
                }

                setInsights(finalInsights);
                // Cache successful insights if they don't have the error ID
                if (finalInsights && finalInsights.length > 0 && finalInsights[0].id !== 'error') {
                    await AsyncStorage.setItem(cacheKey, JSON.stringify(finalInsights));
                }
            } else {
                setInsights([]);
            }

        } catch {
            // REMOVED console.error to prevent spamming
            setInsights([{ id: 'error', icon: '⚠️', title: 'Error', summary: 'Failed to generate report. Please try again.' }]);
        } finally {
            setLoading(false);
        }
    };

    // Refresh both AI insights and subscription audit every time the screen comes into focus.
    // fetchReportData uses smart caching — it only calls the AI if the cache is stale.
    useFocusEffect(
        useCallback(() => {
            fetchReportData();
            setSubAuditRefreshKey(k => k + 1);
        }, [])
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.headerTitle}>Monthly Audit</Text>
                </View>
                <View style={styles.skeletonContainer}>
                    <Text style={styles.loadingText}>Analysing Financial Data...</Text>
                    <Animated.View style={[styles.skeletonBlock, { opacity: pulseAnim }]} />
                    <Animated.View style={[styles.skeletonLine, { opacity: pulseAnim, width: '80%' }]} />
                    <Animated.View style={[styles.skeletonLine, { opacity: pulseAnim, width: '60%' }]} />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <FileText color="#10B981" size={24} />
                    <Text style={styles.headerTitle}>Monthly Report</Text>
                    <Pressable
                        style={styles.refreshBtn}
                        onPress={() => fetchReportData(true)}
                        hitSlop={10}
                    >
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
                                {paydayBanner.alreadyProcessed
                                    ? `${currencySymbol}${paydayBanner.incomeAmount.toLocaleString()} has landed in your account. Start the month strong.`
                                    : `${currencySymbol}${paydayBanner.incomeAmount.toLocaleString()} is on the way today. Review your budget and plan the month.`}
                            </Text>
                        </View>
                    </View>
                )}

                {/* Wealth Growth Chart */}
                <WealthGrowthChart
                    transactions={allTransactions}
                    currencySymbol={currencySymbol}
                />

                {/* Audit Card — Swipeable carousel */}
                <AIAuditCarousel audits={insights || []} />

                {/* AI Subscription Audit */}
                <SubscriptionAuditCard currencySymbol={currencySymbol} currencyCode={currencyCode} refreshKey={subAuditRefreshKey} />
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
    loadingText: {
        color: '#10B981',
        marginBottom: 20,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    skeletonContainer: {
        padding: 20,
        gap: 15,
    },
    skeletonBlock: {
        height: 150,
        backgroundColor: '#10B981',
        borderRadius: 16,
    },
    skeletonLine: {
        height: 20,
        backgroundColor: '#161616',
        borderRadius: 4,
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
