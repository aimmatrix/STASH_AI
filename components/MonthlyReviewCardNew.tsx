import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar';
import { Calendar as CalendarIcon, Sparkles, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useIsFocused } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { CATEGORY_COLORS } from '../constants/Categories';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { generateMonthlyAudit } from '../lib/gemini_v2';

const SLIDE_CONFIG = [
    { color: '#10B981', Icon: TrendingUp },
    { color: '#F59E0B', Icon: TrendingDown },
    { color: '#8B5CF6', Icon: Sparkles },
] as const;

function parseAuditPoints(text: string): { title: string; body: string }[] {
    // Primary: try JSON format (new prompt), strip code fences defensively
    try {
        const cleaned = text.trim().replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        if (parsed.slides && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
            return parsed.slides.map((s: any) => ({
                title: String(s.title ?? '').trim(),
                body: String(s.body ?? '').trim(),
            }));
        }
    } catch { }

    // Fallback: split by double newlines (paragraphs), then extract title+body per paragraph
    const paragraphs = text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    if (paragraphs.length > 1) {
        return paragraphs.map(p => {
            const match = p.match(/^[-•]?\s*\*\*(.+?)\*\*[:\s]*([\s\S]+)/);
            if (match) return { title: match[1].trim(), body: match[2].replace(/\n/g, ' ').trim() };
            return { title: '', body: p.replace(/^[-•]\s*/, '').replace(/\n/g, ' ').trim() };
        });
    }

    // Last resort: whole text as one slide
    return text.trim() ? [{ title: 'Audit', body: text.trim() }] : [];
}

function extractCTA(text: string): string | null {
    // JSON format: cta field
    try {
        const cleaned = text.trim().replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        if (parsed.cta) return String(parsed.cta);
    } catch { }
    // Fallback: search raw text
    const match = text.match(/Should I move .+\?/i);
    return match ? match[0] : null;
}

interface MonthlyReviewCardProps {
    monthlyIncome: number;
    totalSpentThisMonth: number;
    netSavings: number;
    categorySpending: Record<string, number>;
    currencySymbol: string;
    currencyCode: string;
    weeklySurplus: number;
    goals: any[];
    conversionVersion?: number;
}

// Category colors imported from constants/Categories.ts

