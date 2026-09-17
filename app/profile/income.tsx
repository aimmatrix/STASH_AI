// app/profile/income.tsx
//
// Income screen — the money-in editor that used to live inside the "Income"
// accordion on the Profile tab. Pushed as its own screen so the amount, the
// pay cadence and the payday rules get room to read as one ledger.
//
// Structure modeled on app/personal-details.tsx: own Stack.Screen with
// headerShown:false, SafeAreaView, own back button (every pushed screen needs
// one — recurring regression in this repo).
//
// The money math and the Supabase writes below are carried over verbatim from
// the Profile accordion. profiles stores income TWICE — `income_amount` is the
// RAW per-paycheck figure this input edits, and `monthly_income` is the
// normalized monthly figure derived from it — so both are written on every
// save, exactly as before.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, Check, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Keyboard,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { AddCashModal } from '../../components/AddCashModal';
import IncomeSourceSheet from '../../components/IncomeSourceSheet';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useLanguage, useTranslation } from '../../context/LanguageContext';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import {
    estimateHourlyMonthlyIncome,
    estimateHourlyPaycheck,
    isHourlyPayType,
    type IncomePayType,
} from '../../lib/hourlyPay';
import { isFeatureInNav } from '../../lib/featureGates';
import type { IncomeMode } from '../../lib/incomeMode';
import { translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import {
    cancelHourlyHoursNotification,
    cancelPaydayMidnightNotification,
    schedulePaydayMidnightNotification,
    scheduleHourlyHoursNotification,
} from '../../lib/notificationService';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import {
    daysForStretchUnit,
    inferStretchHorizonUnit,
    parseStretchHorizonInput,
    stretchHorizonDisplay,
    type StretchHorizonUnit,
} from '../../lib/stretchHorizon';
import { supabase } from '../../lib/supabase';
import type { StringKey } from '../../constants/i18n/strings';
import {
    calculateNextPayday,
    getHolidayDates,
    getNormalizedMonthly,
    getOrdinalSuffix,
    isIrregularFrequency,
    parseLocalDate,
    toAppPayFrequency,
    toDateString,
    toDbPayFrequency,
    type PayFrequency,
} from '../../utils/paydayLogic';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    chevron: '#6B7280',
    emerald: '#10B981',
    emeraldSoft: 'rgba(16, 185, 129, 0.13)',
    note: '#94A3B8',
};

const PAY_FREQUENCIES = [
    { label: 'Weekly', value: 'weekly' },
    { label: 'Bi-weekly', value: 'biweekly' },
    { label: 'Monthly', value: 'monthly' },
    { label: 'Irregular', value: 'ondemand' },
] as const;

/** Summary line for the "How money reaches you" row. */
const INCOME_MODE_SUMMARY_KEY: Record<IncomeMode, StringKey> = {
    salary: 'income_mode_summary_salary',
    irregular: 'income_mode_summary_irregular',
    allowance: 'income_mode_summary_allowance',
    student: 'income_mode_summary_student',
    none: 'income_mode_summary_none',
    unset: 'income_mode_summary_unset',
};

