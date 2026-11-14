import { formatUiMoney } from '../../lib/i18n/formatting';
import { WHITE_GOAL_DOT } from '../../lib/theme/themeColors';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { fetchPlannedCashflows } from '../../lib/plannedCashflowStore';
import { nextFundingDate, plannedCashflowMarks, plannedObligations, type PlannedCashflow } from '../../lib/plannedCashflows';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, type Href } from 'expo-router';
import { Calendar as CalendarIcon, CalendarPlus, Clock, TrendingUp } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BalanceForecastCard } from '../../components/calendar/BalanceForecastCard';
import GoalDeadlinesCard from '../../components/calendar/GoalDeadlinesCard';
import MonthGrid, { type MarkKind, type MarkMap } from '../../components/calendar/MonthGrid';
import SubscriptionsCard from '../../components/calendar/SubscriptionsCard';
import { FeatureNudgeCard } from '../../components/FeatureNudgeCard';
import { Pressable } from '../../components/Pressable';
import CalendarSkeleton from '../../components/skeletons/CalendarSkeleton';
import { Text } from '../../components/Text';
import {
    accent,
    border,
    mark as markToken,
    moneyFont,
    surface,
    text as textToken,
} from '../../constants/designTokens';
import { coerceGoalKind, isMissingEventColumn, type GoalKind } from '../../lib/goalEvents';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { useFeatureNudge } from '../../hooks/useFeatureNudge';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { useCurrency } from '../../context/CurrencyContext';
import type { ForecastObligation } from '../../lib/balanceForecast';
import { NUDGE_KEYS } from '../../lib/featureNudges';
import { buildForecastCardModel, type ForecastCardProfile } from '../../lib/forecastCard';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    findRecentLoanStyleDeposit,
    isStudentLoanFunded,
    rentTimingCrunch,
    type LoanDepositMatch,
} from '../../lib/loanCadence';
import { fetchActiveRunway } from '../../lib/runwayStore';
import { deriveLiquidCash } from '../../lib/safeToSpend';
import { resolveWalletKnown } from '../../lib/safeToSpendInputs';
import { manualWalletFromProfile } from '../../lib/walletMath';
import { hydrateSubscriptionSource, SUBSCRIPTION_WITH_SOURCE_SELECT, Subscription } from '../../lib/subscriptionDetector';
import { supabase } from '../../lib/supabase';
import { fetchLastCreditedPayday, withLastCreditedPayday } from '../../lib/lastCreditedPayday';
import { calendarDaysBetween } from '../../utils/calendarDays';
import {
    getActualPaydayForMonth,
    getIntendedPaydayForMonth,
    isIrregularFrequency,
    parseLocalDate,
    toDateString,
} from '../../utils/paydayLogic';
import { getPayCycle } from '../../utils/payCycle';

interface GoalRow {
    id: string;
    name: string;
    emoji: string;
    target_date: string;
    percentage: number;
    target_amount: number;
    current_amount: number;
    currency_code?: string | null;
    /** 'goal' | 'event' — events get their own dot and their own legend entry. */
    kind: GoalKind;
}

const LEGEND: { kind: MarkKind; label: string }[] = [
    { kind: 'payday', label: 'Payday' },
    { kind: 'intended', label: 'Intended' },
    // One entry, not two. A dated goal and an "event" were never different
    // things on this calendar — both are "a goal lands on this day" — and two
    // legend rows for one concept was the clearest place the old split leaked.
    { kind: 'goal', label: 'Goal deadline' },
    { kind: 'subscription', label: 'Subscription' },
];

/** Projection guard — the horizon check below is what actually ends the loop. */
const MAX_BILLING_PROJECTIONS = 400;

function startOfMonth(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), 1);
}

