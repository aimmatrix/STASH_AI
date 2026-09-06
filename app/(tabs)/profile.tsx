import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    getSolonContactPreference,
    setSolonContactPreference,
    type SolonContactMethod,
} from '../../lib/solonContactPreference';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
    AlertTriangle,
    Banknote,
    Bell,
    Check,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    CreditCard,
    Crown,
    Download,
    ExternalLink,
    Gift,
    Globe,
    Landmark,
    MessageCircle,
    Plus,
    Settings2,
    Share as ShareIcon,
    Shield,
    Sparkles,
    TrendingUp,
    UserPlus,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { AccessibilityInfo, ActivityIndicator, Alert, FlatList, InteractionManager, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { BadgeGrid } from '../../components/achievements/BadgeGrid';
import { AddCashModal } from '../../components/AddCashModal';
import { ExportModal } from '../../components/ExportModal';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { ProWaitlistModal, type ProFeature } from '../../components/ProWaitlistModal';
import { SiriShortcutSetupSheet } from '../../components/SiriShortcutSetupSheet';
import { ChangeUsernameSheet } from '../../components/ChangeUsernameSheet';
import { ChangeNicknameSheet } from '../../components/ChangeNicknameSheet';
import { ShareProfileSheet } from '../../components/share/ShareProfileSheet';
import AvatarPicker from '../../components/AvatarPicker';
import { ProBadge } from '../../components/ProBadge';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { ExitSurveyModal, type ExitSurveyResult, type ExitSurveySaveAction } from '../../components/ExitSurveyModal';
import { resolveDeleteSaveStep, SAVE_ACTION_SIGN_OUT, SAVE_ACTION_SUPPORT, type SaveStepSpec } from '../../lib/retentionOffers';
import { resetAllNudges } from '../../lib/featureNudges';
import { resetWhatsNew } from '../../lib/whatsNew';
import { FeatureTourModal } from '../../components/FeatureTourModal';
import { buildWhatsStashDoesDeck } from '../../lib/whatsStashDoesSlides';
import { getProFeatures } from '../../lib/proFeatures';
import { isFeatureAvailable, isFeatureInNav } from '../../lib/featureGates';
import { ACCOUNT_DELETE_REASONS } from '../../lib/exitSurveyReasons';
import { recordExitSurvey } from '../../lib/exitSurvey';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useAchievements } from '../../hooks/useAchievements';
import { useUserRegion } from '../../hooks/useUserRegion';
import { useRegionTax } from '../../hooks/useRegionTax';
import { parseFunctionInvokeError } from '../../lib/functionErrors';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import { supabase } from '../../lib/supabase';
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
import { getSubscriptionStatus, resetProSyncState } from '../../lib/subscription';
import {
    cancelHourlyHoursNotification,
    cancelPaydayMidnightNotification,
    cancelStreakReminder,
    scheduleHourlyHoursNotification,
    schedulePaydayMidnightNotification,
    getNotificationStatus,
    requestPermissionsInteractively,
    registerPushToken,
    rescheduleSavedIncomeNotification,
} from '../../lib/notificationService';
import {
    estimateHourlyMonthlyIncome,
    estimateHourlyPaycheck,
    isHourlyPayType,
    type IncomePayType,
} from '../../lib/hourlyPay';
import { getShakeEnabled, setShakeEnabled } from '../../lib/shakePrefs';
import { shareInvite } from '../../lib/referral';
import { ReferralStatusCard } from '../../components/referral/ReferralStatusCard';
import { ReferralGrantedHost } from '../../components/referral/ReferralGrantedHost';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Analytics, track } from '../../lib/analytics';
import {
    COACH_INTENSITY_LABEL,
    COACH_STYLE_ROW_A11Y_HINT,
    COACH_STYLE_ROW_HINT,
    COACH_STYLE_ROW_TITLE,
    DEFAULT_COACH_INTENSITY,
    nextCoachIntensity,
    normalizeCoachIntensity,
    type CoachIntensity,
} from '../../lib/coachIntensity';
import { getBiometricLockEnabled, setBiometricLockEnabled } from '../../lib/biometricPrefs';
import { fetchHalalPreference, updateHalalPreference } from '../../lib/halalPreference';
import { LEGAL_URLS } from '../../constants/Legal';
import {
    daysForStretchUnit,
    inferStretchHorizonUnit,
    parseStretchHorizonInput,
    stretchHorizonDisplay,
    type StretchHorizonUnit,
} from '../../lib/stretchHorizon';

import { CURRENCY_LIST, COUNTRIES, countryByValue, formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { LANGUAGES, getLanguage } from '../../constants/i18n/languages';
import { useLanguage, useTranslation } from '../../context/LanguageContext';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import IncomeSourceSheet from '../../components/IncomeSourceSheet';
import type { IncomeMode } from '../../lib/incomeMode';
import type { StringKey } from '../../constants/i18n/strings';


const PAY_FREQUENCIES = [
    { label: 'Weekly', value: 'weekly' },
    { label: 'Bi-weekly', value: 'biweekly' },
    { label: 'Monthly', value: 'monthly' },
    { label: 'Irregular', value: 'ondemand' },
] as const;

const CARD_LEAD_CHIP_VALUES = [14, 7, 3, 1, 0] as const;
type CardLeadChipValue = (typeof CARD_LEAD_CHIP_VALUES)[number];
const DEFAULT_CARD_LEAD_DAYS: CardLeadChipValue[] = [7, 3, 1];

const UTILIZATION_THRESHOLD_CHIPS = [50, 60, 70, 80, 90, 100] as const;
const SUB_PRICE_INCREASE_CHIPS = [5, 10, 15, 20, 25] as const;

// NB: the two "show the Family card / Family monitoring card" toggles that used
// to live here are gone. Family is now a single dashboard widget ('family',
// pinned under the "Your money" header), so its visibility belongs to the same
// Customize dashboard screen as every other widget — one switch, one place.
// hooks/useDashboardLayout.ts migrates the old AsyncStorage preference over.

function normalizeCardUtilizationThreshold(raw: unknown): number {
    const fallback = 90;
    const allowed: readonly number[] = UTILIZATION_THRESHOLD_CHIPS;
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : fallback;
    const clamped = Math.min(100, Math.max(50, n));
    if (allowed.includes(clamped)) return clamped;
    return allowed.reduce((best, v) => (Math.abs(v - clamped) < Math.abs(best - clamped) ? v : best), fallback);
}

function normalizeSubPriceIncreasePct(raw: unknown): number {
    const fallback = 10;
    const allowed: readonly number[] = SUB_PRICE_INCREASE_CHIPS;
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : fallback;
    const clamped = Math.min(100, Math.max(1, n));
    if (allowed.includes(clamped)) return clamped;
    return allowed.reduce((best, v) => (Math.abs(v - clamped) < Math.abs(best - clamped) ? v : best), fallback);
}

function normalizeCardLeadDays(raw: unknown): CardLeadChipValue[] {
    const allowed = new Set<number>([...CARD_LEAD_CHIP_VALUES]);
    if (!Array.isArray(raw)) {
        return [...DEFAULT_CARD_LEAD_DAYS];
    }
    const nums = raw.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 30 && allowed.has(x));
    const uniq = [...new Set(nums)];
    const ordered = CARD_LEAD_CHIP_VALUES.filter((v) => uniq.includes(v));
    if (ordered.length === 0) {
        return [...DEFAULT_CARD_LEAD_DAYS];
    }
    return ordered.slice(0, 5);
}

// ── Concept C "summary cards" scaffolding ────────────────────────────────────
// Every section is a card that collapses to a one-line readout of its current
// state and expands in place when tapped. Only Identity and the Pro card render
// expanded by default. One card open at a time (accordion).
function CollapsibleCard({
    icon,
    iconBg,
    title,
    summary,
    expanded,
    onToggle,
    trailing,
    collapsedExtra,
    children,
}: {
    icon: React.ReactNode;
    iconBg: string;
    title: string;
    summary: React.ReactNode;
    expanded: boolean;
    onToggle: () => void;
    /** Optional element rendered between the summary and the chevron (e.g. an "Add" tag). */
    trailing?: React.ReactNode;
    /** Optional content shown inside the card while COLLAPSED (e.g. mini badge strip). */
    collapsedExtra?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <View style={[cardStyles.card, expanded && cardStyles.cardExpanded]}>
            <Pressable
                style={cardStyles.headerRow}
                onPress={onToggle}
                accessible={true}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={title}
            >
                <View style={[cardStyles.iconChip, { backgroundColor: iconBg }]}>{icon}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={cardStyles.cardTitle}>{title}</Text>
                    <Text style={cardStyles.cardSummary} numberOfLines={1}>{summary}</Text>
                </View>
                {trailing}
                {expanded
                    ? <ChevronUp size={18} color="#10B981" strokeWidth={2.5} />
                    : <ChevronDown size={18} color="#6B7280" strokeWidth={2.5} />}
            </Pressable>
            {expanded ? (
                <View>
                    <View style={cardStyles.divider} />
                    {children}
                </View>
            ) : collapsedExtra ?? null}
        </View>
    );
}

const cardStyles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 16,
        marginBottom: 12,
    },
    cardExpanded: {
        borderColor: '#10B981',
        borderRadius: 18,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
    },
    iconChip: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    cardSummary: {
        fontSize: 13,
        color: '#9CA3AF',
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    divider: {
        height: 1,
        backgroundColor: '#374151',
        marginVertical: 16,
    },
});

/** Summary line for the "How money reaches you" row. */
const INCOME_MODE_SUMMARY_KEY: Record<IncomeMode, StringKey> = {
    salary: 'income_mode_summary_salary',
    irregular: 'income_mode_summary_irregular',
    allowance: 'income_mode_summary_allowance',
    student: 'income_mode_summary_student',
    none: 'income_mode_summary_none',
    unset: 'income_mode_summary_unset',
};