export default function IncomeScreen() {
    const { user } = useAuth();
    const { conversionVersion } = useCurrency();
    const { t } = useLanguage();
    // tm() = mode-aware translate (see context/LanguageContext.tsx): payday-shaped
    // copy is swapped for "money lands" wording when the user has no paycheck.
    const { tm } = useTranslation();
    const { incomeMode, isNonSalary } = useIncomeMode();
    const incomeModeSummary = t(INCOME_MODE_SUMMARY_KEY[incomeMode]);
    const router = useRouter();

    const [incomeAmount, setIncomeAmount] = useState('');
    const [incomePayType, setIncomePayType] = useState<IncomePayType>('fixed');
    const [averageWeeklyHours, setAverageWeeklyHours] = useState('');
    const [hoursPromptEnabled, setHoursPromptEnabled] = useState(true);
    const [payFrequency, setPayFrequency] = useState<PayFrequency>('monthly');
    const [payDay, setPayDay] = useState(25); // Default: 25th
    // Weekly/bi-weekly users anchor on an actual next-payday DATE (the 7/14-day
    // cadence rolls from it — see utils/payCycle.ts); day-of-month is meaningless
    // for them. Monthly users keep the pay_day day-of-month picker.
    const [anchorPayday, setAnchorPayday] = useState<Date | null>(null);
    const [anchorPickerVisible, setAnchorPickerVisible] = useState(false);
    const [workingDaysOnly, setWorkingDaysOnly] = useState(false);
    const [stretchHorizonDays, setStretchHorizonDays] = useState(30);
    const [stretchHorizonUnit, setStretchHorizonUnit] = useState<StretchHorizonUnit>('days');
    const [holidays, setHolidays] = useState<Date[]>([]);
    const [payDayModalVisible, setPayDayModalVisible] = useState(false);
    const [incomeSourceSheetVisible, setIncomeSourceSheetVisible] = useState(false);
    const [addCashModalVisible, setAddCashModalVisible] = useState(false);
    const [loading, setLoading] = useState(false);

    const [currencyCode, setCurrencyCode] = useState('');
    const [currencySymbol, setCurrencySymbol] = useState('$');

    // Fetch current profile data + holidays
    useEffect(() => {
        async function fetchProfile() {
            if (!user) return;
            const { data } = await supabase
                .from('profiles')
                .select('region, currency_code, currency_symbol, income_amount, pay_frequency, pay_day, working_days_only, stretch_horizon_days, next_payday, income_pay_type, hourly_rate, average_weekly_hours, hours_prompt_enabled')
                .eq('id', user.id)
                .single();

            if (data) {
                setCurrencyCode(data.currency_code || '');
                setCurrencySymbol(data.currency_symbol || '$');
                const savedPayType: IncomePayType = isHourlyPayType((data as any).income_pay_type) ? 'hourly' : 'fixed';
                setIncomePayType(savedPayType);
                if (savedPayType === 'hourly') {
                    if ((data as any).hourly_rate != null) setIncomeAmount(String((data as any).hourly_rate));
                    if ((data as any).average_weekly_hours != null) setAverageWeeklyHours(String((data as any).average_weekly_hours));
                    setHoursPromptEnabled((data as any).hours_prompt_enabled !== false);
                } else if (data.income_amount) {
                    setIncomeAmount(String(data.income_amount));
                }
                if (data.pay_frequency) setPayFrequency(toAppPayFrequency(data.pay_frequency));
                if (data.pay_day) setPayDay(data.pay_day);
                if ((data as any).next_payday) {
                    // Leading YYYY-MM-DD, parsed as a LOCAL day (stored either as
                    // a date column value or a toISOString timestamp).
                    setAnchorPayday(parseLocalDate(String((data as any).next_payday).slice(0, 10)));
                }
                if (data.working_days_only !== null) setWorkingDaysOnly(data.working_days_only);
                if (typeof (data as any).stretch_horizon_days === 'number') {
                    const days = (data as any).stretch_horizon_days;
                    setStretchHorizonDays(days);
                    setStretchHorizonUnit(inferStretchHorizonUnit(days));
                }
            }

            // Fetch holidays from calendar
            const h = await getHolidayDates(data?.region || '');
            setHolidays(h);
        }
        fetchProfile();
    }, [user]);

    // A currency conversion re-denominates profiles.income_amount (the RAW
    // per-paycheck figure this screen's income input edits), but `incomeAmount`
    // is local state loaded once on mount — so the input would keep showing the
    // old number under the new symbol. Worse, the next "Save income" re-derives
    // monthly_income from that stale raw amount and silently reverts the
    // converted value in the DB. Re-read it whenever a conversion actually
    // happens. Keyed on conversionVersion (not on every regional save) so
    // declining the conversion offer leaves an unsaved edit in the field alone.
    useEffect(() => {
        if (conversionVersion === 0 || !user) return;
        let cancelled = false;
        (async () => {
            const { data } = await supabase
                .from('profiles')
                .select('income_amount, hourly_rate, currency_code, currency_symbol')
                .eq('id', user.id)
                .single();
            if (!cancelled) {
                const convertedAmount = incomePayType === 'hourly'
                    ? (data as any)?.hourly_rate
                    : data?.income_amount;
                if (convertedAmount != null) setIncomeAmount(String(convertedAmount));
                if (data?.currency_code) setCurrencyCode(data.currency_code);
                if (data?.currency_symbol) setCurrencySymbol(data.currency_symbol);
            }
        })();
        return () => { cancelled = true; };
    }, [conversionVersion, user, incomePayType]);

    // Calculate next payday reactively. Weekly/bi-weekly users roll their
    // anchor date forward in 7/14-day steps (same rule as utils/payCycle.ts);
    // monthly users derive it from the day-of-month picker.
    const isShortCycle = payFrequency === 'weekly' || payFrequency === 'biweekly';
    const nextPayday = useMemo(() => {
        if (isShortCycle && anchorPayday) {
            const step = payFrequency === 'weekly' ? 7 : 14;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const d = new Date(anchorPayday.getFullYear(), anchorPayday.getMonth(), anchorPayday.getDate());
            // < (NOT <=): a payday-today anchor must stay TODAY. Saving this
            // screen writes nextPayday back to profiles.next_payday, and the
            // income trigger (lib/paydayTrigger.ts) credits today's paycheck
            // off that stored value — rolling it past today here would
            // silently skip the payday the user is standing on. getPayCycle
            // applies its own <= roll for cycle math, so the dashboard cycle
            // is unaffected either way.
            while (d < today) d.setDate(d.getDate() + step);
            return d;
        }
        return calculateNextPayday(payDay, workingDaysOnly, holidays);
    }, [isShortCycle, anchorPayday, payFrequency, payDay, workingDaysOnly, holidays]);

    // Compute normalized monthly for display
    const hourlyRate = parseMoneyInput(incomeAmount) || 0;
    const averageHours = parseMoneyInput(averageWeeklyHours) || 0;
    const normalizedMonthly = incomePayType === 'hourly'
        ? estimateHourlyMonthlyIncome(hourlyRate, averageHours)
        : incomeAmount
            ? getNormalizedMonthly(parseMoneyInput(incomeAmount) || 0, payFrequency)
            : 0;
    const estimatedPaycheck = incomePayType === 'hourly'
        ? estimateHourlyPaycheck(hourlyRate, averageHours, payFrequency)
        : parseMoneyInput(incomeAmount) || 0;

    const handleUpdateIncome = async () => {
        const isIrregular = isIrregularFrequency(payFrequency);
        const rawAmount = parseMoneyInput(incomeAmount) || 0;

        if (incomePayType === 'hourly' && (rawAmount <= 0 || averageHours <= 0 || averageHours > 168)) {
            Alert.alert(
                translateUiString('Error'),
                'Enter a valid hourly rate and average weekly hours between 0 and 168.',
            );
            return;
        }

        // Irregular users, and anyone without a paycheck, may leave the amount
        // blank and log money from Home when it lands. A job still needs a figure.
        if (!isIrregular && rawAmount <= 0 && !isNonSalary) {
            Alert.alert(translateUiString('Error'), translateUiString('Please enter a valid amount'));
            return;
        }

        if (!user) {
            Alert.alert('Error', 'User not authenticated');
            return;
        }

        setLoading(true);

        try {
            const normalizedValue = incomePayType === 'hourly'
                ? estimateHourlyMonthlyIncome(rawAmount, averageHours)
                : isIrregular ? rawAmount : getNormalizedMonthly(rawAmount, payFrequency);
            const rawPaycheck = incomePayType === 'hourly'
                ? estimateHourlyPaycheck(rawAmount, averageHours, payFrequency)
                : rawAmount;

            // A plain UPDATE, never an upsert. Since migration 20260906 (lockdown)
            // `authenticated` holds column-level UPDATE on profiles that excludes
            // `id`, and PostgREST expands upsert into ON CONFLICT DO UPDATE SET
            // id = EXCLUDED.id, so every client upsert on profiles is rejected
            // with 42501 "permission denied for table profiles". The row always
            // exists for a signed-in user (created at sign-up).
            const payload: Record<string, unknown> = {
                income_amount: rawPaycheck,
                pay_frequency: toDbPayFrequency(payFrequency),
                monthly_income: normalizedValue,
                stretch_horizon_days: stretchHorizonDays,
                income_pay_type: incomePayType,
                hourly_rate: incomePayType === 'hourly' ? rawAmount : null,
                average_weekly_hours: incomePayType === 'hourly' ? averageHours : null,
                hours_prompt_enabled: incomePayType === 'hourly' ? hoursPromptEnabled : false,
            };

            if (incomePayType !== 'hourly') {
                payload.pending_payday_hours = null;
                payload.pending_payday_date = null;
            }

            if (isIrregular) {
                payload.pay_day = null;
                payload.next_payday = null;
                payload.working_days_only = false;
            } else {
                // Weekly/bi-weekly: pay_day (day-of-month) is derived from the
                // anchor date — kept in sync for the server-side payday gates
                // that still approximate on it.
                payload.pay_day = isShortCycle ? nextPayday.getDate() : payDay;
                // Local calendar date, NOT toISOString(): a local-midnight Date
                // serialized through UTC lands on the previous day for UTC+
                // timezones (UK BST), silently shifting payday (audit F10).
                payload.next_payday = toDateString(nextPayday);
                // A short-cycle anchor is an explicit weekday choice. Preserve
                // Sunday/Thursday exactly; working-day shifting is only a
                // meaningful option for monthly day-of-month payroll.
                payload.working_days_only = isShortCycle ? false : workingDaysOnly;
            }

            const { error } = await supabase
                .from('profiles')
                .update(payload)
                .eq('id', user.id);

            if (error) {
                console.error('Save income error:', error);
                Alert.alert(translateUiString('Something went wrong'), translateUiString('We couldn\'t save that. Please try again.'));
                setLoading(false);
                return;
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // Dated reminders follow the frequency they picked, not the income
            // mode — pocket money every Friday still gets a "money in" nudge.
            if (isIrregular) {
                // Cancel any previously-scheduled payday push — there's no payday now.
                cancelPaydayMidnightNotification().catch(() => {});
                cancelHourlyHoursNotification().catch(() => {});
                Alert.alert(
                    translateUiString('Saved'),
                    rawAmount > 0
                        ? `${translateUiString('Saved as')} ${formatMoney(rawAmount, currencyCode as CurrencyCode)}${translateUiString('/month estimate')}\n${translateUiString('Log money in via Add Cash')}`
                        : `${translateUiString('Saved — your wallet stretches across')} ${stretchHorizonDisplay(stretchHorizonDays, stretchHorizonUnit)} ${stretchHorizonUnit === 'weeks' ? 'weeks' : translateUiString('days')}\n${translateUiString('Log money in via Add Cash when it arrives')}`,
                );
            } else if (incomePayType === 'hourly') {
                cancelPaydayMidnightNotification().catch(() => {});
                if (hoursPromptEnabled) {
                    scheduleHourlyHoursNotification(nextPayday, 1).catch(() => {});
                } else {
                    cancelHourlyHoursNotification().catch(() => {});
                }
                Alert.alert(
                    translateUiString('Saved'),
                    `Planning estimate: ${formatMoney(normalizedValue, currencyCode as CurrencyCode)}/month\nNext payday: ${nextPayday.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}\nActual pay will only be added after you confirm your hours.`,
                );
            } else {
                // Schedule the OS-level midnight notification for the next payday.
                cancelHourlyHoursNotification().catch(() => {});
                schedulePaydayMidnightNotification(
                    nextPayday,
                    rawPaycheck,
                    currencySymbol,
                ).catch(() => {});
                Alert.alert(
                    translateUiString('Saved'),
                    `${translateUiString('Saved as')} ${formatMoney(normalizedValue, currencyCode as CurrencyCode)}${translateUiString('/month')}\n${tm('profile_next_payday_label')}: ${nextPayday.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`,
                );
            }

            setLoading(false);
        } catch (err) {
            console.error('Save income error:', err);
            Alert.alert('Error', 'An unexpected error occurred');
            setLoading(false);
        }
    };

    const isIrregular = isIrregularFrequency(payFrequency);

    // Caption under the big amount. Monthly take-home is the common case and
    // reads as plain language; the other cadences keep their explicit labels.
    const amountCaption = incomePayType === 'hourly'
        ? 'an hour'
        : isIrregular
            ? 'a rough monthly estimate'
            : payFrequency === 'weekly'
                ? 'take-home, a week'
                : payFrequency === 'biweekly'
                    ? 'take-home, a pay period'
                    : 'take-home, a month';

    const amountA11yLabel = incomePayType === 'hourly'
        ? translateUiString('Hourly rate')
        : translateUiString('Enter amount');

    // Ledger rows are assembled first so hairline dividers can be dropped
    // between them without leaving one dangling after the final row.
    const rows: React.ReactNode[] = [];

    // How money reaches you — the income mode. Editable here so a user whose
    // situation changes (job → gigs) can re-shape the app.
    rows.push(
        <Pressable
            key="income-mode"
            style={styles.row}
            onPress={() => setIncomeSourceSheetVisible(true)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={t('income_mode_settings_title')}
            testID="income-mode-row"
        >
            <Text style={styles.rowLabel}>{t('income_mode_settings_row')}</Text>
            <View style={styles.rowValueWrap}>
                <Text style={styles.rowValue} numberOfLines={1}>{incomeModeSummary}</Text>
                <ChevronRight size={18} color={COLORS.chevron} strokeWidth={2.5} />
            </View>
        </Pressable>,
    );

    // "Get money in" hub — the inflow side. The dashboard card only appears for
    // non-salary modes and is dismissible, so this is the permanent entry point.
    if (isFeatureInNav('getMoney')) {
        rows.push(
            <Pressable
                key="get-money"
                style={styles.row}
                onPress={() => router.push('/get-money?source=profile')}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={t('get_money_profile_row')}
                testID="get-money-row"
            >
                <Text style={styles.rowLabel}>{t('get_money_profile_row')}</Text>
                <ChevronRight size={18} color={COLORS.chevron} strokeWidth={2.5} />
            </Pressable>,
        );
    }

    // Pay day (day-of-month) — monthly payroll only.
    if (!isIrregular && !isShortCycle) {
        rows.push(
            <Pressable
                key="pay-day"
                style={styles.row}
                onPress={() => setPayDayModalVisible(true)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={tm('profile_a11y_select_pay_day')}
            >
                <Text style={styles.rowLabel}>Pay day</Text>
                <View style={styles.rowValueWrap}>
                    <Text style={styles.rowValue}>{getOrdinalSuffix(payDay)}</Text>
                    <ChevronRight size={18} color={COLORS.chevron} strokeWidth={2.5} />
                </View>
            </Pressable>,
        );
    }

    // Weekly/bi-weekly anchor date, with the inline picker underneath it.
    if (isShortCycle) {
        rows.push(
            <View key="anchor">
                <Pressable
                    style={styles.row}
                    onPress={() => {
                        Keyboard.dismiss();
                        setAnchorPickerVisible(v => !v);
                    }}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={tm('profile_a11y_select_next_payday')}
                >
                    <Text style={styles.rowLabel}>Next payday</Text>
                    <View style={styles.rowValueWrap}>
                        <Text style={styles.rowValue}>
                            {nextPayday.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                        </Text>
                        <ChevronRight size={18} color={COLORS.chevron} strokeWidth={2.5} />
                    </View>
                </Pressable>
                {anchorPickerVisible && (
                    <View style={styles.pickerWrap}>
                        <DateTimePicker
                            value={nextPayday}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            minimumDate={new Date()}
                            onChange={(_event: unknown, date?: Date) => {
                                if (Platform.OS === 'android') setAnchorPickerVisible(false);
                                if (date) setAnchorPayday(date);
                            }}
                            themeVariant="dark"
                        />
                        {Platform.OS === 'ios' && (
                            <Pressable
                                style={styles.pickerDone}
                                onPress={() => setAnchorPickerVisible(false)}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={tm('profile_a11y_confirm_payday')}
                            >
                                <Text style={styles.pickerDoneText}>Confirm Date</Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </View>,
        );
    }

    // Hourly workers: average weekly hours drive the planning estimate only —
    // real pay is never recorded until they confirm the actual hours.
    if (incomePayType === 'hourly') {
        rows.push(
            <View key="avg-hours" style={styles.row}>
                <Text style={styles.rowLabel}>Average weekly hours</Text>
                <TextInput
                    style={styles.rowInput}
                    placeholder="e.g. 20"
                    placeholderTextColor="#666666"
                    value={averageWeeklyHours}
                    onChangeText={setAverageWeeklyHours}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    accessibilityLabel="Average weekly hours"
                />
            </View>,
        );
        rows.push(
            <View key="hours-reminder" style={styles.row}>
                <View style={styles.rowLabelWrap}>
                    <Text style={styles.rowLabel}>Hours reminder</Text>
                    <Text style={styles.rowHint}>Notify me the evening before payday to confirm my actual hours.</Text>
                </View>
                <Switch
                    value={hoursPromptEnabled}
                    onValueChange={(enabled) => {
                        setHoursPromptEnabled(enabled);
                        if (!enabled) cancelHourlyHoursNotification().catch(() => {});
                        Haptics.selectionAsync().catch(() => {});
                    }}
                    trackColor={{ false: '#333333', true: COLORS.emerald }}
                    thumbColor={hoursPromptEnabled ? '#FFFFFF' : '#666666'}
                    accessibilityRole="switch"
                    accessibilityLabel="Remind me to confirm hours before payday"
                />
            </View>,
        );
    }

    // Stretch Horizon — only when irregular AND amount blank/zero
    if (isIrregular && (parseMoneyInput(incomeAmount) || 0) <= 0) {
        rows.push(
            <View key="stretch" style={styles.rowColumn}>
                <View style={styles.rowInline}>
                    <Text style={styles.rowLabel}>Stretch this for</Text>
                    <TextInput
                        style={styles.rowInput}
                        placeholder={stretchHorizonUnit === 'weeks' ? '4' : '30'}
                        placeholderTextColor="#666666"
                        value={stretchHorizonDisplay(stretchHorizonDays, stretchHorizonUnit)}
                        onChangeText={(text) => {
                            const parsed = parseStretchHorizonInput(text, stretchHorizonUnit);
                            if (parsed !== null) setStretchHorizonDays(parsed);
                        }}
                        keyboardType="number-pad"
                        returnKeyType="done"
                        accessible={true}
                        accessibilityLabel={stretchHorizonUnit === 'weeks'
                            ? translateUiString('Stretch horizon in weeks')
                            : translateUiString('Stretch horizon in days')}
                    />
                </View>
                <View style={styles.chipRow}>
                    {(['days', 'weeks'] as const).map((unit) => (
                        <Pressable
                            key={unit}
                            style={[styles.chip, stretchHorizonUnit === unit && styles.chipActive]}
                            onPress={() => {
                                if (stretchHorizonUnit === unit) return;
                                setStretchHorizonDays(daysForStretchUnit(stretchHorizonDays, unit));
                                setStretchHorizonUnit(unit);
                            }}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={unit === 'days'
                                ? translateUiString('Stretch in days')
                                : translateUiString('Stretch in weeks')}
                            accessibilityState={{ selected: stretchHorizonUnit === unit }}
                        >
                            <Text style={[styles.chipText, stretchHorizonUnit === unit && styles.chipTextActive]}>
                                {unit === 'days' ? 'Days' : 'Weeks'}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            </View>,
        );
    }

    // Normalized preview — hidden for irregular
    if (!isIrregular && normalizedMonthly > 0 && (payFrequency !== 'monthly' || incomePayType === 'hourly')) {
        rows.push(
            <View key="normalized" style={styles.row}>
                <Text style={styles.rowLabel}>
                    {incomePayType === 'hourly' ? 'Planning estimate' : 'Monthly equivalent'}
                </Text>
                <Text style={styles.rowValue}>
                    {formatMoney(normalizedMonthly, currencyCode as CurrencyCode)}/mo
                </Text>
            </View>,
        );
    }

    // Working Days Toggle — payroll convention, not family transfers.
    if (!isIrregular && !isNonSalary && !isShortCycle) {
        rows.push(
            <View key="working-days" style={styles.row}>
                <View style={styles.rowLabelWrap}>
                    <Text style={styles.rowLabel}>Only on working days</Text>
                    <Text style={styles.rowHint}>Shifts payday if it falls on a weekend or holiday</Text>
                </View>
                <Switch
                    value={workingDaysOnly}
                    onValueChange={setWorkingDaysOnly}
                    trackColor={{ false: '#333333', true: COLORS.emerald }}
                    thumbColor={workingDaysOnly ? '#FFFFFF' : '#666666'}
                    accessible={true}
                    accessibilityRole="switch"
                    accessibilityLabel="Only pay on working days"
                />
            </View>,
        );
    }

    // Next money-in callout — hidden only when there's no date.
    if (!isIrregular) {
        rows.push(
            <View key="next-payday" style={styles.row}>
                <Text style={styles.rowLabel}>Next payday</Text>
                <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                    <Text style={styles.rowValue}>
                        {nextPayday.toLocaleDateString('en-GB', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                        })}
                    </Text>
                    {/* Hourly: the per-paycheck estimate (rate × hours) — the
                        headline figure above is the monthly planning number. */}
                    {incomePayType === 'hourly' && estimatedPaycheck > 0 ? (
                        <Text style={styles.rowHint} translate={false}>
                            {'≈ ' + formatMoney(estimatedPaycheck, currencyCode as CurrencyCode)}
                        </Text>
                    ) : null}
                </View>
            </View>,
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Income</Text>
                <View style={{ width: 44 }} />
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Big amount — the one number this screen is about. */}
                <View style={styles.amountBlock}>
                    <View style={styles.amountRow}>
                        <Text style={styles.amountPrefix}>{currencySymbol}</Text>
                        <TextInput
                            style={styles.amountInput}
                            placeholder={isIrregular ? '0' : '0.00'}
                            placeholderTextColor="#374151"
                            value={incomeAmount}
                            onChangeText={setIncomeAmount}
                            keyboardType="decimal-pad"
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            accessible={true}
                            accessibilityLabel={amountA11yLabel}
                        />
                    </View>
                    <Text style={styles.amountCaption}>{amountCaption}</Text>
                </View>

                {/* Fixed pay may be auto-recorded. Hourly pay always waits for
                    the worker to confirm the real hours for that period. */}
                {!isNonSalary && (
                    <View style={styles.chipRow}>
                        {([
                            { label: 'Fixed amount', value: 'fixed' },
                            { label: 'Hourly', value: 'hourly' },
                        ] as const).map((option) => (
                            <Pressable
                                key={option.value}
                                style={[styles.chip, incomePayType === option.value && styles.chipActive]}
                                onPress={() => {
                                    if (incomePayType === option.value) return;
                                    setIncomePayType(option.value);
                                    setIncomeAmount('');
                                    if (option.value === 'hourly' && isIrregularFrequency(payFrequency)) {
                                        setPayFrequency('weekly');
                                    }
                                    if (option.value === 'hourly') setWorkingDaysOnly(false);
                                }}
                                accessibilityRole="button"
                                accessibilityState={{ selected: incomePayType === option.value }}
                                accessibilityLabel={option.value === 'hourly'
                                    ? translateUiString('Set pay type to Hourly')
                                    : translateUiString('Set pay type to Fixed amount')}
                            >
                                <Text style={[styles.chipText, incomePayType === option.value && styles.chipTextActive]}>
                                    {option.label}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                )}

                {/* How often the money lands. */}
                <View style={styles.chipRow}>
                    {PAY_FREQUENCIES
                        .filter((freq) => incomePayType !== 'hourly' || freq.value !== 'ondemand')
                        .map((freq) => (
                            <Pressable
                                key={freq.value}
                                style={[styles.chip, styles.chipGrid, payFrequency === freq.value && styles.chipActive]}
                                onPress={() => {
                                    setPayFrequency(freq.value);
                                    if (freq.value === 'weekly' || freq.value === 'biweekly') {
                                        setWorkingDaysOnly(false);
                                    }
                                }}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={`${translateUiString('Set pay frequency to')} ${freq.label}`}
                            >
                                <Text style={[styles.chipText, payFrequency === freq.value && styles.chipTextActive]}>
                                    {freq.value === 'ondemand' && isNonSalary
                                        ? 'No set day'
                                        : freq.label}
                                </Text>
                            </Pressable>
                        ))}
                </View>

                {/* The ledger: everything that shapes when the money lands. */}
                <View style={styles.card}>
                    {rows.map((row, i) => (
                        <View key={`row-${i}`}>
                            {i > 0 && <View style={styles.divider} />}
                            {row}
                        </View>
                    ))}
                </View>

                {/* Windfalls, refunds and gifts — the same Add Cash sheet the
                    "I just got paid" button opens. */}
                <Pressable
                    style={[styles.card, styles.row]}
                    onPress={() => setAddCashModalVisible(true)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Add found money or gifts"
                >
                    <Text style={styles.rowLabel}>Other income & gifts</Text>
                    <View style={styles.rowValueWrap}>
                        <Text style={styles.rowValue}>Add</Text>
                        <ChevronRight size={18} color={COLORS.chevron} strokeWidth={2.5} />
                    </View>
                </Pressable>

                <Text style={styles.note}>Your safe-to-spend and runway are worked out from this.</Text>

                <View style={{ flex: 1, minHeight: 24 }} />

                {/* Log money that just landed — one tap from the place people
                    already come to manage income. */}
                <Pressable
                    style={styles.secondaryButton}
                    onPress={() => setAddCashModalVisible(true)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Log a payment you just received"
                >
                    <Text style={styles.secondaryButtonText}>I just got paid</Text>
                </Pressable>

                <Pressable
                    style={[styles.primaryButton, loading && styles.buttonDisabled]}
                    onPress={handleUpdateIncome}
                    disabled={loading}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Save money-in settings')}
                >
                    {loading ? (
                        <ActivityIndicator color="#04140E" />
                    ) : (
                        <Text style={styles.primaryButtonText}>{t('save')}</Text>
                    )}
                </Pressable>
            </ScrollView>

            {/* Pay Day Modal */}
            <Modal
                visible={payDayModalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setPayDayModalVisible(false)}
            >
                <Pressable
                    style={styles.payDaySheetOverlay}
                    onPress={() => setPayDayModalVisible(false)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Close modal"
                >
                    <View style={styles.payDaySheet}>
                        <View style={styles.payDaySheetHandle} />
                        <Text style={styles.modalTitle}>Select Pay Day</Text>
                        <FlatList
                            data={Array.from({ length: 31 }, (_, i) => i + 1)}
                            keyExtractor={(item) => String(item)}
                            renderItem={({ item }) => (
                                <Pressable
                                    style={styles.modalOption}
                                    onPress={() => {
                                        setPayDay(item);
                                        setPayDayModalVisible(false);
                                    }}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${getOrdinalSuffix(item)} of each month`}
                                >
                                    <Text style={styles.modalOptionText}>
                                        {getOrdinalSuffix(item)}
                                    </Text>
                                    {payDay === item && <Check size={20} color={COLORS.emerald} />}
                                </Pressable>
                            )}
                        />
                    </View>
                </Pressable>
            </Modal>

            {/* Income sources sheet — same chips as onboarding and the
                dashboard catch-up card. Saves through useIncomeMode. */}
            <IncomeSourceSheet
                visible={incomeSourceSheetVisible}
                onClose={() => setIncomeSourceSheetVisible(false)}
                surface="profile"
            />

            <AddCashModal
                visible={addCashModalVisible}
                onClose={() => setAddCashModalVisible(false)}
                currencySymbol={currencySymbol}
                onSuccess={() => {
                    // Dashboard data lives in another tab and refreshes on focus.
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    backBtn: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    content: { paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 },

    amountBlock: { alignItems: 'center', paddingTop: 24, paddingBottom: 20 },
    amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    amountPrefix: {
        color: COLORS.text,
        fontSize: 44,
        fontFamily: 'JetBrainsMono_700Bold',
        letterSpacing: -1,
    },
    amountInput: {
        color: COLORS.text,
        fontSize: 44,
        fontFamily: 'JetBrainsMono_700Bold',
        letterSpacing: -1,
        padding: 0,
        minWidth: 90,
        textAlign: 'left',
    },
    amountCaption: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },

    chipRow: { flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
    // Four cadences wrap into a tidy 2×2 instead of an orphan on row two.
    chipGrid: { flexBasis: '47%', flexGrow: 1 },
    chip: {
        height: 40,
        paddingHorizontal: 16,
        borderRadius: 999,
        backgroundColor: COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipActive: { backgroundColor: COLORS.emeraldSoft },
    chipText: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    chipTextActive: { color: COLORS.emerald },

    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    row: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 10,
        gap: 12,
    },
    rowColumn: { paddingVertical: 12 },
    rowInline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, gap: 12 },
    rowLabelWrap: { flex: 1, minWidth: 0 },
    rowLabel: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_400Regular', flexShrink: 1 },
    rowHint: { color: COLORS.chevron, fontSize: 12, lineHeight: 16, marginTop: 2, fontFamily: 'Inter_400Regular' },
    rowValueWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
    rowValue: {
        color: COLORS.text,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        letterSpacing: -0.2,
        flexShrink: 1,
    },
    rowInput: {
        color: COLORS.text,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        letterSpacing: -0.2,
        textAlign: 'right',
        minWidth: 80,
        padding: 0,
    },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.border },

    pickerWrap: { paddingBottom: 12 },
    pickerDone: {
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: COLORS.emeraldSoft,
    },
    pickerDoneText: { color: COLORS.emerald, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },

    note: {
        color: COLORS.note,
        fontSize: 12,
        lineHeight: 17,
        textAlign: 'center',
        marginTop: 4,
        paddingHorizontal: 16,
    },

    secondaryButton: {
        height: 52,
        borderRadius: 14,
        backgroundColor: COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 20,
    },
    secondaryButtonText: { color: COLORS.text, fontSize: 16, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    primaryButton: {
        height: 52,
        borderRadius: 14,
        backgroundColor: COLORS.emerald,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
    },
    primaryButtonText: { color: '#04140E', fontSize: 16, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    buttonDisabled: { opacity: 0.6 },

    payDaySheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    payDaySheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingTop: 8,
        paddingHorizontal: 16,
        paddingBottom: 24,
        maxHeight: '70%',
    },
    payDaySheetHandle: {
        width: 40,
        height: 4,
        borderRadius: 999,
        backgroundColor: COLORS.border,
        alignSelf: 'center',
        marginBottom: 12,
    },
    modalTitle: {
        color: COLORS.text,
        fontSize: 17,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        textAlign: 'center',
    },
    modalOption: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    modalOptionText: { color: COLORS.text, fontSize: 16, fontFamily: 'Inter_400Regular' },
});
