import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
// Profile tab — one flat ledger, no accordion.
//
// Redesign 2026-09-07 (docs/design canvas "Stash Profile"): the tab is an
// index of label-left / value-right rows in the dashboard wallet card's
// vocabulary (#1F2937 card, r16, no border, 52px rows, hairline dividers).
// Every editor that used to expand in place now lives on its own pushed
// screen under app/profile/*: income, notifications, app-security,
// achievements. Region / currency / language pick from a sheet and save on
// selection — there is no Save button on this screen.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, DeviceEventEmitter, FlatList, InteractionManager, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ScreenOverlay } from '../../components/ScreenOverlay';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { ExportModal } from '../../components/ExportModal';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import AvatarPicker from '../../components/AvatarPicker';
import { ProBadge } from '../../components/ProBadge';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { ExitSurveyModal, type ExitSurveyResult, type ExitSurveySaveAction } from '../../components/ExitSurveyModal';
import { ReferralGrantedHost } from '../../components/referral/ReferralGrantedHost';
import { resolveDeleteSaveStep, SAVE_ACTION_SIGN_OUT, SAVE_ACTION_SUPPORT, type SaveStepSpec } from '../../lib/retentionOffers';
import { isFeatureInNav } from '../../lib/featureGates';
import { ACCOUNT_DELETE_REASONS } from '../../lib/exitSurveyReasons';
import { recordExitSurvey } from '../../lib/exitSurvey';
import { useAuth } from '../../context/AuthContext';
import { useAccess } from '../../context/accessValue';
import { useProStatus } from '../../context/ProStatusContext';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { formatAccessDay } from '../../lib/access/accessPolicy';
import { showStashBotEntry } from '../../lib/stashBot/access';
import { PROFILE_SUMMARY_TILE } from '../../lib/screenSeedKeys';
import { peekCachedTile, setCachedTile } from '../../lib/tileCache';
import { STASH_PET_DEMO } from '../../lib/stashPet/demoServer';
import { useCurrency } from '../../context/CurrencyContext';
import { useAchievements } from '../../hooks/useAchievements';
import { useWideLayout, WIDE_MIN_WIDTH } from '../../hooks/useWideLayout';
import { parseFunctionInvokeError } from '../../lib/functionErrors';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import { supabase } from '../../lib/supabase';
import {
    calculateNextPayday,
    getOrdinalSuffix,
    isIrregularFrequency,
    toAppPayFrequency,
    type PayFrequency,
} from '../../utils/paydayLogic';
import { parseStoredDate } from '../../utils/payCycle';
import { getSubscriptionStatus, resetProSyncState } from '../../lib/subscription';
import { getNotificationStatus, registerPushToken } from '../../lib/notificationService';
import { isHourlyPayType } from '../../lib/hourlyPay';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { profileHeaderName } from '../../lib/preferredName';
import { fetchMemorySettings, subscribeMemoriesChanged } from '../../lib/atlasMemory';
import { Analytics } from '../../lib/analytics';
import { noteIdentityResetCause } from '../../lib/analyticsContext';
import { errorCode, safeEmit } from '../../lib/analyticsPolicy';
import { useSolonCharacter } from '../../hooks/useSolonCharacter';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { friendsRequestsCopy } from '../../components/friends/friendsCopy';
import { friendsRoute } from '../../lib/friendsTracking';
import { SOLON_CHARACTER_META, SOLON_CHARACTER_ROW_A11Y_HINT, SOLON_CHARACTER_ROW_TITLE } from '../../lib/solonCharacter';
import { SolonCharacterPickerSheet } from '@/components/SolonCharacterPicker';
import { NEEDS_ATTENTION_ROUTE } from '../../lib/navigation';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../../lib/offlineEvents';
import { getDeadLetterCount, measureOfflineDiscard } from '../../lib/offlineQueue';
import { guardedSignOut } from '../../lib/safeSignOut';
import {
    COACH_INTENSITY_LABEL,
    COACH_STYLE_ROW_A11Y_HINT,
    COACH_STYLE_ROW_TITLE,
    type CoachIntensityChoice,
} from '../../lib/coachIntensity';
import { useCoachIntensity } from '../../hooks/useCoachIntensity';
import { CoachStylePrompt } from '../../components/CoachStylePrompt';
import { LEGAL_URLS } from '../../constants/Legal';
import { CURRENCY_LIST, COUNTRIES, countryByValue, formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { LANGUAGES, getLanguage } from '../../constants/i18n/languages';
import { THEMES, themesAvailable, useAppTheme } from '../../lib/theme/appTheme';
import { useLanguage } from '../../context/LanguageContext';

const C = {
    screen: '#111827',
    card: '#1F2937',
    divider: '#374151',
    text: '#F9FAFB',
    label: '#9CA3AF',
    faint: '#6B7280',
    fainter: '#4B5563',
    accent: '#10B981',
    accentWash: 'rgba(16,185,129,0.13)',
    danger: '#EF4444',
    signOut: '#94A3B8',
} as const;

// ── Ledger primitives ──────────────────────────────────────────────────────
// Sibling of components/BalanceHeader.tsx's walletCard/walletRow. Kept local:
// the profile is the first screen to use the vocabulary for settings.

function Section({ title }: { title: string }) {
    return <Text style={styles.sectionTitle}>{title}</Text>;
}

function Card({ children }: { children: React.ReactNode }) {
    return <View style={styles.card}>{children}</View>;
}

type RowProps = {
    label: string;
    /** Right-hand figure. Rendered as user data (never translated). */
    value?: string | null;
    /** Trailing word after a mono figure, e.g. "a month". Translated. */
    valueSuffix?: string;
    /** Money figure → JetBrains Mono, like the wallet card. */
    mono?: boolean;
    /** Push / open something. Adds the chevron. */
    onPress?: () => void;
    /** Custom right-hand control (a Switch, a text button). */
    right?: React.ReactNode;
    last?: boolean;
    disabled?: boolean;
    accessibilityLabel?: string;
    accessibilityHint?: string;
    testID?: string;
};

function Row({ label, value, valueSuffix, mono, onPress, right, last, disabled, accessibilityLabel, accessibilityHint, testID }: RowProps) {
    const body = (
        <>
            {/* Labels are a word or two and never shrink; the value wraps to a second line instead,
                so at large text sizes neither reads "Stash…" / "Split bills & share go…". */}
            <Text style={styles.rowLabel} numberOfLines={2}>{label}</Text>
            <View style={styles.rowFigure}>
                {right}
                {value ? (
                    <Text style={[styles.rowValue, mono && styles.rowValueMono]} numberOfLines={2} translate={false}>{value}</Text>
                ) : null}
                {valueSuffix ? <Text style={styles.rowSuffix}>{valueSuffix}</Text> : null}
                {onPress ? <ChevronRight size={18} color={C.faint} strokeWidth={2.5} /> : null}
            </View>
        </>
    );
    const rowStyle = [styles.row, !last && styles.rowDivider];
    if (!onPress) {
        return <View style={rowStyle} testID={testID}>{body}</View>;
    }
    return (
        <Pressable
            style={({ pressed }) => [rowStyle, pressed && { opacity: 0.7 }]}
            onPress={onPress}
            disabled={disabled}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityHint={accessibilityHint}
            accessibilityValue={value ? { text: value } : undefined}
            testID={testID}
        >
            {body}
        </Pressable>
    );
}

// A fact on the profile card: small label over its value, chevron when it opens something.
type FactProps = {
    label: string;
    /** Rendered as user data (never translated) — pass it through translateUiString. */
    value?: string | null;
    right?: React.ReactNode;
    /** The plan reads in the accent when it's Pro. */
    accent?: boolean;
    onPress?: () => void;
    last?: boolean;
    accessibilityLabel?: string;
    testID?: string;
};

function Fact({ label, value, right, accent, onPress, last, accessibilityLabel, testID }: FactProps) {
    const body = (
        <>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.factLabel} numberOfLines={1}>{label}</Text>
                {value ? <Text style={[styles.factValue, accent && { color: C.accent }]} numberOfLines={2} translate={false}>{value}</Text> : null}
            </View>
            {right}
            {onPress ? <ChevronRight size={16} color={C.faint} strokeWidth={2.5} /> : null}
        </>
    );
    const style = [styles.fact, !last && styles.rowDivider];
    if (!onPress) return <View style={style} testID={testID}>{body}</View>;
    return (
        <Pressable
            style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
            onPress={onPress}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityValue={value ? { text: value } : undefined}
            testID={testID}
        >
            {body}
        </Pressable>
    );
}

