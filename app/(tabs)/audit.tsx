import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar';
import { FileText, RefreshCw } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AIAuditCarousel from '../../components/AIAuditCarousel';
import { SubscriptionAuditCard } from '../../components/SubscriptionAuditCard';
import { WealthGrowthChart } from '../../components/WealthGrowthChart';
import { useCurrency } from '../../context/CurrencyContext';
import { AIInsight, generateAIInsights } from '../../lib/gemini_v2';
import { getSubscriptionStatus } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';



export default function AuditScreen() {
    const { currencySymbol, currencyCode } = useCurrency();
    const [loading, setLoading] = useState(true);
    const [insights, setInsights] = useState<AIInsight[] | null>(null);
    const [permissionStatus, setPermissionStatus] = useState<string>('undetermined');
    const [allTransactions, setAllTransactions] = useState<any[]>([]);


    // Animation for skeleton
    const pulseAnim = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
        console.log("AuditScreen v1 loaded"); // Verify new code running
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

    const requestPermissions = async () => {
        try {
            const { status } = await Calendar.requestCalendarPermissionsAsync();
            setPermissionStatus(status);
            return status === 'granted';
        } catch (error) {
            console.log('Calendar permission request failed:', error);
            return false;
        }
    };

    const fetchReportData = async (forceRefresh = false) => {
        setLoading(true);
        try {
            // 1. Get User
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // 2. Fetch Profile for Balance
            const { data: profile } = await supabase
                .from('profiles')
                .select('manual_wallet_balance')
                .eq('id', user.id)
                .single();
            const balance = profile?.manual_wallet_balance || 0;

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

            // Filter for last 30 days for report
            const recentTransactions = (transactions || []).filter(
                t => new Date(t.created_at) >= last30Days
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
                        } catch (e) { /* ignore parse error and re-fetch */ }
                    }
                }

                // For force-refresh or no cache: gate live AI call behind Pro
                const { isPro } = await getSubscriptionStatus();
                if (!isPro && forceRefresh) {
                    // Free users can't force a new AI call — show upgrade prompt
                    setInsights([{
                        id: 'upgrade',
                        icon: '⭐',
                        title: 'Upgrade for Live Insights',
                        summary: 'Free users get monthly AI insights. Upgrade to Stash Pro to refresh anytime.',
                    }]);
                    setLoading(false);
                    return;
                }

                // If no cache, generate for everyone (first load)
                const generatedInsights = await generateAIInsights(recentTransactions, balance);

                setInsights(generatedInsights);
                // Cache successful insights if they don't have the error ID
                if (generatedInsights && generatedInsights.length > 0 && generatedInsights[0].id !== 'error') {
                    await AsyncStorage.setItem(cacheKey, JSON.stringify(generatedInsights));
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

    useEffect(() => {
        fetchReportData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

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

                {/* Wealth Growth Chart */}
                <WealthGrowthChart
                    transactions={allTransactions}
                    currencySymbol={currencySymbol}
                />

                {/* Audit Card — Swipeable carousel */}
                <AIAuditCarousel audits={insights || []} />

                {/* AI Subscription Audit */}
                <SubscriptionAuditCard currencySymbol={currencySymbol} currencyCode={currencyCode} />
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
});