export default function Profile() {
    const { user, username, usernameLastChangedAt, nickname, nicknameLastChangedAt, avatarUrl, isVerified } = useAuth();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const cooldownUnlocksAt = usernameLastChangedAt
        ? new Date(new Date(usernameLastChangedAt).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const nicknameCooldownUnlocksAt = nicknameLastChangedAt
        ? new Date(new Date(nicknameLastChangedAt).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const { setCurrency: setCurrencyContext, conversionVersion } = useCurrency();
    const { isUk, regionResolved } = useUserRegion();
    const { language, setLanguage, t } = useLanguage();
    // tm() = mode-aware translate (see context/LanguageContext.tsx): payday-shaped
    // copy is swapped for "money lands" wording when the user has no paycheck.
    const { tm } = useTranslation();
    const { incomeMode, isNonSalary } = useIncomeMode();
    const incomeModeSummary = t(INCOME_MODE_SUMMARY_KEY[incomeMode]);
    const { jurisdiction: taxJurisdiction } = useRegionTax();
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
    const [halalOnly, setHalalOnly] = useState<boolean | null>(null);
    const [halalLoading, setHalalLoading] = useState(true);
    const [halalSaving, setHalalSaving] = useState(false);
    const halalSavingRef = useRef(false);
    const reloadHalalRef = useRef<(() => void) | null>(null);
    const [stretchHorizonDays, setStretchHorizonDays] = useState(30);
    const [stretchHorizonUnit, setStretchHorizonUnit] = useState<StretchHorizonUnit>('days');
    const [holidays, setHolidays] = useState<Date[]>([]);
    const [payDayModalVisible, setPayDayModalVisible] = useState(false);
    const [loading, setLoading] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [deletingAccount, setDeletingAccount] = useState(false);
    // Exit survey shown as the final step of account deletion, before the
    // irreversible server call. Optional — the user can still proceed or back out.
    const [deleteSurveyVisible, setDeleteSurveyVisible] = useState(false);

    // Username sheet
    const [usernameSheetVisible, setUsernameSheetVisible] = useState(false);
    // Nickname sheet
    const [nicknameSheetVisible, setNicknameSheetVisible] = useState(false);
    // Share-profile story-card sheet
    const [shareSheetVisible, setShareSheetVisible] = useState(false);

    // Concept C accordion — which summary card is currently expanded in place.
    const [expandedCard, setExpandedCard] = useState<string | null>(null);
    const toggleCard = (id: string) => {
        setExpandedCard((curr) => (curr === id ? null : id));
        Haptics.selectionAsync().catch(() => {});
    };

    // Regional settings state
    const [region, setRegion] = useState('');
    const [currencyCode, setCurrencyCode] = useState('');
    const [currencySymbol, setCurrencySymbol] = useState('$');

    const [regionModalVisible, setRegionModalVisible] = useState(false);
    const [currencyModalVisible, setCurrencyModalVisible] = useState(false);
    const [incomeSourceSheetVisible, setIncomeSourceSheetVisible] = useState(false);
    const [languageModalVisible, setLanguageModalVisible] = useState(false);
    const [savingRegional, setSavingRegional] = useState(false);
    const [addCashModalVisible, setAddCashModalVisible] = useState(false);
    const [exportModalVisible, setExportModalVisible] = useState(false);
    const [waitlistFeature, setWaitlistFeature] = useState<ProFeature | null>(null);
    const [proPaywallVisible, setProPaywallVisible] = useState(false);
    const [shakeToLogEnabled, setShakeToLogEnabled] = useState(false);
    const [biometricLockEnabled, setBiometricLockEnabledState] = useState(true);
    const [siriSheetOpen, setSiriSheetOpen] = useState(false);
    const [stashDoesTourVisible, setStashDoesTourVisible] = useState(false);
    const stashDoesSlides = useMemo(() => buildWhatsStashDoesDeck(), []);

    const [notifyStreakReminder, setNotifyStreakReminder] = useState(true);
    const [notifyCardDue, setNotifyCardDue] = useState(true);
    const [cardDueLeadDays, setCardDueLeadDays] = useState<CardLeadChipValue[]>([...DEFAULT_CARD_LEAD_DAYS]);
    const [notifyCardUtilization, setNotifyCardUtilization] = useState(true);
    const [cardUtilizationThreshold, setCardUtilizationThreshold] = useState(90);
    const [notifySubPriceIncrease, setNotifySubPriceIncrease] = useState(true);
    const [subPriceIncreasePct, setSubPriceIncreasePct] = useState(10);
    const [notifyOverduePayment, setNotifyOverduePayment] = useState(true);
    const [notifyPersonalityDrift, setNotifyPersonalityDrift] = useState(true);
    const [cardPrefsLoading, setCardPrefsLoading] = useState(false);
    const [cardPrefsError, setCardPrefsError] = useState<string | null>(null);
    const cardPrefsHydratedRef = useRef(false);
    const skipNextCardPrefsPersistRef = useRef(false);

    // FIX (push-notif-batch U3b): OS-level permission status, surfaced as a
    // banner at the top of the Notifications card. The notify_* toggles above
    // only control WHICH pushes are sent — they say nothing about whether the
    // OS is actually delivering them, so a user could have every toggle on
    // and still receive nothing if permission was never granted. `null` =
    // not yet checked (banner stays hidden until we know).
    const [osNotifStatus, setOsNotifStatus] = useState<'granted' | 'denied' | 'undetermined' | null>(null);
    const lastTokenRegisterAtRef = useRef(0);

    // Solon flagged-spending contact method — 'ask' = no stored preference
    // (the dashboard shows the call-or-text sheet each time).
    const [solonMethod, setSolonMethod] = useState<'ask' | SolonContactMethod>('ask');

    // Coaching style — how blunt Atlas/Solon are about the user's money.
    // Persisted to profiles.coach_intensity, read server-side by gemini-proxy.
    const [coachIntensity, setCoachIntensity] = useState<CoachIntensity>(DEFAULT_COACH_INTENSITY);

    useEffect(() => {
        getShakeEnabled().then(setShakeToLogEnabled);
        getBiometricLockEnabled().then(setBiometricLockEnabledState);
        getSolonContactPreference().then((v) => setSolonMethod(v ?? 'ask'));
    }, []);

    // Cycles ask → call → text → ask. 'ask' clears the stored value so the
    // dashboard sheet (and its "Always use my choice" toggle) comes back.
    const handleCycleSolonMethod = () => {
        const next = solonMethod === 'ask' ? 'call' : solonMethod === 'call' ? 'text' : 'ask';
        setSolonMethod(next);
        void setSolonContactPreference(next === 'ask' ? null : next);
        Haptics.selectionAsync().catch(() => {});
    };

    // Cycles gentle → balanced → direct → gentle. Optimistic update, then
    // persist to the server — reverted on failure since gemini-proxy reads
    // this column directly.
    const coachSavingRef = useRef(false);
    const handleCycleCoachIntensity = async () => {
        if (!user || coachSavingRef.current) return;
        coachSavingRef.current = true;
        const previous = coachIntensity;
        const next = nextCoachIntensity(previous);
        setCoachIntensity(next);
        Haptics.selectionAsync().catch(() => {});

        const { error } = await supabase
            .from('profiles')
            .update({ coach_intensity: next })
            .eq('id', user.id);

        coachSavingRef.current = false;
        if (error) {
            setCoachIntensity(previous);
            Alert.alert(translateUiString("Couldn't save your coaching style. Try again."));
            return;
        }

        AccessibilityInfo.announceForAccessibility(translateUiString(COACH_INTENSITY_LABEL[next]));
        track('coach_style_set', { level: next, source: 'settings' });
    };

    const handleToggleShake = async (value: boolean) => {
        setShakeToLogEnabled(value);
        await setShakeEnabled(value);
        Haptics.selectionAsync().catch(() => {});
    };


    // FIX (BUG-26-8): Face ID / Touch ID preference. Disabling it here
    // unlocks the vault immediately (BiometricVault subscribes to changes)
    // so the user doesn't have to quit and relaunch.
    const handleToggleBiometric = async (value: boolean) => {
        setBiometricLockEnabledState(value);
        await setBiometricLockEnabled(value);
        Haptics.selectionAsync().catch(() => {});
    };

    const { achievements } = useAchievements(user?.id);
    const unlockedCount = useMemo(() => achievements.filter((a) => a.unlocked).length, [achievements]);
    const latestUnlocked = useMemo(() => {
        const dated = achievements.filter((a) => a.unlocked && a.earnedAt);
        if (dated.length > 0) {
            return dated.sort((a, b) => new Date(b.earnedAt!).getTime() - new Date(a.earnedAt!).getTime())[0];
        }
        return achievements.filter((a) => a.unlocked).slice(-1)[0] ?? null;
    }, [achievements]);

    // Share-profile story cards — identity only, no fetching needed.
    const shareCardData = useMemo(
        () => ({
            displayName: nickname ?? username ?? '',
            username: username ?? '',
            avatarUrl: avatarUrl ?? null,
            isVerified,
            isPro: viewerIsPro,
            profileUrl: `stashai.co.uk/u/${username ?? ''}`,
        }),
        [nickname, username, avatarUrl, isVerified, viewerIsPro],
    );

    // Fetch current profile data + holidays
    useEffect(() => {
        async function fetchProfile() {
            if (!user) return;
            const { data } = await supabase
                .from('profiles')
                .select('region, currency_code, currency_symbol, income_amount, pay_frequency, pay_day, working_days_only, stretch_horizon_days, next_payday, income_pay_type, hourly_rate, average_weekly_hours, hours_prompt_enabled, coach_intensity')
                .eq('id', user.id)
                .single();

            if (data) {
                setCoachIntensity(normalizeCoachIntensity((data as any).coach_intensity));
                setRegion(data.region || '');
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

    // Refresh on return from a chat's opt-in offer; unknown is never shown as off.
    useFocusEffect(useCallback(() => {
        let cancelled = false;
        let attempt = 0;
        const reload = () => {
            const current = ++attempt;
            setHalalOnly(null);
            setHalalLoading(true);
            if (!user?.id) { setHalalLoading(false); return; }
            void fetchHalalPreference(user.id).then((value) => {
                if (!cancelled && current === attempt) {
                    setHalalOnly(value);
                    setHalalLoading(false);
                }
            });
        };
        reloadHalalRef.current = reload;
        reload();
        return () => { cancelled = true; reloadHalalRef.current = null; };
    }, [user?.id]));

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
                .select('income_amount, hourly_rate')
                .eq('id', user.id)
                .single();
            if (!cancelled) {
                const convertedAmount = incomePayType === 'hourly'
                    ? (data as any)?.hourly_rate
                    : data?.income_amount;
                if (convertedAmount != null) setIncomeAmount(String(convertedAmount));
            }
        })();
        return () => { cancelled = true; };
    }, [conversionVersion, user, incomePayType]);

    useEffect(() => {
        let cancelled = false;

        async function fetchCardNotificationPrefs() {
            if (!user?.id) {
                setNotifyCardDue(true);
                setCardDueLeadDays([...DEFAULT_CARD_LEAD_DAYS]);
                setNotifyCardUtilization(true);
                setCardUtilizationThreshold(90);
                setNotifySubPriceIncrease(true);
                setSubPriceIncreasePct(10);
                setNotifyOverduePayment(true);
                cardPrefsHydratedRef.current = false;
                setCardPrefsLoading(false);
                return;
            }

            setCardPrefsLoading(true);
            cardPrefsHydratedRef.current = false;

            const { data, error } = await supabase
                .from('user_notification_prefs')
                .select(
                    'notify_streak_reminder, notify_card_due, card_due_lead_days, notify_card_utilization, card_utilization_threshold, notify_sub_price_increase, sub_price_increase_pct, notify_overdue_payment, notify_personality_drift',
                )
                .eq('user_id', user.id)
                .maybeSingle();

            if (cancelled) return;

            type NotificationPrefsRow = {
                notify_streak_reminder: boolean | null;
                notify_card_due: boolean | null;
                card_due_lead_days: number[] | null;
                notify_card_utilization: boolean | null;
                card_utilization_threshold: number | null;
                notify_sub_price_increase: boolean | null;
                sub_price_increase_pct: number | null;
                notify_overdue_payment: boolean | null;
                notify_personality_drift: boolean | null;
            };

            if (error) {
                console.error('[profile] card notification prefs load:', error.message);
                setNotifyStreakReminder(true);
                setNotifyCardDue(true);
                setCardDueLeadDays([...DEFAULT_CARD_LEAD_DAYS]);
                setNotifyCardUtilization(true);
                setCardUtilizationThreshold(90);
                setNotifySubPriceIncrease(true);
                setSubPriceIncreasePct(10);
                setNotifyOverduePayment(true);
                setNotifyPersonalityDrift(true);
                setCardPrefsError('Could not load reminder settings.');
            } else if (!data) {
                setNotifyStreakReminder(true);
                setNotifyCardDue(true);
                setCardDueLeadDays([...DEFAULT_CARD_LEAD_DAYS]);
                setNotifyCardUtilization(true);
                setCardUtilizationThreshold(90);
                setNotifySubPriceIncrease(true);
                setSubPriceIncreasePct(10);
                setNotifyOverduePayment(true);
                setNotifyPersonalityDrift(true);
                setCardPrefsError(null);
            } else {
                const row = data as NotificationPrefsRow;
                setNotifyStreakReminder(row.notify_streak_reminder ?? true);
                setNotifyCardDue(row.notify_card_due ?? true);
                setCardDueLeadDays(normalizeCardLeadDays(row.card_due_lead_days));
                setNotifyCardUtilization(row.notify_card_utilization ?? true);
                setCardUtilizationThreshold(normalizeCardUtilizationThreshold(row.card_utilization_threshold));
                setNotifySubPriceIncrease(row.notify_sub_price_increase ?? true);
                setSubPriceIncreasePct(normalizeSubPriceIncreasePct(row.sub_price_increase_pct));
                setNotifyOverduePayment(row.notify_overdue_payment ?? true);
                setNotifyPersonalityDrift(row.notify_personality_drift ?? true);
                setCardPrefsError(null);
            }

            if (cancelled) return;

            setCardPrefsLoading(false);
            cardPrefsHydratedRef.current = true;
            skipNextCardPrefsPersistRef.current = true;
        }

        void fetchCardNotificationPrefs();

        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    // FIX (push-notif-batch U3b): re-check OS permission status every time this
    // screen regains focus, so returning from iOS Settings (after tapping "Open
    // Settings" on a 'denied' banner) updates the banner without needing a
    // relaunch. On 'granted' we also (re-)register the push token — a user who
    // enabled permission from Settings directly (bypassing our in-app flows)
    // would otherwise never get a token written.
    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            (async () => {
                const status = await getNotificationStatus();
                if (cancelled) return;
                setOsNotifStatus(status);
                // Throttled: getExpoPushTokenAsync is a network round-trip and
                // the upsert is idempotent — once an hour per session is plenty
                // for the self-heal (the banner's Enable path stays unthrottled).
                if (
                    status === 'granted' && user?.id &&
                    Date.now() - lastTokenRegisterAtRef.current > 60 * 60 * 1000
                ) {
                    lastTokenRegisterAtRef.current = Date.now();
                    registerPushToken(user.id).catch(() => {});
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [user?.id]),
    );

    const handleNotifStatusBannerPress = useCallback(() => {
        if (osNotifStatus === 'denied') {
            Linking.openSettings();
            return;
        }
        (async () => {
            const status = await requestPermissionsInteractively();
            setOsNotifStatus(status);
            if (status === 'granted' && user?.id) {
                registerPushToken(user.id).catch(() => {});
                rescheduleSavedIncomeNotification(user.id).catch(() => {});
            }
        })();
    }, [osNotifStatus, user?.id]);

    useEffect(() => {
        if (!user?.id || !cardPrefsHydratedRef.current) return;
        if (skipNextCardPrefsPersistRef.current) {
            skipNextCardPrefsPersistRef.current = false;
            return;
        }

        const handle = setTimeout(() => {
            void (async () => {
                setCardPrefsError(null);
                const payload = {
                    user_id: user.id,
                    notify_streak_reminder: notifyStreakReminder,
                    notify_card_due: notifyCardDue,
                    card_due_lead_days: cardDueLeadDays,
                    notify_card_utilization: notifyCardUtilization,
                    card_utilization_threshold: cardUtilizationThreshold,
                    notify_sub_price_increase: notifySubPriceIncrease,
                    sub_price_increase_pct: subPriceIncreasePct,
                    notify_overdue_payment: notifyOverduePayment,
                    notify_personality_drift: notifyPersonalityDrift,
                };
                const { error } = await supabase
                    .from('user_notification_prefs')
                    .upsert(payload, { onConflict: 'user_id' });

                if (error) {
                    console.error('[profile] notification prefs save:', error.message);
                    setCardPrefsError('Could not save reminder settings. Try again.');
                }
            })();
        }, 400);

        return () => clearTimeout(handle);
    }, [
        notifyStreakReminder,
        notifyCardDue,
        cardDueLeadDays,
        notifyCardUtilization,
        cardUtilizationThreshold,
        notifySubPriceIncrease,
        subPriceIncreasePct,
        notifyOverduePayment,
        notifyPersonalityDrift,
        user?.id,
    ]);

    const toggleCardLeadChip = (value: CardLeadChipValue) => {
        setCardDueLeadDays((prev) => {
            const next = new Set(prev);
            if (next.has(value)) {
                if (next.size <= 1) return prev;
                next.delete(value);
            } else {
                next.add(value);
            }
            return CARD_LEAD_CHIP_VALUES.filter((v) => next.has(v));
        });
        Haptics.selectionAsync().catch(() => {});
    };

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
    const hourlyRate = parseFloat(incomeAmount) || 0;
    const averageHours = parseFloat(averageWeeklyHours) || 0;
    const normalizedMonthly = incomePayType === 'hourly'
        ? estimateHourlyMonthlyIncome(hourlyRate, averageHours)
        : incomeAmount
            ? getNormalizedMonthly(parseFloat(incomeAmount) || 0, payFrequency)
            : 0;
    const estimatedPaycheck = incomePayType === 'hourly'
        ? estimateHourlyPaycheck(hourlyRate, averageHours, payFrequency)
        : parseFloat(incomeAmount) || 0;

    const handleUpdateIncome = async () => {
        const isIrregular = isIrregularFrequency(payFrequency);
        const rawAmount = parseFloat(incomeAmount) || 0;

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

            const upsertPayload: Record<string, unknown> = {
                id: user.id,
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
                upsertPayload.pending_payday_hours = null;
                upsertPayload.pending_payday_date = null;
            }

            if (isIrregular) {
                upsertPayload.pay_day = null;
                upsertPayload.next_payday = null;
                upsertPayload.working_days_only = false;
            } else {
                // Weekly/bi-weekly: pay_day (day-of-month) is derived from the
                // anchor date — kept in sync for the server-side payday gates
                // that still approximate on it.
                upsertPayload.pay_day = isShortCycle ? nextPayday.getDate() : payDay;
                // Local calendar date, NOT toISOString(): a local-midnight Date
                // serialized through UTC lands on the previous day for UTC+
                // timezones (UK BST), silently shifting payday (audit F10).
                upsertPayload.next_payday = toDateString(nextPayday);
                // A short-cycle anchor is an explicit weekday choice. Preserve
                // Sunday/Thursday exactly; working-day shifting is only a
                // meaningful option for monthly day-of-month payroll.
                upsertPayload.working_days_only = isShortCycle ? false : workingDaysOnly;
            }

            const { error } = await supabase
                .from('profiles')
                .upsert(upsertPayload, { onConflict: 'id' });

            if (error) {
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

    const handleSaveRegionalSettings = async () => {
        if (!user) {
            Alert.alert('Error', 'User not authenticated');
            return;
        }

        if (!region || !currencyCode) {
            Alert.alert('Error', 'Please select both country and currency');
            return;
        }

        setSavingRegional(true);

        try {
            // ONE combined write instead of the previous three sequential profile
            // round-trips (region → currency → region_code). setCurrencyContext reads
            // the OLD currency first (so the convert-balances offer still fires when
            // the currency actually changed), then persists currency + the COUNTRY's
            // specific region_code (e.g. 'FR' for France — overriding the generic
            // EUR→'EU' default so eurozone countries get an accurate tax card) + the
            // display region in a single update, and re-resolves the region tax card.
            const selected = countryByValue(region);
            await setCurrencyContext(currencyCode as CurrencyCode, {
                regionCode: selected?.code,
                region,
            });

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert('Settings Updated', `Country settings saved.\nSaved: ${region} with ${currencySymbol} (${currencyCode})`);
        } catch {
            Alert.alert('Error', 'An unexpected error occurred');
        } finally {
            setSavingRegional(false);
        }
    };

    const handleSelectCurrency = (currency: typeof CURRENCY_LIST[0]) => {
        setCurrencyCode(currency.code);
        setCurrencySymbol(currency.symbol);
        setCurrencyModalVisible(false);
    };

    const handleSignOut = () => {
        Alert.alert(
            'Sign Out',
            'Are you sure you want to sign out?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Sign Out',
                    style: 'destructive',
                    onPress: () => _doSignOut(),
                },
            ],
        );
    };

    const _doSignOut = async () => {
        setLoggingOut(true);
        try {
            // Clear all local cache so the next user starts fresh
            resetProSyncState();
            await AsyncStorage.clear();
            const { error } = await supabase.auth.signOut();
            if (error) {
                Alert.alert('Something went wrong', 'Sign out failed. Please try again.');
                setLoggingOut(false);
            }
            // AuthContext will handle the redirect
        } catch {
            Alert.alert('Error', 'An unexpected error occurred');
            setLoggingOut(false);
        }
    };

    // One survey record per deletion attempt. The reason is captured at the
    // survey's step-1 submit (onReasonSubmitted) so it lands even when the
    // save step then talks the user out of deleting; performAccountDeletion
    // AWAITS the same in-flight promise so session teardown can't race the
    // insert. Reset when the survey re-opens for a fresh attempt.
    const deleteSurveyPromiseRef = useRef<Promise<void> | null>(null);
    // One retention_save_shown per attempt (the funnel denominator).
    const deleteSaveShownRef = useRef(false);

    const recordDeleteSurveyOnce = useCallback((survey?: ExitSurveyResult) => {
        if (deleteSurveyPromiseRef.current) return;
        // Anonymous (no user_id) to honor deletion-hardening, and best-effort
        // so it can never block or fail the deletion itself.
        deleteSurveyPromiseRef.current = recordExitSurvey({
            kind: 'account_delete',
            reasonId: survey?.reasonId ?? null,
            detail: survey?.detail,
            wasPro: viewerIsPro,
        }).catch(() => {});
    }, [viewerIsPro]);

    const openDeleteSurvey = useCallback(() => {
        deleteSurveyPromiseRef.current = null;
        deleteSaveShownRef.current = false;
        setDeleteSurveyVisible(true);
    }, []);

    // Save step for the delete flow — FIXES ONLY, never an offer (App Review:
    // paying a user to not delete reads as obstruction). Also carries the
    // 5.1.1(v)-required "deleting does not cancel your subscription" notice
    // whenever the account still holds active Pro.
    const resolveDeleteSave = useCallback((result: ExitSurveyResult): SaveStepSpec | null => {
        const spec = resolveDeleteSaveStep(result, { viewerIsPro });
        if (spec && !deleteSaveShownRef.current) {
            deleteSaveShownRef.current = true;
            Analytics.retentionSaveShown({
                flow: 'delete',
                reason: result.reasonId ?? 'skipped',
                card_id: spec.id,
                has_fix: !!spec.fix,
                has_offer: false,
            });
        }
        return spec;
    }, [viewerIsPro]);

    const handleDeleteSaveAction = useCallback(
        (action: ExitSurveySaveAction, spec: SaveStepSpec, result: ExitSurveyResult) => {
            Analytics.retentionSaveAction({
                flow: 'delete',
                reason: result.reasonId ?? 'skipped',
                card_id: spec.id,
                action,
            });
            if (action !== 'fix_tapped' || !spec.fix) return; // proceed/dismiss handled by the modal
            const route = spec.fix.route;
            setDeleteSurveyVisible(false);
            // Defer until the RN modal has dismissed so the pushed screen
            // doesn't mount behind the closing overlay.
            InteractionManager.runAfterInteractions(() => {
                if (route === SAVE_ACTION_SIGN_OUT) {
                    void _doSignOut();
                } else if (route === SAVE_ACTION_SUPPORT) {
                    void Linking.openURL(LEGAL_URLS.support).catch(() => {});
                } else {
                    router.push(route as never);
                }
            });
        },
        [router],
    );

    const performAccountDeletion = async (survey?: ExitSurveyResult) => {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setDeletingAccount(true);

        // Capture the (optional) exit-survey reason BEFORE we tear down the
        // session (no-op when onReasonSubmitted already started it), then wait
        // for the write so teardown can't cancel it mid-flight.
        recordDeleteSurveyOnce(survey);
        await deleteSurveyPromiseRef.current;

        // Always end in a clean signed-out state, whether the server call
        // succeeds, fails, or times out. If the server finishes deletion
        // after the client timeout, the stale session would otherwise leave
        // the user stuck in a broken app where every request 401s.
        const finalizeLocalCleanup = async () => {
            try {
                resetProSyncState();
                await AsyncStorage.clear();
                await supabase.auth.signOut({ scope: 'local' });
            } catch (cleanupErr) {
                console.error('Local cleanup error:', cleanupErr);
            }
        };

        try {
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('timeout')), 30000)
            );
            const result: any = await Promise.race([
                invokeAuthedFunction('delete-user'),
                timeoutPromise,
            ]);

            const parsedError = result?.error
                ? await parseFunctionInvokeError(result.error, {
                    defaultMessage: 'Could not delete your account right now. Please try again.',
                    statusMessages: {
                        401: 'Session expired — please sign out and sign back in.',
                        500: 'Could not delete your account right now. Please try again.',
                    },
                })
                : result?.data?.error
                    ? await parseFunctionInvokeError(result.data.error, {
                        defaultMessage: 'Could not delete your account right now. Please try again.',
                    })
                    : null;

            if (parsedError) {
                console.error('Delete account error:', parsedError);
                showDeleteFailure(parsedError.message, parsedError.status);
                setDeletingAccount(false);
                return;
            }

            await finalizeLocalCleanup();
            // AuthContext listener will redirect to auth screen.
        } catch (err: any) {
            console.error('Delete account error:', err);
            if (err?.message === 'timeout') {
                // Server may still be processing. Sign the user out locally
                // so they land on the auth screen rather than a broken app.
                await finalizeLocalCleanup();
                Alert.alert(
                    'Deletion in Progress',
                    `We couldn't confirm deletion finished. You've been signed out. If your account still exists after a few minutes, contact ${LEGAL_URLS.supportEmail}.`,
                );
            } else {
                const parsedError = await parseFunctionInvokeError(err, {
                    defaultMessage: 'Could not delete your account right now. Please try again.',
                    statusMessages: {
                        401: 'Session expired — please sign out and sign back in.',
                        500: 'Could not delete your account right now. Please try again.',
                    },
                });
                showDeleteFailure(parsedError.message, parsedError.status);
                setDeletingAccount(false);
            }
        }
    };

    const handleDeleteAccount = () => {
        // Two-step confirmation. Step 1: intent. Step 2: typed confirmation.
        // Apple reviewers expect irreversible actions to require more than a
        // single tap.
        Alert.alert(
            'Delete Account',
            'This will permanently erase your profile, transactions, goals, pots, budgets, and AI chat history. This cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Continue',
                    style: 'destructive',
                    onPress: () => {
                        if (Platform.OS === 'ios') {
                            Alert.prompt(
                                'Confirm Deletion',
                                'Type DELETE (all caps) to permanently remove your account.',
                                [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                        text: 'Delete Forever',
                                        style: 'destructive',
                                        onPress: (value?: string) => {
                                            if ((value ?? '').trim() === 'DELETE') {
                                                // Final step: optional exit survey, then delete.
                                                openDeleteSurvey();
                                            } else {
                                                Alert.alert('Deletion Cancelled', 'You must type DELETE exactly to confirm.');
                                            }
                                        },
                                    },
                                ],
                                'plain-text',
                            );
                        } else {
                            // Android: Alert.prompt is iOS-only. Use a final confirm alert.
                            Alert.alert(
                                'Last warning',
                                'Tap "Delete Forever" to permanently wipe all your data. This action is irreversible.',
                                [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                        text: 'Delete Forever',
                                        style: 'destructive',
                                        onPress: () => openDeleteSurvey(),
                                    },
                                ]
                            );
                        }
                    },
                },
            ]
        );
    };

    const selectedCurrency = CURRENCY_LIST.find(c => c.code === currencyCode);


    const showDeleteFailure = (message: string, status?: number) => {
        const content = status === 401
            ? message
            : `${message}\n\nContact ${LEGAL_URLS.supportEmail} if this persists.`;
        Alert.alert('Delete Failed', content);
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
            <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                {/* Title */}
                <Text style={[styles.title, profileStyles.pageTitle]}>Profile</Text>

                {/* IDENTITY — always expanded. Avatar + name + badges + handles
                    + share. Tapping the handle line opens the username sheet;
                    the nickname segment opens the nickname sheet. */}
                <View style={profileStyles.identityCard}>
                    <AvatarPicker
                        size={80}
                        currentUrl={avatarUrl}
                        displayName={nickname ?? username ?? user?.email ?? ''}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={profileStyles.identityNameRow}>
                            <Text style={profileStyles.identityName} numberOfLines={1}>
                                {nickname ?? username ?? user?.email ?? ''}
                            </Text>
                            <VerifiedBadge isVerified={isVerified} size="md" style={{ marginLeft: 6 }} />
                            <ProBadge isPro={viewerIsPro} size="md" interactive={false} style={{ marginLeft: 6 }} />
                        </View>
                        <View style={profileStyles.identityHandleRow}>
                            <Pressable
                                onPress={() => setUsernameSheetVisible(true)}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel="Change username"
                            >
                                <Text style={profileStyles.identityHandle} numberOfLines={1}>
                                    {username ? `@${username}` : 'Set a username'}
                                </Text>
                            </Pressable>
                            <Text style={profileStyles.identityHandleDot}>·</Text>
                            <Pressable
                                onPress={() => setNicknameSheetVisible(true)}
                                hitSlop={8}
                                style={{ flexShrink: 1 }}
                                accessibilityRole="button"
                                accessibilityLabel="Change nickname"
                            >
                                <Text
                                    style={[
                                        profileStyles.identityHandle,
                                        !nickname && profileStyles.identityHandleFaint,
                                    ]}
                                    numberOfLines={1}
                                >
                                    {nickname ?? 'Add nickname'}
                                </Text>
                            </Pressable>
                        </View>
                        {/* Sign-in email — visible in its own right, not just as
                            the fallback display name when nickname + username
                            are unset (suppressed in that case to avoid echoing
                            the same string twice). Never translated: user data. */}
                        {user?.email && (nickname || username) ? (
                            <Text style={profileStyles.identityEmail} numberOfLines={1} translate={false}>
                                {user.email}
                            </Text>
                        ) : null}
                    </View>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Share my profile"
                        onPress={() => {
                            if (!username) { void shareInvite(username, nickname, 'profile'); return; }
                            setShareSheetVisible(true);
                        }}
                        style={({ pressed }) => [profileStyles.shareIconBtn, pressed && { opacity: 0.7 }]}
                        hitSlop={10}
                    >
                        <ShareIcon size={17} color="#10B981" />
                    </Pressable>
                </View>

                {/* PERSONAL DETAILS — quick access, part of the identity family
                    (name/username/email/password), so it lives right under the
                    identity card rather than buried in App Settings. */}
                <Pressable
                    style={({ pressed }) => [profileStyles.personalDetailsCard, pressed && { opacity: 0.85 }]}
                    onPress={() => router.push('/personal-details' as any)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Personal details"
                >
                    <View style={profileStyles.personalDetailsIconWrap}>
                        <Text style={profileStyles.personalDetailsEmoji}>👤</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={profileStyles.personalDetailsTitle}>Personal details</Text>
                        <Text style={profileStyles.personalDetailsHint} numberOfLines={1}>
                            Name, username, email, password
                        </Text>
                    </View>
                    <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                </Pressable>

                {/* ACHIEVEMENTS — summary card with mini badge strip */}
                <CollapsibleCard
                    icon={<Crown size={19} color="#FFD700" />}
                    iconBg="rgba(255, 215, 0, 0.14)"
                    title="Achievements"
                    summary={`${unlockedCount} of ${achievements.length} unlocked${latestUnlocked ? ` · ${latestUnlocked.title} latest` : ''}`}
                    expanded={expandedCard === 'achievements'}
                    onToggle={() => toggleCard('achievements')}
                    collapsedExtra={
                        <View style={profileStyles.miniBadgeRow}>
                            {achievements.slice(0, 6).map((a) => (
                                <View
                                    key={a.id}
                                    style={[
                                        profileStyles.miniBadge,
                                        a.unlocked ? profileStyles.miniBadgeOn : profileStyles.miniBadgeOff,
                                    ]}
                                >
                                    <Text style={[profileStyles.miniBadgeEmoji, !a.unlocked && { opacity: 0.4 }]}>
                                        {a.icon}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    }
                >
                    <BadgeGrid achievements={achievements} />
                </CollapsibleCard>

                {/* INVITE FRIENDS — referral loop (growth plan #6). Visible to all
                    users; Pro members invite too (both sides get a Pro window). */}
                <ReferralStatusCard />

                {/* SECTION:PRO */}
                {/* ── Stash Pro Upsell Card (hidden from existing Pro users; also
                    held back while entitlement is still loading — viewerIsPro
                    reads `false` in that window and a Pro member must not be
                    pitched a subscription they already have) ── */}
                {!viewerIsPro && !proStatusLoading && (
                <View style={styles.proCard}>
                    <LinearGradient
                        colors={['#111827', '#064E3B']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                    />

                    <View style={styles.proCardHeader}>
                        <Text style={styles.proCardCrown}>👑</Text>
                        <Text style={styles.proCardTitle}>Stash Pro</Text>
                    </View>

                    <Text style={styles.proCardBody}>
                        Unlock the ultimate AI financial setup. Subscribe today to get instant access to:
                    </Text>

                    <View style={styles.proFeatureList}>
                        {getProFeatures().slice(0, 5).map((feature) => (
                            <View key={feature.key} style={styles.proFeatureItem}>
                                <View style={styles.proCheckCircle}>
                                    <Check size={14} color="#10B981" strokeWidth={3} />
                                </View>
                                <Text style={styles.proFeatureText}>{feature.title}</Text>
                            </View>
                        ))}
                    </View>

                    <Pressable
                        style={({ pressed }) => [
                            styles.proSubscribeBtn,
                            pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                        ]}
                        onPress={() => setProPaywallVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Subscribe to Stash Pro"
                    >
                        <Text style={styles.proSubscribeBtnText}>Subscribe to Pro</Text>
                    </Pressable>

                    <Pressable
                        style={({ pressed }) => [
                            styles.manageSubBtn,
                            pressed && { opacity: 0.85 },
                        ]}
                        onPress={() => router.push('/customer-center')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Manage your subscription"
                    >
                        <Text style={styles.manageSubBtnText}>Manage Subscription</Text>
                    </Pressable>
                </View>
                )}

                {/* Subscription management for Pro/trial users. "Manage" opens
                    the subscription page directly with no survey; the
                    cancellation reason survey is gated to the explicit "Cancel
                    subscription" intent so it never interrupts management. */}
                {viewerIsPro && (
                    <>
                        <Pressable
                            style={profileStyles.foundMoneyRow}
                            onPress={() => router.push('/customer-center')}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Manage your Stash Pro subscription"
                        >
                            <View style={[cardStyles.iconChip, { backgroundColor: 'rgba(255, 215, 0, 0.14)' }]}>
                                <CreditCard size={18} color="#FFD700" />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={cardStyles.cardTitle}>Stash Pro</Text>
                                <Text style={cardStyles.cardSummary} numberOfLines={1}>
                                    Manage or restore your plan
                                </Text>
                            </View>
                            <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                        </Pressable>
                        <Pressable
                            style={styles.cancelSubRow}
                            onPress={() => router.push({ pathname: '/customer-center', params: { intent: 'cancel' } })}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel your Stash Pro subscription"
                        >
                            <Text style={styles.cancelSubText}>Cancel subscription</Text>
                        </Pressable>
                    </>
                )}
                {/* /SECTION:PRO */}

                {/* SECTION:INCOME */}
                <CollapsibleCard
                    icon={<Banknote size={18} color="#10B981" />}
                    iconBg="rgba(16, 185, 129, 0.13)"
                    title={t('profile_income_card_title')}
                    summary={
                        isIrregularFrequency(payFrequency)
                            ? translateUiString(isNonSalary ? 'No set day · log money in via Add Cash' : 'Irregular · log money in via Add Cash')
                            : normalizedMonthly > 0
                                ? <>
                                    <Text style={profileStyles.summaryAccent}>
                                        {formatMoney(normalizedMonthly, currencyCode as CurrencyCode)}/mo
                                    </Text>
                                    {isShortCycle
                                        ? ` · ${nextPayday.toLocaleDateString('en-GB', { weekday: 'long' })}s`
                                        : ` · ${getOrdinalSuffix(payDay)}`}
                                </>
                                : isShortCycle
                                    ? `Usually ${nextPayday.toLocaleDateString('en-GB', { weekday: 'long' })}s`
                                    : tm('profile_income_summary_empty')
                    }
                    expanded={expandedCard === 'income'}
                    onToggle={() => toggleCard('income')}
                >
                    {/* How money reaches you — the income mode. Editable here so a
                        user whose situation changes (job → gigs) can re-shape the app. */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{t('income_mode_settings_row')}</Text>
                        <Pressable
                            style={styles.dropdown}
                            onPress={() => setIncomeSourceSheetVisible(true)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={t('income_mode_settings_title')}
                            testID="income-mode-row"
                        >
                            <Text style={styles.dropdownText}>{incomeModeSummary}</Text>
                            <ChevronDown size={20} color="#9CA3AF" />
                        </Pressable>
                    </View>

                    {/* "Get money in" hub — the inflow side. The dashboard card
                        only appears for non-salary modes and is dismissible, so
                        this is the permanent entry point for everyone. */}
                    {isFeatureInNav('getMoney') && (
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>{t('get_money_profile_row')}</Text>
                            <Pressable
                                style={styles.dropdown}
                                onPress={() => router.push('/get-money?source=profile')}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={t('get_money_profile_row')}
                                testID="get-money-row"
                            >
                                <Text style={styles.dropdownText}>{t('get_money_profile_desc')}</Text>
                                <ChevronDown size={20} color="#9CA3AF" />
                            </Pressable>
                        </View>
                    )}

                    {/* Fixed pay may be auto-recorded. Hourly pay always waits
                        for the worker to confirm the real hours for that period. */}
                    {!isNonSalary && (
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>How are you paid?</Text>
                            <View style={styles.frequencyRow}>
                                {([
                                    { label: 'Fixed amount', value: 'fixed' },
                                    { label: 'Hourly', value: 'hourly' },
                                ] as const).map((option) => (
                                    <Pressable
                                        key={option.value}
                                        style={[
                                            styles.frequencyBtn,
                                            incomePayType === option.value && styles.frequencyBtnActive,
                                        ]}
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
                                        accessibilityLabel={`Set pay type to ${option.label}`}
                                    >
                                        <Text style={[
                                            styles.frequencyBtnText,
                                            incomePayType === option.value && styles.frequencyBtnTextActive,
                                        ]}>
                                            {option.label}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Frequency Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{tm('profile_pay_frequency_label')}</Text>
                        <View style={styles.frequencyRow}>
                            {PAY_FREQUENCIES
                                .filter((freq) => incomePayType !== 'hourly' || freq.value !== 'ondemand')
                                .map((freq) => (
                                <Pressable
                                    key={freq.value}
                                    style={[
                                        styles.frequencyBtn,
                                        payFrequency === freq.value && styles.frequencyBtnActive,
                                    ]}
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
                                    <Text style={[
                                        styles.frequencyBtnText,
                                        payFrequency === freq.value && styles.frequencyBtnTextActive,
                                    ]}>
                                        {freq.value === 'ondemand' && isNonSalary
                                            ? 'No set day'
                                            : freq.label}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    {/* Irregular earners log money as it lands — one tap from
                        the place they already come to manage income. Opens the
                        same Add Cash sheet as Found Money & Gifts. */}
                    {isIrregularFrequency(payFrequency) && (
                        <Pressable
                            style={styles.gotPaidBtn}
                            onPress={() => setAddCashModalVisible(true)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Log a payment you just received"
                        >
                            <Plus size={18} color="#000" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.gotPaidBtnText}>I just got paid</Text>
                                <Text style={styles.gotPaidBtnHint}>Log it in seconds — straight to your wallet or bank</Text>
                            </View>
                        </Pressable>
                    )}

                    {/* Amount + Pay day side by side (pay day hidden for irregular) */}
                    <View style={profileStyles.incomeFieldRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.label} numberOfLines={1}>
                                {incomePayType === 'hourly'
                                    ? 'Hourly rate'
                                    : isIrregularFrequency(payFrequency)
                                    ? 'Monthly estimate'
                                    : `Amount per ${payFrequency === 'biweekly' ? 'Pay Period' : payFrequency === 'weekly' ? 'Week' : 'Month'}`}
                            </Text>
                            <View style={styles.inputWithPrefix}>
                                <Text style={styles.prefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={[styles.input, styles.inputWithPrefixField]}
                                    placeholder={isIrregularFrequency(payFrequency) ? 'optional' : '0.00'}
                                    placeholderTextColor="#666666"
                                    value={incomeAmount}
                                    onChangeText={setIncomeAmount}
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    onSubmitEditing={() => Keyboard.dismiss()}
                                    accessible={true}
                                    accessibilityLabel={translateUiString('Enter amount')}
                                />
                            </View>
                        </View>
                        {!isIrregularFrequency(payFrequency) && !isShortCycle && (
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>Pay Day</Text>
                                <Pressable
                                    style={styles.dropdown}
                                    onPress={() => setPayDayModalVisible(true)}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={tm('profile_a11y_select_pay_day')}
                                >
                                    <Text style={styles.dropdownText}>{getOrdinalSuffix(payDay)}</Text>
                                    <ChevronDown size={20} color="#9CA3AF" />
                                </Pressable>
                            </View>
                        )}
                        {isShortCycle && (
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>Next Payday</Text>
                                <Pressable
                                    style={styles.dropdown}
                                    onPress={() => {
                                        Keyboard.dismiss();
                                        setAnchorPickerVisible(v => !v);
                                    }}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={tm('profile_a11y_select_next_payday')}
                                >
                                    <Text style={styles.dropdownText}>
                                        {nextPayday.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                                    </Text>
                                    <ChevronDown size={20} color="#9CA3AF" />
                                </Pressable>
                            </View>
                        )}
                    </View>

                    {incomePayType === 'hourly' && (
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Average weekly hours</Text>
                            <Text style={[styles.toggleHint, { marginBottom: 8 }]}>Used for planning only — it will never be recorded as your actual hours.</Text>
                            <View style={styles.inputWithPrefix}>
                                <TextInput
                                    style={[styles.input, styles.inputWithPrefixField]}
                                    placeholder="e.g. 20"
                                    placeholderTextColor="#666666"
                                    value={averageWeeklyHours}
                                    onChangeText={setAverageWeeklyHours}
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    accessibilityLabel="Average weekly hours"
                                />
                            </View>
                        </View>
                    )}

                    {/* Inline date picker for the weekly/bi-weekly payday anchor */}
                    {isShortCycle && anchorPickerVisible && (
                        <View style={{ marginTop: 8 }}>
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
                                    style={profileStyles.anchorPickerDone}
                                    onPress={() => setAnchorPickerVisible(false)}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={tm('profile_a11y_confirm_payday')}
                                >
                                    <Text style={profileStyles.anchorPickerDoneText}>Confirm Date</Text>
                                </Pressable>
                            )}
                        </View>
                    )}

                    {incomePayType === 'hourly' && (
                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.toggleLabel}>Hours reminder</Text>
                                <Text style={styles.toggleHint}>Notify me the evening before payday to confirm my actual hours.</Text>
                            </View>
                            <Switch
                                value={hoursPromptEnabled}
                                onValueChange={(enabled) => {
                                    setHoursPromptEnabled(enabled);
                                    if (!enabled) cancelHourlyHoursNotification().catch(() => {});
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={hoursPromptEnabled ? '#FFFFFF' : '#666666'}
                                accessibilityRole="switch"
                                accessibilityLabel="Remind me to confirm hours before payday"
                            />
                        </View>
                    )}

                    {/* Stretch Horizon — only when irregular AND amount blank/zero */}
                    {isIrregularFrequency(payFrequency) && (parseFloat(incomeAmount) || 0) <= 0 && (
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Stretch this for</Text>
                            <View style={styles.inputWithPrefix}>
                                <TextInput
                                    style={[styles.input, styles.inputWithPrefixField]}
                                    placeholder={stretchHorizonUnit === 'weeks' ? '4' : '30'}
                                    placeholderTextColor="#666666"
                                    value={stretchHorizonDisplay(stretchHorizonDays, stretchHorizonUnit)}
                                    onChangeText={(t) => {
                                        const parsed = parseStretchHorizonInput(t, stretchHorizonUnit);
                                        if (parsed !== null) setStretchHorizonDays(parsed);
                                    }}
                                    keyboardType="number-pad"
                                    returnKeyType="done"
                                    accessible={true}
                                    accessibilityLabel={`Stretch horizon in ${stretchHorizonUnit}`}
                                />
                            </View>
                            <View style={[styles.frequencyRow, { marginTop: 8 }]}>
                                {(['days', 'weeks'] as const).map((unit) => (
                                    <Pressable
                                        key={unit}
                                        style={[
                                            styles.frequencyBtn,
                                            stretchHorizonUnit === unit && styles.frequencyBtnActive,
                                        ]}
                                        onPress={() => {
                                            if (stretchHorizonUnit === unit) return;
                                            setStretchHorizonDays(daysForStretchUnit(stretchHorizonDays, unit));
                                            setStretchHorizonUnit(unit);
                                        }}
                                        accessible={true}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Stretch in ${unit}`}
                                        accessibilityState={{ selected: stretchHorizonUnit === unit }}
                                    >
                                        <Text style={[
                                            styles.frequencyBtnText,
                                            stretchHorizonUnit === unit && styles.frequencyBtnTextActive,
                                        ]}>
                                            {unit === 'days' ? 'Days' : 'Weeks'}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Normalized Preview — hidden for irregular */}
                    {!isIrregularFrequency(payFrequency) && normalizedMonthly > 0 && (payFrequency !== 'monthly' || incomePayType === 'hourly') && (
                        <View style={styles.normalizedPreview}>
                            <Text style={styles.normalizedLabel}>
                                {incomePayType === 'hourly' ? 'Planning estimate' : 'Monthly equivalent'}
                            </Text>
                            <Text style={styles.normalizedValue}>
                                {formatMoney(normalizedMonthly, currencyCode as CurrencyCode)}/mo
                            </Text>
                        </View>
                    )}

                    {/* Working Days Toggle — payroll convention, not family transfers. */}
                    {!isIrregularFrequency(payFrequency) && !isNonSalary && !isShortCycle && (
                        <View style={styles.toggleRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.toggleLabel}>Only on Working Days</Text>
                                <Text style={styles.toggleHint}>Shifts payday if it falls on a weekend or holiday</Text>
                            </View>
                            <Switch
                                value={workingDaysOnly}
                                onValueChange={setWorkingDaysOnly}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={workingDaysOnly ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Only pay on working days"
                            />
                        </View>
                    )}

                    {/* Next money-in callout — hidden only when there's no date. */}
                    {!isIrregularFrequency(payFrequency) && (
                        <View style={styles.nextPaydayCard}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.nextPaydayLabel}>Next Payday</Text>
                                <Text style={styles.nextPaydayDate}>
                                    {nextPayday.toLocaleDateString('en-GB', {
                                        weekday: 'long',
                                        day: 'numeric',
                                        month: 'long',
                                    })}
                                </Text>
                            </View>
                            {normalizedMonthly > 0 ? (
                                <View style={{ alignItems: 'flex-end' }}>
                                    <Text style={profileStyles.nextPaydayFreq}>
                                        {PAY_FREQUENCIES.find((f) => f.value === payFrequency)?.label ?? ''}
                                    </Text>
                                    <Text style={profileStyles.nextPaydayAmount}>
                                        ≈ {formatMoney(
                                            incomePayType === 'hourly' ? estimatedPaycheck : normalizedMonthly,
                                            currencyCode as CurrencyCode,
                                        )}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    )}

                    <Pressable
                        style={[styles.saveButton, loading && styles.buttonDisabled]}
                        onPress={handleUpdateIncome}
                        disabled={loading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Save money-in settings')}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.saveButtonText}>{t('save')}</Text>
                        )}
                    </Pressable>
                </CollapsibleCard>
                {/* /SECTION:INCOME */}

                {/* SECTION:FOUNDMONEY */}
                <Pressable
                    style={profileStyles.foundMoneyRow}
                    onPress={() => setAddCashModalVisible(true)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Add found money or gifts"
                >
                    <View style={[cardStyles.iconChip, { backgroundColor: 'rgba(251, 191, 36, 0.14)' }]}>
                        <Gift size={18} color="#FBBF24" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={cardStyles.cardTitle}>Found money & gifts</Text>
                        <Text style={cardStyles.cardSummary} numberOfLines={1}>
                            Log a windfall, refund or gift
                        </Text>
                    </View>
                    <Text style={profileStyles.foundMoneyAdd}>Add</Text>
                    <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                </Pressable>
                {/* /SECTION:FOUNDMONEY */}

                {/* SECTION:REGION */}
                <CollapsibleCard
                    icon={<Globe size={18} color="#9CA3AF" />}
                    iconBg="#16202E"
                    title="Region & language"
                    summary={`${countryByValue(region)?.label || region || t('select_country')} · ${currencySymbol} ${currencyCode || '—'} · ${getLanguage(language).nativeName}`}
                    expanded={expandedCard === 'region'}
                    onToggle={() => toggleCard('region')}
                >
                    {/* Country Dropdown */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{t('label_country')}</Text>
                        <Pressable
                            style={styles.dropdown}
                            onPress={() => setRegionModalVisible(true)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={t('select_country')}
                        >
                            <Text style={region ? styles.dropdownText : styles.dropdownPlaceholder}>
                                {countryByValue(region)?.label || region || t('select_country')}
                            </Text>
                            <ChevronDown size={20} color="#9CA3AF" />
                        </Pressable>
                    </View>

                    {/* Currency Dropdown */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Currency</Text>
                        <Pressable
                            style={styles.dropdown}
                            onPress={() => setCurrencyModalVisible(true)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Select currency"
                        >
                            <Text style={currencyCode ? styles.dropdownText : styles.dropdownPlaceholder}>
                                {selectedCurrency ? `${selectedCurrency.name} (${selectedCurrency.symbol})` : 'Select currency'}
                            </Text>
                            <ChevronDown size={20} color="#9CA3AF" />
                        </Pressable>
                    </View>

                    {/* Language Dropdown */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{t('language_settings_title')}</Text>
                        <Pressable
                            style={styles.dropdown}
                            onPress={() => setLanguageModalVisible(true)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={t('select_language')}
                        >
                            <Text style={styles.dropdownText}>
                                {getLanguage(language).nativeName}
                            </Text>
                            <ChevronDown size={20} color="#9CA3AF" />
                        </Pressable>
                    </View>

                    <Pressable
                        style={[styles.saveButton, savingRegional && styles.buttonDisabled]}
                        onPress={handleSaveRegionalSettings}
                        disabled={savingRegional}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={t('save_country_settings')}
                    >
                        {savingRegional ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.saveButtonText}>{t('save_country_settings')}</Text>
                        )}
                    </Pressable>

                    {/* Halal-only food search — saves immediately, independent
                        of the country/currency/language "Save" button above. */}
                    <View style={styles.toggleRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.toggleLabel}>{translateUiString('Halal food filter')}</Text>
                            <Text style={styles.toggleHint}>{translateUiString(
                                halalLoading ? 'Loading preference…' : halalOnly == null ? 'Could not load your preference.'
                                    : halalSaving ? 'Saving preference…'
                                    : 'Apply a halal filter to all food searches, including cafes and bakeries. Confirm menu and certification with the venue.',
                            )}</Text>
                            {!halalLoading && halalOnly == null ? (
                                <Pressable onPress={() => reloadHalalRef.current?.()} accessibilityRole="button">
                                    <Text style={styles.toggleLabel}>{translateUiString('Try again')}</Text>
                                </Pressable>
                            ) : null}
                        </View>
                        {halalOnly == null ? (
                            halalLoading ? <ActivityIndicator size="small" color="#10B981" /> : null
                        ) : (
                            <Switch
                                value={halalOnly === true}
                                disabled={halalLoading || halalOnly == null || halalSaving}
                                onValueChange={async (v) => {
                                    if (!user || halalOnly == null || halalSavingRef.current) return;
                                    halalSavingRef.current = true;
                                    setHalalSaving(true);
                                    const previous = halalOnly;
                                    setHalalOnly(v);
                                    try {
                                        const ok = await updateHalalPreference(user.id, v, 'settings');
                                        if (!ok) {
                                            setHalalOnly(previous);
                                            Alert.alert(translateUiString("We couldn't save that. Please try again."));
                                        }
                                    } finally {
                                        halalSavingRef.current = false;
                                        setHalalSaving(false);
                                    }
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={halalOnly ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel={translateUiString('Halal food filter')}
                            />
                        )}
                    </View>
                </CollapsibleCard>
                {/* /SECTION:REGION */}

                {/* SECTION:NOTIFS */}
                <CollapsibleCard
                    icon={<Bell size={18} color="#10B981" />}
                    iconBg="rgba(16, 185, 129, 0.13)"
                    title="Notifications"
                    summary={
                        notifyCardDue
                            ? `Reminders on · ${[...cardDueLeadDays].map((d) => (d === 0 ? '0' : d)).join('/')}-day · alert at ${cardUtilizationThreshold}%`
                            : 'Card payment reminders off'
                    }
                    expanded={expandedCard === 'notifications'}
                    onToggle={() => toggleCard('notifications')}
                >
                    {osNotifStatus && osNotifStatus !== 'granted' && (
                        <View style={styles.notifStatusBanner}>
                            <View style={styles.notifStatusBannerTextWrap}>
                                <AlertTriangle size={16} color="#F59E0B" accessible={false} />
                                <Text style={styles.notifStatusBannerText}>
                                    Push notifications aren't enabled on this device
                                </Text>
                            </View>
                            <Pressable
                                onPress={handleNotifStatusBannerPress}
                                style={styles.notifStatusBannerButton}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={
                                    osNotifStatus === 'denied'
                                        ? translateUiString('Open Settings')
                                        : translateUiString('Enable')
                                }
                            >
                                <Text style={styles.notifStatusBannerButtonText}>
                                    {osNotifStatus === 'denied' ? 'Open Settings' : 'Enable'}
                                </Text>
                            </Pressable>
                        </View>
                    )}
                    <View style={[styles.toggleRow, { marginBottom: 20 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            <Bell size={18} color="#10B981" accessible={false} />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.toggleLabel, { marginBottom: 2 }]}>Streak reminders</Text>
                                <Text style={styles.toggleHint}>A nudge to keep your daily logging streak alive.</Text>
                            </View>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color="#10B981" />
                        ) : (
                            <Switch
                                value={notifyStreakReminder}
                                onValueChange={(v) => {
                                    setNotifyStreakReminder(v);
                                    if (!v) cancelStreakReminder().catch(() => {});
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={notifyStreakReminder ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Streak reminder notifications"
                            />
                        )}
                    </View>

                    <View
                        style={[
                            styles.toggleRow,
                            notifyCardDue ? styles.toggleRowFlushBottom : null,
                            { marginBottom: notifyCardDue ? 0 : 20 },
                        ]}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            <CreditCard size={18} color="#10B981" accessible={false} />
                            <Text style={[styles.toggleLabel, { marginBottom: 0 }]}>Card Payment Reminders</Text>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color="#10B981" />
                        ) : (
                            <Switch
                                value={notifyCardDue}
                                onValueChange={(v) => {
                                    setNotifyCardDue(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={notifyCardDue ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Card payment reminders"
                            />
                        )}
                    </View>

                    {notifyCardDue && (
                        <>
                            <View style={styles.notificationSubCard}>
                                <Text style={styles.notificationLeadCaption}>
                                    Notify me this many days before a payment is due:
                                </Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.cardLeadChipScroll}
                                >
                                    {CARD_LEAD_CHIP_VALUES.map((value) => {
                                        const selected = cardDueLeadDays.includes(value);
                                        const label = value === 0 ? 'Day of' : String(value);
                                        return (
                                            <Pressable
                                                key={value}
                                                onPress={() => toggleCardLeadChip(value)}
                                                style={[
                                                    styles.cardLeadChip,
                                                    selected && styles.cardLeadChipSelected,
                                                ]}
                                                disabled={cardPrefsLoading}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={
                                                    value === 0
                                                        ? 'Day of payment due'
                                                        : `${value} days before payment due`
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        styles.cardLeadChipText,
                                                        selected && styles.cardLeadChipTextSelected,
                                                    ]}
                                                >
                                                    {label}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        </>
                    )}

                    <View
                        style={[
                            styles.toggleRow,
                            notifyCardUtilization ? styles.toggleRowFlushBottom : null,
                            { marginBottom: notifyCardUtilization ? 0 : 20 },
                        ]}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            <TrendingUp size={18} color="#10B981" accessible={false} />
                            <Text style={[styles.toggleLabel, { marginBottom: 0 }]}>High Card Utilization</Text>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color="#10B981" />
                        ) : (
                            <Switch
                                value={notifyCardUtilization}
                                onValueChange={(v) => {
                                    setNotifyCardUtilization(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={notifyCardUtilization ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="High card utilization alerts"
                            />
                        )}
                    </View>

                    {notifyCardUtilization ? (
                        <>
                            <View style={styles.notificationSubCard}>
                                <Text style={styles.notificationLeadCaption}>Alert me when a card balance hits</Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.cardLeadChipScroll}
                                >
                                    {UTILIZATION_THRESHOLD_CHIPS.map((value) => {
                                        const selected = cardUtilizationThreshold === value;
                                        return (
                                            <Pressable
                                                key={value}
                                                onPress={() => {
                                                    setCardUtilizationThreshold(value);
                                                    Haptics.selectionAsync().catch(() => {});
                                                }}
                                                style={[
                                                    styles.cardLeadChip,
                                                    selected ? styles.cardLeadChipSelected : null,
                                                ]}
                                                disabled={cardPrefsLoading}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={`${value} ${translateUiString('percent utilization')}`}
                                            >
                                                <Text
                                                    style={[
                                                        styles.cardLeadChipText,
                                                        selected ? styles.cardLeadChipTextSelected : null,
                                                    ]}
                                                >
                                                    {value}%
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        </>
                    ) : null}

                    <View
                        style={[
                            styles.toggleRow,
                            notifySubPriceIncrease ? styles.toggleRowFlushBottom : null,
                            { marginBottom: notifySubPriceIncrease ? 0 : 20 },
                        ]}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            <Bell size={18} color="#10B981" accessible={false} />
                            <Text style={[styles.toggleLabel, { marginBottom: 0 }]}>
                                Subscription Price Changes
                            </Text>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color="#10B981" />
                        ) : (
                            <Switch
                                value={notifySubPriceIncrease}
                                onValueChange={(v) => {
                                    setNotifySubPriceIncrease(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={notifySubPriceIncrease ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Subscription price change alerts"
                            />
                        )}
                    </View>

                    {notifySubPriceIncrease ? (
                        <>
                            <View style={styles.notificationSubCard}>
                                <Text style={styles.notificationLeadCaption}>Threshold for price increase</Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.cardLeadChipScroll}
                                >
                                    {SUB_PRICE_INCREASE_CHIPS.map((value) => {
                                        const selected = subPriceIncreasePct === value;
                                        return (
                                            <Pressable
                                                key={value}
                                                onPress={() => {
                                                    setSubPriceIncreasePct(value);
                                                    Haptics.selectionAsync().catch(() => {});
                                                }}
                                                style={[
                                                    styles.cardLeadChip,
                                                    selected ? styles.cardLeadChipSelected : null,
                                                ]}
                                                disabled={cardPrefsLoading}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={`${translateUiString('Plus')} ${value} ${translateUiString('percent price increase threshold')}`}
                                            >
                                                <Text
                                                    style={[
                                                        styles.cardLeadChipText,
                                                        selected ? styles.cardLeadChipTextSelected : null,
                                                    ]}
                                                >
                                                    +{value}%
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        </>
                    ) : null}

                    <View style={[styles.toggleRow, { marginBottom: 20 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            <AlertTriangle size={18} color="#EF4444" accessible={false} />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.toggleLabel, { marginBottom: 2 }]}>Overdue Card Payments</Text>
                                <Text style={styles.toggleHint}>Always recommended</Text>
                            </View>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color="#10B981" />
                        ) : (
                            <Switch
                                value={notifyOverduePayment}
                                onValueChange={(v) => {
                                    setNotifyOverduePayment(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={notifyOverduePayment ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Overdue card payment alerts"
                            />
                        )}
                    </View>

                    <View style={[styles.toggleRow, { marginBottom: 20 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                            <TrendingUp size={18} color="#0EA5E9" accessible={false} />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.toggleLabel, { marginBottom: 2 }]}>Spending habit changes</Text>
                                <Text style={styles.toggleHint}>A heads-up when your spending shifts from your usual</Text>
                            </View>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color="#10B981" />
                        ) : (
                            <Switch
                                value={notifyPersonalityDrift}
                                onValueChange={(v) => {
                                    setNotifyPersonalityDrift(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={notifyPersonalityDrift ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Spending habit change alerts"
                            />
                        )}
                    </View>

                    {cardPrefsError ? (
                        <View style={styles.inlineErrorToast}>
                            <Text style={styles.inlineErrorToastText}>{cardPrefsError}</Text>
                        </View>
                    ) : null}
                </CollapsibleCard>
                {/* /SECTION:NOTIFS */}

                {/* SECTION:MONEYTOOLS */}
                <CollapsibleCard
                    icon={<Landmark size={18} color="#9CA3AF" />}
                    iconBg="#16202E"
                    title="Money tools"
                    summary={isFeatureAvailable('tax') ? 'Banks · credit · split bills · tax' : 'Banks · bills · payments · rules'}
                    expanded={expandedCard === 'moneytools'}
                    onToggle={() => toggleCard('moneytools')}
                >
                    <Pressable
                        style={[styles.siriShortcutCard, { marginTop: 0 }]}
                        onPress={() => router.push('/connected-accounts')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Manage connected bank accounts"
                    >
                        <Text style={styles.siriShortcutEmoji}>🏦</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>Connected Accounts</Text>
                            <Text style={styles.siriShortcutHint}>
                                Link your UK banks via TrueLayer to auto-sync balances and transactions. Pro only.
                            </Text>
                        </View>
                    </Pressable>

                    {isFeatureInNav('splitBill') && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => router.push('/split-bill')}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Open split bills"
                        >
                            <Text style={styles.siriShortcutEmoji}>🧾</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>Split Bills</Text>
                                <Text style={styles.siriShortcutHint}>
                                    Split a dinner, rent, or trip across friends. Pay via bank transfer or mark cash.
                                </Text>
                            </View>
                        </Pressable>
                    )}

                    <Pressable
                        style={styles.siriShortcutCard}
                        onPress={() => router.push('/payment-methods' as any)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="How people pay you back"
                    >
                        <Text style={styles.siriShortcutEmoji}>💳</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>How people pay you</Text>
                            <Text style={styles.siriShortcutHint}>
                                Save your PayPal, Monzo, Revolut, Wise, Cash App or bank details so split-bill friends can settle up in one tap.
                            </Text>
                        </View>
                    </Pressable>

                    <Pressable
                        style={styles.siriShortcutCard}
                        onPress={() => router.push('/transaction-rules')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Manage categorisation rules"
                    >
                        <Text style={styles.siriShortcutEmoji}>🏷️</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>Categorisation Rules</Text>
                            <Text style={styles.siriShortcutHint}>
                                Auto-categorise new transactions by merchant. e.g. anything starting with "Starbucks" → Food.
                            </Text>
                        </View>
                    </Pressable>

                    <Pressable
                        style={styles.siriShortcutCard}
                        onPress={() => router.push('/obligations')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Manage bills and obligations"
                    >
                        <Text style={styles.siriShortcutEmoji}>📅</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>Bills & Obligations</Text>
                            <Text style={styles.siriShortcutHint}>
                                Track annual bills + auto-create sinking-fund pots so a £600 insurance hit never wrecks safe-to-spend.
                            </Text>
                        </View>
                    </Pressable>

                    {isFeatureAvailable('complaints') && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => router.push('/complaints' as any)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Open Complaint Assistant"
                        >
                            <Text style={styles.siriShortcutEmoji}>⚖️</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>{translateUiString('Complaint Assistant')}</Text>
                                <Text style={styles.siriShortcutHint}>
                                    {translateUiString("Describe what went wrong — we'll draft a formal complaint letter with your rights and escalation options.")}
                                </Text>
                            </View>
                        </Pressable>
                    )}

                    {isFeatureInNav('autoSave') && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => router.push('/auto-save' as any)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Open Auto-save & Round-ups"
                        >
                            <Text style={styles.siriShortcutEmoji}>🪙</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>{translateUiString('Auto-save & Round-ups')}</Text>
                                <Text style={styles.siriShortcutHint}>
                                    {tm('profile_autosave_hint')}
                                </Text>
                            </View>
                        </Pressable>
                    )}

                    {isFeatureAvailable('creditHealth') && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => router.push('/credit-health' as any)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Credit health — how to look after your credit score"
                        >
                            <Text style={styles.siriShortcutEmoji}>📈</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>{translateUiString('Credit health')}</Text>
                                <Text style={styles.siriShortcutHint}>
                                    {translateUiString('A plain plan for the score lenders actually look at')}
                                </Text>
                            </View>
                        </Pressable>
                    )}

                    {isFeatureAvailable('debtHelp') && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => {
                                Analytics.debtAdviceOpened();
                                router.push('/debt-help' as any);
                            }}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Free money support — free debt advice services"
                        >
                            <Text style={styles.siriShortcutEmoji}>🤝</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>{translateUiString('Free money support')}</Text>
                                <Text style={styles.siriShortcutHint}>
                                    Free, independent services if money feels tight. Not financial advice.
                                </Text>
                            </View>
                        </Pressable>
                    )}

                    {/* "Why STASH" (/compare) row removed in the cut-to-the-spine pass — route kept, no measured reach. */}

                    {isFeatureAvailable('tax') && regionResolved && isUk && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => router.push('/uk-tax')}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Open UK tax calculator"
                        >
                            <Text style={styles.siriShortcutEmoji}>🇬🇧</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>UK Tax Calculator</Text>
                                <Text style={styles.siriShortcutHint}>
                                    Estimate your take-home from gross income — Income Tax, NI, student loan, 2026/27 bands.
                                </Text>
                            </View>
                        </Pressable>
                    )}

                    {isFeatureAvailable('tax') && regionResolved && !isUk && (taxJurisdiction.kind === 'single' || taxJurisdiction.kind === 'europe') && (
                        <Pressable
                            style={styles.siriShortcutCard}
                            onPress={() => router.push('/region-tax')}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Open')} ${taxJurisdiction.model.name} ${translateUiString('tax calculator')}`}
                        >
                            <Text style={styles.siriShortcutEmoji}>{taxJurisdiction.model.flag}</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.siriShortcutTitle}>{taxJurisdiction.model.name} Tax Calculator</Text>
                                <Text style={styles.siriShortcutHint}>
                                    {taxJurisdiction.model.noPersonalIncomeTax
                                        ? `${taxJurisdiction.model.name} levies no personal income tax — see the official sources.`
                                        : `Estimate take-home from gross income — income tax, social contributions, ${taxJurisdiction.model.taxYearLabel} figures.`}
                                </Text>
                            </View>
                        </Pressable>
                    )}
                </CollapsibleCard>
                {/* /SECTION:MONEYTOOLS */}

                {/* SECTION:APPSETTINGS */}
                <CollapsibleCard
                    icon={<Settings2 size={18} color="#9CA3AF" />}
                    iconBg="#16202E"
                    title="App settings"
                    summary={`Shake-to-log ${shakeToLogEnabled ? 'on' : 'off'} · Face ID ${biometricLockEnabled ? 'on' : 'off'} · Siri`}
                    expanded={expandedCard === 'appsettings'}
                    onToggle={() => toggleCard('appsettings')}
                >
                    <View style={styles.toggleRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.toggleLabel}>Shake to Log Expense</Text>
                            <Text style={styles.toggleHint}>
                                Shake your phone to instantly log an expense. Turn off if you don't want notifications when moving your phone.
                            </Text>
                        </View>
                        <Switch
                            value={shakeToLogEnabled}
                            onValueChange={handleToggleShake}
                            trackColor={{ false: '#333333', true: '#10B981' }}
                            thumbColor={shakeToLogEnabled ? '#FFFFFF' : '#666666'}
                            accessible={true}
                            accessibilityRole="switch"
                            accessibilityLabel="Enable shake gesture to log expenses"
                        />
                    </View>

                    <View style={styles.toggleRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.toggleLabel}>Biometric Lock (Face ID / Touch ID)</Text>
                            <Text style={styles.toggleHint}>
                                Require Face ID or Touch ID to open Stash AI. Turn off if you'd rather skip the prompt on launch.
                            </Text>
                        </View>
                        <Switch
                            value={biometricLockEnabled}
                            onValueChange={handleToggleBiometric}
                            trackColor={{ false: '#333333', true: '#10B981' }}
                            thumbColor={biometricLockEnabled ? '#FFFFFF' : '#666666'}
                            accessible={true}
                            accessibilityRole="switch"
                            accessibilityLabel="Enable biometric lock"
                        />
                    </View>

                    <Pressable
                        style={styles.toggleRow}
                        onPress={handleCycleSolonMethod}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Solon flagged spending')}
                    >
                        <View style={{ flex: 1 }}>
                            <Text style={styles.toggleLabel}>Solon flagged spending</Text>
                            <Text style={styles.toggleHint}>
                                How a flagged purchase opens — ask each time, call Solon, or text Atlas.
                            </Text>
                        </View>
                        <Text style={styles.solonMethodValue}>
                            {solonMethod === 'ask' ? 'Ask each time' : solonMethod === 'call' ? 'Call Solon' : 'Text Atlas'}
                        </Text>
                    </Pressable>

                    <Pressable
                        style={styles.toggleRow}
                        onPress={handleCycleCoachIntensity}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={`${translateUiString(COACH_STYLE_ROW_TITLE)}: ${translateUiString(COACH_INTENSITY_LABEL[coachIntensity])}`}
                        accessibilityHint={translateUiString(COACH_STYLE_ROW_A11Y_HINT)}
                        accessibilityValue={{ text: translateUiString(COACH_INTENSITY_LABEL[coachIntensity]) }}
                    >
                        <View style={{ flex: 1 }}>
                            <Text style={styles.toggleLabel}>{COACH_STYLE_ROW_TITLE}</Text>
                            <Text style={styles.toggleHint}>
                                {COACH_STYLE_ROW_HINT}
                            </Text>
                        </View>
                        <Text style={styles.solonMethodValue}>
                            {COACH_INTENSITY_LABEL[coachIntensity]}
                        </Text>
                    </Pressable>

                    <Pressable
                        style={styles.siriShortcutCard}
                        onPress={() => setSiriSheetOpen(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Set up Siri Shortcut for Quick Expense or Quick Subscription"
                    >
                        <Text style={styles.siriShortcutEmoji}>🎙️</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>Siri Shortcuts</Text>
                            <Text style={styles.siriShortcutHint}>
                                Set up "Hey Siri, log expense" or "Hey Siri, add subscription" — works even when the app is closed.
                            </Text>
                        </View>
                    </Pressable>

                    <Pressable
                        style={styles.siriShortcutCard}
                        onPress={async () => {
                            if (!user?.id) return;
                            await resetAllNudges(user.id);
                            await resetWhatsNew();
                            // CoachMarks + first-run hero use device-local keys that
                            // resetAllNudges does not touch. Clear them so QA can
                            // replay the dashboard tour after a freeze or copy change.
                            await AsyncStorage.multiRemove([
                                `stash_coach_walkthrough_v1_${user.id}`,
                                `stash_dashboard_tutorial_v2_${user.id}`,
                            ]).catch(() => {});
                            Alert.alert(
                                'Tips reset',
                                'All in-app feature tips will show again the next time you visit those screens. Fully close and reopen the app to replay the dashboard tour.',
                            );
                        }}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Reset feature tips"
                    >
                        <Text style={styles.siriShortcutEmoji}>💡</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>Reset feature tips</Text>
                            <Text style={styles.siriShortcutHint}>
                                Show the dismissed in-app tips again — useful if you want to rediscover hidden features.
                            </Text>
                        </View>
                    </Pressable>

                    <Pressable
                        style={styles.siriShortcutCard}
                        onPress={() => setStashDoesTourVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="See what Stash can do"
                    >
                        <Sparkles size={28} color="#10B981" />
                        <View style={{ flex: 1 }}>
                            <Text style={styles.siriShortcutTitle}>See what Stash can do</Text>
                            <Text style={styles.siriShortcutHint}>
                                A quick tour of what Stash can do for you — tap any card to try it.
                            </Text>
                        </View>
                    </Pressable>
                </CollapsibleCard>
                {/* /SECTION:APPSETTINGS */}

                {/* SECTION:EXPORT */}
                <CollapsibleCard
                    icon={<Download size={18} color="#9CA3AF" />}
                    iconBg="#16202E"
                    title="Export & about"
                    summary="PDF export · feedback · privacy · terms"
                    expanded={expandedCard === 'export'}
                    onToggle={() => toggleCard('export')}
                >
                    <Text style={styles.sectionDescription}>
                        Download your transactions as a branded PDF report.
                    </Text>
                    <Pressable
                        style={styles.exportButton}
                        onPress={async () => {
                            const { isPro } = await getSubscriptionStatus();
                            if (!isPro) {
                                setProPaywallVisible(true);
                            } else {
                                setExportModalVisible(true);
                            }
                        }}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Export transactions as PDF"
                    >
                        <Download size={16} color="#000" />
                        <Text style={styles.exportButtonText}>Export Transactions</Text>
                    </Pressable>

                    {/* Feedback */}
                    <Pressable
                        style={styles.legalRow}
                        onPress={() => Linking.openURL(LEGAL_URLS.support)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Send feedback email to support@astraai.co.uk"
                    >
                        <MessageCircle size={16} color="#9CA3AF" />
                        <Text style={styles.legalText}>Got feedback? Email us</Text>
                        <ExternalLink size={14} color="#6B7280" />
                    </Pressable>
                    <View style={styles.legalDivider} />
                    <Pressable
                        style={styles.legalRow}
                        onPress={() => Linking.openURL(LEGAL_URLS.privacy)}
                        accessible={true}
                        accessibilityRole="link"
                        accessibilityLabel="Open privacy policy"
                    >
                        <Shield size={16} color="#9CA3AF" />
                        <Text style={styles.legalText}>Privacy Policy</Text>
                        <ExternalLink size={14} color="#6B7280" />
                    </Pressable>
                    <View style={styles.legalDivider} />
                    <Pressable
                        style={styles.legalRow}
                        onPress={() => Linking.openURL(LEGAL_URLS.terms)}
                        accessible={true}
                        accessibilityRole="link"
                        accessibilityLabel="Open terms of service"
                    >
                        <Shield size={16} color="#9CA3AF" />
                        <Text style={styles.legalText}>Terms of Service</Text>
                        <ExternalLink size={14} color="#6B7280" />
                    </Pressable>
                </CollapsibleCard>
                {/* /SECTION:EXPORT */}


                {/* Add Cash Modal */}
                <AddCashModal
                    visible={addCashModalVisible}
                    onClose={() => setAddCashModalVisible(false)}
                    currencySymbol={currencySymbol}
                    onSuccess={() => {
                        // Optional: refresh profile or dashboard data if needed
                        // But dashboard data is in another tab, it will refresh on focus usually
                    }}
                />


                {/* Pro Waitlist Modal */}
                {waitlistFeature && (
                    <ProWaitlistModal
                        visible={!!waitlistFeature}
                        onClose={() => setWaitlistFeature(null)}
                        feature={waitlistFeature}
                    />
                )}

                {/* Pro Paywall Modal */}
                <ProPaywallModal
                    visible={proPaywallVisible}
                    onClose={() => setProPaywallVisible(false)}
                />

                {/* Region Modal */}
                <Modal
                    visible={regionModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setRegionModalVisible(false)}
                >
                    <Pressable
                        style={styles.modalOverlay}
                        onPress={() => setRegionModalVisible(false)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Close modal"
                    >
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>{t('select_country')}</Text>
                            <FlatList
                                data={COUNTRIES}
                                keyExtractor={(item) => item.value}
                                renderItem={({ item }) => (
                                    <Pressable
                                        style={styles.modalOption}
                                        onPress={() => {
                                            setRegion(item.value);
                                            setCurrencyCode(item.currency.code);
                                            setCurrencySymbol(item.currency.symbol);
                                            setRegionModalVisible(false);
                                        }}
                                        accessible={true}
                                        accessibilityRole="button"
                                        accessibilityLabel={item.label}
                                    >
                                        <Text style={styles.modalOptionText}>{item.label}</Text>
                                        {region === item.value && <Check size={20} color="#10B981" />}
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

                {/* Currency Modal */}
                <Modal
                    visible={currencyModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setCurrencyModalVisible(false)}
                >
                    <Pressable
                        style={styles.modalOverlay}
                        onPress={() => setCurrencyModalVisible(false)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Close modal"
                    >
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>Select Currency</Text>
                            <FlatList
                                data={CURRENCY_LIST}
                                keyExtractor={(item) => item.code}
                                renderItem={({ item }) => (
                                    <Pressable
                                        style={styles.modalOption}
                                        onPress={() => handleSelectCurrency(item)}
                                        accessible={true}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${item.name} (${item.symbol})`}
                                    >
                                        <Text style={styles.modalOptionText}>{item.name} ({item.symbol})</Text>
                                        {currencyCode === item.code && <Check size={20} color="#10B981" />}
                                    </Pressable>
                                )}
                            />
                        </View>
                    </Pressable>
                </Modal>

                {/* Language Modal */}
                <Modal
                    visible={languageModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setLanguageModalVisible(false)}
                >
                    <Pressable
                        style={styles.modalOverlay}
                        onPress={() => setLanguageModalVisible(false)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Close modal"
                    >
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>{t('select_language')}</Text>
                            {/* Arabic included (2026-08-24): translations are complete and
                                device-resolved ar users already get them — hiding it from
                                the manual picker only punished explicit choice. Layout stays
                                LTR until the full I18nManager.forceRTL mirroring project. */}
                            <FlatList
                                data={LANGUAGES}
                                keyExtractor={(item) => item.code}
                                renderItem={({ item }) => (
                                    <Pressable
                                        style={styles.modalOption}
                                        onPress={async () => {
                                            setLanguageModalVisible(false);
                                            if (item.code !== language) {
                                                await setLanguage(item.code);
                                                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
                                            }
                                        }}
                                        accessible={true}
                                        accessibilityRole="button"
                                        accessibilityLabel={item.englishName}
                                    >
                                        <Text style={styles.modalOptionText}>{item.nativeName}  ·  {item.englishName}</Text>
                                        {language === item.code && <Check size={20} color="#10B981" />}
                                    </Pressable>
                                )}
                            />
                        </View>
                    </Pressable>
                </Modal>


                <ExportModal
                    visible={exportModalVisible}
                    onClose={() => setExportModalVisible(false)}
                    currencySymbol={currencySymbol}
                />

                <SiriShortcutSetupSheet
                    visible={siriSheetOpen}
                    onClose={() => setSiriSheetOpen(false)}
                />

                {/* "See what Stash can do" — manual replay of the evergreen capability
                    deck. Does NOT call markWhatsNewSeen: a manual viewing here must not
                    interfere with the per-version What's New gate in lib/whatsNew.ts. */}
                {/* Conditionally mounted: FeatureTourModal latches closedRef and
                    keeps its slide index for the life of the instance, so an
                    always-mounted copy becomes un-closable on the second open. */}
                {stashDoesTourVisible && (
                    <FeatureTourModal
                        visible
                        slides={stashDoesSlides}
                        onClose={() => setStashDoesTourVisible(false)}
                    />
                )}

                {/* Logout Section */}
                <View style={styles.logoutSection}>
                    <Pressable
                        style={[styles.logoutButton, loggingOut && styles.buttonDisabled]}
                        onPress={handleSignOut}
                        disabled={loggingOut}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Sign out"
                    >
                        {loggingOut ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.logoutButtonText}>Sign Out</Text>
                        )}
                    </Pressable>
                </View>

                {/* Delete Account Section */}
                <View style={styles.deleteAccountSection}>
                    <Pressable
                        style={[styles.deleteAccountButton, deletingAccount && styles.buttonDisabled]}
                        onPress={handleDeleteAccount}
                        disabled={deletingAccount}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Delete account permanently"
                    >
                        {deletingAccount ? (
                            <ActivityIndicator color="#EF4444" />
                        ) : (
                            <Text style={styles.deleteAccountButtonText}>Delete Account</Text>
                        )}
                    </Pressable>
                </View>

                {/* Account deletion exit survey — final, optional step before the
                    irreversible delete. "Delete account" proceeds; "Cancel" backs out. */}
                <ExitSurveyModal
                    visible={deleteSurveyVisible}
                    title="Before you go"
                    subtitle="What's the main reason you're deleting your account? This is optional and helps us improve."
                    reasons={ACCOUNT_DELETE_REASONS}
                    primaryLabel="Delete account"
                    primaryDestructive
                    dismissLabel="Cancel"
                    onReasonSubmitted={recordDeleteSurveyOnce}
                    resolveSaveStep={resolveDeleteSave}
                    onSaveAction={handleDeleteSaveAction}
                    onSubmit={(result) => {
                        setDeleteSurveyVisible(false);
                        performAccountDeletion(result);
                    }}
                    onDismiss={() => setDeleteSurveyVisible(false)}
                />

                {/* Dev-only diagnostics. Hidden in production builds entirely. */}
                {__DEV__ && (
                    <View style={{ marginTop: 24, marginHorizontal: 16, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#334155', backgroundColor: '#1E293B' }}>
                        <Text style={{ color: '#9CA3AF', fontSize: 11, marginBottom: 8, letterSpacing: 0.5 }}>DEV DIAGNOSTICS</Text>
                        <Pressable
                            onPress={async () => {
                                const { verifySentryNow } = await import('../../lib/sentryDebug');
                                const result = await verifySentryNow();
                                Alert.alert(
                                    result.sent ? 'Sentry event sent' : 'Sentry verification result',
                                    `${result.detail}\n\nEvent ID: ${result.eventId ?? '—'}`,
                                );
                            }}
                            style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#10B98122', borderWidth: 1, borderColor: '#10B98166' }}
                            accessibilityRole="button"
                            accessibilityLabel="Send Sentry test event"
                        >
                            <Text style={{ color: '#10B981', fontSize: 13, fontWeight: '600', textAlign: 'center' }}>Send Sentry test event</Text>
                        </Pressable>
                    </View>
                )}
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
                                    {payDay === item && <Check size={20} color="#10B981" />}
                                </Pressable>
                            )}
                        />
                    </View>
                </Pressable>
            </Modal>

            <ChangeUsernameSheet
                visible={usernameSheetVisible}
                onClose={() => setUsernameSheetVisible(false)}
                currentUsername={username}
                cooldownUnlocksAt={cooldownUnlocksAt}
            />

            <ChangeNicknameSheet
                visible={nicknameSheetVisible}
                onClose={() => setNicknameSheetVisible(false)}
                currentNickname={nickname}
                cooldownUnlocksAt={nicknameCooldownUnlocksAt}
            />

            <ShareProfileSheet
                visible={shareSheetVisible}
                onClose={() => setShareSheetVisible(false)}
                data={shareCardData}
                username={username}
                nickname={nickname}
            />

            <ReferralGrantedHost />

        </KeyboardAvoidingView>
    );
}

const profileStyles = StyleSheet.create({
    pageTitle: {
        marginTop: 16,
        marginBottom: 16,
    },
    // Identity card — always-expanded horizontal row.
    identityCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 18,
        padding: 16,
        marginBottom: 12,
    },
    // Personal-details quick-access row — same visual family as identityCard
    // (it sits directly beneath it, above Achievements).
    personalDetailsCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 18,
        paddingVertical: 12,
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    personalDetailsIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    personalDetailsEmoji: {
        fontSize: 20,
    },
    personalDetailsTitle: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    personalDetailsHint: {
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    identityNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
    },
    identityName: {
        flexShrink: 1,
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    identityHandleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 3,
    },
    identityHandle: {
        fontSize: 13.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    identityHandleDot: {
        fontSize: 13.5,
        color: '#6B7280',
    },
    identityHandleFaint: {
        color: '#6B7280',
        fontStyle: 'italic',
    },
    identityEmail: {
        fontSize: 12.5,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 3,
    },
    shareIconBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#16202E',
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    // Mini badge strip inside the collapsed Achievements card.
    miniBadgeRow: {
        flexDirection: 'row',
        gap: 7,
        marginTop: 13,
    },
    miniBadge: {
        width: 30,
        height: 30,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
    },
    miniBadgeOn: {
        backgroundColor: 'rgba(255, 215, 0, 0.14)',
        borderColor: 'rgba(255, 215, 0, 0.45)',
    },
    miniBadgeOff: {
        backgroundColor: '#16202E',
        borderColor: '#374151',
    },
    miniBadgeEmoji: {
        fontSize: 13,
    },
    // Found money — action row card with an amber "Add" tag.
    foundMoneyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
    },
    foundMoneyAdd: {
        color: '#FBBF24',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginRight: 2,
    },
    // Income card internals.
    summaryAccent: {
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    incomeFieldRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 20,
    },
    nextPaydayFreq: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    nextPaydayAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'JetBrainsMono_700Bold',
        marginTop: 2,
    },
    anchorPickerDone: {
        alignSelf: 'center',
        paddingVertical: 8,
        paddingHorizontal: 20,
        borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.13)',
    },
    anchorPickerDoneText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
});

const styles = StyleSheet.create({
    inviteCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        marginHorizontal: 16,
        marginBottom: 16,
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    inviteIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
    },
    inviteTitle: { color: '#F9FAFB', fontSize: 15, fontWeight: '700' },
    inviteSubtitle: { color: '#9CA3AF', fontSize: 12.5, marginTop: 3, lineHeight: 17 },
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    title: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    // Icon + title header used by every section so they all read the same.
    sectionDescription: {
        fontSize: 14,
        color: '#9CA3AF',
        marginBottom: 24,
        fontFamily: 'Inter_400Regular',
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginBottom: 8,
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    saveButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    saveButtonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    exportButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginTop: 4,
    },
    exportButtonText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    legalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 14,
    },
    legalText: {
        flex: 1,
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    legalDivider: {
        height: 1,
        backgroundColor: '#1F2937',
    },
    logoutSection: {
        marginTop: 16,
    },
    logoutButton: {
        backgroundColor: '#1E293B',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#334155',
    },
    logoutButtonText: {
        color: '#94A3B8',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    deleteAccountSection: {
        marginTop: 32,
        paddingTop: 24,
        borderTopWidth: 1,
        borderTopColor: '#1F2937',
    },
    deleteAccountButton: {
        backgroundColor: 'transparent',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#EF4444',
    },
    deleteAccountButtonText: {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    dropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: '#222222',
    },
    dropdownText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    dropdownPlaceholder: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    payDaySheetOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        justifyContent: 'flex-end',
    },
    payDaySheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        paddingTop: 12,
        maxHeight: '60%',
    },
    payDaySheetHandle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#374151',
        alignSelf: 'center',
        marginBottom: 16,
    },
    modalContent: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        width: '100%',
        maxHeight: '60%',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    modalOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#374151',
    },
    modalOptionText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    scrollContainer: {
        flex: 1,
    },
    gotPaidBtn: {
        backgroundColor: '#10B981',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 12,
        marginBottom: 4,
    },
    gotPaidBtnText: {
        color: '#000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    gotPaidBtnHint: {
        color: '#064E3B',
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
        marginTop: 1,
    },
    // Segmented control (Concept C) — one pill container, emerald active segment.
    frequencyRow: {
        flexDirection: 'row',
        gap: 3,
        backgroundColor: '#16202E',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 12,
        padding: 4,
    },
    frequencyBtn: {
        flex: 1,
        paddingVertical: 8,
        paddingHorizontal: 2,
        borderRadius: 9,
        alignItems: 'center',
    },
    frequencyBtnActive: {
        backgroundColor: '#10B981',
    },
    frequencyBtnText: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    frequencyBtnTextActive: {
        color: '#04140D',
        fontWeight: '700',
    },
    normalizedPreview: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 10,
        padding: 14,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#222222',
    },
    normalizedLabel: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    normalizedValue: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'JetBrainsMono_700Bold',
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#222222',
    },
    toggleRowFlushBottom: {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        marginBottom: 0,
    },
    toggleLabel: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 2,
    },
    toggleHint: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    // Cycling value on the Solon contact-method row (Ask each time / Call
    // Solon / Text Atlas) — sits where the row's Switch would be.
    solonMethodValue: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 12,
    },
    // ── OS notification-permission banner (push-notif-batch U3b) ──────────
    // One compact row — only rendered when permission isn't granted, so it
    // adds no chrome for the common case.
    notifStatusBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.3)',
    },
    notifStatusBannerTextWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    notifStatusBannerText: {
        fontSize: 12,
        color: '#F59E0B',
        fontFamily: 'Inter_500Medium',
        flexShrink: 1,
    },
    notifStatusBannerButton: {
        backgroundColor: '#F59E0B',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 14,
    },
    notifStatusBannerButtonText: {
        fontSize: 12,
        color: '#111827',
        fontFamily: 'Inter_700Bold',
    },
    nextPaydayCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#10B98133',
    },
    nextPaydayLabel: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 2,
    },
    nextPaydayDate: {
        fontSize: 15,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // ── Stash Pro Upsell Card ──────────────────────────────────────────
    proCard: {
        borderRadius: 20,
        padding: 24,
        marginBottom: 24,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    proCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 16,
    },
    proCardCrown: {
        fontSize: 24,
    },
    proCardTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.5,
    },
    cancelSubRow: {
        alignItems: 'center',
        paddingVertical: 10,
        marginTop: -4,
        marginBottom: 4,
    },
    cancelSubText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        textDecorationLine: 'underline',
    },
    proCardBody: {
        fontSize: 15,
        color: '#D1D5DB',
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
        marginBottom: 20,
    },
    proFeatureList: {
        gap: 14,
        marginBottom: 24,
    },
    proFeatureItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    proCheckCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    proFeatureText: {
        fontSize: 15,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    proSubscribeBtn: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 18,
        alignItems: 'center',
    },
    proSubscribeBtnText: {
        fontSize: 17,
        fontWeight: '800',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.3,
    },
    manageSubBtn: {
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.15)',
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 10,
    },
    manageSubBtnText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },

    // Siri Shortcut helper card
    siriShortcutCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 16,
        marginTop: 8,
        borderWidth: 1,
        borderColor: '#10B98133',
    },
    siriShortcutEmoji: {
        fontSize: 32,
    },
    siriShortcutTitle: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginBottom: 2,
    },
    siriShortcutHint: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 15,
    },

    notificationSubCard: {
        backgroundColor: '#111827',
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderColor: '#222222',
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 16,
        marginBottom: 20,
        marginTop: -1,
    },
    notificationLeadCaption: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginBottom: 12,
    },
    cardLeadChipScroll: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingRight: 4,
    },
    cardLeadChip: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
    },
    cardLeadChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    cardLeadChipText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#D1D5DB',
        fontFamily: 'Inter_600SemiBold',
    },
    cardLeadChipTextSelected: {
        color: '#000000',
    },
    inlineErrorToast: {
        marginTop: 12,
        backgroundColor: 'rgba(239, 68, 68, 0.12)',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.35)',
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    inlineErrorToastText: {
        fontSize: 13,
        color: '#FCA5A5',
        fontFamily: 'Inter_400Regular',
    },
});