export default function PaydayCalendar() {
    const router = useRouter();
    const language = useUiLanguage();
    const { currencyCode } = useCurrency();
    const [payDay, setPayDay] = useState(25);
    const [workingDaysOnly, setWorkingDaysOnly] = useState(false);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [isIrregularFreq, setIsIrregularFreq] = useState(false);
    // A scheduled payday is meaningless both for an irregular pay_frequency AND
    // for income modes where money simply doesn't arrive on a date (gigs, pocket
    // money, nothing regular) — one flag drives every payday surface below.
    const { hidePaydayFeatures } = useIncomeMode();
    const isIrregular = isIrregularFreq || hidePaydayFeatures;
    const [goals, setGoals] = useState<GoalRow[]>([]);
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [profileLoading, setProfileLoading] = useState(true);
    const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()));
    // Forecast inputs — see lib/forecastCard.ts for what each feeds.
    const [forecastProfile, setForecastProfile] = useState<
        (ForecastCardProfile & {
            manual_wallet_balance?: number | string | null;
            wallet_balance?: number | string | null;
        }) | null
    >(null);
    const [plannedCashflows, setPlannedCashflows] = useState<PlannedCashflow[]>([]);
    const [forecastError, setForecastError] = useState(false);
    const [obligations, setObligations] = useState<ForecastObligation[]>([]);
    const [cashAccounts, setCashAccounts] = useState<
        { account_type?: string | null; balance_minor?: number | string | null; currency?: string | null }[]
    >([]);
    // Whether the manual wallet was ever set by the user (resolveWalletKnown, the
    // same probe the dashboard and loadSafeToSpendInputs use): a never-set wallet
    // the biller took to -£30 is unknown, not a known -£30. False until proven.
    const [walletKnown, setWalletKnown] = useState(false);
    const [hasLinkedAccounts, setHasLinkedAccounts] = useState(false);
    const [loanDeposit, setLoanDeposit] = useState<LoanDepositMatch | null>(null);
    const [hasActiveRunway, setHasActiveRunway] = useState(false);

    // Load profile data
    const loadProfile = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setForecastProfile(null); setPlannedCashflows([]); setCashAccounts([]); setWalletKnown(false); return; }

            // The credited-payday marker is its own tolerant query (never in this
            // select list: a pre-migration DB would fail the whole profile read).
            const [{ data: profileRow, error: profileError }, creditedMarker] = await Promise.all([
                supabase
                    .from('profiles')
                    .select('pay_day, working_days_only, monthly_income, region, pay_frequency, monthly_budget, income_amount, income_mode, income_sources, next_payday, manual_wallet_balance, wallet_balance')
                    .eq('id', user.id)
                    .single(),
                fetchLastCreditedPayday(supabase, user.id),
            ]);
            const profile = withLastCreditedPayday(profileRow, creditedMarker);

            if (profileError || !profile) throw profileError ?? new Error('Profile unavailable');
            if (profile) {
                if (profile.pay_day) setPayDay(profile.pay_day);
                if (profile.working_days_only !== null) setWorkingDaysOnly(profile.working_days_only);
                setMonthlyIncome(Number(profile.monthly_income) || 0);
                setIsIrregularFreq(isIrregularFrequency((profile as any).pay_frequency));
                setForecastProfile(profile as any);
            }

            // Forecast inputs: obligations (largest lumpy outflows — previously
            // invisible on this screen) and cash accounts for the liquid-cash
            // starting balance; student-only extras (a recent loan-shaped
            // deposit driving the Runway strip, and whether a runway already
            // runs) join the same round-trip so the skeleton doesn't gate on a
            // waterfall. Everything degrades to empty on error.
            const student = isStudentLoanFunded({
                incomeMode: (profile as any)?.income_mode,
                incomeSources: (profile as any)?.income_sources,
            });
            const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

            // Goals drive both the deadline dots on the grid and the Goal
            // Deadlines list below it. `kind` arrives with the events
            // migration, which the user applies — so a client build can reach
            // a database without it. Retry without the column rather than
            // losing every deadline dot on this screen.
            const BASE_GOAL_COLUMNS = 'id, name, emoji, target_date, target_amount, current_amount, currency_code';
            const fetchDatedGoals = (columns: string) => supabase
                .from('goals')
                .select(columns)
                .not('target_date', 'is', null)
                .order('target_date', { ascending: true });
            const loadGoals = async () => {
                let { data: goalsData, error: goalsError } = await fetchDatedGoals(`${BASE_GOAL_COLUMNS}, kind`);
                if (isMissingEventColumn(goalsError)) {
                    ({ data: goalsData } = await fetchDatedGoals(BASE_GOAL_COLUMNS));
                }
                return goalsData;
            };

            const [obligationsRes, accountsRes, incomeRes, activeRunway, goalsData, subsRes, planned, walletProven] = await Promise.all([
                supabase
                    .from('obligations')
                    .select('name, total_amount, currency_code, frequency, next_due_date, is_active')
                    .eq('user_id', user.id)
                    .eq('is_active', true),
                supabase
                    .from('bank_accounts')
                    .select('account_type, balance_minor, currency, is_manual, is_hidden')
                    .eq('user_id', user.id),
                student
                    ? supabase
                          .from('transactions')
                          .select('amount, created_at, merchant, description')
                          .eq('user_id', user.id)
                          .gt('amount', 0)
                          .gte('created_at', fourteenDaysAgo)
                          .order('created_at', { ascending: false })
                          .limit(50)
                    : Promise.resolve({ data: null }),
                student ? fetchActiveRunway(user.id).catch(() => null) : Promise.resolve(null),
                loadGoals(),
                supabase
                    .from('subscriptions')
                    .select(SUBSCRIPTION_WITH_SOURCE_SELECT)
                    .eq('user_id', user.id)
                    .eq('is_active', true)
                    .order('next_billing_date', { ascending: true, nullsFirst: false }),
                fetchPlannedCashflows(user.id),
                // One extra query, and only when the wallet reads <= 0. Never throws.
                resolveWalletKnown(supabase, user.id, {
                    walletBalance: manualWalletFromProfile(profile as any),
                    transactions: null,
                }),
            ]);
            if (obligationsRes.error || accountsRes.error || subsRes.error) {
                setForecastError(true);
                throw obligationsRes.error || accountsRes.error || subsRes.error;
            }
            setPlannedCashflows(planned);
            setWalletKnown(walletProven);
            setForecastError(false);
            setObligations((obligationsRes.data as ForecastObligation[] | null) ?? []);
            const accounts = (accountsRes.data as {
                account_type?: string | null;
                balance_minor?: number | string | null;
                currency?: string | null;
                is_manual?: boolean | null;
                is_hidden?: boolean | null;
            }[] | null) ?? [];
            setCashAccounts(accounts.filter((a) => !a.is_hidden));
            setHasLinkedAccounts(accounts.some((a) => !a.is_manual));
            setLoanDeposit(student ? findRecentLoanStyleDeposit(incomeRes.data ?? []) : null);
            setHasActiveRunway(Boolean(activeRunway));

            if (goalsData) {
                setGoals((goalsData as any[]).map(g => ({
                    id: g.id,
                    name: g.name,
                    emoji: g.emoji || '🎯',
                    target_date: g.target_date,
                    percentage: g.target_amount > 0 ? Math.min(100, (Number(g.current_amount) / Number(g.target_amount)) * 100) : 0,
                    target_amount: Number(g.target_amount),
                    current_amount: Number(g.current_amount),
                    currency_code: g.currency_code,
                    kind: coerceGoalKind(g.kind),
                })));
            }

            // Likewise subscriptions — billing dots plus the list below.
            if (subsRes.data) {
                setSubscriptions((subsRes.data as Record<string, unknown>[]).map(hydrateSubscriptionSource));
            }
        } catch {
            setForecastError(true);
        } finally {
            setProfileLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadProfile();
        }, [loadProfile])
    );

    // Calculate paydays and day marks.
    //
    // Marks are computed around the *viewed* month rather than today, so
    // navigating forward keeps populating the grid instead of running off the
    // end of a fixed window.
    const { nextPayday, remaining, cycleDays, marks } = useMemo(() => {
        // ONE source of truth: the same getPayCycle the dashboard and the income
        // processor use. Weekends only (shifted to the PRECEDING Friday), NO
        // device-calendar holidays — a holiday-shifted date here would disagree
        // with the day the money is actually counted. The cycle length is
        // cycleStart → nextPayday from that same call: deriving the previous
        // payday from next.getMonth() - 1 measured the wrong month when a
        // weekend shift moved the payday across a month boundary (a 59-day
        // "cycle" for pay_day 1/2 with working days only).
        const payCycle = getPayCycle({
            pay_day: payDay,
            working_days_only: workingDaysOnly,
            pay_frequency: forecastProfile?.pay_frequency,
            next_payday: forecastProfile?.next_payday,
            last_credited_payday: forecastProfile?.last_credited_payday,
        });
        // getPayCycle starts a NEW cycle ON payday (nextPayday = the following
        // one, cycleStart = today). This panel keeps its "Today!" celebration:
        // on payday show today as the payday with nothing remaining.
        const paydayToday = calendarDaysBetween(payCycle.cycleStart, new Date()) === 0;
        const next = paydayToday ? payCycle.cycleStart : payCycle.nextPayday;
        const rem = paydayToday ? 0 : payCycle.daysRemaining;
        const cycle = Math.max(1, calendarDaysBetween(payCycle.cycleStart, payCycle.nextPayday));

        const m: MarkMap = {};
        const add = (dateStr: string, kind: MarkKind) => {
            const list = m[dateStr] ?? (m[dateStr] = []);
            if (!list.includes(kind)) list.push(kind);
        };

        // Last day of the month after the one on screen — the grid can show a
        // few trailing days of it, so marks need to reach that far.
        const horizon = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 2, 0);

        // Irregular users have no scheduled paydays — skip the payday markers
        // entirely. Goal deadlines and subscription billings still appear.
        if (!isIrregular) {
            for (let offset = -1; offset <= 1; offset++) {
                const anchor = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + offset, 1);
                const intended = getIntendedPaydayForMonth(payDay, anchor.getFullYear(), anchor.getMonth());
                const actual = getActualPaydayForMonth(
                    payDay,
                    anchor.getFullYear(),
                    anchor.getMonth(),
                    workingDaysOnly,
                );

                const intendedStr = toDateString(intended);
                const actualStr = toDateString(actual);

                // Only worth showing when the weekend/holiday rule actually
                // moved the date — otherwise it duplicates the payday dot.
                if (intendedStr !== actualStr) add(intendedStr, 'intended');
                add(actualStr, 'payday');
            }
        }

        add(toDateString(new Date()), 'today');

        for (const goal of goals) {
            if (!goal.target_date) continue;
            // Every dated goal gets the SAME dot regardless of `kind` — see LEGEND.
            add(toDateString(parseLocalDate(goal.target_date)), 'goal');
        }

        for (const sub of subscriptions) {
            if (!sub.next_billing_date) continue;
            const nextBilling = parseLocalDate(sub.next_billing_date);
            add(toDateString(nextBilling), 'subscription');

            // Project future billings forward from the next billing date by the
            // sub's real cycle — a yearly sub bills once a year, not monthly.
            const cursor = new Date(nextBilling);
            for (let i = 0; i < MAX_BILLING_PROJECTIONS; i++) {
                if (sub.cycle === 'weekly') {
                    cursor.setDate(cursor.getDate() + 7);
                } else if (sub.cycle === 'biweekly') {
                    cursor.setDate(cursor.getDate() + 14);
                } else if (sub.cycle === 'yearly') {
                    cursor.setFullYear(cursor.getFullYear() + 1);
                } else {
                    // monthly (default): same billing day next month, clamped
                    // so the 31st doesn't skip February.
                    const day = sub.billing_day || nextBilling.getDate();
                    const mo = cursor.getMonth() + 1;
                    const y = cursor.getFullYear() + Math.floor(mo / 12);
                    const mm = mo % 12;
                    const lastDay = new Date(y, mm + 1, 0).getDate();
                    cursor.setTime(new Date(y, mm, Math.min(day, lastDay)).getTime());
                }
                if (cursor > horizon) break;
                add(toDateString(cursor), 'subscription');
            }
        }

        for (const mark of plannedCashflowMarks(plannedCashflows, currencyCode)) add(mark.date, mark.kind);
        return { nextPayday: next, remaining: rem, cycleDays: cycle, marks: m };
    }, [payDay, workingDaysOnly, forecastProfile, goals, subscriptions, isIrregular, viewMonth, plannedCashflows, currencyCode]);

    // Forward balance line + student nudges. Pure math in lib/forecastCard.ts /
    // lib/loanCadence.ts; this memo only assembles inputs.
    const { forecastModel, rentCrunch, isStudent } = useMemo(() => {
        if (!forecastProfile || forecastError) {
            return { forecastModel: null, rentCrunch: null, isStudent: false };
        }
        const liquidCash = deriveLiquidCash({
            profile: forecastProfile,
            cashAccounts,
            homeCurrency: currencyCode,
            walletKnown,
        });
        const student = isStudentLoanFunded({
            incomeMode: forecastProfile.income_mode,
            incomeSources: forecastProfile.income_sources,
        });
        const model = buildForecastCardModel({
            profile: forecastProfile,
            liquidCash,
            subscriptions,
            obligations,
            hasLinkedAccounts,
            includePaydayIncome: !isIrregular,
            homeCurrency: currencyCode,
            plannedCashflows,
        });
        const nextFunding = nextFundingDate(plannedCashflows, currencyCode);
        const crunch =
            student && liquidCash !== null && nextFunding
                ? rentTimingCrunch({
                      obligations: [...obligations, ...plannedObligations(plannedCashflows, currencyCode)],
                      balance: liquidCash,
                      nextInstalment: nextFunding,
                  })
                : null;
        return { forecastModel: model, rentCrunch: crunch, isStudent: student };
    }, [forecastProfile, cashAccounts, walletKnown, subscriptions, obligations, hasLinkedAccounts, isIrregular, currencyCode, plannedCashflows, forecastError]);

    const runwayNudge = useFeatureNudge(NUDGE_KEYS.studentLoanRunwayV1, {
        enabled: isStudent && !hasActiveRunway && !!loanDeposit,
        surface: 'calendar',
    });
    const retimeNudge = useFeatureNudge(NUDGE_KEYS.rentRetimeV1, {
        enabled: !!rentCrunch,
        surface: 'calendar',
    });

    const paydayFormatted = nextPayday.toLocaleDateString(language, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    const progressPct = Math.max(5, Math.min(95, ((cycleDays - remaining) / cycleDays) * 100));

    const goToPrevMonth = useCallback(
        () => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)),
        [],
    );
    const goToNextMonth = useCallback(
        () => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)),
        [],
    );

    return (
        // edges={[]}: the dock below already pads for the home indicator, so a
        // bottom inset here would be a second, blank band above it.
        <SafeAreaView style={styles.container} edges={[]}>
            <ScrollView style={{ flex: 1 }}>
                {profileLoading ? (
                    <CalendarSkeleton testID="calendar-loading-skeleton" />
                ) : (
                    <View style={styles.content}>
                        {/* Cashflow Hub entry point. Routes to /cashflow. */}
                        <View style={styles.cashflowRow}>
                            {/* The calendar is where a date-shaped plan occurs to
                                you, so it keeps a create shortcut — but it now
                                lands on the one goal form (which opens with the
                                date toggle available) rather than a separate
                                "event" screen. */}
                            <Pressable
                                onPress={() => router.push('/goals/new' as Href)}
                                style={({ pressed }) => [styles.eventEntry, pressed && { opacity: 0.85 }]}
                                accessibilityRole="button"
                                accessibilityLabel="Plan a goal with a date"
                            >
                                <CalendarPlus size={15} color="#C4B5FD" />
                                <Text style={styles.eventEntryText}>Plan a goal</Text>
                            </Pressable>
                            <Pressable
                                onPress={() => router.push('/cashflow' as Href)}
                                style={({ pressed }) => [styles.cashflowEntry, pressed && { opacity: 0.85 }]}
                                accessibilityRole="button"
                                accessibilityLabel="View Cashflow"
                            >
                                <TrendingUp size={15} color={accent.light} />
                                <Text style={styles.cashflowEntryText}>View cashflow</Text>
                            </Pressable>
                        </View>

                        <MonthGrid
                            testID="calendar-loaded"
                            viewMonth={viewMonth}
                            marks={marks}
                            onPrevMonth={goToPrevMonth}
                            onNextMonth={goToNextMonth}
                        />

                        {/* Legend */}
                        <View style={styles.legendRow}>
                            {LEGEND.filter(({ kind }) => !(isIrregular && kind === 'payday')).map(({ kind, label }) => (
                                <View key={kind} style={styles.legendItem}>
                                    <View
                                        style={[
                                            styles.legendSwatch,
                                            kind === 'intended'
                                                ? styles.legendSwatchOutlined
                                                : { backgroundColor: isWhiteTheme() && kind === 'goal' ? WHITE_GOAL_DOT : markToken[kind as keyof typeof markToken] },
                                        ]}
                                    />
                                    <Text style={styles.legendText}>{label}</Text>
                                </View>
                            ))}
                        </View>

                        {/* Forward balance line — the calendar already knew the
                            dates; this adds the money. */}
                        {forecastModel && (
                            <BalanceForecastCard model={forecastModel} currencyCode={currencyCode} />
                        )}

                        <Pressable onPress={() => router.push('/money-plan' as Href)} accessibilityRole="button" style={{ padding: 16 }}>
                            <Text style={{ color: '#10b981' }}>Edit funding dates and rent instalments</Text>
                        </Pressable>
                        {forecastError && <Pressable accessibilityRole="button" onPress={() => void loadProfile()}><Text style={{ color: '#f59e0b', padding: 16 }}>Could not load all your bills and balances. Tap to retry.</Text></Pressable>}
                        {/* Student discovery strips. Runway IS the maintenance-
                            loan tool — students just don't know it's for them. */}
                        {runwayNudge.shouldShow && loanDeposit && (
                            <FeatureNudgeCard
                                variant="inline-strip"
                                emoji="🎓"
                                body={translateUiString('Loan landed? Make {amount} last until your next instalment — try Runway.')
                                    .replace('{amount}', formatIsolatedAmount('', formatUiMoney(loanDeposit.amount, currencyCode, language, true)))}
                                ctaLabel="Try Runway"
                                onPressCta={() => {
                                    runwayNudge.markActed();
                                    router.push({ pathname: '/runway', params: { amount: String(loanDeposit.amount), endDate: nextFundingDate(plannedCashflows, currencyCode)?.toLocaleDateString('en-CA') ?? '' } } as Href);
                                }}
                                onDismiss={runwayNudge.dismiss}
                            />
                        )}
                        {retimeNudge.shouldShow && rentCrunch && (
                            <FeatureNudgeCard
                                variant="inline-strip"
                                emoji="🏠"
                                body={translateUiString('{name} lands before your next loan instalment. Accommodation offices will often re-time payments if you ask before the due date.')
                                    .replace('{name}', rentCrunch.obligationName)}
                                ctaLabel="Ask about payment dates"
                                onPressCta={() => {
                                    retimeNudge.markActed();
                                    router.push('/student-support' as Href);
                                }}
                                onDismiss={retimeNudge.dismiss}
                            />
                        )}

                        {/* Countdown panel — hidden for irregular users */}
                        {!isIrregular && (
                            <View style={styles.paydayPanel}>
                                <View style={styles.paydayHeader}>
                                    <CalendarIcon size={14} color={accent.light} />
                                    <Text style={styles.paydayEyebrow}>Next Payday</Text>
                                </View>

                                <Text style={styles.paydayDate}>{paydayFormatted}</Text>

                                <View style={styles.paydayDivider} />

                                <View style={styles.paydayFooter}>
                                    <View style={styles.paydayStat}>
                                        <Clock size={15} color={accent.light} />
                                        <Text style={styles.paydayRemaining}>
                                            {remaining === 0 ? '🎉 Today!' : `${remaining} day${remaining !== 1 ? 's' : ''} remaining`}
                                        </Text>
                                    </View>

                                    {monthlyIncome > 0 && (
                                        <Text style={styles.paydayIncome}>
                                            {formatUiMoney(monthlyIncome, currencyCode, language)}
                                        </Text>
                                    )}
                                </View>

                                {remaining > 0 && (
                                    <View style={styles.progressTrack}>
                                        <LinearGradient
                                            colors={[accent.deep, accent.light]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={[styles.progressFill, { width: `${progressPct}%` }]}
                                        />
                                    </View>
                                )}
                            </View>
                        )}

                        {/* Empty-state panel for irregular users */}
                        {isIrregular && (
                            <View style={styles.paydayPanel}>
                                <View style={styles.paydayHeader}>
                                    <CalendarIcon size={14} color={accent.light} />
                                    <Text style={styles.paydayEyebrow}>No set date</Text>
                                </View>
                                <Text style={[styles.paydayDate, { fontSize: 17 }]}>
                                    Money reaches you irregularly.
                                </Text>
                                <View style={styles.paydayDivider} />
                                <Text style={styles.paydayNote}>
                                    Log money via{' '}
                                    <Text style={styles.paydayNoteStrong}>Add Cash</Text>
                                    {' '}whenever it arrives.
                                </Text>
                            </View>
                        )}

                        {/* Pay-day reminder banner. Carries the weekend
                            adjustment note, without which a shifted payday date
                            just looks wrong. */}
                        {!isIrregular && (
                            <View style={styles.paydayBanner}>
                                <View style={styles.paydayBannerIcon}>
                                    <CalendarIcon size={15} color={accent.light} />
                                </View>
                                <Text style={styles.paydayBannerText}>
                                    {translateUiString('Your pay day is set to day {day}.').replace('{day}', String(payDay))}
                                    {workingDaysOnly ? translateUiString('. Weekend paydays count on the Friday before.').replace(/^\.\s*/, ' ') : ''}
                                </Text>
                            </View>
                        )}

                        <GoalDeadlinesCard goals={goals} currencyCode={currencyCode} />

                        <SubscriptionsCard subscriptions={subscriptions} currencyCode={currencyCode} />
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 24,
        gap: 14,
    },
    cashflowRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    eventEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: 'rgba(139,92,246,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.4)',
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 11,
    },
    eventEntryText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#C4B5FD',
    },
    cashflowEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: border.accentStrong,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 11,
    },
    cashflowEntryText: {
        fontSize: 13,
        fontWeight: '600',
        color: accent.light,
    },
    legendRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: 8,
        columnGap: 16,
        paddingHorizontal: 4,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    legendSwatch: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    legendSwatchOutlined: {
        backgroundColor: 'transparent',
        borderWidth: 1.5,
        borderColor: markToken.intended,
    },
    legendText: {
        fontSize: 12.5,
        color: textToken.secondary,
    },
    paydayBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        paddingVertical: 8,
        paddingHorizontal: 14,
        backgroundColor: 'rgba(16,185,129,0.06)',
        borderWidth: 1,
        borderColor: border.accent,
        borderRadius: 13,
    },
    paydayBannerIcon: {
        width: 26,
        height: 26,
        borderRadius: 8,
        backgroundColor: 'rgba(16,185,129,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    paydayBannerText: {
        flex: 1,
        fontSize: 13.5,
        color: '#9fb0c4',
    },
    paydayBannerStrong: {
        color: accent.light,
        fontWeight: '600',
    },
    paydayPanel: {
        backgroundColor: surface.panel,
        borderWidth: 1,
        borderColor: border.accent,
        borderRadius: 18,
        paddingVertical: 17,
        paddingHorizontal: 18,
    },
    paydayHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    paydayEyebrow: {
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 1.4,
        textTransform: 'uppercase',
        color: accent.light,
    },
    paydayDate: {
        fontSize: 22,
        fontWeight: '700',
        color: textToken.bright,
        marginTop: 9,
        letterSpacing: -0.2,
    },
    paydayNote: {
        fontSize: 12.5,
        color: textToken.secondary,
        marginTop: 6,
    },
    paydayNoteStrong: {
        color: accent.light,
        fontWeight: '700',
    },
    paydayDivider: {
        height: 1,
        backgroundColor: border.hairline,
        marginVertical: 14,
    },
    paydayFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    paydayStat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    paydayRemaining: {
        fontSize: 14,
        fontWeight: '600',
        color: accent.light,
    },
    paydayIncome: {
        fontSize: 20,
        fontWeight: '700',
        color: textToken.bright,
        fontFamily: moneyFont,
    },
    progressTrack: {
        height: 6,
        borderRadius: 4,
        backgroundColor: surface.track,
        overflow: 'hidden',
        marginTop: 14,
    },
    progressFill: {
        height: '100%',
        borderRadius: 4,
    },
});
