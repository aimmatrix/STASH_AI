import AsyncStorage from '@react-native-async-storage/async-storage';
import { CheckCircle, ChevronRight, RefreshCw, Scissors, ShieldAlert, Sparkles, Tag } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { detectDuplicateSubscriptions, normalizeService } from '../lib/duplicateSubscriptions';
import { Alert, Animated, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { DeleteButton } from './ui/ActionButtons';
import { formatMoney, formatMoneyAnyCurrency, type CurrencyCode } from '../constants/Currencies';
import { useGoals } from '../hooks/useGoals';
import {
    generateSubscriptionAudit,
    SubscriptionAuditItem,
    SubscriptionAuditResult,
} from '../lib/gemini_v2';
import { getSubscriptionStatus } from '../lib/subscription';
import { Analytics } from '../lib/analytics';
import { useInsightAction } from '../hooks/useInsightAction';
import { translateUiString } from '../lib/i18n/translationStore';
import { buildSubscriptionAlternativeAskSeed, SUBSCRIPTION_AUDIT_INTENT_IDS, type InsightAction } from '../lib/insightActions';
import { isForeignCurrencyRow, monthlyAmountOf, monthlyTotalInDisplayCurrency } from '../lib/subscriptionMath';
import { supabase } from '../lib/supabase';
import { emitDashboardInvalidate } from '../lib/offlineEvents';

// v4 = cycle-normalized totals plus named cheaper-option rows
const AUDIT_CACHE_KEY = 'sub_audit_cache_v4';

interface SubscriptionAuditCardProps {
    currencySymbol: string;
    currencyCode: string;
    refreshKey?: number;
}

export function SubscriptionAuditCard({ currencySymbol, currencyCode, refreshKey }: SubscriptionAuditCardProps) {
    const [loading, setLoading] = useState(true);
    const [auditResult, setAuditResult] = useState<SubscriptionAuditResult | null>(null);
    const [subscriptions, setSubscriptions] = useState<any[]>([]);
    // Map merchant name -> subscription DB id for delete operations
    const [subIdMap, setSubIdMap] = useState<Record<string, string>>({});
    const [currentSlide, setCurrentSlide] = useState(0);
    const [slideWidth, setSlideWidth] = useState(0);
    const scrollRef = useRef<ScrollView>(null);
    const { goals } = useGoals();
    const pulseAnim = useRef(new Animated.Value(0.3)).current;
    const dispatchInsightAction = useInsightAction();

    const handleItemAction = useCallback(
        (item: SubscriptionAuditItem) => {
            const sub = subscriptions.find(s => s.merchant === item.merchant);
            const monthlyAmount = sub ? monthlyAmountOf(sub) : item.amount;
            const hasDuplicate = detectDuplicateSubscriptions(
                subscriptions.map((s) => ({ merchant: s.merchant, amount: Number(s.amount), frequency: s.cycle })),
            ).some((d) => normalizeService(d.service) === normalizeService(item.merchant));
            // Map verdict → action semantics.
            // 'cut'           → cancel + refund check
            // 'keep' | 'renegotiate' → cheaper alternative / worth-it check
            const isCut = item.verdict === 'cut';
            const askSeed = buildSubscriptionAlternativeAskSeed({
                merchant: item.merchant,
                amount: monthlyAmount,
                currencySymbol,
                currencyCode,
                category: item.category,
                verdict: item.verdict,
                reason: item.reason,
                hasDuplicate,
                alternatives: item.alternatives,
                nextStep: item.nextStep,
                // Sentences translate first; merchant, amount and the server's
                // reason / next step are filled in afterwards.
                translate: translateUiString,
            });
            const label = isCut
                ? translateUiString('Help me cancel this')
                : item.verdict === 'renegotiate'
                    ? translateUiString('Lower this cost')
                    : translateUiString('Check cheaper options');
            const action: InsightAction = { type: 'ask_atlas', label, askSeed, intentId: SUBSCRIPTION_AUDIT_INTENT_IDS[item.verdict] };
            // Analytics: both the generic insight_action_tapped (via dispatchInsightAction)
            // and the sub-audit-specific sub_audit_action_tapped.
            Analytics.subAuditActionTapped({ suggestion: item.verdict });
            dispatchInsightAction(action, 'subscription_audit');
        },
        [dispatchInsightAction, subscriptions, currencySymbol, currencyCode],
    );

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

    const fetchAudit = useCallback(async (forceRefresh = false) => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Fetch monthly income (drives burden-based advice)
            const { data: profile } = await supabase
                .from('profiles')
                .select('monthly_income')
                .eq('id', user.id)
                .single();
            const monthlyIncome = Number(profile?.monthly_income) || 0;

            // Fetch active subscriptions (including id for delete)
            const { data: subs } = await supabase
                .from('subscriptions')
                .select('id, merchant, amount, category, cycle, currency_code')
                .eq('user_id', user.id)
                .eq('is_active', true);

            if (!subs || subs.length === 0) {
                setSubscriptions([]);
                setSubIdMap({});
                setAuditResult(null);
                setLoading(false);
                return;
            }

            setSubscriptions(subs);
            // Build merchant -> id lookup
            const idMap: Record<string, string> = {};
            subs.forEach(s => { if (s.id && s.merchant) idMap[s.merchant] = s.id; });
            setSubIdMap(idMap);

            // Cycle-normalized monthly total in the display currency only — a
            // yearly sub contributes 1/12th, and store-billed foreign-currency
            // rows (e.g. ₦-priced Stash Pro) are excluded, not added raw.
            const totalMonthlyCost = monthlyTotalInDisplayCurrency(subs, currencyCode);
            const cacheKey = `${AUDIT_CACHE_KEY}_${new Date().toDateString()}_${subs.length}_${Math.round(monthlyIncome)}`;
            if (!forceRefresh) {
                const cached = await AsyncStorage.getItem(cacheKey);
                if (cached) {
                    setAuditResult(JSON.parse(cached));
                    setLoading(false);
                    return;
                }
            }

            const { isPro } = await getSubscriptionStatus({ forceSync: forceRefresh });
            if (!isPro) {
                setAuditResult({
                    items: [],
                    goalAccelerator: 'Subscription audit requires a Pro subscription.',
                    totalMonthlyCost,
                    potentialSavings: 0,
                });
                setLoading(false);
                return;
            }

            // Generate audit via Gemini
            const result = await generateSubscriptionAudit(
                subs.map(s => ({
                    merchant: s.merchant,
                    amount: Number(s.amount),
                    category: s.category || 'General',
                    cycle: s.cycle || 'monthly',
                })),
                goals.map(g => ({
                    name: g.name,
                    target_amount: g.target_amount,
                    current_amount: g.current_amount,
                    target_date: g.target_date,
                })),
                currencySymbol,
                monthlyIncome
            );

            // Keep the locally computed cycle/currency-aware total — the one
            // echoed back by the AI helper is a raw sum of billed amounts.
            const finalResult = { ...result, totalMonthlyCost };
            setAuditResult(finalResult);

            // Cache if successful
            if (finalResult.items.length > 0) {
                await AsyncStorage.setItem(cacheKey, JSON.stringify(finalResult));
            }
        } catch (error) {
            if (__DEV__) console.log('[SubAudit] Error:', error);
        } finally {
            setLoading(false);
        }
    }, [goals, currencySymbol, currencyCode]);

    useEffect(() => {
        fetchAudit();
    }, [fetchAudit]);

    // Re-fetch when parent increments refreshKey
    const isFirstRender = useRef(true);
    useEffect(() => {
        if (isFirstRender.current) { isFirstRender.current = false; return; }
        if (refreshKey !== undefined) fetchAudit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]);

    const handleDeleteSubscription = useCallback(async (merchant: string) => {
        const subId = subIdMap[merchant];
        Alert.alert(
            'Remove Subscription',
            `Remove "${merchant}" from your subscriptions?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const { data: { user } } = await supabase.auth.getUser();
                            if (user) {
                                // Remove ALL subscriptions with this merchant name (handles duplicates)
                                await supabase
                                    .from('subscriptions')
                                    .update({ is_active: false })
                                    .eq('user_id', user.id)
                                    .eq('merchant', merchant);
                            } else if (subId) {
                                // Fallback: delete by id
                                await supabase
                                    .from('subscriptions')
                                    .update({ is_active: false })
                                    .eq('id', subId);
                            }
                            // A removed bill leaves the reserve, so today's figure moves.
                            emitDashboardInvalidate('subscription-removed');
                            // Clear all cached audit data so next fetch is fresh
                            const keys = await AsyncStorage.getAllKeys();
                            const auditKeys = keys.filter(k => k.startsWith(AUDIT_CACHE_KEY));
                            if (auditKeys.length > 0) await AsyncStorage.multiRemove(auditKeys);
                            fetchAudit(true);
                        } catch (e) {
                            if (__DEV__) console.log('[SubAudit] Delete error:', e);
                        }
                    },
                },
            ]
        );
    }, [subIdMap, fetchAudit]);

    const getVerdictConfig = (verdict: SubscriptionAuditItem['verdict']) => {
        switch (verdict) {
            case 'keep':
                return {
                    color: '#10B981',
                    bgColor: '#10B98115',
                    borderColor: '#10B98130',
                    label: 'KEEP',
                    Icon: CheckCircle,
                };
            case 'cut':
                return {
                    color: '#EF4444',
                    bgColor: '#EF444415',
                    borderColor: '#EF444430',
                    label: 'CUT',
                    Icon: Scissors,
                };
            case 'renegotiate':
                return {
                    color: '#FBBF24',
                    bgColor: '#FBBF2415',
                    borderColor: '#FBBF2430',
                    label: 'RENEGOTIATE',
                    Icon: Tag,
                };
        }
    };

    // No subscriptions state
    if (!loading && subscriptions.length === 0) {
        return (
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <ShieldAlert size={20} color="#10B981" />
                    <Text style={styles.title}>AI Subscription Audit</Text>
                </View>
                <Text style={styles.emptyText}>
                    No active subscriptions tracked yet. Add subscriptions from the dashboard to get a personalized audit.
                </Text>
            </View>
        );
    }

    // Loading state
    if (loading) {
        return (
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <ShieldAlert size={20} color="#10B981" />
                    <Text style={styles.title}>AI Subscription Audit</Text>
                </View>
                <Text style={styles.loadingHint}>Analyzing subscriptions...</Text>
                <Animated.View style={[styles.skeletonBlock, { opacity: pulseAnim }]} />
                <Animated.View style={[styles.skeletonLine, { opacity: pulseAnim, width: '70%' }]} />
            </View>
        );
    }

    if (!auditResult || auditResult.items.length === 0) {
        return (
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <ShieldAlert size={20} color="#10B981" />
                    <Text style={styles.title}>AI Subscription Audit</Text>
                </View>
                <Text style={styles.emptyText}>
                    {auditResult?.goalAccelerator || 'Unable to generate audit. Try again later.'}
                </Text>
            </View>
        );
    }

    // Flag when the user is paying for the same service more than once.
    const duplicateSubs = detectDuplicateSubscriptions(
        subscriptions.map((s) => ({ merchant: s.merchant, amount: Number(s.amount), frequency: s.cycle })),
    );

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.headerRow}>
                <ShieldAlert size={20} color="#10B981" />
                <Text style={styles.title}>AI Subscription Audit</Text>
                <Text style={styles.slideCounter}>
                    {currentSlide + 1} / {auditResult.items.length}
                </Text>
                <Pressable
                    style={styles.refreshBtn}
                    onPress={() => fetchAudit(true)}
                    hitSlop={10}
                 accessibilityRole="button" accessibilityLabel="Refresh subscription audit">
                    <RefreshCw size={14} color="#666" />
                </Pressable>
            </View>

            {/* Summary Bar */}
            <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryLabel}>Monthly Total</Text>
                    <Text style={styles.summaryValue}>
                        {formatMoney(auditResult.totalMonthlyCost, currencyCode as CurrencyCode)}
                    </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryLabel}>Potential Savings</Text>
                    <Text style={[styles.summaryValue, { color: '#10B981' }]}>
                        {formatMoney(auditResult.potentialSavings, currencyCode as CurrencyCode)}
                    </Text>
                </View>
            </View>

            {/* Double-subscription warning — same service paid for more than once */}
            {duplicateSubs.length > 0 && (
                <View
                    style={{ marginTop: 12, backgroundColor: '#F59E0B18', borderColor: '#F59E0B55', borderWidth: 1, borderRadius: 12, padding: 12, gap: 6 }}
                    accessible
                    accessibilityLabel={`Possible double subscriptions: ${duplicateSubs.map((d) => d.message).join('. ')}`}
                >
                    <Text style={{ color: '#FBBF24', fontWeight: '700', fontFamily: 'Inter_700Bold', fontSize: 13 }}>
                        ⚠️ Possible double subscriptions
                    </Text>
                    {duplicateSubs.map((d, i) => (
                        <Text key={i} style={{ color: '#FCD34D', fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular' }}>
                            You appear to be paying for {d.service} {d.count}× — about {formatMoney(d.monthlyWaste, currencyCode as CurrencyCode)}/mo could be saved by cancelling the extra.
                        </Text>
                    ))}
                </View>
            )}

            {/* Subscription Carousel */}
            <ScrollView
                ref={scrollRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onLayout={(e) => setSlideWidth(e.nativeEvent.layout.width)}
                onMomentumScrollEnd={(e) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(slideWidth, 1));
                    setCurrentSlide(idx);
                }}
                style={styles.slideScroll}
            >
                {slideWidth > 0 ? auditResult.items.map((item, index) => {
                    const config = getVerdictConfig(item.verdict);
                    const IconComponent = config.Icon;
                    // Show the true monthly cost in the row's own currency — the
                    // AI echoes the billed amount, which for a yearly sub isn't "/mo".
                    const sub = subscriptions.find(s => s.merchant === item.merchant);
                    const monthlyAmount = sub ? monthlyAmountOf(sub) : item.amount;
                    const rowCurrency = sub && isForeignCurrencyRow(sub, currencyCode)
                        ? (sub.currency_code as string)
                        : currencyCode;
                    return (
                        <View
                            key={index}
                            style={[styles.subCard, { width: slideWidth, borderLeftColor: config.color }]}
                        >
                            <View style={styles.subCardTop}>
                                <View style={styles.subCardInfo}>
                                    <Text style={styles.subMerchant} translate={false}>{item.merchant}</Text>
                                    <Text style={styles.subAmount}>
                                        {formatMoneyAnyCurrency(monthlyAmount, rowCurrency)}/mo
                                    </Text>
                                </View>
                                <View style={styles.subCardActions}>
                                    <View style={[styles.verdictBadge, { backgroundColor: config.bgColor, borderColor: config.borderColor }]}>
                                        <IconComponent size={12} color={config.color} />
                                        <Text style={[styles.verdictText, { color: config.color }]}>
                                            {config.label}
                                        </Text>
                                    </View>
                                    <DeleteButton
                                        onPress={() => handleDeleteSubscription(item.merchant)}
                                        variant="bare"
                                        iconSize={14}
                                        style={styles.deleteBtn}
                                        accessibilityLabel="Delete subscription"
                                    />
                                </View>
                            </View>
                            <Text style={styles.subReason}>{item.reason}</Text>
                            {(item.alternatives ?? []).length > 0 ? (
                                <View style={styles.altWrap}>
                                    <Text style={styles.altHeader}>{translateUiString('Cheaper options')}</Text>
                                    {(item.alternatives ?? []).map((alt, altIdx) => {
                                        const price = alt.typicalMonthly != null
                                            ? formatMoney(alt.typicalMonthly, currencyCode as CurrencyCode)
                                            : null;
                                        const save = alt.saving != null && alt.saving > 0
                                            ? formatMoney(alt.saving, currencyCode as CurrencyCode)
                                            : null;
                                        return (
                                            <Text key={`${alt.name}-${altIdx}`} style={styles.altLine}>
                                                {`\u2022 ${alt.name}${price ? ` · ${price}/mo` : ''}${save ? ` · save ~${save}` : ''}${alt.why ? ` — ${alt.why}` : ''}`}
                                            </Text>
                                        );
                                    })}
                                </View>
                            ) : null}
                            {item.nextStep ? (
                                <Text style={styles.nextStep}>
                                    {`${translateUiString('Next step')}: ${item.nextStep}`}
                                </Text>
                            ) : null}
                            <Text style={styles.subHint}>
                                {item.verdict === 'cut'
                                    ? translateUiString('Atlas can draft the cancellation path, refund angle, and what proof to keep.')
                                    : item.verdict === 'renegotiate'
                                        ? translateUiString('Atlas can compare downgrades, bundles, annual plans, and competitors.')
                                        : translateUiString('Atlas can sanity-check this subscription against cheaper ways to get the same value.')}
                            </Text>
                            <Pressable
                                style={styles.actionRow}
                                onPress={() => handleItemAction(item)}
                                accessibilityRole="button"
                                accessibilityLabel={
                                    item.verdict === 'cut'
                                        ? `Help me cancel ${item.merchant}`
                                        : item.verdict === 'renegotiate'
                                            ? `Lower the cost of ${item.merchant}`
                                            : `Check cheaper options for ${item.merchant}`
                                }
                            >
                                <Text style={styles.actionRowText}>
                                    {item.verdict === 'cut'
                                        ? translateUiString('Help me cancel this')
                                        : item.verdict === 'renegotiate'
                                            ? translateUiString('Lower this cost')
                                            : translateUiString('Check cheaper options')}
                                </Text>
                                <ChevronRight size={13} color="#10B981" />
                            </Pressable>
                        </View>
                    );
                }) : null}
            </ScrollView>

            {/* Dot indicators */}
            {auditResult.items.length > 1 && (
                <View style={styles.dotsRow}>
                    {auditResult.items.map((_, idx) => (
                        <View
                            key={idx}
                            style={[styles.dot, idx === currentSlide && styles.dotActive]}
                        />
                    ))}
                </View>
            )}

            {/* Goal Accelerator */}
            {auditResult.goalAccelerator && (
                <View style={styles.acceleratorCard}>
                    <View style={styles.acceleratorHeader}>
                        <Sparkles size={16} color="#10B981" />
                        <Text style={styles.acceleratorLabel}>GOAL ACCELERATOR</Text>
                    </View>
                    <Text style={styles.acceleratorText}>{auditResult.goalAccelerator}</Text>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 20,
        borderWidth: 1,
        borderColor: '#222222',
        marginTop: 20,
        gap: 12,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        flex: 1,
    },
    refreshBtn: {
        backgroundColor: '#1A1A1A',
        padding: 8,
        borderRadius: 8,
    },
    emptyText: {
        fontSize: 14,
        color: '#666',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    loadingHint: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    skeletonBlock: {
        height: 80,
        backgroundColor: '#1A1A1A',
        borderRadius: 12,
    },
    skeletonLine: {
        height: 16,
        backgroundColor: '#1A1A1A',
        borderRadius: 4,
    },
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#0A0A0A',
        borderRadius: 12,
        padding: 14,
    },
    summaryItem: {
        flex: 1,
        alignItems: 'center',
    },
    summaryDivider: {
        width: 1,
        height: 30,
        backgroundColor: '#222',
    },
    summaryLabel: {
        fontSize: 11,
        color: '#666',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        fontFamily: 'Inter_500Medium',
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    slideScroll: {
        overflow: 'hidden',
    },
    subCard: {
        backgroundColor: '#0A0A0A',
        borderRadius: 12,
        padding: 14,
        gap: 8,
        borderLeftWidth: 3,
    },
    dotsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#333333',
    },
    dotActive: {
        width: 16,
        backgroundColor: '#10B981',
    },
    slideCounter: {
        fontSize: 11,
        color: '#555555',
        fontFamily: 'Inter_400Regular',
    },
    subCardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    subCardActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    deleteBtn: {
        backgroundColor: '#EF444415',
        borderRadius: 6,
        padding: 5,
    },
    subCardInfo: {
        flex: 1,
    },
    subMerchant: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    subAmount: {
        fontSize: 13,
        color: '#888',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    verdictBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        borderWidth: 1,
    },
    verdictText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
        fontFamily: 'Inter_700Bold',
    },
    subReason: {
        fontSize: 13,
        color: '#888',
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    subHint: {
        fontSize: 12,
        color: '#6B7280',
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    altWrap: {
        gap: 4,
        paddingTop: 2,
    },
    altHeader: {
        fontSize: 11,
        color: '#10B981',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        fontFamily: 'Inter_700Bold',
    },
    altLine: {
        fontSize: 12,
        color: '#D1D5DB',
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    nextStep: {
        fontSize: 12,
        color: '#E5E7EB',
        lineHeight: 17,
        fontFamily: 'Inter_500Medium',
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 4,
        marginTop: 4,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
    },
    actionRowText: {
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.2,
    },
    acceleratorCard: {
        backgroundColor: '#10B98110',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#10B98130',
        gap: 8,
    },
    acceleratorHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    acceleratorLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#10B981',
        letterSpacing: 1,
        fontFamily: 'Inter_700Bold',
    },
    acceleratorText: {
        fontSize: 14,
        color: '#E5E5E5',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
});
