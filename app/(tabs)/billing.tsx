import { useFocusEffect } from '@react-navigation/native';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { WHITE_CARD, WHITE_QUIET } from '../../lib/theme/themeColors';
import { ArrowLeft, CalendarDays, CreditCard, Sparkles, TrendingDown, Wallet } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { Calendar } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useCurrency } from '../../context/CurrencyContext';
import { safeGoBack } from '../../lib/navigation';
import { hydrateSubscriptionSource, SUBSCRIPTION_WITH_SOURCE_SELECT, Subscription } from '../../lib/subscriptionDetector';
import { subscribeToSubscriptionChanges } from '../../lib/subscriptionEvents';
import { supabase } from '../../lib/supabase';
import {
    getActualPaydayForMonth,
    getHolidayDates,
    toDateString,
} from '../../utils/paydayLogic';

interface WindfallEvent {
    id: string;
    description: string;
    amount: number;
    date: string;
}

interface DayDetail {
    subscriptions: Subscription[];
    windfalls: WindfallEvent[];
    isPayday: boolean;
    payAmount: number;
}

export default function BillingCalendar() {
    const { currencyCode } = useCurrency();
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [windfalls, setWindfalls] = useState<WindfallEvent[]>([]);
    const [payDay, setPayDay] = useState(25);
    const [workingDaysOnly, setWorkingDaysOnly] = useState(false);
    const [holidays, setHolidays] = useState<Date[]>([]);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [selectedDate, setSelectedDate] = useState<string | null>(toDateString(new Date()));
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [loading, setLoading] = useState(true);

    const weeklyAllowance = useMemo(() => monthlyIncome / 4.33, [monthlyIncome]);

    const loadData = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Profile
        const { data: profile } = await supabase
            .from('profiles')
            .select('pay_day, working_days_only, monthly_income, region')
            .eq('id', user.id)
            .single();

        if (profile) {
            if (profile.pay_day) setPayDay(profile.pay_day);
            if (profile.working_days_only !== null) setWorkingDaysOnly(profile.working_days_only);
            setMonthlyIncome(Number(profile.monthly_income) || 0);
            const h = await getHolidayDates(profile.region || '');
            setHolidays(h);
        }

        // Active subscriptions
        const { data: subs } = await supabase
            .from('subscriptions')
            .select(SUBSCRIPTION_WITH_SOURCE_SELECT)
            .eq('user_id', user.id)
            .eq('is_active', true);

        if (subs) setSubscriptions((subs as Record<string, unknown>[]).map(hydrateSubscriptionSource));

        // One-off windfalls (positive is_one_off transactions in the next 60 days)
        const future = new Date();
        future.setDate(future.getDate() + 60);
        const past30 = new Date();
        past30.setDate(past30.getDate() - 30);

        const { data: oneOffs } = await supabase
            .from('transactions')
            .select('id, description, amount, created_at, is_one_off')
            .eq('user_id', user.id)
            .eq('is_one_off', true)
            .gt('amount', 0)
            .gte('created_at', past30.toISOString())
            .order('created_at', { ascending: true });

        if (oneOffs) {
            setWindfalls(oneOffs.map(t => ({
                id: t.id,
                description: t.description || 'Windfall',
                amount: Number(t.amount),
                date: toDateString(new Date(t.created_at)),
            })));
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData().finally(() => setLoading(false));
        }, [loadData])
    );

    useEffect(() => {
        return subscribeToSubscriptionChanges(() => {
            loadData();
        });
    }, [loadData]);

    // Build subscription dates for current and next 2 months
    const subscriptionDates = useMemo(() => {
        const map: Record<string, Subscription[]> = {};

        for (const sub of subscriptions) {
            if (!sub.next_billing_date) continue;

            // Add the stored next billing date
            const dateStr = toDateString(new Date(sub.next_billing_date));
            if (!map[dateStr]) map[dateStr] = [];
            map[dateStr].push(sub);

            // Also project future months for monthly subs
            if (sub.cycle === 'monthly' && sub.billing_day) {
                const now = new Date();
                for (let m = 0; m <= 2; m++) {
                    const month = now.getMonth() + m;
                    const year = now.getFullYear() + Math.floor(month / 12);
                    const lastDay = new Date(year, (month % 12) + 1, 0).getDate();
                    const day = Math.min(sub.billing_day, lastDay);
                    const projected = toDateString(new Date(year, month % 12, day));
                    if (projected !== dateStr) {
                        if (!map[projected]) map[projected] = [];
                        if (!map[projected].find(s => s.id === sub.id)) {
                            map[projected].push(sub);
                        }
                    }
                }
            }
        }

        return map;
    }, [subscriptions]);

    // Build windfall dates
    const windfallDates = useMemo(() => {
        const map: Record<string, WindfallEvent[]> = {};
        for (const w of windfalls) {
            if (!map[w.date]) map[w.date] = [];
            map[w.date].push(w);
        }
        return map;
    }, [windfalls]);

    // Build payday dates for current ± 1 months
    const paydayDates = useMemo(() => {
        const dates: Record<string, number> = {};
        const now = currentMonth;

        for (let offset = -1; offset <= 2; offset++) {
            const month = now.getMonth() + offset;
            const year = now.getFullYear() + Math.floor(month / 12);
            const normalMonth = ((month % 12) + 12) % 12;

            const actualPayday = getActualPaydayForMonth(payDay, year, normalMonth, workingDaysOnly, holidays);

            const dateStr = toDateString(actualPayday);
            dates[dateStr] = monthlyIncome;
        }

        return dates;
    }, [payDay, workingDaysOnly, holidays, currentMonth, monthlyIncome]);

    // Heavy weeks detector
    const heavyWeeks = useMemo(() => {
        if (weeklyAllowance <= 0) return new Set<string>();

        const threshold = weeklyAllowance * 0.3;
        const heavy = new Set<string>();

        // Check each day as a potential week start
        const now = new Date();
        for (let d = -7; d <= 60; d++) {
            const weekStart = new Date(now);
            weekStart.setDate(weekStart.getDate() + d);

            let weekTotal = 0;
            for (let i = 0; i < 7; i++) {
                const day = new Date(weekStart);
                day.setDate(day.getDate() + i);
                const ds = toDateString(day);
                const subs = subscriptionDates[ds];
                if (subs) {
                    weekTotal += subs.reduce((sum, s) => sum + Number(s.amount), 0);
                }
            }

            if (weekTotal > threshold) {
                for (let i = 0; i < 7; i++) {
                    const day = new Date(weekStart);
                    day.setDate(day.getDate() + i);
                    heavy.add(toDateString(day));
                }
            }
        }

        return heavy;
    }, [subscriptionDates, weeklyAllowance]);

    // Build marked dates
    const markedDates = useMemo(() => {
        const marks: Record<string, any> = {};
        const allDates = new Set([
            ...Object.keys(subscriptionDates),
            ...Object.keys(windfallDates),
            ...Object.keys(paydayDates),
        ]);

        for (const date of allDates) {
            const dots: { key: string; color: string }[] = [];

            if (subscriptionDates[date]) {
                dots.push({ key: 'sub', color: '#10B981' });
            }
            if (windfallDates[date]) {
                dots.push({ key: 'windfall', color: '#FBBF24' });
            }
            if (paydayDates[date]) {
                dots.push({ key: 'payday', color: '#3B82F6' });
            }

            marks[date] = {
                dots,
                selected: selectedDate === date,
                selectedColor: '#10B98120',
            };
        }

        // Add heavy week markings for un-dotted days
        for (const date of heavyWeeks) {
            if (!marks[date]) {
                marks[date] = {};
            }
            // We'll use the customStyles approach below for heavy weeks
        }

        // Selected date should always be shown
        if (selectedDate && !marks[selectedDate]) {
            marks[selectedDate] = {
                selected: true,
                selectedColor: '#10B98120',
                dots: [],
            };
        }

        return marks;
    }, [subscriptionDates, windfallDates, paydayDates, selectedDate, heavyWeeks]);

    // Which kinds of dot are on screen right now: the visible grid runs from the
    // Sunday on or before the 1st to the Saturday on or after the last day, so
    // the trailing days of the neighbouring months count too. The legend only
    // names a dot you can actually see.
    const legendKinds = useMemo(() => {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const first = new Date(year, month, 1);
        const last = new Date(year, month + 1, 0);
        const start = new Date(year, month, 1 - first.getDay());
        const end = new Date(year, month, last.getDate() + (6 - last.getDay()));
        const kinds = { bill: false, windfall: false, payday: false };
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const ds = toDateString(d);
            if (subscriptionDates[ds]) kinds.bill = true;
            if (windfallDates[ds]) kinds.windfall = true;
            if (paydayDates[ds]) kinds.payday = true;
        }
        return kinds;
    }, [currentMonth, subscriptionDates, windfallDates, paydayDates]);

    // Day detail for selected date
    const dayDetail = useMemo((): DayDetail | null => {
        if (!selectedDate) return null;
        return {
            subscriptions: subscriptionDates[selectedDate] || [],
            windfalls: windfallDates[selectedDate] || [],
            isPayday: !!paydayDates[selectedDate],
            payAmount: paydayDates[selectedDate] || 0,
        };
    }, [selectedDate, subscriptionDates, windfallDates, paydayDates]);

    const totalSubsForDate = dayDetail?.subscriptions.reduce((sum, s) => sum + Number(s.amount), 0) || 0;
    const totalWindfallsForDate = dayDetail?.windfalls.reduce((sum, w) => sum + w.amount, 0) || 0;

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={[]}>
                <View style={styles.fullBleed}>
                    <ActivityIndicator color="#10B981" size="large" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={[]}>
            <ScrollView style={{ flex: 1 }}>
                <View style={styles.content}>
                    {/* Header */}
                    <View style={styles.header}>
                        <Pressable onPress={() => safeGoBack('/(tabs)')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                            <ArrowLeft size={24} color="#FFFFFF" />
                        </Pressable>
                        <CalendarDays size={22} color="#10B981" />
                        <Text style={styles.headerTitle}>Bills</Text>
                    </View>

                    {/* Legend: only the kinds of dot in the month on show */}
                    {(legendKinds.bill || legendKinds.windfall || legendKinds.payday) && (
                        <View style={styles.legend}>
                            {legendKinds.bill && (
                                <View style={styles.legendItem}>
                                    <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                                    <Text style={styles.legendLabel}>Bill Due</Text>
                                </View>
                            )}
                            {legendKinds.windfall && (
                                <View style={styles.legendItem}>
                                    <View style={[styles.dot, { backgroundColor: '#FBBF24' }]} />
                                    <Text style={styles.legendLabel}>Windfall</Text>
                                </View>
                            )}
                            {legendKinds.payday && (
                                <View style={styles.legendItem}>
                                    <View style={[styles.dot, { backgroundColor: '#3B82F6' }]} />
                                    <Text style={styles.legendLabel}>Payday</Text>
                                </View>
                            )}
                        </View>
                    )}

                    {/* Calendar */}
                    <View style={styles.calendarWrapper}>
                        <Calendar
                            markingType="multi-dot"
                            markedDates={markedDates}
                            onDayPress={(day: any) => {
                                setSelectedDate(day.dateString === selectedDate ? null : day.dateString);
                            }}
                            onMonthChange={(month: any) => {
                                setCurrentMonth(new Date(month.year, month.month - 1, 1));
                            }}
                            dayComponent={({ date, state, marking }: any) => {
                                const isHeavy = heavyWeeks.has(date.dateString);
                                const isSelected = selectedDate === date.dateString;
                                const isToday = date.dateString === toDateString(new Date());
                                const dots = marking?.dots || [];

                                return (
                                    <Pressable
                                        onPress={() => setSelectedDate(
                                            date.dateString === selectedDate ? null : date.dateString
                                        )}
                                        style={[
                                            styles.dayContainer,
                                            isHeavy && styles.dayHeavy,
                                            isHeavy && isWhiteTheme() && { backgroundColor: WHITE_CARD },
                                            isSelected && styles.daySelected,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.dayText,
                                                state === 'disabled' && styles.dayDisabled,
                                                isToday && styles.dayToday,
                                                isSelected && styles.daySelectedText,
                                            ]}
                                        >
                                            {date.day}
                                        </Text>
                                        {dots.length > 0 && (
                                            <View style={styles.dotsRow}>
                                                {dots.map((d: any, i: number) => (
                                                    <View
                                                        key={i}
                                                        style={[styles.calDot, { backgroundColor: d.color }]}
                                                    />
                                                ))}
                                            </View>
                                        )}
                                    </Pressable>
                                );
                            }}
                            theme={{
                                backgroundColor: '#111827',
                                calendarBackground: '#111827',
                                monthTextColor: '#FFFFFF',
                                ...(isWhiteTheme() ? { textSectionTitleColor: WHITE_QUIET } : null),
                                textMonthFontWeight: '700',
                                textMonthFontSize: 18,
                                textDayHeaderFontSize: 12,
                                dayTextColor: '#FFFFFF',
                                textDisabledColor: '#333333',
                                arrowColor: '#10B981',
                                todayTextColor: '#10B981',
                            }}
                            style={{ backgroundColor: '#111827' }}
                        />
                    </View>

                    {/* Heavy Week Warning */}
                    {selectedDate && heavyWeeks.has(selectedDate) && (
                        <View style={styles.heavyBanner}>
                            <TrendingDown size={14} color="#FBBF24" />
                            <Text style={styles.heavyText}>Low-Spend Week — Bills exceed 30% of weekly allowance</Text>
                        </View>
                    )}

                    {/* Day Detail Card */}
                    {dayDetail && (
                        <View style={styles.detailCard}>
                            <Text style={styles.detailDate}>
                                {new Date(selectedDate! + 'T00:00:00').toLocaleDateString('en-US', {
                                    weekday: 'long',
                                    month: 'long',
                                    day: 'numeric',
                                })}
                            </Text>

                            {(!dayDetail.isPayday && dayDetail.subscriptions.length === 0 && dayDetail.windfalls.length === 0) ? (
                                <Text style={styles.emptyStateText}>No bills or events for this day</Text>
                            ) : (
                                <>
                                    {/* Payday */}
                                    {dayDetail.isPayday && (
                                        <View style={styles.detailRow}>
                                            <View style={styles.detailIconWrap}>
                                                <Wallet size={16} color="#3B82F6" />
                                            </View>
                                            <View style={styles.detailInfo}>
                                                <Text style={styles.detailName}>Payday</Text>
                                                <Text style={styles.detailSub}>Monthly salary</Text>
                                            </View>
                                            <Text style={[styles.detailAmount, { color: '#3B82F6' }]}>
                                                +{formatMoney(dayDetail.payAmount, currencyCode as CurrencyCode)}
                                            </Text>
                                        </View>
                                    )}

                                    {/* Subscriptions */}
                                    {dayDetail.subscriptions.map((sub, i) => (
                                        <View key={`sub-${i}`} style={styles.detailRow}>
                                            <View style={styles.detailIconWrap}>
                                                <CreditCard size={16} color="#10B981" />
                                            </View>
                                            <View style={styles.detailInfo}>
                                                <Text style={styles.detailName}>{sub.merchant}</Text>
                                                <Text style={styles.detailSub}>{sub.category || 'Subscription'} · {sub.cycle}{sub.source_account_name ? ` · ${sub.source_account_name}` : ''}</Text>
                                                {sub.is_sample ? (
                                                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#F59E0B', marginTop: 2 }}>Sample</Text>
                                                ) : null}
                                            </View>
                                            <Text style={[styles.detailAmount, { color: '#EF4444' }]}>
                                                -{formatMoney(Number(sub.amount), currencyCode as CurrencyCode)}
                                            </Text>
                                        </View>
                                    ))}

                                    {/* Windfalls */}
                                    {dayDetail.windfalls.map((w, i) => (
                                        <View key={`wf-${i}`} style={styles.detailRow}>
                                            <View style={styles.detailIconWrap}>
                                                <Sparkles size={16} color="#FBBF24" />
                                            </View>
                                            <View style={styles.detailInfo}>
                                                <Text style={styles.detailName}>{w.description}</Text>
                                                <Text style={styles.detailSub}>One-off income</Text>
                                            </View>
                                            <Text style={[styles.detailAmount, { color: '#FBBF24' }]}>
                                                +{formatMoney(w.amount, currencyCode as CurrencyCode)}
                                            </Text>
                                        </View>
                                    ))}

                                    {/* Day Summary */}
                                    {(dayDetail.subscriptions.length > 0 || dayDetail.windfalls.length > 0) && (
                                        <View style={styles.daySummary}>
                                            {totalSubsForDate > 0 && (
                                                <Text style={styles.summaryOutflow}>
                                                    Outflow: {formatMoney(totalSubsForDate, currencyCode as CurrencyCode)}
                                                </Text>
                                            )}
                                            {totalWindfallsForDate > 0 && (
                                                <Text style={styles.summaryInflow}>
                                                    Inflow: {formatMoney(totalWindfallsForDate, currencyCode as CurrencyCode)}
                                                </Text>
                                            )}
                                        </View>
                                    )}
                                </>
                            )}
                        </View>
                    )}

                    {/* Monthly Overview */}
                    <View style={styles.overviewCard}>
                        <Text style={styles.overviewTitle}>This Month</Text>
                        <View style={styles.overviewRow}>
                            <View style={styles.overviewItem}>
                                <Text style={styles.overviewLabel}>Total Bills</Text>
                                <Text style={[styles.overviewValue, { color: '#EF4444' }]}>
                                    {formatMoney(subscriptions.reduce((s, sub) => s + Number(sub.amount), 0), currencyCode as CurrencyCode)}
                                </Text>
                            </View>
                            <View style={styles.overviewItem}>
                                <Text style={styles.overviewLabel}>Active Subs</Text>
                                <Text style={styles.overviewValue}>{subscriptions.length}</Text>
                            </View>
                            <View style={styles.overviewItem}>
                                <Text style={styles.overviewLabel}>Next Bill</Text>
                                <Text style={[styles.overviewValue, { color: '#10B981', fontSize: 13 }]}>
                                    {subscriptions.length > 0
                                        ? new Date(subscriptions.sort(
                                            (a, b) => new Date(a.next_billing_date).getTime() - new Date(b.next_billing_date).getTime()
                                        )[0].next_billing_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                        : '—'
                                    }
                                </Text>
                            </View>
                        </View>
                    </View>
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
    fullBleed: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 20,
        paddingTop: 10,
    },
    headerTitle: {
        fontSize: 26,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },

    // Legend
    legend: {
        flexDirection: 'row',
        gap: 20,
        marginBottom: 16,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    legendLabel: {
        fontSize: 12,
        color: '#666',
        fontFamily: 'Inter_400Regular',
    },

    // Calendar
    calendarWrapper: {
        marginBottom: 16,
    },
    dayContainer: {
        width: 40,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dayHeavy: {
        backgroundColor: '#1A1A1A',
        borderRadius: 8,
    },
    daySelected: {
        backgroundColor: '#10B98120',
        borderRadius: 10,
    },
    dayText: {
        fontSize: 15,
        color: '#FFFFFF',
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    dayDisabled: {
        color: '#333333',
    },
    dayToday: {
        color: '#10B981',
        fontWeight: '700',
    },
    daySelectedText: {
        color: '#10B981',
        fontWeight: '700',
    },
    dotsRow: {
        flexDirection: 'row',
        gap: 3,
        marginTop: 2,
    },
    calDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
    },

    // Heavy week banner
    heavyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FBBF2410',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 10,
        marginBottom: 16,
    },
    heavyText: {
        fontSize: 12,
        color: '#FBBF24',
        fontFamily: 'Inter_500Medium',
        flex: 1,
    },

    // Day Detail
    detailCard: {
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        padding: 18,
        marginBottom: 16,
        gap: 12,
    },
    detailDate: {
        fontSize: 14,
        fontWeight: '600',
        color: '#888',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    detailIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#111111',
        alignItems: 'center',
        justifyContent: 'center',
    },
    detailInfo: {
        flex: 1,
    },
    detailName: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    detailSub: {
        fontSize: 11,
        color: '#555',
        fontFamily: 'Inter_400Regular',
        marginTop: 1,
    },
    detailAmount: {
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    daySummary: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#111111',
    },
    summaryOutflow: {
        fontSize: 12,
        color: '#EF4444',
        fontFamily: 'Inter_600SemiBold',
    },
    summaryInflow: {
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },

    // Overview
    overviewCard: {
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        padding: 18,
    },
    overviewTitle: {
        fontSize: 14,
        color: '#666',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 14,
    },
    overviewRow: {
        flexDirection: 'row',
    },
    overviewItem: {
        flex: 1,
        alignItems: 'center',
        gap: 4,
    },
    overviewLabel: {
        fontSize: 11,
        color: '#555',
        fontFamily: 'Inter_400Regular',
    },
    overviewValue: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    emptyStateText: {
        fontSize: 14,
        color: '#666',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        paddingVertical: 20,
        fontStyle: 'italic',
    },
});