export const MonthlyReviewCardNew = React.memo(function MonthlyReviewCardNew({
    monthlyIncome,
    totalSpentThisMonth,
    netSavings,
    categorySpending,
    currencySymbol,
    currencyCode,
    weeklySurplus,
    goals,
    conversionVersion = 0,
}: MonthlyReviewCardProps) {
    const isFocused = useIsFocused();
    const [auditContext, setAuditContext] = React.useState<string | null>(null);
    const [loadingAudit, setLoadingAudit] = React.useState(false);
    const [currentSlide, setCurrentSlide] = React.useState(0);
    const [slideWidth, setSlideWidth] = React.useState(0);
    const scrollRef = React.useRef<ScrollView>(null);
    const autoScrollRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const slideWidthRef = useRef(0);
    const currentSlideRef = useRef(0);
    const auditPointsLengthRef = useRef(0);

    const auditPoints = React.useMemo(
        () => (auditContext ? parseAuditPoints(auditContext) : []),
        [auditContext],
    );
    const cta = React.useMemo(
        () => (auditContext ? extractCTA(auditContext) : null),
        [auditContext],
    );

    // The audit-fetch effect below consumes `categorySpending` and `goals` in
    // full (both are serialized whole into the generateMonthlyAudit request),
    // but both arrive with a fresh identity on every realtime-driven refetch
    // even when their content is unchanged — re-firing the effect and
    // repeating an LLM network call during bank-sync bursts. Derive stable
    // string keys from their actual content and depend on those instead, so
    // the effect only re-runs when the content genuinely changes. Same
    // sorted-key pattern as `joinedSharedGoalIdsKey` in hooks/useGoals.tsx.
    const categorySpendingKey = React.useMemo(
        () =>
            Object.entries(categorySpending)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([category, amount]) => `${category}:${amount}`)
                .join('|'),
        [categorySpending],
    );
    const goalsKey = React.useMemo(
        () =>
            goals
                .map((goal) => `${goal?.id}:${goal?.current_amount}`)
                .sort()
                .join('|'),
        [goals],
    );

    // Keep refs in sync to avoid stale closures in the interval
    slideWidthRef.current = slideWidth;
    currentSlideRef.current = currentSlide;
    auditPointsLengthRef.current = auditPoints.length;

    const stopAutoScroll = useCallback(() => {
        if (autoScrollRef.current) {
            clearInterval(autoScrollRef.current);
            autoScrollRef.current = null;
        }
    }, []);

    const startAutoScroll = useCallback(() => {
        stopAutoScroll();
        if (auditPointsLengthRef.current <= 1) return;
        autoScrollRef.current = setInterval(() => {
            const next = (currentSlideRef.current + 1) % auditPointsLengthRef.current;
            if (slideWidthRef.current > 0 && scrollRef.current) {
                scrollRef.current.scrollTo({ x: next * slideWidthRef.current, animated: true });
            }
            setCurrentSlide(next);
        }, 5000);
    }, [stopAutoScroll]);

    // The dashboard stays mounted once visited, so without a focus check this
    // carousel kept ticking every 5s behind whatever tab the user was on —
    // firing a setState and an animated scrollTo on an off-screen view.
    useEffect(() => {
        if (isFocused && auditPoints.length > 1 && slideWidth > 0) {
            startAutoScroll();
        } else {
            stopAutoScroll();
        }
        return stopAutoScroll;
    }, [isFocused, auditPoints.length, slideWidth, startAutoScroll, stopAutoScroll]);

    React.useEffect(() => {
        const fetchAudit = async () => {
            // Only fetch if we have data to avoid empty/weird prompts
            if (Object.keys(categorySpending).length > 0) {
                setLoadingAudit(true);
                try {
                    let calendarEvents: any[] = [];
                    try {
                        const { status } = await Calendar.requestCalendarPermissionsAsync();
                        if (status === 'granted') {
                            const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
                            const financeCalendar = calendars.find(c => c.title === 'Finance');

                            if (financeCalendar) {
                                const endDate = new Date();
                                const startDate = new Date();
                                startDate.setMonth(startDate.getMonth() - 1);

                                calendarEvents = await Calendar.getEventsAsync(
                                    [financeCalendar.id],
                                    startDate,
                                    endDate
                                );
                            }
                        }
                    } catch {
                        // Fail silently for calendar
                    }

                    // Check Cache First
                    const cacheKey = `monthly_audit_v6_${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}_${currencyCode}_v${conversionVersion}`;

                    const cachedAudit = await AsyncStorage.getItem(cacheKey);
                    if (cachedAudit) {
                        setAuditContext(cachedAudit);
                        setLoadingAudit(false);
                        return;
                    }

                    const text = await generateMonthlyAudit(
                        categorySpending,
                        weeklySurplus,
                        goals,
                        currencyCode as CurrencyCode,
                        calendarEvents,
                        monthlyIncome,
                        totalSpentThisMonth,
                    );

                    // Cache successful result
                    if (text && !text.includes('Unable to generate') && !text.includes('limit reached')) {
                        await AsyncStorage.setItem(cacheKey, text);
                    }

                    setAuditContext(text);
                } catch {
                    // Fail silently
                    setAuditContext("Unable to generate monthly audit at this time.");
                } finally {
                    setLoadingAudit(false);
                }
            }
        };
        fetchAudit();
        // Intentional: depends on the content-derived KEYS
        // (categorySpendingKey/goalsKey), not `categorySpending`/`goals`
        // directly, so a refetch that produces an unchanged-content
        // object/array doesn't re-fire this effect (and its LLM call). The
        // effect body still reads the live categorySpending and goals values
        // via closure.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [categorySpendingKey, goalsKey, weeklySurplus, currencyCode, conversionVersion, monthlyIncome, totalSpentThisMonth]);
    // Get current month name
    const monthName = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    // Sort categories by spending amount (descending)
    const sortedCategories = Object.entries(categorySpending)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5); // Top 5 categories

    // Find max spending for bar scaling
    const maxSpending = sortedCategories.length > 0
        ? Math.max(...sortedCategories.map(([, v]) => v))
        : 1;

    return (
        <View style={styles.card}>
            {/* Header */}
            <View style={styles.header}>
                <CalendarIcon color="#10B981" size={18} />
                <Text style={styles.headerText}>{monthName} Review</Text>
            </View>

            {/* Income vs Expenses Summary */}
            <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                    <View style={styles.summaryLabelRow}>
                        <TrendingUp color="#10B981" size={14} />
                        <Text style={styles.summaryLabel}>Income</Text>
                    </View>
                    <Text style={styles.incomeAmount} adjustsFontSizeToFit numberOfLines={1}>{formatMoney(monthlyIncome, currencyCode as CurrencyCode)}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                    <View style={styles.summaryLabelRow}>
                        <TrendingDown color="#9CA3AF" size={14} />
                        <Text style={styles.summaryLabel}>Expenses</Text>
                    </View>
                    <Text style={styles.expenseAmount} adjustsFontSizeToFit numberOfLines={1}>{formatMoney(totalSpentThisMonth, currencyCode as CurrencyCode)}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                    <View style={[styles.summaryLabelRow, { justifyContent: 'center' }]}>
                        <Text style={styles.summaryLabel}>Net</Text>
                    </View>
                    <Text style={[
                        styles.netAmount,
                        { color: netSavings >= 0 ? '#10B981' : '#EF4444' }
                    ]} adjustsFontSizeToFit numberOfLines={1}>
                        {netSavings >= 0 ? '+' : ''}{formatMoney(netSavings, currencyCode as CurrencyCode)}
                    </Text>
                </View>
            </View>

            {/* AI Strategic Audit — Swipeable Cards */}
            <View style={styles.auditSection}>
                <View style={styles.auditHeader}>
                    <Sparkles size={16} color="#10B981" />
                    <Text style={styles.auditTitle}>Stash AI Strategic Audit</Text>
                    {!loadingAudit && auditPoints.length > 1 && (
                        <Text style={styles.auditCounter}>{currentSlide + 1} / {auditPoints.length}</Text>
                    )}
                </View>

                {loadingAudit ? (
                    <Text style={styles.auditText}>Analyzing your monthly performance...</Text>
                ) : auditPoints.length > 0 ? (
                    <>
                        <ScrollView
                            ref={scrollRef}
                            horizontal
                            directionalLockEnabled
                            pagingEnabled
                            showsHorizontalScrollIndicator={false}
                            onLayout={(e) => setSlideWidth(e.nativeEvent.layout.width)}
                            onScrollBeginDrag={stopAutoScroll}
                            onMomentumScrollEnd={(e) => {
                                const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(slideWidth, 1));
                                setCurrentSlide(idx);
                                startAutoScroll();
                            }}
                            style={styles.slideScroll}
                        >
                            {slideWidth > 0 ? auditPoints.map((point, idx) => {
                                const config = SLIDE_CONFIG[idx % SLIDE_CONFIG.length];
                                const Icon = config.Icon;
                                const isLast = idx === auditPoints.length - 1;
                                return (
                                    <View
                                        key={idx}
                                        style={[styles.slide, { width: slideWidth, borderLeftColor: config.color }]}
                                    >
                                        {point.title ? (
                                            <View style={styles.slideTitleRow}>
                                                <Icon size={13} color={config.color} />
                                                <Text style={[styles.slideTitle, { color: config.color }]}>
                                                    {point.title}
                                                </Text>
                                            </View>
                                        ) : null}
                                        <Text style={styles.slideBody}>{point.body}</Text>
                                        {isLast && cta ? (
                                            <Text style={styles.slideCTA}>{cta}</Text>
                                        ) : null}
                                    </View>
                                );
                            }) : null}
                        </ScrollView>

                        {auditPoints.length > 1 && (
                            <View style={styles.dotsRow}>
                                {auditPoints.map((_, idx) => (
                                    <View
                                        key={idx}
                                        style={[styles.dot, idx === currentSlide && styles.dotActive]}
                                    />
                                ))}
                            </View>
                        )}
                    </>
                ) : (
                    <Text style={styles.auditText}>{auditContext}</Text>
                )}
            </View>

            {/* Category Bar Chart */}
            {sortedCategories.length > 0 && (
                <View style={styles.chartSection}>
                    <Text style={styles.chartTitle}>Spending by Category</Text>
                    {sortedCategories.map(([category, amount]) => (
                        <View key={category} style={styles.barRow}>
                            <Text style={styles.barLabel} numberOfLines={1}>{category}</Text>
                            <View style={styles.barContainer}>
                                <View
                                    style={[
                                        styles.bar,
                                        {
                                            width: `${(amount / maxSpending) * 100}%`,
                                            backgroundColor: CATEGORY_COLORS[category] || '#64748B',
                                        },
                                    ]}
                                />
                            </View>
                            <Text style={styles.barAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                                {formatMoney(amount, currencyCode as CurrencyCode)}
                            </Text>
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#374151',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    headerText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#374151',
    },
    summaryItem: {
        flex: 1,
        alignItems: 'center',
    },
    summaryLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 4,
    },
    summaryLabel: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    summaryDivider: {
        width: 1,
        height: 32,
        backgroundColor: '#374151',
    },
    incomeAmount: {
        fontSize: 18,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    expenseAmount: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    netAmount: {
        fontSize: 18,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    chartSection: {
        gap: 8,
    },
    chartTitle: {
        fontSize: 11,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    barRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    barLabel: {
        width: 80,
        fontSize: 12,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    barContainer: {
        flex: 1,
        height: 12,
        backgroundColor: '#111827',
        borderRadius: 6,
        overflow: 'hidden',
    },
    bar: {
        height: '100%',
        borderRadius: 6,
    },
    barAmount: {
        width: 62,
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'right',
    },
    auditSection: {
        paddingTop: 12,
        paddingHorizontal: 12,
        paddingBottom: 12,
        backgroundColor: '#111827',
        borderRadius: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#374151',
    },
    auditHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 10,
    },
    auditTitle: {
        fontSize: 12,
        fontWeight: '600',
        color: '#10B981',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        fontFamily: 'Inter_600SemiBold',
    },
    auditCounter: {
        marginLeft: 'auto' as any,
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    auditText: {
        fontSize: 13,
        color: '#D1D5DB',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    slideScroll: {
        height: 110,
    },
    slide: {
        borderLeftWidth: 2,
        paddingLeft: 10,
        paddingRight: 4,
        paddingVertical: 4,
    },
    slideTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginBottom: 6,
    },
    slideTitle: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        fontFamily: 'Inter_700Bold',
    },
    slideBody: {
        fontSize: 13,
        color: '#D1D5DB',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    slideCTA: {
        marginTop: 10,
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
        fontStyle: 'italic',
    },
    dotsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        marginTop: 12,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#374151',
    },
    dotActive: {
        width: 16,
        backgroundColor: '#10B981',
    },
});