// ── Screen ─────────────────────────────────────────────────────────────────

/** The profile columns this screen shows, as last read. */
type ProfileSummary = {
    region: string;
    currencyCode: string;
    currencySymbol: string;
    incomeHourly: boolean;
    incomeAmount: number | null;
    payFrequency?: PayFrequency;
    payDay?: number;
    nextPayday: string | null;
    workingDaysOnly?: boolean;
};

export default function Profile() {
    const memoLanguage = useUiLanguage();
    const { user, username, nickname, avatarUrl, isVerified, signOut } = useAuth();
    // Unfolded foldable or iPad: the profile card gets its own column beside the list.
    // A phone keeps the list it always had (owner, 27 Oct 2026).
    const wide = useWideLayout(WIDE_MIN_WIDTH);
    const { viewerIsPro, proStatusLoading, proHint } = useProStatus();
    // Free Pro (the 14-day pilot): a member sees "Free Pro until <date>" here instead of a
    // plan they never bought, and a free way to take their records with them (P9).
    const access = useAccess();
    const freeProGrant = access.enabled && (access.phase === 'active' || access.phase === 'ending_soon') ? access.grant : null;
    const pilotMember = access.enabled && (access.phase === 'active' || access.phase === 'ending_soon' || access.phase === 'expired' || access.phase === 'not_started');
    const { setCurrency: setCurrencyContext } = useCurrency();
    const { language, setLanguage, t } = useLanguage();
    const appTheme = useAppTheme();
    const { achievements } = useAchievements(user?.id);
    const router = useRouter();

    // What this screen last showed (lib/screenSeeds.ts): the first paint is the real
    // figures, not defaults that change and move the rows under them once the read lands.
    const [seed] = useState(() => peekCachedTile<ProfileSummary>(PROFILE_SUMMARY_TILE, user?.id)?.data ?? null);
    // No figures yet: the rows stay blank rather than show a default as if it were theirs.
    const [summaryKnown, setSummaryKnown] = useState(!!seed);

    // Income summary — read-only here; edited on /profile/income.
    const [incomeAmount, setIncomeAmount] = useState<number | null>(seed?.incomeAmount ?? null);
    const [incomeHourly, setIncomeHourly] = useState(seed?.incomeHourly ?? false);
    const [payFrequency, setPayFrequency] = useState<PayFrequency>(seed?.payFrequency ?? 'monthly');
    const [payDay, setPayDay] = useState(seed?.payDay ?? 25);
    const [anchorPayday, setAnchorPayday] = useState<Date | null>(() => parseStoredDate(seed?.nextPayday ?? null));
    const [workingDaysOnly, setWorkingDaysOnly] = useState(seed?.workingDaysOnly ?? false);

    // Regional
    const [region, setRegion] = useState(seed?.region ?? '');
    const [currencyCode, setCurrencyCode] = useState(seed?.currencyCode ?? '');
    const [currencySymbol, setCurrencySymbol] = useState(seed?.currencySymbol ?? '$');
    const [regionModalVisible, setRegionModalVisible] = useState(false);
    const [currencyModalVisible, setCurrencyModalVisible] = useState(false);
    const [languageModalVisible, setLanguageModalVisible] = useState(false);
    const [savingRegional, setSavingRegional] = useState(false);

    // Solon's style (Gentle / Balanced / Roast me) — shared with the dashboard
    // card and the Solon chat sheet via hooks/useCoachIntensity. The row opens
    // the card; it never cycles.
    const { level: coachLevel, loaded: coachLoaded, saving: coachSaving, setLevel: setCoachLevel } = useCoachIntensity(user?.id);
    const [stylePickerVisible, setStylePickerVisible] = useState(false);
    // Solon character — shared with the chat header, Roast Me sheet and call
    // screen via the single in-memory store (hooks/useSolonCharacter.ts).
    const { character: solonCharacter, setCharacter: setSolonCharacter } = useSolonCharacter(user?.id);
    const { count: pendingFriendRequests } = usePendingFriendRequestCount();
    const [characterPickerVisible, setCharacterPickerVisible] = useState(false);
    const [osNotifStatus, setOsNotifStatus] = useState<'granted' | 'denied' | 'undetermined' | null>(null);
    const [referralCount, setReferralCount] = useState<number | null>(null);
    // Atlas memory on/off for the Preferences row. null = unknown (not loaded or
    // the read failed): the row then shows no value rather than a wrong "Off".
    const [atlasMemoryOn, setAtlasMemoryOn] = useState<boolean | null>(null);
    const lastTokenRegisterAtRef = useRef(0);

    const [exportModalVisible, setExportModalVisible] = useState(false);
    const [proPaywallVisible, setProPaywallVisible] = useState(false);
    // What opened the paywall (the Export gate or the Plan row), for the paywall funnel.
    const [proPaywallTrigger, setProPaywallTrigger] = useState('profile_plan');
    const [loggingOut, setLoggingOut] = useState(false);
    const [deletingAccount, setDeletingAccount] = useState(false);
    const [deleteSurveyVisible, setDeleteSurveyVisible] = useState(false);
    const [parkedCount, setParkedCount] = useState(0);

    // Re-read on every focus: the pushed editors write these columns.
    // Atlas memory on/off, re-read on focus and whenever memory changes. A failed
    // read leaves the value unknown (row shows no value), never a guessed "Off".
    useFocusEffect(useCallback(() => {
        let live = true;
        const read = () => {
            void fetchMemorySettings()
                .then((settings) => { if (live) setAtlasMemoryOn(settings.enabled === true); })
                .catch(() => { /* leave the last known value */ });
        };
        read();
        const unsubscribe = subscribeMemoriesChanged(read);
        return () => { live = false; unsubscribe(); };
    }, []));

    useFocusEffect(useCallback(() => {
        let cancelled = false;
        async function fetchProfile() {
            if (!user) return;
            const { data } = await supabase
                .from('profiles')
                .select('region, currency_code, currency_symbol, income_amount, pay_frequency, pay_day, working_days_only, next_payday, income_pay_type, hourly_rate')
                .eq('id', user.id)
                .single();
            if (cancelled) return;
            // Stay unknown on a failed read: setting it here would show "Add your
            // income" and the default "monthly on the 25th" as if they were the user's.
            if (data) {
                setSummaryKnown(true);
                const d = data as any;
                setRegion(d.region || '');
                setCurrencyCode(d.currency_code || '');
                setCurrencySymbol(d.currency_symbol || '$');
                const hourly = isHourlyPayType(d.income_pay_type);
                setIncomeHourly(hourly);
                const raw = hourly ? d.hourly_rate : d.income_amount;
                const amount = typeof raw === 'number' && raw > 0 ? raw : null;
                setIncomeAmount(amount);
                const frequency = d.pay_frequency ? toAppPayFrequency(d.pay_frequency) : null;
                setPayFrequency(frequency ?? 'monthly');
                setPayDay(d.pay_day || 25);
                const nextPaydayRaw = d.next_payday ? String(d.next_payday) : null;
                setAnchorPayday(parseStoredDate(nextPaydayRaw));
                setWorkingDaysOnly(!!d.working_days_only);
                setCachedTile<ProfileSummary>(PROFILE_SUMMARY_TILE, user.id, {
                    region: d.region || '',
                    currencyCode: d.currency_code || '',
                    currencySymbol: d.currency_symbol || '$',
                    incomeHourly: hourly,
                    incomeAmount: amount,
                    payFrequency: frequency ?? undefined,
                    payDay: d.pay_day || undefined,
                    nextPayday: nextPaydayRaw,
                    workingDaysOnly: d.working_days_only === null ? undefined : !!d.working_days_only,
                });
            }
        }
        void fetchProfile();
        void getNotificationStatus().then((status) => {
            if (cancelled) return;
            setOsNotifStatus(status);
            // Push-token self-heal: a user who enabled permission from iOS
            // Settings (bypassing our in-app flows) would otherwise never get a
            // token written. Throttled to once an hour per session — the
            // Notifications screen's own "Turn on" path stays unthrottled.
            if (status === 'granted' && user?.id && Date.now() - lastTokenRegisterAtRef.current > 60 * 60 * 1000) {
                lastTokenRegisterAtRef.current = Date.now();
                registerPushToken(user.id).catch(() => {});
            }
        });
        void supabase.rpc('count_my_referrals').then(({ data, error }) => {
            if (!cancelled && !error && typeof data === 'number') setReferralCount(data);
        });
        return () => { cancelled = true; };
    }, [user]));

    useFocusEffect(useCallback(() => {
        let cancelled = false;
        const refreshParked = () => {
            void getDeadLetterCount().then((n) => {
                if (!cancelled) setParkedCount(n);
            });
        };
        refreshParked();
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, refreshParked);
        return () => {
            cancelled = true;
            sub.remove();
        };
    }, []));

    // ── Derived values ──
    const isShortCycle = payFrequency === 'weekly' || payFrequency === 'biweekly';
    const isIrregular = isIrregularFrequency(payFrequency);
    const nextPayday = useMemo(() => {
        if (isIrregular) return null;
        if (isShortCycle && anchorPayday) {
            const step = payFrequency === 'weekly' ? 7 : 14;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const d = new Date(anchorPayday.getFullYear(), anchorPayday.getMonth(), anchorPayday.getDate());
            while (d < today) d.setDate(d.getDate() + step);
            return d;
        }
        // Weekends only, no device-calendar holidays: same rule as getPayCycle and
        // the income processor (a holiday-shifted date matches no nominal month).
        return calculateNextPayday(payDay, workingDaysOnly);
    }, [isIrregular, isShortCycle, anchorPayday, payFrequency, payDay, workingDaysOnly]);

    const nextPaydayLabel = useMemo(() => {
        if (!nextPayday) return null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const days = Math.round((nextPayday.getTime() - today.getTime()) / 86_400_000);
        if (days <= 0) return translateUiString('Today', memoLanguage);
        if (days === 1) return translateUiString('Tomorrow', memoLanguage);
        return translateUiString('In {n} days', memoLanguage).replace('{n}', String(days));
    }, [nextPayday, memoLanguage]);

    const incomeValue = incomeAmount != null && currencyCode
        ? formatMoney(incomeAmount, currencyCode as CurrencyCode)
        : null;
    const incomeSuffix = incomeValue
        ? incomeHourly
            ? 'an hour'
            : payFrequency === 'weekly'
                ? 'a week'
                : payFrequency === 'biweekly'
                    ? 'every 2 weeks'
                    // Irregular income is stored as a monthly planning estimate
                    // (see income.tsx save), so it reads as a monthly figure too.
                    : 'a month'
        : undefined;

    const payDayValue = !summaryKnown ? null : isIrregular
        ? translateUiString('Irregular')
        : isShortCycle
            ? (nextPayday
                ? translateUiString('Every {weekday}').replace('{weekday}', nextPayday.toLocaleDateString(undefined, { weekday: 'long' }))
                : translateUiString('Not set'))
            : translateUiString('{day} of the month').replace('{day}', getOrdinalSuffix(payDay));

    const countryLabel = countryByValue(region)?.label ?? null;
    const languageLabel = getLanguage(language).nativeName;
    const notificationsValue = osNotifStatus === null
        ? null
        : osNotifStatus === 'granted' ? translateUiString('On') : translateUiString('Off');

    const unlockedCount = useMemo(() => achievements.filter((a) => a.unlocked).length, [achievements]);
    // Preferred name, else @username, else neutral copy: never the email.
    const headerName = profileHeaderName({ nickname, full_name: user?.user_metadata?.full_name, username });
    const displayName = headerName ?? translateUiString('Add your name');

    // ── Regional: save on selection (replaces the old Save button) ──
    const persistRegional = async (nextRegion: string, code: string, symbol: string) => {
        if (!user || !nextRegion || !code) return;
        // Optimistic; reverted on failure so the screen never shows a pair
        // that isn't what the server holds.
        const previous = { region, currencyCode, currencySymbol };
        setRegion(nextRegion);
        setCurrencyCode(code);
        setCurrencySymbol(symbol);
        setSavingRegional(true);
        try {
            // ONE combined write: setCurrencyContext reads the OLD currency first
            // (so the convert-balances offer still fires when the currency actually
            // changed), then persists currency + the COUNTRY's region_code + the
            // display region, and re-resolves the region tax card.
            const selected = countryByValue(nextRegion);
            const switched = await setCurrencyContext(code as CurrencyCode, { regionCode: selected?.code, region: nextRegion });
            if (!switched) {
                // Nothing changed, and setCurrencyContext has already said why.
                setRegion(previous.region);
                setCurrencyCode(previous.currencyCode);
                setCurrencySymbol(previous.currencySymbol);
                return;
            }
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {
            setRegion(previous.region);
            setCurrencyCode(previous.currencyCode);
            setCurrencySymbol(previous.currencySymbol);
            Alert.alert(translateUiString('Error'), translateUiString('An unexpected error occurred'));
        } finally {
            setSavingRegional(false);
        }
    };

    // ── Solon's style: the row opens the card; picking a row saves and closes ──
    const handleStyleChoose = async (level: CoachIntensityChoice) => {
        Haptics.selectionAsync().catch(() => {});
        // The hook writes, tracks and alerts on failure; on failure the card
        // stays open (value rolled back) so they can try again. The card locks
        // its rows while `saving`, so `ok` means this level is stored.
        const ok = await setCoachLevel(level, 'settings');
        if (!ok) return;
        setStylePickerVisible(false);
        AccessibilityInfo.announceForAccessibility(translateUiString(COACH_INTENSITY_LABEL[level]));
    };

    // Free in every access state, including after the free days (P04, A20, B14).
    const handleExportRecords = async () => {
        if (!user?.id) return;
        // Loaded when asked for: the file and sharing modules are only needed here, not on every Profile open.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { exportTransactionsCsv } = require('../../lib/access/exportRecords') as typeof import('../../lib/access/exportRecords');
        const outcome = await exportTransactionsCsv(user.id);
        emitAccessEvent('access_export_result', { outcome, phase: access.phase });
        if (outcome === 'empty') Alert.alert(translateUiString('There are no transactions to export yet.'));
        else if (outcome === 'error' || outcome === 'unavailable') Alert.alert(translateUiString("The export couldn't be created. Please try again."));
    };

    const handleExport = async () => {
        const { isPro } = await getSubscriptionStatus();
        if (!isPro) {
            setProPaywallTrigger('export');
            setProPaywallVisible(true);
        } else {
            setExportModalVisible(true);
        }
    };

    // ── Sign out ──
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

    const _doSignOut = async (surface: 'profile' | 'delete_save_step' = 'profile') => {
        setLoggingOut(true);
        try {
            // Syncs the offline queue first and asks before discarding what
            // will not sync; storage is cleared only after the sign-out worked.
            // AuthContext.signOut sends sign_out{surface, clears_local_data}, notes
            // the reset cause, and handles RevenueCat and notifications.
            const outcome = await guardedSignOut({
                signOut: () => signOut({ surface, clearsLocalData: true }),
                userId: user?.id ?? null,
            });
            if (outcome === 'failed') {
                Alert.alert('Something went wrong', 'Sign out failed. Please try again.');
            }
            if (outcome !== 'signed_out') setLoggingOut(false);
            // AuthContext will handle the redirect
        } catch {
            Alert.alert('Error', 'An unexpected error occurred');
            setLoggingOut(false);
        }
    };

    // ── Delete account (unchanged flow: intent → typed confirm → survey → server) ──
    const deleteSurveyPromiseRef = useRef<Promise<void> | null>(null);
    const deleteSaveShownRef = useRef(false);

    const recordDeleteSurveyOnce = useCallback((survey?: ExitSurveyResult) => {
        if (deleteSurveyPromiseRef.current) return;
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
            if (action !== 'fix_tapped' || !spec.fix) return;
            const route = spec.fix.route;
            setDeleteSurveyVisible(false);
            InteractionManager.runAfterInteractions(() => {
                if (route === SAVE_ACTION_SIGN_OUT) {
                    void _doSignOut('delete_save_step');
                } else if (route === SAVE_ACTION_SUPPORT) {
                    void Linking.openURL(LEGAL_URLS.support).catch(() => {});
                } else {
                    router.push(route as never);
                }
            });
        },
        [router],
    );

    const showDeleteFailure = (message: string, status?: number) => {
        const content = status === 401
            ? message
            : `${message}\n\nContact ${LEGAL_URLS.supportEmail} if this persists.`;
        Alert.alert('Delete Failed', content);
    };

    const performAccountDeletion = async (survey?: ExitSurveyResult) => {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setDeletingAccount(true);

        recordDeleteSurveyOnce(survey);
        await deleteSurveyPromiseRef.current;

        const finalizeLocalCleanup = async () => {
            try {
                resetProSyncState();
                // Analytics only, never awaited (see _doSignOut).
                safeEmit(() => measureOfflineDiscard('account_delete'));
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
                safeEmit(() => Analytics.accountDeletionResult({ outcome: 'failed', ...errorCode(parsedError) }));
                console.error('Delete account error:', parsedError);
                showDeleteFailure(parsedError.message, parsedError.status);
                setDeletingAccount(false);
                return;
            }

            // Sent as the account being deleted, before the cleanup signs it out.
            safeEmit(() => Analytics.accountDeletionResult({ outcome: 'deleted' }));
            safeEmit(() => noteIdentityResetCause('account_deleted'));
            await finalizeLocalCleanup();
        } catch (err: any) {
            console.error('Delete account error:', err);
            if (err?.message === 'timeout') {
                safeEmit(() => Analytics.accountDeletionResult({ outcome: 'unconfirmed_timeout' }));
                safeEmit(() => noteIdentityResetCause('account_deleted'));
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
                safeEmit(() => Analytics.accountDeletionResult({ outcome: 'failed', ...errorCode(parsedError) }));
                showDeleteFailure(parsedError.message, parsedError.status);
                setDeletingAccount(false);
            }
        }
    };

    const handleDeleteAccount = () => {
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

    // ── Profile card (wide screens only): you, then your key facts ──────────
    // An unfolded foldable or an iPad gives the card its own column, the photo
    // centred over the name and the facts underneath. A phone keeps the original
    // list: the identity row at the top, the facts in their own sections.
    const plan = proStatusLoading ? (
        <Fact label="Plan" right={<ActivityIndicator color={C.label} />} />
    ) : freeProGrant ? (
        <Fact
            label="Plan"
            value={fillTokens(translateUiString('Free Pro until {date}'), {
                '{date}': formatAccessDay(freeProGrant.endsAt, getActiveTranslationLanguage() === 'en' ? 'en-GB' : getActiveTranslationLanguage()),
            })}
            accent
            onPress={() => router.push('/access?source=profile' as any)}
            accessibilityLabel="Free Pro details"
            testID="profile-row-free-pro"
        />
    ) : viewerIsPro ? (
        <Fact label="Plan" value={translateUiString('Stash Pro')} accent testID="profile-fact-plan" />
    ) : (
        <Fact
            label="Plan"
            value={translateUiString('Free')}
            onPress={() => { setProPaywallTrigger('profile_plan'); setProPaywallVisible(true); }}
            accessibilityLabel="Subscribe to Stash Pro"
            testID="profile-fact-plan"
        />
    );
    const showStashBot = showStashBotEntry({ isPro: viewerIsPro, proStatusLoading, proHint, isDemo: STASH_PET_DEMO });
    const handle = username && headerName !== `@${username}` ? `@${username}` : null;
    const profileCard = (
        <View style={[styles.profileCard, styles.profileCardColumn]} testID="profile-card">
            {/* Tap anywhere on this half to edit name / username / email / password; the photo picks a photo. */}
            <Pressable
                ph-label="profile.personal-details"
                style={({ pressed }) => [styles.me, styles.meWide, pressed && { opacity: 0.8 }]}
                onPress={() => router.push('/personal-details' as any)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="Personal details"
                accessibilityHint="Name, username, email, password"
            >
                <AvatarPicker size={96} currentUrl={avatarUrl} displayName={headerName?.replace(/^@/, '') ?? ''} />
                <View style={styles.meNameRow}>
                    <Text style={[styles.meName, styles.meNameWide]} numberOfLines={2} translate={false}>{displayName}</Text>
                    <VerifiedBadge isVerified={isVerified} size="md" />
                </View>
                {handle ? <Text style={styles.meMeta} numberOfLines={1} translate={false}>{handle}</Text> : null}
                {user?.email ? <Text style={styles.meMeta} numberOfLines={1} ellipsizeMode="middle" translate={false}>{user.email}</Text> : null}
                <Text style={styles.meEdit}>Edit profile</Text>
            </Pressable>
            <View style={[styles.facts, styles.factsWide]}>
                {plan}
                {/* Only when there's a date to count to; the pay-day schedule itself stays a row in Money. */}
                {summaryKnown && nextPaydayLabel ? (
                    <Fact
                        label="Next payday"
                        value={nextPaydayLabel}
                        onPress={() => router.push('/profile/income' as any)}
                        testID="profile-fact-payday"
                    />
                ) : null}
                {/* A waiting request takes the value's place as a red count,
                    the same red as the Profile tab badge that led here. */}
                <Fact
                    label="Friends"
                    value={pendingFriendRequests > 0 ? null : translateUiString('Split bills & share goals')}
                    right={pendingFriendRequests > 0 ? (
                        <View style={styles.requestPill} testID="profile-row-friends-pending">
                            <Text style={styles.requestPillText} translate={false}>{String(pendingFriendRequests)}</Text>
                        </View>
                    ) : null}
                    onPress={() => router.push(friendsRoute('profile') as any)}
                    accessibilityLabel={pendingFriendRequests > 0
                        ? friendsRequestsCopy().toggleAccessibilityLabel(false, pendingFriendRequests)
                        : 'Friends: split bills and share goals'}
                    testID="profile-row-friends"
                    last={!showStashBot}
                />
                {showStashBot ? (
                    <Fact label="Stash Bot" value={translateUiString('Stash Bucks and dress-up')} onPress={() => router.push('/stash' as never)} testID="profile-row-stash-pet" last />
                ) : null}
            </View>
        </View>
    );

    return (
        <View style={styles.container}>
            <View style={wide ? styles.wideRow : styles.scroll}>
            {wide ? <View style={styles.wideCardColumn}>{profileCard}</View> : null}
            <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, wide && styles.wideContent]} showsVerticalScrollIndicator={false}>

                {/* Identity (phone) — tap anywhere to edit name / username / email / password.
                    On a wide screen the profile card has its own column, beside this one. */}
                {!wide ? (
                    <Pressable
                        ph-label="profile.personal-details"
                        style={({ pressed }) => [styles.identity, pressed && { opacity: 0.8 }]}
                        onPress={() => router.push('/personal-details' as any)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Personal details"
                        accessibilityHint="Name, username, email, password"
                    >
                        <AvatarPicker size={60} currentUrl={avatarUrl} displayName={headerName?.replace(/^@/, '') ?? ''} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={styles.identityNameRow}>
                                <Text style={styles.identityName} numberOfLines={1} translate={false}>{displayName}</Text>
                                <VerifiedBadge isVerified={isVerified} size="md" />
                                <ProBadge isPro={viewerIsPro} size="md" interactive={false} />
                            </View>
                            <Text style={styles.identityMeta} numberOfLines={2} translate={false}>
                                {[handle, user?.email ?? null].filter(Boolean).join(' · ')}
                            </Text>
                        </View>
                        <ChevronRight size={18} color={C.faint} strokeWidth={2.5} />
                    </Pressable>
                ) : null}

                {parkedCount > 0 ? (
                    <>
                        <Section title="Needs attention" />
                        <Card>
                            <Row
                                label="Needs attention"
                                value={String(parkedCount)}
                                onPress={() => router.push(NEEDS_ATTENTION_ROUTE as never)}
                                accessibilityLabel={translateUiString('Needs attention')}
                                testID="profile-row-needs-attention"
                                last
                            />
                        </Card>
                    </>
                ) : null}

                {!wide && showStashBot ? (
                    <>
                        <Section title="Stash Bot" />
                        <Card>
                            <Row ph-label="profile.stash-pet" label="Stash Bot" value={translateUiString('Stash Bucks and dress-up')} onPress={() => router.push('/stash' as never)} testID="profile-row-stash-pet" last />
                        </Card>
                    </>
                ) : null}

                {/* Money */}
                <Section title="Money" />
                <Card>
                    <Row
                        label="Income"
                        value={incomeValue ?? (summaryKnown ? translateUiString('Add your income') : null)}
                        valueSuffix={incomeSuffix}
                        mono={!!incomeValue}
                        onPress={() => router.push('/profile/income' as any)}
                        testID="profile-row-income"
                    />
                    <Row ph-label="profile.pay-day" label="Pay day" value={payDayValue} onPress={() => router.push('/profile/income' as any)} last={wide} />
                    {/* Phone only: on a wide screen Next payday and Friends sit on the profile card. */}
                    {!wide && summaryKnown && nextPaydayLabel ? <Row label="Next payday" value={nextPaydayLabel} /> : null}
                    {/* Friends sit with money on purpose: shared goals and split
                        bills are the reason to add one, and the tab is easy to miss.
                        A waiting request takes the value's place as a red count,
                        the same red as the Profile tab badge that led here. */}
                    {!wide ? (
                        <Row
                            label="Friends"
                            value={pendingFriendRequests > 0 ? null : translateUiString('Split bills & share goals')}
                            right={pendingFriendRequests > 0 ? (
                                <View style={styles.requestPill} testID="profile-row-friends-pending">
                                    <Text style={styles.requestPillText} translate={false}>{String(pendingFriendRequests)}</Text>
                                </View>
                            ) : null}
                            onPress={() => router.push(friendsRoute('profile') as any)}
                            accessibilityLabel={pendingFriendRequests > 0
                                ? friendsRequestsCopy().toggleAccessibilityLabel(false, pendingFriendRequests)
                                : 'Friends: split bills and share goals'}
                            testID="profile-row-friends"
                            last
                        />
                    ) : null}
                </Card>

                {/* Stash Pro (phone) — one card whichever side of the paywall you're on.
                    Held blank while entitlement loads: viewerIsPro reads false in
                    that window and a Pro member must not be pitched a plan. */}
                {!wide ? (
                    <>
                        <Section title="Stash Pro" />
                        <Card>
                            {proStatusLoading ? (
                                <Row label="Plan" right={<ActivityIndicator color={C.label} />} last />
                            ) : freeProGrant ? (
                                <Row
                                    ph-label="profile.free-pro"
                                    label="Plan"
                                    value={fillTokens(translateUiString('Free Pro until {date}'), {
                                        '{date}': formatAccessDay(freeProGrant.endsAt, getActiveTranslationLanguage() === 'en' ? 'en-GB' : getActiveTranslationLanguage()),
                                    })}
                                    onPress={() => router.push('/access?source=profile' as any)}
                                    accessibilityLabel="Free Pro details"
                                    testID="profile-row-free-pro"
                                    last={!pilotMember}
                                />
                            ) : viewerIsPro ? (
                                <>
                                    <Row label="Plan" value={translateUiString('Stash Pro')} />
                                    <Row
                                        ph-label="profile.manage-subscription"
                                        label="Manage subscription"
                                        onPress={() => router.push('/customer-center')}
                                        accessibilityLabel="Manage your Stash Pro subscription"
                                        last={!pilotMember}
                                    />
                                </>
                            ) : (
                                <Row
                                    ph-label="profile.plan-upgrade"
                                    label="Plan"
                                    value={translateUiString('Free')}
                                    onPress={() => { setProPaywallTrigger('profile_plan'); setProPaywallVisible(true); }}
                                    accessibilityLabel="Subscribe to Stash Pro"
                                    last={!pilotMember}
                                />
                            )}
                            {pilotMember && !proStatusLoading ? (
                                <Row
                                    ph-label="profile.export-records"
                                    label="Export my records"
                                    onPress={() => void handleExportRecords()}
                                    testID="profile-row-export-records"
                                    last
                                />
                            ) : null}
                        </Card>
                    </>
                ) : null}

                {/* Stash Pro (wide) — the plan itself is on the card; this holds what
                    you can do with it. Hidden while entitlement loads (viewerIsPro reads
                    false in that window) and when there's nothing to do. */}
                {wide && !proStatusLoading && (viewerIsPro && !freeProGrant || pilotMember) ? (
                    <>
                        <Section title="Stash Pro" />
                        <Card>
                            {viewerIsPro && !freeProGrant ? (
                                <Row
                                    ph-label="profile.manage-subscription"
                                    label="Manage subscription"
                                    onPress={() => router.push('/customer-center')}
                                    accessibilityLabel="Manage your Stash Pro subscription"
                                    last={!pilotMember}
                                />
                            ) : null}
                            {pilotMember ? (
                                <Row
                                    ph-label="profile.export-records"
                                    label="Export my records"
                                    onPress={() => void handleExportRecords()}
                                    testID="profile-row-export-records"
                                    last
                                />
                            ) : null}
                        </Card>
                    </>
                ) : null}

                {/* Preferences */}
                <Section title="Preferences" />
                <Card>
                    <Row
                        ph-label="profile.region"
                        label="Region"
                        value={countryLabel ?? translateUiString('Not set')}
                        onPress={() => setRegionModalVisible(true)}
                        disabled={savingRegional}
                    />
                    <Row
                        ph-label="profile.currency"
                        label="Currency"
                        value={currencyCode ? `${currencyCode} ${currencySymbol}` : translateUiString('Not set')}
                        onPress={() => setCurrencyModalVisible(true)}
                        disabled={savingRegional}
                    />
                    <Row ph-label="profile.language" label="Language" value={languageLabel} onPress={() => setLanguageModalVisible(true)} />
                    {themesAvailable() ? (
                        <Row
                            ph-label="profile.colour-theme"
                            label="Colour theme"
                            value={translateUiString(THEMES.find((t) => t.id === appTheme)?.label ?? 'Stash')}
                            onPress={() => router.push('/profile/colour-theme' as any)}
                        />
                    ) : null}
                    <Row
                        ph-label="profile.coaching-style"
                        label={COACH_STYLE_ROW_TITLE}
                        value={coachLoaded ? translateUiString(COACH_INTENSITY_LABEL[coachLevel]) : null}
                        onPress={() => setStylePickerVisible(true)}
                        accessibilityHint={translateUiString(COACH_STYLE_ROW_A11Y_HINT)}
                    />
                    <Row
                        ph-label="profile.solon-character"
                        label={SOLON_CHARACTER_ROW_TITLE}
                        value={translateUiString(SOLON_CHARACTER_META[solonCharacter].name)}
                        onPress={() => setCharacterPickerVisible(true)}
                        accessibilityHint={SOLON_CHARACTER_ROW_A11Y_HINT}
                    />
                    <Row
                        ph-label="profile.notifications"
                        label="Notifications"
                        value={notificationsValue}
                        onPress={() => router.push('/profile/notifications' as any)}
                    />
                    <Row
                        ph-label="profile.atlas-memory"
                        label="Atlas memory"
                        value={atlasMemoryOn == null ? null : translateUiString(atlasMemoryOn ? 'On' : 'Off')}
                        onPress={() => router.push('/profile/atlas-memory' as any)}
                        accessibilityHint={translateUiString('What Atlas remembers because you told it')}
                    />
                    <Row ph-label="profile.app-security" label="App & security" onPress={() => router.push('/profile/app-security' as any)} last />
                </Card>

                {/* Money tools — plain rows; feature gates unchanged */}
                <Section title="Money tools" />
                <Card>
                    <Row ph-label="profile.connected-accounts" label="Connected accounts" onPress={() => router.push('/connected-accounts')} />
                    {isFeatureInNav('splitBill') ? <Row ph-label="profile.split-bills" label="Split bills" onPress={() => router.push('/split-bill')} /> : null}
                    <Row ph-label="profile.payment-methods" label="How people pay you" onPress={() => router.push('/payment-methods' as any)} />
                    <Row ph-label="profile.obligations" label="Bills & obligations" onPress={() => router.push('/obligations')} />
                    <Row label="Debts & overdraft" onPress={() => router.push('/debts' as any)} testID="profile-row-debts" />
                    <Row ph-label="profile.rules" label="Categorisation rules" onPress={() => router.push('/transaction-rules')} />
                    {/* A pilot member has two export rows with opposite gates: the free CSV of their records (Stash Pro card
                        above) and this Pro PDF report. Naming the Pro one says which is which (F12). */}
                    <Row ph-label="profile.export" label={pilotMember ? 'PDF report (Pro)' : 'Export transactions'} onPress={handleExport} accessibilityLabel="Export transactions as PDF" last />
                </Card>

                {/* Friends */}
                <Section title="Friends" />
                <Card>
                    <Row
                        ph-label="profile.invite-friends"
                        label="Invite friends"
                        value={referralCount != null
                            ? (referralCount === 1
                                ? translateUiString('1 joined')
                                : translateUiString('{count} joined').replace('{count}', String(referralCount)))
                            : null}
                        onPress={() => router.push('/profile/referrals' as any)}
                    />
                    <Row
                        ph-label="profile.creator-offer"
                        label="Creator offer"
                        onPress={() => router.push('/profile/creator-offer' as any)}
                    />
                    <Row
                        ph-label="profile.achievements"
                        label="Achievements"
                        value={translateUiString('{n} of {total}')
                            .replace('{n}', String(unlockedCount))
                            .replace('{total}', String(achievements.length))}
                        onPress={() => router.push('/profile/achievements' as any)}
                        last
                    />
                </Card>

                {/* Footer — no card */}
                <View style={styles.footer}>
                    <Pressable ph-label="profile.faq" style={[styles.footerRow, styles.footerDivider]} onPress={() => router.push('/profile/faq' as any)} accessibilityRole="button" accessibilityLabel="Frequently asked questions" testID="profile-row-faq">
                        <Text style={styles.rowLabel}>Frequently asked questions</Text>
                        <ChevronRight size={18} color={C.fainter} strokeWidth={2.5} />
                    </Pressable>
                    <Pressable ph-label="profile.help" style={[styles.footerRow, styles.footerDivider]} onPress={() => Linking.openURL(LEGAL_URLS.support).catch(() => {})} accessibilityRole="link" accessibilityLabel="Help and feedback">
                        <Text style={styles.rowLabel}>Help & feedback</Text>
                        <ChevronRight size={18} color={C.fainter} strokeWidth={2.5} />
                    </Pressable>
                    <Pressable style={[styles.footerRow, styles.footerDivider]} onPress={() => Linking.openURL(LEGAL_URLS.privacy).catch(() => {})} accessibilityRole="link" accessibilityLabel="Privacy policy">
                        <Text style={styles.rowLabel}>Privacy policy</Text>
                        <ChevronRight size={18} color={C.fainter} strokeWidth={2.5} />
                    </Pressable>
                    <Pressable
                        style={styles.footerRow}
                        onPress={() => Linking.openURL(LEGAL_URLS.terms).catch(() => {})}
                        // Hidden: a 3-second press sends one Sentry test event (works in release builds).
                        onLongPress={async () => {
                            const { sendReleaseSentryTest } = await import('../../lib/sentryDebug');
                            const result = await sendReleaseSentryTest();
                            Alert.alert(result.sent ? 'Sentry test sent' : 'Sentry test', `${result.detail}\n\nEvent ID: ${result.eventId ?? '-'}`);
                        }}
                        delayLongPress={3000}
                        accessibilityRole="link"
                        accessibilityLabel="Terms of service"
                    >
                        <Text style={styles.rowLabel}>Terms of service</Text>
                        <ChevronRight size={18} color={C.fainter} strokeWidth={2.5} />
                    </Pressable>
                </View>

                <View style={styles.accountActions}>
                    <Pressable
                        ph-label="profile.sign-out"
                        style={({ pressed }) => [styles.signOut, (pressed || loggingOut) && { opacity: 0.7 }]}
                        onPress={handleSignOut}
                        disabled={loggingOut}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Sign out"
                    >
                        {loggingOut ? <ActivityIndicator color={C.signOut} /> : <Text style={styles.signOutText}>Sign out</Text>}
                    </Pressable>
                    <Pressable
                        ph-label="profile.delete-account"
                        style={({ pressed }) => [styles.deleteAccount, (pressed || deletingAccount) && { opacity: 0.6 }]}
                        onPress={handleDeleteAccount}
                        disabled={deletingAccount}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Delete account permanently"
                    >
                        {deletingAccount ? <ActivityIndicator color={C.danger} /> : <Text style={styles.deleteAccountText}>Delete account</Text>}
                    </Pressable>
                </View>

                {/* Dev-only diagnostics. Hidden in production builds entirely. */}
                {__DEV__ && (
                    <View style={{ marginTop: 24, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#334155', backgroundColor: '#1E293B' }}>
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

                <ProPaywallModal visible={proPaywallVisible} onClose={() => setProPaywallVisible(false)} trigger={proPaywallTrigger} />

                <ExportModal
                    visible={exportModalVisible}
                    onClose={() => setExportModalVisible(false)}
                    currencySymbol={currencySymbol}
                />
            </ScrollView>
            </View>

            {/* In-tree overlays, not native Modals — see components/ScreenOverlay.tsx (freeze class).
                They sit on the screen root (not inside the ScrollView) as the component requires. */}
            {/* Account-deletion survey. Hoisted out of the ScrollView above when it
                became an in-tree overlay: ScreenOverlay is absoluteFillObject against
                its PARENT, so left in the scroll content it would have been sized to
                that content instead of the screen. */}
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

            {/* Region — picks the country's currency too; saves on selection */}
            <ScreenOverlay visible={regionModalVisible} animationType="fade" onRequestClose={() => setRegionModalVisible(false)}>
                <Pressable style={styles.modalOverlay} onPress={() => setRegionModalVisible(false)} accessible={true} accessibilityRole="button" accessibilityLabel="Close modal">
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>{t('select_country')}</Text>
                        <FlatList
                            data={COUNTRIES}
                            keyExtractor={(item) => item.value}
                            renderItem={({ item }) => (
                                <Pressable
                                    style={styles.modalOption}
                                    onPress={() => {
                                        setRegionModalVisible(false);
                                        void persistRegional(item.value, item.currency.code, item.currency.symbol);
                                    }}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={item.label}
                                >
                                    <Text style={styles.modalOptionText} translate={false}>{item.label}</Text>
                                    {region === item.value && <Check size={20} color={C.accent} />}
                                </Pressable>
                            )}
                        />
                    </View>
                </Pressable>
            </ScreenOverlay>

            {/* Currency — saves on selection; needs a country first */}
            <ScreenOverlay visible={currencyModalVisible} animationType="fade" onRequestClose={() => setCurrencyModalVisible(false)}>
                <Pressable style={styles.modalOverlay} onPress={() => setCurrencyModalVisible(false)} accessible={true} accessibilityRole="button" accessibilityLabel="Close modal">
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Currency</Text>
                        <FlatList
                            data={CURRENCY_LIST}
                            keyExtractor={(item) => item.code}
                            renderItem={({ item }) => (
                                <Pressable
                                    style={styles.modalOption}
                                    onPress={() => {
                                        setCurrencyModalVisible(false);
                                        if (!region) {
                                            Alert.alert(translateUiString('Choose your country first'));
                                            setRegionModalVisible(true);
                                            return;
                                        }
                                        void persistRegional(region, item.code, item.symbol);
                                    }}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${item.name} (${item.symbol})`}
                                >
                                    <Text style={styles.modalOptionText} translate={false}>{item.name} ({item.symbol})</Text>
                                    {currencyCode === item.code && <Check size={20} color={C.accent} />}
                                </Pressable>
                            )}
                        />
                    </View>
                </Pressable>
            </ScreenOverlay>

            {/* Language */}
            <ScreenOverlay visible={languageModalVisible} animationType="fade" onRequestClose={() => setLanguageModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setLanguageModalVisible(false)} accessibilityRole="button" accessibilityLabel="Close modal" />
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>{t('select_language')}</Text>
                        <FlatList
                            data={LANGUAGES.filter(item => !item.rtl)}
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
                                    <Text style={styles.modalOptionText} translate={false}>{item.nativeName}  ·  {item.englishName}</Text>
                                    {language === item.code && <Check size={20} color={C.accent} />}
                                </Pressable>
                            )}
                        />
                    </View>
                </View>
            </ScreenOverlay>

            <CoachStylePrompt
                mode="picker"
                visible={stylePickerVisible}
                value={coachLevel}
                saving={coachSaving}
                onChoose={handleStyleChoose}
                onDismiss={() => setStylePickerVisible(false)}
            />

            <SolonCharacterPickerSheet
                visible={characterPickerVisible}
                value={solonCharacter}
                source="profile"
                onSelect={(next) => { void setSolonCharacter(next, 'profile'); }}
                onDismiss={() => setCharacterPickerVisible(false)}
            />

            <ReferralGrantedHost />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.screen },
    scroll: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },

    identity: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
    identityNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    identityName: { flexShrink: 1, fontSize: 20, color: C.text, fontFamily: 'Inter_700Bold', letterSpacing: -0.2 },
    identityMeta: { fontSize: 13.5, color: C.label, fontFamily: 'Inter_400Regular', marginTop: 3 },

    wideRow: { flex: 1, flexDirection: 'row' },
    wideCardColumn: { flex: 1, paddingLeft: 20, paddingRight: 10, paddingTop: 28, paddingBottom: 20 },
    wideContent: { paddingLeft: 10, paddingTop: 0 },

    profileCard: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 20, overflow: 'hidden' },
    profileCardColumn: { flexDirection: 'column' },
    me: {
        width: 136,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 18,
        paddingHorizontal: 10,
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: C.divider,
    },
    meWide: { width: undefined, borderRightWidth: 0, paddingTop: 28, paddingBottom: 20 },
    meNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 10, maxWidth: '100%' },
    meName: { flexShrink: 1, fontSize: 17, lineHeight: 21, color: C.text, fontFamily: 'Inter_700Bold', letterSpacing: -0.2, textAlign: 'center' },
    meNameWide: { fontSize: 22, lineHeight: 27 },
    meMeta: { fontSize: 13.5, color: C.label, fontFamily: 'Inter_400Regular', marginTop: 2, textAlign: 'center', maxWidth: '100%' },
    meEdit: { fontSize: 13.5, color: C.accent, fontFamily: 'Inter_600SemiBold', marginTop: 8, textAlign: 'center' },
    facts: { flex: 1, paddingHorizontal: 14 },
    factsWide: { flex: undefined, paddingHorizontal: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.divider },
    fact: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingVertical: 8 },
    factLabel: { fontSize: 12, color: C.label, fontFamily: 'Inter_400Regular' },
    factValue: { fontSize: 15, color: C.text, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2, marginTop: 2 },

    sectionTitle: { fontSize: 13, color: C.label, fontFamily: 'Inter_600SemiBold', marginTop: 28, marginBottom: 8, marginLeft: 4 },

    card: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 16 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.divider },
    rowLabel: { flexShrink: 0, maxWidth: '45%', fontSize: 14, color: C.label, fontFamily: 'Inter_400Regular' },
    rowFigure: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    requestPill: {
        minWidth: 22,
        height: 22,
        paddingHorizontal: 6,
        borderRadius: 11,
        backgroundColor: '#EF4444',
        alignItems: 'center',
        justifyContent: 'center',
    },
    requestPillText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Inter_700Bold' },
    rowValue: { flexShrink: 1, textAlign: 'right', fontSize: 16, color: C.text, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    // Emphasis by TYPEFACE, never colour — same rule as the wallet card.
    rowValueMono: { fontFamily: 'JetBrainsMono_700Bold' },
    rowSuffix: { fontSize: 14, color: C.label, fontFamily: 'Inter_400Regular' },

    footer: { marginTop: 36, paddingHorizontal: 4 },
    footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    footerDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.card },

    accountActions: { alignItems: 'center', gap: 8, marginTop: 36 },
    signOut: { alignSelf: 'stretch', minHeight: 52, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
    signOutText: { fontSize: 16, color: C.signOut, fontFamily: 'Inter_600SemiBold' },
    deleteAccount: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    deleteAccountText: { fontSize: 13, color: C.danger, opacity: 0.85, fontFamily: 'Inter_400Regular' },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalContent: { backgroundColor: C.card, borderRadius: 16, padding: 20, width: '100%', maxHeight: '60%' },
    modalTitle: { fontSize: 18, color: C.text, marginBottom: 16, fontFamily: 'Inter_600SemiBold' },
    modalOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.divider },
    modalOptionText: { fontSize: 16, color: C.text, fontFamily: 'Inter_400Regular' },
});
