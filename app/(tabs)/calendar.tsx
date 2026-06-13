import { useFocusEffect } from '@react-navigation/native';
import { useRouter, type Href } from 'expo-router';
import { Calendar as CalendarIcon, Clock, CreditCard, TrendingUp } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { Calendar } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatMoney, formatMoneyAnyCurrency, type CurrencyCode } from '../../constants/Currencies';
import { useCurrency } from '../../context/CurrencyContext';
import { Subscription } from '../../lib/subscriptionDetector';
import { supabase } from '../../lib/supabase';
import {
    calculateNextPayday,
    daysUntil,
    getActualPaydayForMonth,
    getHolidayDates,
    getIntendedPaydayForMonth,
    getOrdinalSuffix,
    isIrregularFrequency,
    parseLocalDate,
    toDateString,
} from '../../utils/paydayLogic';

const { width } = Dimensions.get('window');

export default function PaydayCalendar() {
    const router = useRouter();
    const { currencyCode } = useCurrency();
    const [payDay, setPayDay] = useState(25);
    const [workingDaysOnly, setWorkingDaysOnly] = useState(false);
    const [holidays, setHolidays] = useState<Date[]>([]);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [isIrregular, setIsIrregular] = useState(false);
    const [goals, setGoals] = useState<{ name: string; emoji: string; target_date: string; percentage: number; target_amount: number; current_amount: number }[]>([]);
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const pulseAnim = useRef(new Animated.Value(1)).current;

    // Load profile data
    const loadProfile = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data: profile } = await supabase
            .from('profiles')
            .select('pay_day, working_days_only, monthly_income, region, pay_frequency')
            .eq('id', user.id)
            .single();

        if (profile) {
            if (profile.pay_day) setPayDay(profile.pay_day);
            if (profile.working_days_only !== null) setWorkingDaysOnly(profile.working_days_only);
            setMonthlyIncome(Number(profile.monthly_income) || 0);
            setIsIrregular(isIrregularFrequency((profile as any).pay_frequency));

            const h = await getHolidayDates(profile.region || '');
            setHolidays(h);
        }

        // Fetch goals with target dates
        const { data: goalsData } = await supabase
            .from('goals')
            .select('name, emoji, target_date, target_amount, current_amount')
            .eq('user_id', user.id)
            .not('target_date', 'is', null)
            .order('target_date', { ascending: true });

        if (goalsData) {
            setGoals(goalsData.map(g => ({
                name: g.name,
                emoji: g.emoji || '🎯',
                target_date: g.target_date,
                percentage: g.target_amount > 0 ? Math.min(100, (Number(g.current_amount) / Number(g.target_amount)) * 100) : 0,
                target_amount: Number(g.target_amount),
                current_amount: Number(g.current_amount),
            })));
        }

        // Fetch active subscriptions
        const { data: subsData } = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .order('next_billing_date', { ascending: true, nullsFirst: false });

        if (subsData) {
            setSubscriptions(subsData as Subscription[]);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadProfile();
        }, [loadProfile])
    );

    // Pulse animation for countdown
    useEffect(() => {
        const pulse = Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1.05,
                    duration: 1500,
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 1,
                    duration: 1500,
                    useNativeDriver: true,
                }),
            ])
        );
        pulse.start();
        return () => pulse.stop();
    }, [pulseAnim]);

    // Calculate paydays and marked dates
    const { nextPayday, remaining, cycleDays, markedDates } = useMemo(() => {
        const next = calculateNextPayday(payDay, workingDaysOnly, holidays);
        const rem = daysUntil(next);

        // Real length of the current pay cycle (previous payday → next payday)
        // so the countdown progress bar doesn't assume a 30-day month.
        const prevMonthIndex = next.getMonth() - 1;
        const prev = getActualPaydayForMonth(
            payDay,
            next.getFullYear() + (prevMonthIndex < 0 ? -1 : 0),
            (prevMonthIndex + 12) % 12,
            workingDaysOnly,
            holidays,
        );
        const cycle = Math.max(1, Math.round((next.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24)));

        const now = new Date();
        const marks: Record<string, any> = {};

        // Irregular users have no scheduled paydays — skip the payday markers
        // entirely. Goal deadlines and subscription billings still appear.
        if (!isIrregular) {
            // Mark paydays for current month and next 2 months
            for (let offset = 0; offset < 3; offset++) {
                const m = now.getMonth() + offset;
                const y = now.getFullYear() + Math.floor(m / 12);
                const month = m % 12;

                const intended = getIntendedPaydayForMonth(payDay, y, month);
                const actual = getActualPaydayForMonth(payDay, y, month, workingDaysOnly, holidays);

                const intendedStr = toDateString(intended);
                const actualStr = toDateString(actual);

                // Intended payday (gray ring)
                if (intendedStr !== actualStr) {
                    marks[intendedStr] = {
                        customStyles: {
                            container: {
                                borderWidth: 2,
                                borderColor: '#444444',
                                borderRadius: 20,
                                backgroundColor: 'transparent',
                            },
                            text: {
                                color: '#888888',
                            },
                        },
                    };
                }

                // Actual payday (solid emerald)
                marks[actualStr] = {
                    customStyles: {
                        container: {
                            backgroundColor: '#10B981',
                            borderRadius: 20,
                            elevation: 4,
                        },
                        text: {
                            color: '#000000',
                            fontWeight: '800',
                        },
                    },
                };
            }
        }

        // Mark today
        const todayStr = toDateString(now);
        if (!marks[todayStr]) {
            marks[todayStr] = {
                customStyles: {
                    container: {
                        borderWidth: 1,
                        borderColor: '#333333',
                        borderRadius: 20,
                        backgroundColor: 'transparent',
                    },
                    text: {
                        color: '#FFFFFF',
                        fontWeight: '700',
                    },
                },
            };
        }

        // Mark goal deadlines (amber/gold)
        for (const goal of goals) {
            if (!goal.target_date) continue;
            const goalDateStr = toDateString(parseLocalDate(goal.target_date));
            // Don't overwrite payday markers, merge if needed
            if (!marks[goalDateStr]) {
                marks[goalDateStr] = {
                    customStyles: {
                        container: {
                            backgroundColor: '#FBBF24',
                            borderRadius: 20,
                        },
                        text: {
                            color: '#000000',
                            fontWeight: '800',
                        },
                    },
                };
            } else {
                // Add a gold border to existing markers
                marks[goalDateStr] = {
                    ...marks[goalDateStr],
                    customStyles: {
                        ...marks[goalDateStr].customStyles,
                        container: {
                            ...marks[goalDateStr].customStyles.container,
                            borderWidth: 2,
                            borderColor: '#FBBF24',
                        },
                    },
                };
            }
        }

        // Mark subscription billing dates (coral/orange)
        const markBilling = (dateStr: string) => {
            if (!marks[dateStr]) {
                marks[dateStr] = {
                    customStyles: {
                        container: {
                            backgroundColor: '#F97316',
                            borderRadius: 20,
                        },
                        text: {
                            color: '#000000',
                            fontWeight: '800',
                        },
                    },
                };
            } else {
                // Add an orange border to existing markers
                marks[dateStr] = {
                    ...marks[dateStr],
                    customStyles: {
                        ...marks[dateStr].customStyles,
                        container: {
                            ...marks[dateStr].customStyles.container,
                            borderWidth: 2,
                            borderColor: '#F97316',
                        },
                    },
                };
            }
        };

        // Billing marks stay within the same 3-month window as the payday marks.
        const horizon = new Date(now.getFullYear(), now.getMonth() + 3, 0);

        for (const sub of subscriptions) {
            if (!sub.next_billing_date) continue;
            const nextBilling = parseLocalDate(sub.next_billing_date);
            markBilling(toDateString(nextBilling));

            // Project future billings forward from the next billing date by the
            // sub's real cycle — a yearly sub bills once, not every month.
            const cursor = new Date(nextBilling);
            for (let i = 0; i < 14; i++) {
                if (sub.cycle === 'weekly') {
                    cursor.setDate(cursor.getDate() + 7);
                } else if (sub.cycle === 'biweekly') {
                    cursor.setDate(cursor.getDate() + 14);
                } else if (sub.cycle === 'yearly') {
                    break; // next occurrence is beyond the visible window
                } else {
                    // monthly (default): same billing day next month, clamped
                    const day = sub.billing_day || nextBilling.getDate();
                    const m = cursor.getMonth() + 1;
                    const y = cursor.getFullYear() + Math.floor(m / 12);
                    const lastDay = new Date(y, (m % 12) + 1, 0).getDate();
                    cursor.setTime(new Date(y, m % 12, Math.min(day, lastDay)).getTime());
                }
                if (cursor > horizon) break;
                markBilling(toDateString(cursor));
            }
        }

        return { nextPayday: next, remaining: rem, cycleDays: cycle, markedDates: marks };
    }, [payDay, workingDaysOnly, holidays, goals, subscriptions, isIrregular]);

    const paydayFormatted = nextPayday.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView style={{ flex: 1 }}>
                <View style={styles.content}>
                    {/* Cashflow Hub entry point — minimal Pressable styled
                        like other in-tab entry buttons. Routes to /cashflow. */}
                    <Pressable
                        onPress={() => router.push('/cashflow' as Href)}
                        style={({ pressed }) => [styles.cashflowEntry, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                        accessibilityLabel="View Cashflow"
                    >
                        <TrendingUp size={18} color="#10B981" />
                        <Text style={styles.cashflowEntryText}>View Cashflow</Text>
                    </Pressable>

                    {/* Calendar */}
                    <View style={styles.calendarWrapper}>
                        <Calendar
                            markingType="custom"
                            markedDates={markedDates}
                            theme={{
                                backgroundColor: '#111827',
                                calendarBackground: '#111827',
                                dayTextColor: '#FFFFFF',
                                textDisabledColor: '#333333',
                                monthTextColor: '#FFFFFF',
                                textMonthFontWeight: '700',
                                textMonthFontSize: 18,
                                textDayFontSize: 14,
                                textDayFontWeight: '500',
                                todayTextColor: '#10B981',
                                arrowColor: '#10B981',
                            }}
                            style={{ backgroundColor: '#111827', width: width - 32 }}
                        />
                    </View>

                    {/* Legend */}
                    <View style={styles.legendRow}>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                            <Text style={styles.legendText}>Payday</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { borderWidth: 2, borderColor: '#444444', backgroundColor: 'transparent' }]} />
                            <Text style={styles.legendText}>Intended</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#FBBF24' }]} />
                            <Text style={styles.legendText}>Goal Deadline</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#F97316' }]} />
                            <Text style={styles.legendText}>Subscription</Text>
                        </View>
                    </View>

                    {/* Countdown Card — hidden for irregular users */}
                    {!isIrregular && (
                        <Animated.View style={[styles.countdownCard, { transform: [{ scale: pulseAnim }] }]}>
                            <View style={styles.countdownHeader}>
                                <CalendarIcon size={20} color="#10B981" />
                                <Text style={styles.countdownTitle}>Next Payday</Text>
                            </View>

                            <Text style={styles.countdownDate}>{paydayFormatted}</Text>

                            <View style={styles.countdownDivider} />

                            <View style={styles.countdownFooter}>
                                <View style={styles.countdownStat}>
                                    <Clock size={16} color="#10B981" />
                                    <Text style={styles.countdownRemaining}>
                                        {remaining === 0 ? '🎉 Today!' : `${remaining} day${remaining !== 1 ? 's' : ''} remaining`}
                                    </Text>
                                </View>

                                {monthlyIncome > 0 && (
                                    <Text style={styles.countdownIncome}>
                                        {formatMoney(monthlyIncome, currencyCode as CurrencyCode)}
                                    </Text>
                                )}
                            </View>

                            {remaining > 0 && (
                                <View style={styles.progressBarWrapper}>
                                    <View
                                        style={[
                                            styles.progressBarFill,
                                            {
                                                width: `${Math.max(5, Math.min(95, ((cycleDays - remaining) / cycleDays) * 100))}%`,
                                            },
                                        ]}
                                    />
                                </View>
                            )}
                        </Animated.View>
                    )}

                    {/* Empty-state card for irregular users — replaces Countdown + Info */}
                    {isIrregular && (
                        <View style={styles.countdownCard}>
                            <View style={styles.countdownHeader}>
                                <CalendarIcon size={20} color="#10B981" />
                                <Text style={styles.countdownTitle}>No scheduled payday</Text>
                            </View>
                            <Text style={[styles.countdownDate, { fontSize: 16, marginTop: 8 }]}>
                                Your income is irregular.
                            </Text>
                            <View style={styles.countdownDivider} />
                            <Text style={styles.infoText}>
                                Log money via{' '}
                                <Text style={{ color: '#10B981', fontWeight: '700' }}>Add Cash</Text>
                                {' '}whenever it arrives.
                            </Text>
                        </View>
                    )}

                    {/* Info card — hidden for irregular users (replaced by empty-state above) */}
                    {!isIrregular && (
                        <View style={styles.infoCard}>
                            <Text style={styles.infoText}>
                                Your pay day is set to the{' '}
                                <Text style={{ color: '#10B981', fontWeight: '700' }}>{getOrdinalSuffix(payDay)}</Text>
                                {workingDaysOnly ? '. Adjusted for weekends & holidays.' : '.'}
                            </Text>
                        </View>
                    )}

                    {/* Goal Deadlines Section */}
                    {goals.length > 0 && (
                        <View style={styles.goalsSection}>
                            <Text style={styles.goalsSectionTitle}>Goal Deadlines</Text>
                            {goals.map((goal, i) => {
                                const targetDate = parseLocalDate(goal.target_date);
                                const weeksLeft = Math.ceil(
                                    (targetDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 7)
                                );
                                const remaining = goal.target_amount - goal.current_amount;
                                const perWeek = weeksLeft > 0 ? remaining / weeksLeft : 0;
                                return (
                                    <View key={i} style={styles.goalRow}>
                                        <Text style={styles.goalEmoji}>{goal.emoji}</Text>
                                        <View style={styles.goalInfo}>
                                            <Text style={styles.goalName} numberOfLines={1}>{goal.name}</Text>
                                            <Text style={styles.goalDate}>
                                                {targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                                {' · '}
                                                <Text style={{ color: weeksLeft <= 4 ? '#EF4444' : '#10B981' }}>
                                                    {weeksLeft > 0 ? `${weeksLeft}w left` : 'Overdue'}
                                                </Text>
                                            </Text>
                                        </View>
                                        <View style={styles.goalRight}>
                                            <Text style={styles.goalProgress}>{goal.percentage.toFixed(0)}%</Text>
                                            {weeksLeft > 0 && remaining > 0 && (
                                                <Text style={styles.goalPerWeek}>
                                                    {formatMoney(perWeek, currencyCode as CurrencyCode)}/w
                                                </Text>
                                            )}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}

                    {/* Subscription Due Dates Section */}
                    {subscriptions.length > 0 && (
                        <View style={styles.subsSection}>
                            <Text style={styles.subsSectionTitle}>Subscriptions</Text>
                            {subscriptions.map((sub, i) => {
                                const nextDate = sub.next_billing_date
                                    ? parseLocalDate(sub.next_billing_date)
                                    : null;
                                const daysLeft = nextDate
                                    ? Math.ceil((nextDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                                    : null;
                                // Store-billed rows carry their own currency — show it, don't relabel in app currency.
                                const rowCurrency = sub.currency_code || currencyCode;
                                const cycleSuffix = sub.cycle === 'yearly' ? '/yr'
                                    : sub.cycle === 'weekly' ? '/wk'
                                    : sub.cycle === 'biweekly' ? '/2wk'
                                    : '/mo';
                                return (
                                    <View key={sub.id || i} style={styles.subRow}>
                                        <CreditCard size={18} color="#F97316" />
                                        <View style={styles.subInfo}>
                                            <Text style={styles.subName} numberOfLines={1}>{sub.merchant}</Text>
                                            <Text style={styles.subDate}>
                                                {nextDate
                                                    ? nextDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                                    : `Day ${sub.billing_day}`}
                                                {daysLeft !== null && (
                                                    <Text style={{ color: daysLeft <= 3 ? '#EF4444' : '#888888' }}>
                                                        {' · '}{daysLeft <= 0 ? 'Due today' : `${daysLeft}d`}
                                                    </Text>
                                                )}
                                            </Text>
                                        </View>
                                        <Text style={styles.subAmount}>
                                            {formatMoneyAnyCurrency(Number(sub.amount), rowCurrency)}
                                            <Text style={styles.subCycle}>{cycleSuffix}</Text>
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView >
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    calendarWrapper: {
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#111827',
        marginBottom: 12,
    },
    cashflowEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#0A0A0A',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#10B98130',
        paddingVertical: 12,
        paddingHorizontal: 16,
        marginTop: 12,
        marginBottom: 12,
    },
    cashflowEntryText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    legendRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 24,
        marginBottom: 16,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    legendDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
    },
    legendText: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    countdownCard: {
        backgroundColor: '#0A0A0A',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#10B98130',
        marginBottom: 16,
    },
    countdownHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    countdownTitle: {
        fontSize: 13,
        color: '#666666',
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontFamily: 'Inter_600SemiBold',
    },
    countdownDate: {
        fontSize: 20,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 16,
    },
    countdownDivider: {
        height: 1,
        backgroundColor: '#1A1A1A',
        marginBottom: 16,
    },
    countdownFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    countdownStat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    countdownRemaining: {
        fontSize: 15,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    countdownIncome: {
        fontSize: 18,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    progressBarWrapper: {
        height: 4,
        backgroundColor: '#1A1A1A',
        borderRadius: 2,
        marginTop: 16,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#10B981',
        borderRadius: 2,
    },
    infoCard: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        padding: 14,
    },
    infoText: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    goalsSection: {
        marginTop: 16,
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        gap: 12,
    },
    goalsSectionTitle: {
        fontSize: 13,
        color: '#FBBF24',
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    goalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    goalEmoji: {
        fontSize: 22,
    },
    goalInfo: {
        flex: 1,
    },
    goalName: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    goalDate: {
        fontSize: 12,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    goalRight: {
        alignItems: 'flex-end',
    },
    goalProgress: {
        fontSize: 15,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    goalPerWeek: {
        fontSize: 11,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    subsSection: {
        marginTop: 16,
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        gap: 12,
    },
    subsSectionTitle: {
        fontSize: 13,
        color: '#F97316',
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    subRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    subInfo: {
        flex: 1,
    },
    subName: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    subDate: {
        fontSize: 12,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    subAmount: {
        fontSize: 15,
        color: '#F97316',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginTop: 2,
    },
    subCycle: {
        fontSize: 11,
        color: '#888888',
        fontWeight: '400',
        fontFamily: 'Inter_400Regular',
    },
});
