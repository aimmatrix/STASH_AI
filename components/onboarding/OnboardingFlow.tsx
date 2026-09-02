import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Lightbulb, Pencil, Sparkles } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, LayoutAnimation, Platform, ScrollView, StyleSheet, Switch, UIManager, View, findNodeHandle } from 'react-native';
import { Pressable } from '../Pressable';
import { TextInput } from '../TextInput';
import { Text } from '../Text';
import { DeleteButton } from '../ui/ActionButtons';
import { BuildingFinancialDNA } from '../animations/BuildingFinancialDNA';
import { FirstHello } from '../animations/FirstHello';
import { PlanRevealCascade } from '../animations/PlanRevealCascade';
import { ReadingTransactions } from '../animations/ReadingTransactions';
import { YoureInReveal } from '../animations/YoureInReveal';
import Animated, {
    FadeIn,
    FadeInLeft,
    FadeInRight,
    FadeOutLeft,
    FadeOutRight,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardDoneBar } from '../../components/KeyboardDoneBar';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useLanguage, useTranslation } from '../../context/LanguageContext';
import { LANGUAGES } from '../../constants/i18n/languages';
import { generateStashBudget, StashBudgetResponse } from '../../lib/aiService';
import { foldBudgetLinesToCanonical } from '../../lib/budgetCategories';
import { CURRENCY_LIST, regionCodeForCurrency, roundMoney } from '../../constants/Currencies';
import { detectDefaultCurrency } from '../../lib/regionDetector';
import { resolveBillingSchedule } from '../../lib/importBillingSchedule';
import { buildManualBankAccountPayload } from '../../lib/manualBankAccounts';
import { resolveImportBudgetBasis } from '../../lib/onboardingImportBudget';
import { uint8ArrayToBase64 } from '../../lib/base64';
import { getSubscriptionStatus } from '../../lib/subscription';
import { isBankLinkingEnabled, isOnboardingPaywallDeferred } from '../../lib/featureFlags';
import {
    cancelHourlyHoursNotification,
    cancelPaydayMidnightNotification,
    scheduleHourlyHoursNotification,
    schedulePaydayMidnightNotification,
} from '../../lib/notificationService';
import { estimateHourlyMonthlyIncome, estimateHourlyPaycheck } from '../../lib/hourlyPay';
import { Analytics, markActivatedOnce } from '../../lib/analytics';
import IncomeSourceChips from '../IncomeSourceChips';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import {
    defaultOnboardingPayFrequency,
    deriveIncomeMode,
    normalizeIncomeSources,
    type IncomeSource,
} from '../../lib/incomeMode';
import { hasStringKey, type StringKey } from '../../constants/i18n/strings';
import {
    resolveReferralCode,
    capturePendingReferralCode,
    getPendingReferralCode,
    extractReferralCodeFromText,
    redeemPendingReferral,
} from '../../lib/referral';
import * as Clipboard from 'expo-clipboard';
import { translateUiString } from '../../lib/i18n/translationStore';
import { stashOnboardingInvite, clearOnboardingInvite } from '../../lib/inviteRedeem';
import { parseFunctionInvokeError } from '../../lib/functionErrors';
import { supabase } from '../../lib/supabase';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import {
    getNormalizedMonthly,
    isIrregularFrequency,
    toAppPayFrequency,
    toDateString,
    toDbPayFrequency,
} from '../../utils/paydayLogic';
import {
    daysForStretchUnit,
    parseStretchHorizonInput,
    stretchHorizonDisplay,
    type StretchHorizonUnit,
} from '../../lib/stretchHorizon';
import {
    checkUsernameAvailable,
    getCachedAvailability,
    isReservedUsername,
    setUsername as setUsernameRpc,
    suggestUsernames,
    validateUsernameFormat,
    type AvailabilityResult,
    type FormatResult,
} from '../../lib/username';
import { ProPaywallModal } from '../ProPaywallModal';
import { OnboardingLinkCardStep } from './OnboardingLinkCardStep';
import { OnboardingNotifPrimerStep } from './OnboardingNotifPrimerStep';
import { areNotificationsEnabled } from '../../lib/subscriptionNotifications';
// Spending Score — the SAME components and the SAME scoring function the
// in-app Money Scan uses, so one statement can never produce two scores.
import { ScoreBlock } from '../score/ScoreBlock';
import { PillarStack } from '../score/PillarStack';
import { BreakdownUnlocked } from '../score/BreakdownLocked';
import { pillarsFromScore } from '../../lib/scorePillars';
import { buildScoreBreakdown, confidenceLine, isProvisionalScan } from '../../lib/scoreBreakdown';
import { statementScoreFromAnalysis, type StatementAnalysisLike } from '../../lib/statementAnalysis';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import type { StatementScore } from '../../lib/statementScore';
import {
    buildOnboardingSteps,
    canGoBack as canGoBackAcrossWall,
    firstPostAuthIndex,
    indexOfStepId,
    questionProgress,
    type LumpCadence,
} from '../../lib/onboardingSteps';
import { clearDraft, migrateV2Draft, readDraft, writeDraft } from '../../lib/onboardingDraft';
import { buildOnboardingPreview } from '../../lib/onboardingPreview';
import { OnboardingSignupStep } from './steps/OnboardingSignupStep';
import { OnboardingScoreIntroStep } from './steps/OnboardingScoreIntroStep';
import { OnboardingScoreTeaseStep } from './steps/OnboardingScoreTeaseStep';
import { OnboardingStandingStep } from './steps/OnboardingStandingStep';
import { OnboardingRevealStep } from './steps/OnboardingRevealStep';
import { OnboardingRevealCrunch } from './steps/OnboardingRevealCrunch';


// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─── Step Configuration ──────────────────────────────────────
// The step list lives in lib/onboardingSteps.ts (v5 deferred-auth order:
// score hook → questions → reveal → SIGNUP → statement → identity) so the
// order and the auth boundary are pure data jest can assert on. `field` maps
// a renamed step id onto the formData key it validates/writes.

// ─── SmartImportStep ────────────────────────────────────────────────────────
interface SmartImportStepProps {
    files: { name: string; uri: string }[];
    analyzing: boolean;
    maxFiles: number;
    /** Which bank the statements are from — free text, optional. */
    bankName: string;
    onBankNameChange: (value: string) => void;
    onAddFile: () => void;
    onRemoveFile: (index: number) => void;
    /**
     * 'analyse' (default) — post-wall: analyse button + "skip" link.
     * 'pick' — pre-wall: files only; the footer Continue/Skip carries the
     * step, and nothing is read until the plan is saved.
     */
    mode?: 'pick' | 'analyse';
    onAnalyse?: () => void;
    onSkip?: () => void;
}

interface ImportedSubscription {
    name: string;
    amount: number;
    frequency?: string;
    /** YYYY-MM-DD of the most recent observed statement entry. */
    last_transaction_date?: string | null;
    /** YYYY-MM-DD of the projected next charge (rolled forward by one cycle). */
    next_due_date?: string | null;
    keep: boolean;
    /** Name-matches a bill/rent the user already typed on the standing step. */
    alreadyTracked?: boolean;
}

function SmartImportStep({ files, analyzing, maxFiles, bankName, onBankNameChange, onAddFile, onRemoveFile, mode = 'analyse', onAnalyse, onSkip }: SmartImportStepProps) {
    const pickOnly = mode === 'pick';
    if (analyzing) {
        return (
            <View style={siStyles.container}>
                {/* B2 — screenshot scan loop, same loader the scan-expenses
                    screen uses, so statement reading feels like one product. */}
                <ReadingTransactions />
                <Text style={siStyles.analyzingText}>Atlas is reading your statements...</Text>
                <Text style={siStyles.analyzingSubtext}>Building your personalised budget</Text>
            </View>
        );
    }

    return (
        <View style={siStyles.container}>
            {files.length > 0 && (
                <View style={siStyles.fileList}>
                    {files.map((f, i) => (
                        <View key={i} style={siStyles.fileRow}>
                            <FileText color="#10B981" size={18} />
                            <Text style={siStyles.fileName} numberOfLines={1}>{f.name}</Text>
                            <DeleteButton
                                onPress={() => onRemoveFile(i)}
                                variant="bare"
                                accessibilityLabel="Remove file"
                            />
                        </View>
                    ))}
                </View>
            )}

            <Pressable
                style={({ pressed }) => [siStyles.addBtn, files.length >= maxFiles && siStyles.addBtnDisabled, pressed && siStyles.pressed]}
                onPress={onAddFile}
                disabled={files.length >= maxFiles}
            >
                <Text style={[siStyles.addBtnText, files.length >= maxFiles && siStyles.addBtnTextDisabled]}>
                    {files.length === 0
                        ? '+ Add Bank Statement (CSV or PDF)'
                        : files.length >= maxFiles
                            ? 'Maximum 3 statements reached'
                            : `+ Add Another Statement (${files.length}/${maxFiles})`}
                </Text>
            </Pressable>

            {files.length > 0 && (
                <View style={siStyles.bankWrap}>
                    <Text style={siStyles.bankLabel}>Which bank are these from?</Text>
                    <TextInput
                        style={siStyles.bankInput}
                        value={bankName}
                        onChangeText={onBankNameChange}
                        placeholder="e.g. Monzo"
                        placeholderTextColor="#666"
                        autoCapitalize="words"
                        autoCorrect={false}
                        returnKeyType="done"
                        accessibilityLabel="Bank these statements are from"
                    />
                </View>
            )}

            <Text style={siStyles.hint}>
                {pickOnly
                    ? 'Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.'
                    : 'Atlas will auto-detect subscriptions and build your budget from your real spending.'}
            </Text>

            {!pickOnly && files.length > 0 && (
                <Pressable style={({ pressed }) => [siStyles.analyseBtn, pressed && siStyles.pressed]} onPress={onAnalyse}>
                    <Sparkles color="#000" size={18} />
                    <Text style={siStyles.analyseBtnText}>
                        Analyse & Build My Budget
                    </Text>
                </Pressable>
            )}

            {!pickOnly && (
                <Pressable style={({ pressed }) => [siStyles.skipLink, pressed && { opacity: 0.6 }]} onPress={onSkip}>
                    <Text style={siStyles.skipText}>Skip & set up manually</Text>
                </Pressable>
            )}
        </View>
    );
}

const siStyles = StyleSheet.create({
    container: { alignItems: 'center', paddingVertical: 16, gap: 16, width: '100%' },
    iconRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
    iconBox: {
        width: 64, height: 64, borderRadius: 16,
        backgroundColor: '#1F2937', alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: '#2D3748',
    },
    hint: { fontSize: 14, color: '#888', textAlign: 'center', lineHeight: 20, paddingHorizontal: 8 },
    proBtn: {
        backgroundColor: '#FBBF24', borderRadius: 14, paddingVertical: 16,
        paddingHorizontal: 24, width: '100%', alignItems: 'center',
    },
    proBtnText: { color: '#000', fontSize: 16, fontWeight: '700' },
    skipLink: { paddingVertical: 8 },
    skipText: { color: '#555', fontSize: 14 },
    fileList: {
        width: '100%', backgroundColor: '#1F2937', borderRadius: 14,
        overflow: 'hidden', borderWidth: 1, borderColor: '#2D3748',
    },
    fileRow: {
        flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10,
        borderBottomWidth: 1, borderBottomColor: '#2D3748',
    },
    fileName: { flex: 1, color: '#FFF', fontSize: 13 },
    addBtn: {
        width: '100%', borderWidth: 2, borderColor: '#10B981', borderStyle: 'dashed',
        borderRadius: 14, paddingVertical: 18, alignItems: 'center',
        backgroundColor: 'rgba(16,185,129,0.05)',
    },
    addBtnDisabled: { borderColor: '#333', backgroundColor: 'transparent' },
    addBtnText: { color: '#10B981', fontSize: 15, fontWeight: '600' },
    addBtnTextDisabled: { color: '#555' },
    analyseBtn: {
        width: '100%', backgroundColor: '#10B981', borderRadius: 14,
        paddingVertical: 18, flexDirection: 'row', alignItems: 'center',
        justifyContent: 'center', gap: 10,
    },
    analyseBtnText: { color: '#000', fontSize: 16, fontWeight: '700' },
    analyzingText: { color: '#10B981', fontSize: 16, fontWeight: '600', marginTop: 16 },
    analyzingSubtext: { color: '#666', fontSize: 13, marginTop: 4 },
    pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
    bankWrap: { width: '100%', gap: 6 },
    bankLabel: { fontSize: 13, fontWeight: '500', color: '#9CA3AF' },
    bankInput: {
        width: '100%', backgroundColor: '#1F2937', borderRadius: 14,
        borderWidth: 1, borderColor: '#2D3748', paddingHorizontal: 14,
        paddingVertical: 12, color: '#FFF', fontSize: 15, fontWeight: '600',
    },
});

// ────────────────────────────────────────────────────────────────────────────

interface OnboardingFlowProps {
    onComplete: () => void;
    initialData?: any;
}

const ANALYSIS_ERROR_MESSAGES = {
    401: 'Your session has expired. Please sign out and sign back in.',
    402: 'Bank statement analysis requires a Pro subscription.',
    429: 'Bank statement analysis is busy right now. Please try again in a minute.',
    500: 'The AI service is not configured on the server. Please contact support.',
    502: 'Atlas couldn\'t read this statement cleanly. CSV exports work best; for PDFs, use an unlocked statement with selectable text.',
};

// Reassuring, staged loader shown while the AI budget is generated — replaces a
// bare spinner with cycling status copy + pulsing skeleton cards so the wait
// feels fast and intentional instead of like dead air.
const PLAN_LOADING_MESSAGES = [
    'Reading your money & goals…',
    'Balancing needs, wants & savings…',
    'Tailoring it to your life stage…',
    'Finalising your plan…',
];

function BudgetGeneratingLoader() {
    const [msgIndex, setMsgIndex] = useState(0);

    useEffect(() => {
        const id = setInterval(() => {
            setMsgIndex((i) => (i + 1) % PLAN_LOADING_MESSAGES.length);
        }, 1500);
        return () => clearInterval(id);
    }, []);

    return (
        <View style={styles.loadingContainer}>
            {/* B1 — bills → scanline → data dots → budget bars → reward pulse */}
            <BuildingFinancialDNA />
            <Text style={styles.loadingText}>Building your financial DNA…</Text>
            <Animated.Text
                key={msgIndex}
                entering={FadeIn.duration(300)}
                style={styles.loadingSubtext}
            >
                {PLAN_LOADING_MESSAGES[msgIndex]}
            </Animated.Text>
        </View>
    );
}

export function OnboardingFlow({ onComplete, initialData }: OnboardingFlowProps) {
    const { user, refreshProfile, hasCompletedOnboarding } = useAuth();
    const router = useRouter();
    const { refreshCurrency } = useCurrency();
    const { refresh: refreshIncomeMode } = useIncomeMode();
    const { language, setLanguage } = useLanguage();
    // tm() = mode-aware translate: no-paycheck users never see payday wording.
    // During onboarding the saved income mode is still unset, so labels that
    // depend on the CURRENT chip selection use tSetup() instead of tm().
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [loading, setLoading] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [aiBudget, setAiBudget] = useState<StashBudgetResponse | null>(null);
    const [step, setStep] = useState<'form' | 'plan'>('form'); // 'form' or 'plan'

    // Auto-detect currency
    const defaultCurrency = detectDefaultCurrency();
    const [currencySymbol, setCurrencySymbol] = useState(defaultCurrency.symbol);

    const [formData, setFormData] = useState({
        nickname: '',
        username: '',
        age: '',
        living_situation: '',
        other_living_situation: '',
        monthly_income: '',
        income_pay_type: 'fixed' as 'fixed' | 'hourly',
        average_weekly_hours: '',
        pay_frequency: 'Monthly',
        next_payday: new Date(),
        current_balance: '',
        primary_goal: '',
        other_primary_goal: '',
        currency_code: defaultCurrency.code,
        currency_symbol: defaultCurrency.symbol,
        stretch_horizon_days: 30,
        stretch_horizon_unit: 'days' as StretchHorizonUnit,
        income_sources: [] as IncomeSource[],
        // ── v5 deferred-auth fields ──────────────────────────────────────
        // How lump-sum money arrives (student_loan chip). Region-neutral:
        // monthly covers SAAS/BAföG, termly covers SLC/semester systems,
        // varies covers family transfers. Never a funding body.
        lump_cadence: null as LumpCadence | null,
        // Arranged overdraft — a cushion, NEVER added to the balance.
        has_overdraft: false,
        overdraft_limit: '',
        // Rent + up to 2 committed bills: the forecaster's fuel.
        rent_amount: '',
        rent_due_day: '',
        rent_frequency: 'monthly' as 'weekly' | 'monthly' | 'termly' | 'yearly',
        bills: [] as { name: string; amount: string; due_day: string }[],
        // Statements picked on the pre-auth standing step ("pick now, analyse
        // after signup") — URIs die across restarts, so the draft restore
        // silently drops entries whose file no longer exists.
        pending_statement_files: [] as { name: string; uri: string }[],
        // Which bank the statements are from (free text, optional). Persists
        // in the draft; at final save it becomes a manual bank account so the
        // detected payments carry source_bank_account_id like the in-app import.
        statement_bank_name: '',
        // Signup-step fields.
        signup_email: '',
        signup_password: '',
        signup_awaiting_confirm: false,
        terms_accepted: false,
        ...initialData,
    });

    // Derived income mode for the current selection. Cadence (how often / how
    // much) is asked of everyone — pocket money often has a weekly rhythm even
    // though it isn't a paycheck. Amount is optional unless they have a job.
    const incomeSources = normalizeIncomeSources(formData.income_sources);
    const derivedIncomeMode = deriveIncomeMode(incomeSources);
    const isNonSalarySetup = derivedIncomeMode !== 'salary' && derivedIncomeMode !== 'unset';
    const tSetup = (key: StringKey) => {
        if (isNonSalarySetup) {
            const variant = `${key}__nosalary`;
            if (hasStringKey(variant)) return t(variant);
        }
        return t(key);
    };
    // Step list — pure data from lib/onboardingSteps; keeping the STEPS name
    // leaves the whole machinery below (progress, analytics, bounds) untouched.
    const hasPendingStatement = formData.pending_statement_files.length > 0;
    const STEPS = React.useMemo(
        () => buildOnboardingSteps({ incomeSources, hasSession: !!user, hasStatement: hasPendingStatement }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [incomeSources.join(','), user?.id, hasPendingStatement]
    );
    const rawIncomeAmount = parseFloat(formData.monthly_income) || 0;
    const setupAverageWeeklyHours = parseFloat(formData.average_weekly_hours) || 0;
    const isHourlySetup = !isNonSalarySetup && formData.income_pay_type === 'hourly';
    const appPayFrequency = toAppPayFrequency(formData.pay_frequency);
    const setupMonthlyIncome = isHourlySetup
        ? estimateHourlyMonthlyIncome(rawIncomeAmount, setupAverageWeeklyHours)
        : isIrregularFrequency(formData.pay_frequency)
            ? rawIncomeAmount
            : getNormalizedMonthly(rawIncomeAmount, appPayFrequency);
    const setupPaycheckAmount = isHourlySetup
        ? estimateHourlyPaycheck(rawIncomeAmount, setupAverageWeeklyHours, appPayFrequency)
        : rawIncomeAmount;

    // Username availability check state — drives the inline hint on the
    // identity step and gates the Continue button. Cooldown / cache uses
    // lib/username helpers, so this only tracks the live debounce result.
    type UsernameStatus =
        | { kind: 'empty' }
        | { kind: 'invalid'; reason: 'too_short' | 'too_long' | 'bad_chars' }
        | { kind: 'checking' }
        | { kind: 'available' }
        | { kind: 'taken'; suggestions: string[] }
        | { kind: 'reserved' }
        | { kind: 'network_error' };
    const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>({ kind: 'empty' });

    // Always-visible "Were you invited?" entry on the identity step — the
    // new-install attribution path. A friend who installs fresh from the App
    // Store can't carry the deep-link code across the install boundary, so they
    // type the code here. A referral code is captured for redeem-on-activation;
    // a goal/split code is stashed and routes into the join screen after setup.
    const [inviteCode, setInviteCode] = useState('');
    const [inviteStatus, setInviteStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
    const [clipboardOffer, setClipboardOffer] = useState<string | null>(null);
    const clipboardChecked = useRef(false);
    const inviteCaptureSource = useRef<'deeplink' | 'clipboard' | 'typed'>('typed');
    // Which kind of invite the entered code resolved to, so the hint + the
    // post-onboarding handoff differ: a referral grants 14d Pro on activation,
    // while a goal/split code routes the new user into the join/accept screen.
    const [inviteKind, setInviteKind] = useState<'referral' | 'goal' | 'split' | null>(null);
    const [inviteGoalName, setInviteGoalName] = useState('');

    useEffect(() => {
        const raw = inviteCode.trim().toUpperCase();
        if (!raw) { setInviteStatus('idle'); setInviteKind(null); void clearOnboardingInvite(); return; }
        if (!/^[A-Z0-9]{4,16}$/.test(raw)) { setInviteStatus('invalid'); setInviteKind(null); void clearOnboardingInvite(); return; }
        let alive = true;
        setInviteStatus('checking');
        const timer = setTimeout(async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();

                // 1. Referral code → both get 14 days of Pro on activation.
                const ownerId = await resolveReferralCode(raw);
                if (!alive) return;
                if (ownerId && ownerId !== user?.id) {
                    setInviteKind('referral');
                    setInviteStatus('valid');
                    void clearOnboardingInvite();
                    // Capture stores it pending; redeem fires on the next activation
                    // value-moment (smart import / first transaction / Atlas / Solon).
                    void capturePendingReferralCode(raw, inviteCaptureSource.current);
                    try { Analytics.referralCodeEntered({ valid: true, kind: 'referral' }); } catch { /* noop */ }
                    return;
                }

                // 2. Shared-goal invite code → land on the goal's join screen.
                const { data: goalData } = await supabase.rpc('get_goal_preview_by_code', { p_invite_code: raw });
                if (!alive) return;
                if (goalData && !goalData.error) {
                    setInviteKind('goal');
                    setInviteGoalName(goalData.name || '');
                    setInviteStatus('valid');
                    await stashOnboardingInvite('goal', raw);
                    try { Analytics.referralCodeEntered({ valid: true, kind: 'goal' }); } catch { /* noop */ }
                    return;
                }

                // 3. Split-bill invite code → land on the bill's join screen.
                const { data: splitData } = await supabase.rpc('get_split_bill_preview', { p_code: raw });
                const splitRow = Array.isArray(splitData) ? splitData[0] : splitData;
                if (!alive) return;
                if (splitRow) {
                    setInviteKind('split');
                    setInviteStatus('valid');
                    await stashOnboardingInvite('split', raw);
                    try { Analytics.referralCodeEntered({ valid: true, kind: 'split' }); } catch { /* noop */ }
                    return;
                }

                setInviteStatus('invalid');
                setInviteKind(null);
                void clearOnboardingInvite();
                try { Analytics.referralCodeEntered({ valid: false }); } catch { /* noop */ }
            } catch {
                if (alive) { setInviteStatus('invalid'); setInviteKind(null); }
            }
        }, 450);
        return () => { alive = false; clearTimeout(timer); };
    }, [inviteCode]);
    const usernameReqToken = useRef(0);

    // Clipboard capture — App Store installs drop ?ref; offer a one-tap pre-fill.
    useEffect(() => {
        if (clipboardChecked.current) return;
        clipboardChecked.current = true;
        let alive = true;
        (async () => {
            const pending = await getPendingReferralCode();
            if (!alive || pending) return;
            try {
                if (Platform.OS === 'ios') {
                    const has = await Clipboard.hasStringAsync();
                    if (!has) return;
                }
                const text = await Clipboard.getStringAsync();
                const code = extractReferralCodeFromText(text);
                if (code && alive) setClipboardOffer(code);
            } catch {
                // clipboard unavailable — skip silently
            }
        })();
        return () => { alive = false; };
    }, []);

    const handlePasteInviteCode = useCallback(async () => {
        try {
            if (Platform.OS === 'ios') {
                const has = await Clipboard.hasStringAsync();
                if (!has) return;
            }
            const text = await Clipboard.getStringAsync();
            const code = extractReferralCodeFromText(text);
            if (code) {
                inviteCaptureSource.current = 'clipboard';
                setInviteCode(code);
            }
        } catch {
            // noop
        }
    }, []);

    const acceptClipboardOffer = useCallback(() => {
        if (!clipboardOffer) return;
        inviteCaptureSource.current = 'clipboard';
        setInviteCode(clipboardOffer);
        setClipboardOffer(null);
    }, [clipboardOffer]);

    // Restore saved onboarding progress on mount (so phone timeout doesn't
    // reset progress). v3 draft: owner-checked (a different signed-in user's
    // draft is never restored) and keyed by step ID, so a reorder can never
    // strand someone on a post-auth step without a session. Old v2 blobs are
    // deleted, not translated — their raw stepIndex is meaningless here.
    useEffect(() => {
        void (async () => {
            await migrateV2Draft();
            const draft = await readDraft(user?.id ?? null);
            if (!draft) return;
            const idx = indexOfStepId(STEPS, draft.stepId);
            if (idx > 0) {
                // Never restore INTO the post-auth phase without a session.
                const boundary = firstPostAuthIndex(STEPS);
                // Age moved to the nickname step (2026-08-27); the signup step
                // no longer checks it. A draft written before the move can sit
                // past nickname with no age, bypassing the 13+ gate — clamp
                // the restore back to nickname so the relocated validation
                // still runs. formData is preserved, so later steps stay
                // pre-filled and the walk forward is quick.
                const savedAge = parseInt(String((draft.data as Record<string, unknown>)?.age ?? ''), 10);
                const ageOk = Number.isFinite(savedAge) && savedAge >= 13 && savedAge <= 120;
                const target = ageOk ? idx : Math.min(idx, indexOfStepId(STEPS, 'nickname'));
                setCurrentStepIndex(user ? target : Math.min(target, boundary - 1));
            }
            const savedFormData = draft.data as Record<string, unknown>;
            // Picked-statement URIs point into the cache dir and rarely
            // survive a reinstall or cache eviction — drop dead entries
            // silently so the post-auth preload never offers a file the
            // analysis step can't read.
            let restoredFiles: { name: string; uri: string }[] = [];
            if (Array.isArray(savedFormData.pending_statement_files)) {
                const candidates = (savedFormData.pending_statement_files as unknown[])
                    .filter((f): f is { name: string; uri: string } =>
                        !!f && typeof (f as any).name === 'string' && typeof (f as any).uri === 'string');
                const checked = await Promise.all(candidates.map(async (f) => {
                    try {
                        const info = await FileSystem.getInfoAsync(f.uri);
                        return info.exists ? f : null;
                    } catch {
                        return null;
                    }
                }));
                restoredFiles = checked.filter((f): f is { name: string; uri: string } => f !== null);
            }
            setFormData((prev: typeof formData) => ({
                ...prev,
                ...savedFormData,
                pending_statement_files: restoredFiles,
                next_payday: savedFormData.next_payday ? new Date(savedFormData.next_payday as string) : prev.next_payday,
            }));
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Persist onboarding progress whenever step changes. Debounced 400ms so a
    // synchronous JSON.stringify + AsyncStorage write doesn't fire on every
    // keystroke (formData churns per character) — the first-impression screen.
    // Passwords never touch the draft: it outlives the process.
    useEffect(() => {
        const t = setTimeout(() => {
            const { signup_password: _omit, ...safeData } = formData;
            void writeDraft({
                version: 3,
                ownerUserId: user?.id ?? null,
                stepId: STEPS[currentStepIndex]?.id ?? STEPS[0].id,
                updatedAt: new Date().toISOString(),
                data: { ...safeData, next_payday: formData.next_payday.toISOString() },
            });
        }, 400);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStepIndex, formData, user?.id]);

    const [showPaywall, setShowPaywall] = useState(false);
    const [showEndPaywall, setShowEndPaywall] = useState(false);
    const [showCelebration, setShowCelebration] = useState(false);
    const [showLinkCardStep, setShowLinkCardStep] = useState(false);
    // Notification soft-ask between the celebration and the link/paywall
    // chain — only shown when OS permission isn't already granted.
    const [showNotifPrimer, setShowNotifPrimer] = useState(false);
    // The reveal's "crunching" beat (labor illusion, 2026-09-01): plays on
    // forward entry to the reveal step, skipped on back-navigation.
    const [revealCrunching, setRevealCrunching] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);

    const [editedBudget, setEditedBudget] = useState<StashBudgetResponse | null>(null);
    const [expandedCard, setExpandedCard] = useState<'needs' | 'wants' | 'savings' | null>(null);

    // Smart import state
    const [smartImportFiles, setSmartImportFiles] = useState<{ name: string; uri: string }[]>([]);
    const [smartImportAnalyzing, setSmartImportAnalyzing] = useState(false);
    // Analysis finished — the smart_import step renders the score + findings
    // review in place instead of the picker.
    const [smartImportDone, setSmartImportDone] = useState(false);
    const [importedSubscriptions, setImportedSubscriptions] = useState<ImportedSubscription[]>([]);
    const [importInsights, setImportInsights] = useState<string[]>([]);
    const [importWarnings, setImportWarnings] = useState<string[]>([]);
    // Spending Score for the scanned statement. Null = nothing worth scoring
    // (no readable spend), and the plan step then renders exactly as it did
    // before the score existed — a placeholder score is worse than no score.
    const [scanScore, setScanScore] = useState<StatementScore | null>(null);
    // The UNTOUCHED analyse-bank-statement payload the score was computed from.
    // Kept whole so the confidence chip reads its evidence (months / txns /
    // accounts) from the same object the maths used.
    const [scanAnalysis, setScanAnalysis] = useState<StatementAnalysisLike | null>(null);
    const SMART_IMPORT_MAX_FILES = 3;
    const [isNavigating, setIsNavigating] = useState(false);
    // Keyboard height so the footer (Back/Next) rides ABOVE the keyboard on
    // text steps instead of hiding behind it. Previously the footer was pinned
    // at bottom:0 outside the KeyboardAvoidingView, so on the identity/age/
    // income steps the keyboard covered the Next button — users tapped it,
    // nothing happened, and they "kept tapping around". (bug: blocked Next.)
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    // Track which income field is currently focused so we show raw vs. formatted value
    const [focusedIncomeField, setFocusedIncomeField] = useState<'monthly_income' | 'average_weekly_hours' | 'current_balance' | null>(null);

    const progress = useSharedValue(0);
    const scrollViewRef = useRef<ScrollView>(null);
    const datePickerAnchorRef = useRef<View>(null);
    // Ignore autoFocus-driven onFocus right after a step change so Next/Back
    // can land on the question at the top instead of jumping to the first field.
    const skipFocusScrollRef = useRef(false);
    const skipFocusScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const scrollOnboardingToTop = useCallback((animated = true) => {
        skipFocusScrollRef.current = true;
        if (skipFocusScrollTimer.current) clearTimeout(skipFocusScrollTimer.current);
        scrollViewRef.current?.scrollTo({ y: 0, animated });
        skipFocusScrollTimer.current = setTimeout(() => {
            skipFocusScrollRef.current = false;
            skipFocusScrollTimer.current = null;
        }, 550);
    }, []);

    const scrollFocusedInputIntoView = useCallback((event: { target: unknown }) => {
        if (skipFocusScrollRef.current) return;
        const scrollView = scrollViewRef.current;
        if (!scrollView) return;

        // Capture the node SYNCHRONOUSLY: React pools/nullifies the synthetic
        // event, so reading event.target inside the deferred `run` below threw
        // the "released/nullified synthetic event" console error on every
        // field focus (reported live 2026-08-27, OnboardingFlow:658).
        const target = event.target as unknown as {
            measureLayout?: (
                relativeTo: View | number,
                onSuccess: (x: number, y: number, width: number, height: number) => void,
                onFail: () => void,
            ) => void;
        } | null;
        if (!target) return;

        const run = () => {
            if (skipFocusScrollRef.current) return;
            const onSuccess = (_x: number, y: number) => {
                // Offset so the field label sitting above the input stays visible.
                scrollView.scrollTo({ y: Math.max(0, y - 80), animated: true });
            };
            const onFail = () => {};

            if (typeof target.measureLayout === 'function') {
                target.measureLayout(scrollView as unknown as View, onSuccess, onFail);
                return;
            }

            const inputHandle = findNodeHandle(target as unknown as number);
            const scrollHandle = findNodeHandle(scrollView);
            if (inputHandle == null || scrollHandle == null) return;
            UIManager.measureLayout(inputHandle, scrollHandle, onFail, onSuccess);
        };

        // Wait for the keyboard to finish sliding so the field isn't covered.
        setTimeout(run, Platform.OS === 'ios' ? 280 : 150);
    }, []);

    // Always land at the top of the new question so the title is on screen.
    useEffect(() => {
        scrollOnboardingToTop(true);
        // Content size can update a frame later as the incoming step mounts.
        const t = setTimeout(() => {
            scrollViewRef.current?.scrollTo({ y: 0, animated: true });
        }, 80);
        return () => clearTimeout(t);
    }, [currentStepIndex, step, scrollOnboardingToTop]);

    // Direction of the last step change so the slide animation matches:
    // forward slides in from the right, back slides in from the left.
    const navDirection = useRef<'forward' | 'back'>('forward');
    // Arm the crunch beat whenever the reveal is entered moving forward
    // (including a draft restore that lands directly on it — navDirection
    // starts as 'forward'). Back-navigation shows the number immediately.
    useEffect(() => {
        setRevealCrunching(
            step === 'form'
            && STEPS[currentStepIndex]?.type === 'reveal'
            && navDirection.current === 'forward',
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStepIndex, step]);
    // Pending auto-advance after a single-choice selection. Cleared on manual
    // Next, on Back, and on unmount so it can never fire across steps.
    const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
    }, []);

    // Lift the footer above the keyboard. iOS reports the keyboard frame via the
    // *Will* events (fire in step with the keyboard slide); LayoutAnimation maps
    // the move onto the keyboard's own easing/duration so the Next button glides
    // up with the keyboard rather than snapping.
    useEffect(() => {
        const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const onShow = (e: any) => {
            const h = e?.endCoordinates?.height ?? 0;
            const duration = e?.duration ?? 250;
            if (Platform.OS === 'ios') {
                LayoutAnimation.configureNext({
                    duration,
                    update: { type: LayoutAnimation.Types.keyboard },
                });
            }
            setKeyboardHeight(h);
        };
        const onHide = (e: any) => {
            const duration = e?.duration ?? 200;
            if (Platform.OS === 'ios') {
                LayoutAnimation.configureNext({
                    duration,
                    update: { type: LayoutAnimation.Types.keyboard },
                });
            }
            setKeyboardHeight(0);
        };
        const showSub = Keyboard.addListener(showEvt, onShow);
        const hideSub = Keyboard.addListener(hideEvt, onHide);
        return () => { showSub.remove(); hideSub.remove(); };
    }, []);

    // Update progress bar
    React.useEffect(() => {
        if (step === 'form') {
            // Floored at 20%: a bar that opens near-empty reads as "you've
            // done nothing", which measurably discourages starts (user call
            // 2026-08-27) — the remaining 80% maps the real step fraction.
            progress.value = withSpring(0.2 + 0.8 * ((currentStepIndex + 1) / STEPS.length), { damping: 18, stiffness: 120, mass: 0.7 });
        } else {
            progress.value = withTiming(1, { duration: 500 });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStepIndex, step]);

    // Funnel: the VIEWED half of each step (completed fires in handleNext) —
    // pre-wall drop-off is unreadable without it.
    React.useEffect(() => {
        const s = STEPS[currentStepIndex];
        if (!s) return;
        try {
            Analytics.onboardingStepViewed({ step: s.id, index: currentStepIndex, pre_auth: s.phase === 'pre_auth' });
        } catch { /* best-effort */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStepIndex]);

    // Live username availability check (180ms debounce, cache hit short-
    // circuits). Mirrors the rules in components/UsernameGate.tsx so users
    // get the same fast-feedback UX during onboarding.
    React.useEffect(() => {
        const trimmed = (formData.username ?? '').trim();
        if (!trimmed) {
            setUsernameStatus({ kind: 'empty' });
            return;
        }
        const fmt: FormatResult = validateUsernameFormat(trimmed);
        if (!fmt.ok) {
            setUsernameStatus({ kind: 'invalid', reason: fmt.reason });
            return;
        }
        if (isReservedUsername(trimmed)) {
            setUsernameStatus({ kind: 'reserved' });
            return;
        }
        const apply = (res: AvailabilityResult) => {
            if (res.available) {
                setUsernameStatus({ kind: 'available' });
            } else if (res.reason === 'taken') {
                const ideas = suggestUsernames(trimmed, user?.id ?? 'anon');
                setUsernameStatus({ kind: 'taken', suggestions: ideas });
            } else if (res.reason === 'reserved') {
                setUsernameStatus({ kind: 'reserved' });
            } else if (res.reason === 'invalid') {
                setUsernameStatus({ kind: 'invalid', reason: 'bad_chars' });
            } else {
                setUsernameStatus({ kind: 'network_error' });
            }
        };
        const cached = getCachedAvailability(trimmed);
        if (cached) { apply(cached); return; }
        setUsernameStatus({ kind: 'checking' });
        const token = ++usernameReqToken.current;
        const timer = setTimeout(async () => {
            const res = await checkUsernameAvailable(trimmed);
            if (token !== usernameReqToken.current) return;
            apply(res);
        }, 180);
        return () => clearTimeout(timer);
    }, [formData.username, user?.id]);

    // Seed editable budget from AI result
    useEffect(() => {
        if (aiBudget && !editedBudget) {
            setEditedBudget(JSON.parse(JSON.stringify(aiBudget)));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [aiBudget]);

    const updateCategoryAmount = (
        bucket: 'needs' | 'wants' | 'savings',
        categoryIndex: number,
        newAmount: string,
    ) => {
        if (!editedBudget) return;
        const parsed = parseFloat(newAmount) || 0;
        const updated = { ...editedBudget };
        const section = { ...updated[bucket] };
        const breakdown = [...section.breakdown];
        breakdown[categoryIndex] = { ...breakdown[categoryIndex], amount: parsed };
        section.breakdown = breakdown;
        section.amount = breakdown.reduce((sum, item) => sum + item.amount, 0);

        // Recalculate percentage based on income
        const income = parseFloat(formData.monthly_income) || 1;
        section.percentage = Math.round((section.amount / income) * 100);

        updated[bucket] = section;
        setEditedBudget(updated);
    };

    const toggleCard = (card: 'needs' | 'wants' | 'savings') => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpandedCard(prev => prev === card ? null : card);
    };

    const toggleImportedSubscription = (index: number) => {
        setImportedSubscriptions(prev => prev.map((sub, idx) => (
            idx === index ? { ...sub, keep: !(sub.keep ?? true) } : sub
        )));
    };

    // One picker for BOTH surfaces — the post-auth smart_import step and the
    // pre-auth standing shortcut — so the accepted types and the duplicate
    // rule can never drift apart.
    const pickStatementFile = async (existing: { name: string; uri: string }[]) => {
        if (existing.length >= SMART_IMPORT_MAX_FILES) return null;
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/plain', 'application/pdf', 'public.comma-separated-values-text', 'public.plain-text'],
                copyToCacheDirectory: true,
                multiple: false,
            });
            if (result.canceled) return null;
            const file = result.assets[0];
            if (existing.some(f => f.name === file.name)) {
                Alert.alert('Already added', 'This file is already in your list.');
                return null;
            }
            return { name: file.name, uri: file.uri };
        } catch {
            Alert.alert('Error', 'Failed to pick the file.');
            return null;
        }
    };

    const handleSmartImportAddFile = async () => {
        const picked = await pickStatementFile(smartImportFiles);
        if (picked) setSmartImportFiles(prev => [...prev, picked]);
    };

    // Standing-step shortcut: pick now, analyse after signup. Files park in
    // formData (and the draft) — the analysis edge function needs a session,
    // so nothing is read or uploaded until the post-auth smart_import step.
    const handleStandingAddStatement = async () => {
        const picked = await pickStatementFile(formData.pending_statement_files);
        if (picked) {
            updateField('pending_statement_files', [...formData.pending_statement_files, picked]);
        }
    };

    // Post-auth pickup: files chosen on the standing step pre-load the
    // smart_import picker AND the scan starts immediately — picking before
    // the wall is clear intent, so the score is built while the signup
    // momentum is warm instead of gating it behind another tap. One-shot and
    // only into an empty picker, so removing a pre-loaded file can never
    // resurrect it on a later identity → smart_import back-navigation.
    const pendingFilesSeeded = useRef(false);
    useEffect(() => {
        if (pendingFilesSeeded.current) return;
        if (STEPS[currentStepIndex]?.type !== 'smart_import_upsell') return;
        const pending = formData.pending_statement_files as { name: string; uri: string }[];
        if (pending.length === 0 || smartImportFiles.length > 0) return;
        pendingFilesSeeded.current = true;
        const seeded = pending.slice(0, SMART_IMPORT_MAX_FILES);
        setSmartImportFiles(seeded);
        // On failure the handler alerts and leaves the seeded picker up, so
        // the user can retry or skip — same recovery as a manual analyse.
        void handleSmartImportAnalyse(seeded);
        // pending length is a dep: a draft can restore DIRECTLY onto
        // smart_import with the files landing a beat after the step index
        // (two separate state commits) — without it the seed fires early
        // into an empty list and never again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStepIndex, formData.pending_statement_files.length]);

    // `filesOverride` lets the post-signup auto-run pass the just-seeded list
    // directly — the state commit hasn't landed yet inside the same effect.
    const handleSmartImportAnalyse = async (filesOverride?: { name: string; uri: string }[]) => {
        const filesToScan = filesOverride ?? smartImportFiles;
        if (filesToScan.length === 0) return;
        setSmartImportAnalyzing(true);

        try {
            Analytics.smartImportStarted({ source: 'onboarding' });

            setImportedSubscriptions([]);
            setImportInsights([]);
            setImportWarnings([]);
            setScanScore(null);
            setScanAnalysis(null);
            setEditedBudget(null);
            setExpandedCard(null);

            // Separate text files and PDFs
            const fileTexts: string[] = [];
            const filePdfs: string[] = []; // base64 encoded

            for (const file of filesToScan) {
                const ext = file.name.toLowerCase().split('.').pop();
                if (ext === 'pdf') {
                    // Read PDF as base64 for Gemini multimodal
                    try {
                        const base64 = await FileSystem.readAsStringAsync(file.uri, {
                            encoding: FileSystem.EncodingType.Base64,
                        });
                        if (!base64 || base64.length < 100) throw new Error('Empty base64');
                        filePdfs.push(base64);
                    } catch {
                        try {
                            const response = await fetch(file.uri);
                            const buffer = await response.arrayBuffer();
                            filePdfs.push(uint8ArrayToBase64(new Uint8Array(buffer)));
                        } catch (pdfErr) {
                            console.error(`Failed to read PDF ${file.name}:`, pdfErr);
                            Alert.alert('PDF Error', `Could not read "${file.name}". Please export it as CSV and try again.`);
                            return;
                        }
                    }
                } else {
                    const response = await fetch(file.uri);
                    const text = await response.text();
                    if (!text || text.trim().length < 20) {
                        Alert.alert('Empty File', `"${file.name}" appears to be empty or unreadable.`);
                        return;
                    }
                    fileTexts.push(text);
                }
            }

            const { data, error } = await invokeAuthedFunction('analyze-bank-statement', {
                body: {
                    file_texts: fileTexts,
                    file_pdfs: filePdfs,
                    context: 'onboarding',
                    // Onboarding never shows the Recent Activity backfill, so the
                    // server can skip the itemized-extraction Gemini call — the
                    // analysis-only path is several times faster, which matters
                    // most right here (a slow first scan loses the user).
                    include_itemized: false,
                },
            });

            if (error || !data?.analysis) {
                const parsedError = await parseFunctionInvokeError(
                    error ?? data?.error ?? 'Could not analyse your statements. Continuing with manual setup.',
                    {
                        defaultMessage: 'Could not analyse your statements. Continuing with manual setup.',
                        statusMessages: ANALYSIS_ERROR_MESSAGES,
                    },
                );
                if (
                    parsedError.status === 402 ||
                    parsedError.code === 'PRO_REQUIRED' ||
                    /\bPRO_REQUIRED\b|pro subscription required/i.test(parsedError.rawMessage ?? parsedError.message)
                ) {
                    setShowPaywall(true);
                    return;
                }
                Alert.alert('Analysis Failed', parsedError.message);
                return;
            }

            const analysis = data.analysis;

            // Spending Score, computed from a SNAPSHOT taken before anything
            // below touches the payload. The budget-scaling loop further down
            // rewrites suggested_budget in place, and a score read off the
            // scaled recommendation reports back the income cap rather than
            // what the user actually spent — same statement, different score.
            //
            // Income: the user's own figure when they gave one. Never 0 or 1 as
            // a stand-in — statementScoreFromAnalysis falls back to the
            // statement's own estimate and, failing that, drops the savings
            // pillar and redistributes its weight.
            const scanSnapshot: StatementAnalysisLike = JSON.parse(JSON.stringify(analysis));
            const scanUserIncome = parseFloat(formData.monthly_income) || 0;
            const computedScanScore = statementScoreFromAnalysis(scanSnapshot, {
                income: scanUserIncome > 0 ? scanUserIncome : undefined,
                currencySymbol: currencySymbol || '£',
                currencyCode: formData.currency_code,
            });
            setScanAnalysis(scanSnapshot);
            setScanScore(computedScanScore);

            // Seed the Money Scan baseline: this IS the user's first statement
            // score, so the scanner's "since your first scan" delta measures
            // from here — otherwise its first in-app scan silently becomes the
            // origin and the chip compares against the wrong scan forever.
            // Write-once + best-effort, mirroring BankImportScreen's keys.
            if (computedScanScore && user?.id) {
                try {
                    const baselineKey = `@stashai:first_statement_score:${user.id}`;
                    const countKey = `@stashai:statement_scans:${user.id}`;
                    const [existingBaseline, existingCount] = await Promise.all([
                        AsyncStorage.getItem(baselineKey),
                        AsyncStorage.getItem(countKey),
                    ]);
                    if (existingBaseline == null) {
                        await AsyncStorage.setItem(baselineKey, String(computedScanScore.score));
                    }
                    await AsyncStorage.setItem(countKey, String((parseInt(existingCount ?? '0', 10) || 0) + 1));
                } catch { /* best-effort — a failed write must never break the scan */ }
            }

            // Store subscriptions to insert on final save. Rows whose name
            // matches a bill (or rent) the user already typed on the standing
            // step default to OFF and get an "Already added" tag — the review
            // offers the ones they haven't seen, not duplicates.
            const standingNames = new Set<string>(
                (formData.bills as { name: string }[])
                    .map(b => b.name.trim().toLowerCase())
                    .filter(Boolean),
            );
            if (parseFloat(formData.rent_amount) > 0) standingNames.add('rent');
            const detectedSubscriptions = Array.isArray(analysis.subscriptions)
                ? analysis.subscriptions.map((sub: any) => {
                    const name = String(sub.name || 'Unknown subscription');
                    const alreadyTracked = standingNames.has(name.trim().toLowerCase());
                    return {
                        name,
                        amount: Number(sub.amount) || 0,
                        frequency: sub.frequency || 'monthly',
                        last_transaction_date: sub.last_transaction_date || null,
                        next_due_date: sub.next_due_date || null,
                        keep: !alreadyTracked,
                        alreadyTracked,
                    };
                })
                : [];
            setImportedSubscriptions(detectedSubscriptions);
            setImportInsights(Array.isArray(analysis.insights) ? analysis.insights : []);
            setImportWarnings(Array.isArray(analysis.warnings) ? analysis.warnings : []);

            // Convert suggested_budget → StashBudgetResponse format
            const sb = analysis.suggested_budget;
            if (!sb) {
                Alert.alert('Analysis Failed', 'Atlas could not build a spending breakdown from this statement.');
                return;
            }

            const toBreakdown = (cats: Record<string, number>) =>
                Object.entries(cats).map(([category, amount]) => ({ category, amount: Number(amount) }));

            let needsAmt = sb.needs?.total || 0;
            let wantsAmt = sb.wants?.total || 0;
            let savingsAmt = sb.savings?.total || 0;

            // Income + cap decision lives in lib/onboardingImportBudget.ts: with
            // no income signal (lump/termly users skip the optional field and
            // some statements show no recognizable deposit) the AI split stands
            // uncapped — a placeholder income here used to zero every category.
            const budgetTotal = needsAmt + wantsAmt + savingsAmt;
            const { scale, pctBase } = resolveImportBudgetBasis(
                formData.monthly_income,
                analysis.monthly_income_estimate,
                budgetTotal,
            );
            if (scale !== 1) {
                needsAmt = roundMoney(needsAmt * scale, formData.currency_code);
                wantsAmt = roundMoney(wantsAmt * scale, formData.currency_code);
                savingsAmt = roundMoney(savingsAmt * scale, formData.currency_code);

                // Also scale down categories
                if (sb.needs?.categories) {
                    for (const key of Object.keys(sb.needs.categories)) {
                        sb.needs.categories[key] = roundMoney(sb.needs.categories[key] * scale, formData.currency_code);
                    }
                }
                if (sb.wants?.categories) {
                    for (const key of Object.keys(sb.wants.categories)) {
                        sb.wants.categories[key] = roundMoney(sb.wants.categories[key] * scale, formData.currency_code);
                    }
                }
                if (sb.savings?.categories) {
                    for (const key of Object.keys(sb.savings.categories)) {
                        sb.savings.categories[key] = roundMoney(sb.savings.categories[key] * scale, formData.currency_code);
                    }
                }
            }

            const pctOf = (amt: number) => (pctBase > 0 ? Math.round((amt / pctBase) * 100) : 0);
            const budget: StashBudgetResponse = {
                needs: {
                    amount: needsAmt,
                    percentage: pctOf(needsAmt),
                    breakdown: toBreakdown(sb.needs?.categories || {}),
                },
                wants: {
                    amount: wantsAmt,
                    percentage: pctOf(wantsAmt),
                    breakdown: toBreakdown(sb.wants?.categories || {}),
                },
                savings: {
                    amount: savingsAmt,
                    percentage: pctOf(savingsAmt),
                    breakdown: toBreakdown(sb.savings?.categories || {}),
                },
                advice: analysis.insights?.[0] || 'Budget generated from your bank statements.',
            };
            setEditedBudget(null);
            setAiBudget(budget);

            Analytics.smartImportCompleted({ source: 'onboarding', subscriptions_detected: detectedSubscriptions.length });
            markActivatedOnce('smart_import').catch(() => {});
            // Smart import is an activation value-moment — redeem any invite code
            // so the referral reward lands now (typed on identity, or captured
            // from the deep link / clipboard before the wall).
            void redeemPendingReferral({ force: true });

            // Results render IN PLACE on this step (score + what the scan
            // found, with add/skip toggles) — the user reviews and continues
            // to identity themselves. The full save stays after identity:
            // saving earlier flips has_completed_onboarding and the route
            // guard evicts the user mid-flow.
            setSmartImportDone(true);
            scrollOnboardingToTop(true);
        } catch (e: any) {
            const parsedError = await parseFunctionInvokeError(e, {
                defaultMessage: 'Something went wrong while analysing your statements.',
                statusMessages: ANALYSIS_ERROR_MESSAGES,
            });
            if (
                parsedError.status === 402 ||
                parsedError.code === 'PRO_REQUIRED' ||
                /\bPRO_REQUIRED\b|pro subscription required/i.test(parsedError.rawMessage ?? parsedError.message)
            ) {
                setShowPaywall(true);
                return;
            }
            Alert.alert('Analysis Failed', parsedError.message);
        } finally {
            setSmartImportAnalyzing(false);
        }
    };

    // Funnel entry: fire once when the onboarding flow mounts.
    useEffect(() => {
        try { Analytics.onboardingStarted(); } catch {}
    }, []);

    const handleNext = async () => {
        if (isNavigating) return;
        if (autoAdvanceTimer.current) { clearTimeout(autoAdvanceTimer.current); autoAdvanceTimer.current = null; }
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        // Step-level onboarding funnel: record the step the user just completed.
        try { Analytics.onboardingStepCompleted(STEPS[currentStepIndex]?.id ?? `step_${currentStepIndex}`); } catch {}
        if (STEPS[currentStepIndex]?.id === 'money_sources') {
            try {
                Analytics.onboardingMoneySourcesSelected({
                    sources: incomeSources,
                    derived_mode: derivedIncomeMode,
                });
            } catch {}
        }
        // Brief tap-lock to swallow double-taps — the step itself advances
        // instantly; the old 300ms pre-advance wait read as lag, not polish.
        setIsNavigating(true);
        setTimeout(() => setIsNavigating(false), 350);
        navDirection.current = 'forward';
        scrollOnboardingToTop(true);
        if (currentStepIndex < STEPS.length - 1) {
            setCurrentStepIndex(prev => prev + 1);
        } else if (aiBudget) {
            // A statement analysis on the smart_import step already built the
            // budget — regenerating from the typed answers would clobber the
            // real numbers. Straight to the review.
            Keyboard.dismiss();
            setStep('plan');
        } else {
            // Form complete, trigger AI
            await handleGeneratePlan();
        }
    };

    const handleBack = () => {
        if (autoAdvanceTimer.current) { clearTimeout(autoAdvanceTimer.current); autoAdvanceTimer.current = null; }
        scrollOnboardingToTop(true);
        if (step === 'plan') {
            setStep('form');
            setEditedBudget(null); // Reset so it re-syncs on next generate
            setExpandedCard(null);
            return;
        }
        // Once a session exists, back must never walk from a post-auth step
        // across the wall into pre-auth territory (those answers are already
        // persisted, and the signup step would render for a signed-in user).
        if (!canGoBackAcrossWall(STEPS, currentStepIndex, !!user)) return;
        if (currentStepIndex > 0) {
            navDirection.current = 'back';
            setCurrentStepIndex(prev => prev - 1);
        }
    };

    // ── The wall opens ────────────────────────────────────────────────────
    // The instant a session lands while the user stands on the signup step,
    // move them across the wall. The signup step renders IN PLACE (pushing a
    // route would remount the flow and lose formData); this effect is the
    // only forward path past it. Also fires a tiny idempotent core persist —
    // id + language + currency only. The FULL save (handleFinalSave) stays at
    // the very end: it flips has_completed_onboarding, which must not happen
    // with identity + smart_import still to run.
    useEffect(() => {
        if (!user) return;
        if (STEPS[currentStepIndex]?.type !== 'signup') return;
        // Wait for the profile fetch: null = unknown. A RETURNING user who
        // tapped "Continue with Apple" here (thinking it's signup) must go
        // home with their existing profile untouched — never across the wall
        // into identity/smart_import, and their anonymous draft is discarded
        // by AuthContext's applySession.
        if (hasCompletedOnboarding === null) return;
        if (hasCompletedOnboarding === true) {
            clearDraft().catch(() => {});
            router.replace('/(tabs)');
            return;
        }
        void (async () => {
            try {
                await supabase.from('profiles').upsert({ id: user.id }, { onConflict: 'id', ignoreDuplicates: true });
                await supabase
                    .from('profiles')
                    .update({
                        language: language ?? null,
                        currency_code: formData.currency_code,
                        currency_symbol: formData.currency_symbol,
                        region_code: regionCodeForCurrency(formData.currency_code) ?? null,
                    })
                    .eq('id', user.id);
            } catch { /* best-effort — handleFinalSave writes everything again */ }
        })();
        navDirection.current = 'forward';
        scrollOnboardingToTop(true);
        setCurrentStepIndex(firstPostAuthIndex(STEPS));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, hasCompletedOnboarding, currentStepIndex, STEPS]);

    const handleGeneratePlan = async () => {
        Keyboard.dismiss(); // Dismiss keyboard before showing loading/plan
        setAnalyzing(true);
        setStep('plan'); // Switch to plan view (will show loading initially)

        try {
            const income = setupMonthlyIncome;

            const budget = await generateStashBudget({
                age: parseInt(formData.age) || 0,
                occupation: '',
                income,
                living_situation: formData.living_situation,
                currency_symbol: currencySymbol,
                currency_code: formData.currency_code,
                primary_goal: formData.primary_goal,
                dependents: false,
            });

            setAiBudget(budget);
        } catch (e) {
            console.error(e);
            // AI failed — skip budget generation and go straight to save
            await handleFinalSave();
        } finally {
            setAnalyzing(false);
        }
    };


    // Growth plan #2: deliver the aha by bridging onboarding → Atlas. Saves the
    // plan exactly like "Save Plan", but flags the handoff so onboarding's
    // completion drops the user straight into an Atlas chat about their new budget.
    const handleAskAtlasAboutPlan = async () => {
        try { await AsyncStorage.setItem('@stashai:onboarding_ask_atlas', '1'); } catch { /* best-effort */ }
        Analytics.onboardingAskAtlas();
        await handleFinalSave();
    };

    const handleFinalSave = async () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        // user from context may be stale after a token refresh during the
        // onboarding flow.  Fall back to the Supabase session directly.
        let activeUser = user;
        if (!activeUser) {
            const { data: { session: freshSession } } = await supabase.auth.getSession();
            activeUser = freshSession?.user ?? null;
        }
        if (!activeUser) {
            Alert.alert('Error', 'No user found. Please sign in again.');
            return;
        }

        // ── Returning-user guard ──────────────────────────────────────────
        // Anonymous pre-signup answers must NEVER be flushed onto a profile
        // that already completed onboarding: set_username has a 7-day
        // cooldown a stray call would burn, and the Starting Balance insert
        // would corrupt a live wallet. Re-read the flag server-side rather
        // than trusting local state; on any doubt, do nothing destructive.
        try {
            const { data: existing } = await supabase
                .from('profiles')
                .select('has_completed_onboarding')
                .eq('id', activeUser.id)
                .single();
            if (existing?.has_completed_onboarding === true) {
                await clearDraft();
                router.replace('/(tabs)');
                return;
            }
        } catch { /* profile row may not exist yet — that IS the new-user path */ }

        // ── Payday same-day check ─────────────────────────────────────────
        // If next_payday is today, ask whether pay has already landed so we
        // can set the correct opening balance.
        const baseBalance = parseFloat(formData.current_balance) || 0;
        const income = parseFloat(formData.monthly_income) || 0;

        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);
        const paydayDate = formData.next_payday instanceof Date
            ? new Date(formData.next_payday)
            : new Date(formData.next_payday);
        paydayDate.setHours(0, 0, 0, 0);
        const paydayIsToday = paydayDate.getTime() === todayMidnight.getTime() && income > 0;

        let currentBalance = baseBalance;
        if (paydayIsToday) {
            if (Platform.OS === 'web') {
                // React-native-web's Alert.alert silently no-ops the button
                // callbacks, so the await Promise below would hang on web —
                // which is exactly what the user reported when "save plans"
                // didn't work on a different browser. Use the browser's
                // native confirm so the choice resolves synchronously.
                const alreadyIn = window.confirm(tSetup('onboarding_money_landed_body'));
                currentBalance = alreadyIn ? baseBalance : baseBalance + income;
            } else {
                currentBalance = await new Promise<number>((resolve) => {
                    Alert.alert(
                        tSetup('onboarding_money_landed_title'),
                        tSetup('onboarding_money_landed_question'),
                        [
                            {
                                text: translateUiString("Yes, it's in my account"),
                                onPress: () => resolve(baseBalance),
                            },
                            {
                                text: translateUiString('Not yet, later today'),
                                onPress: () => resolve(baseBalance + income),
                            },
                        ],
                        { cancelable: false }
                    );
                });
            }
        }

        setLoading(true);

        try {

            // Resolve 'Other' free-text overrides
            const living_situation = formData.living_situation === 'Other'
                ? (formData.other_living_situation || 'Other')
                : formData.living_situation;

            const primary_goal = formData.primary_goal === 'Other'
                ? (formData.other_primary_goal || 'Other')
                : formData.primary_goal;

            // Lump-funded without a job: a termly/yearly/varies instalment must
            // NEVER persist as a monthly pay_frequency — the income processor
            // would re-add the whole instalment every month. Store it as
            // irregular (no scheduled payday) and let stretch_horizon_days
            // carry "make it last until the next lump".
            const lumpOnly = incomeSources.includes('student_loan')
                && !incomeSources.includes('job')
                && formData.lump_cadence !== null
                && formData.lump_cadence !== 'monthly';
            const effectivePayFrequency = lumpOnly ? 'Irregular' : formData.pay_frequency;
            const pay_frequency = toDbPayFrequency(effectivePayFrequency);
            const isIrregular = isIrregularFrequency(effectivePayFrequency);

            // Format next_payday Date → 'YYYY-MM-DD' for Postgres DATE column,
            // from the LOCAL calendar parts — toISOString() shifts a local-
            // midnight date to the previous day for every UTC+ timezone (UK
            // BST), which would bake the wrong weekday into the 7/14-day
            // weekly cadence anchor (audit F10/M3).
            // For irregular users, next_payday is null (no scheduled payday).
            const next_payday = isIrregular
                ? null
                : (formData.next_payday instanceof Date
                    ? toDateString(formData.next_payday)
                    : formData.next_payday);

            // Lump-funded with a known future date: the stretch horizon spans
            // to that date, so safe-to-spend divides by the real runway.
            let effectiveStretchDays = formData.stretch_horizon_days;
            if (lumpOnly && formData.lump_cadence !== 'varies' && formData.next_payday instanceof Date) {
                const todayLocal = new Date();
                todayLocal.setHours(0, 0, 0, 0);
                const lumpDay = new Date(formData.next_payday);
                lumpDay.setHours(0, 0, 0, 0);
                const daysToLump = Math.round((lumpDay.getTime() - todayLocal.getTime()) / 86400000);
                if (daysToLump >= 7 && daysToLump <= 200) effectiveStretchDays = daysToLump;
            }

            // ── Step 0: Ensure profile row exists ────────────────────────────
            // transactions.user_id references profiles(id) ON DELETE CASCADE.
            // If the auto-create trigger hasn't fired yet (e.g. user signed up
            // before the trigger was deployed), the transaction INSERT will fail
            // with FK violation 23503.  This upsert is a no-op when the row
            // already exists (ignoreDuplicates = ON CONFLICT DO NOTHING).
            const { error: ensureProfileError } = await supabase
                .from('profiles')
                .upsert({ id: activeUser.id }, { onConflict: 'id', ignoreDuplicates: true });

            if (ensureProfileError) throw ensureProfileError;

            // ── Step 0a: Identity (nickname + username) ───────────────────────
            // Both writes funnel through SECURITY DEFINER RPCs that own format
            // validation, blocklists, and the 7-day cooldown. We call them
            // BEFORE the profile UPDATE so the gate-style "pick a username"
            // modal never has to fire after onboarding.
            const trimmedNickname = (formData.nickname ?? '').trim();
            if (trimmedNickname) {
                const { data: nickRes, error: nickErr } = await supabase
                    .rpc('set_nickname', { p_nickname: trimmedNickname });
                if (nickErr) {
                    console.warn('[onboarding] set_nickname rpc error', nickErr.message);
                } else if (nickRes && nickRes.ok === false && nickRes.code !== 'cooldown') {
                    // Cooldown is non-fatal — the user already had a nickname.
                    // Other errors (invalid_length / inappropriate) deserve a heads-up
                    // but shouldn't block onboarding completion.
                    console.warn('[onboarding] set_nickname rejected', nickRes);
                }
            }

            const trimmedUsername = (formData.username ?? '').trim();
            if (trimmedUsername) {
                const { data: uRes, error: uErr } = await supabase
                    .rpc('set_username', { p_username: trimmedUsername });
                if (uErr) {
                    console.warn('[onboarding] set_username rpc error', uErr.message);
                } else if (uRes && uRes.ok === false && uRes.code !== 'cooldown') {
                    console.warn('[onboarding] set_username rejected', uRes);
                }
            }

            // ── Step 1: Insert starting balance transaction ───────────────────
            // Runs BEFORE the profile update so trg_on_transaction_insert sets
            // current_account_balance first. The seed trigger on the profile
            // update then reaffirms the same value rather than doubling it.
            if (currentBalance > 0) {
                const { error: txError } = await supabase
                    .from('transactions')
                    .insert({
                        user_id: activeUser.id,
                        merchant: 'Starting Balance',
                        amount: currentBalance,
                        type: 'income',
                        category: 'Initial Setup',
                        is_verified: true,
                    });

                if (txError) throw txError;
            }

            // ── Step 2: Update profile & mark onboarding complete ─────────────
            // manual_wallet_balance is set here so the wallet display is correct.
            // has_completed_onboarding: true triggers the seed trigger which sets
            // current_account_balance = manual_wallet_balance — the same value
            // already written by the transaction trigger above. No double-count.
            // Build budget_limits JSONB from the (possibly edited) budget
            const budgetToSave = editedBudget || aiBudget;
            const budgetLimits = budgetToSave ? {
                needs: { amount: budgetToSave.needs.amount, percentage: budgetToSave.needs.percentage, breakdown: budgetToSave.needs.breakdown },
                wants: { amount: budgetToSave.wants.amount, percentage: budgetToSave.wants.percentage, breakdown: budgetToSave.wants.breakdown },
                savings: { amount: budgetToSave.savings.amount, percentage: budgetToSave.savings.percentage, breakdown: budgetToSave.savings.breakdown },
            } : undefined;

            const regionCode = regionCodeForCurrency(formData.currency_code);

            const { error: profileError } = await supabase
                .from('profiles')
                .update({
                    age: parseInt(formData.age) || null,
                    living_situation,
                    monthly_income: setupMonthlyIncome,
                    income_amount: setupPaycheckAmount,
                    income_pay_type: isHourlySetup ? 'hourly' : 'fixed',
                    hourly_rate: isHourlySetup ? rawIncomeAmount : null,
                    average_weekly_hours: isHourlySetup ? setupAverageWeeklyHours : null,
                    hours_prompt_enabled: isHourlySetup,
                    hours_prompt_lead_days: 1,
                    pay_frequency,
                    next_payday,
                    pay_day: isIrregular
                        ? null
                        : (formData.next_payday instanceof Date
                            ? formData.next_payday.getDate()
                            : new Date(formData.next_payday).getDate()),
                    // UK/EU salaried payrolls pay early when payday lands on a
                    // weekend/holiday; without this flag, safe-to-spend assumes the
                    // nominal date and miscounts the days until money arrives.
                    // Onboarding doesn't ask, so derive the regional default here —
                    // the Profile → Income "Only on Working Days" toggle overrides it.
                    // A weekly/bi-weekly anchor is an explicit weekday choice
                    // (including Sunday). Only infer the regional working-day
                    // convention for fixed monthly salaries; every other
                    // schedule keeps the exact date the user selected.
                    working_days_only: isIrregular || isNonSalarySetup || isHourlySetup || appPayFrequency !== 'monthly'
                        ? false
                        : (regionCode === 'GB' || regionCode === 'EU'),
                    stretch_horizon_days: effectiveStretchDays ?? 30,
                    // How money actually reaches this user. Drives payday-feature
                    // suppression and the AI's framing app-wide.
                    income_sources: incomeSources,
                    income_mode: derivedIncomeMode,
                    manual_wallet_balance: currentBalance,
                    primary_goal,
                    currency_code: formData.currency_code,
                    currency_symbol: formData.currency_symbol,
                    // Persist the tax jurisdiction derived from the chosen currency so the
                    // tax card resolves to the right region (or hides) from first launch.
                    region_code: regionCode,
                    region_source: 'user_selected',
                    region_updated_at: new Date().toISOString(),
                    has_completed_onboarding: true,
                    ...(budgetLimits && { budget_limits: budgetLimits }),
                    ...(budgetToSave && { monthly_budget: budgetToSave.needs.amount + budgetToSave.wants.amount }),
                })
                .eq('id', activeUser.id);

            if (profileError) throw profileError;

            // The root provider fetched before this row existed — pull the answer in
            // so the dashboard adapts immediately instead of after a relaunch.
            refreshIncomeMode().catch(() => {});

            // ── Payday notification ───────────────────────────────────────────
            // Only schedule for users with a real payday. Irregular users get
            // any previously-scheduled push cancelled (defensive — covers users
            // re-doing onboarding after switching to irregular).
            if (isIrregular) {
                cancelPaydayMidnightNotification().catch(() => {});
                cancelHourlyHoursNotification().catch(() => {});
            } else if (isHourlySetup && formData.next_payday instanceof Date && rawIncomeAmount > 0) {
                cancelPaydayMidnightNotification().catch(() => {});
                scheduleHourlyHoursNotification(formData.next_payday, 1).catch(() => {});
            } else if (formData.next_payday instanceof Date && rawIncomeAmount > 0) {
                cancelHourlyHoursNotification().catch(() => {});
                schedulePaydayMidnightNotification(
                    formData.next_payday,
                    setupPaycheckAmount,
                    currencySymbol,
                ).catch(() => {});
            }

            // ── Step 3: Populate category_budgets from AI breakdown ───────────
            // The dashboard reads from category_budgets table, not budget_limits JSON.
            // The AI breakdown uses freeform names ("Rent/Mortgage", "Dining Out")
            // that transactions/EditBudgetModal can never match — fold everything
            // onto the canonical categories before writing. Savings is a goal, not
            // a spending ceiling (monthly_budget already excludes it), so it never
            // becomes a category_budgets card — mirrors BankImportScreen.
            if (budgetToSave) {
                const folded = foldBudgetLinesToCanonical(
                    [...budgetToSave.needs.breakdown, ...budgetToSave.wants.breakdown],
                    { excludeSavings: true, currencyCode: formData.currency_code },
                );
                const categoryRows = Object.entries(folded).map(([category_name, monthly_limit]) => ({
                    user_id: activeUser!.id,
                    category_name,
                    monthly_limit,
                }));

                if (categoryRows.length > 0) {
                    // Re-onboarding replaces the budget: prune every existing row
                    // this plan doesn't set — stale canonical limits, the Savings
                    // card, AND legacy freeform rows ("Rent/Mortgage") which the
                    // dashboard would otherwise fold on top of the new canonical
                    // rows (double-count).
                    const keepNames = new Set(categoryRows.map(r => r.category_name));
                    const { data: existingBudgetRows } = await supabase
                        .from('category_budgets')
                        .select('category_name')
                        .eq('user_id', activeUser!.id);
                    const toDelete = [...new Set((existingBudgetRows ?? []).map((r: any) => String(r.category_name)))]
                        .filter(c => !keepNames.has(c));
                    if (toDelete.length > 0) {
                        await supabase
                            .from('category_budgets')
                            .delete()
                            .eq('user_id', activeUser!.id)
                            .in('category_name', toDelete);
                    }

                    const { error: catBudgetError } = await supabase
                        .from('category_budgets')
                        .upsert(categoryRows, { onConflict: 'user_id,category_name' });
                    // Don't block onboarding completion on this — but never
                    // swallow it silently either; a failure here is exactly the
                    // "my budget didn't save" report.
                    if (catBudgetError) console.error('[Onboarding] category_budgets upsert failed:', catBudgetError);
                }
            }

            // ── Step 3b: rent + committed bills from the standing step ─────────
            // Same recurring_payments shape as the AI-detected subs below, so
            // the calendar's obligations feed and the balance forecaster see
            // them on day one — this is the fuel the reveal ran on. Termly and
            // yearly rent map to 'yearly' (nothing monthly-cycles a termly
            // lump); the due day rolls to the next occurrence.
            {
                const standingRows: { user_id: string; name: string; amount: number; frequency: string; next_due_date: string; source: string; currency_code: string }[] = [];
                const nextDueIso = (dueDay: number | null): string => {
                    const base = new Date();
                    base.setHours(0, 0, 0, 0);
                    if (!dueDay || dueDay < 1 || dueDay > 31) {
                        const d = new Date(base); d.setDate(d.getDate() + 14);
                        return toDateString(d);
                    }
                    const clampDay = (y: number, m: number, day: number) =>
                        new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
                    let cand = clampDay(base.getFullYear(), base.getMonth(), dueDay);
                    if (cand.getTime() <= base.getTime()) cand = clampDay(base.getFullYear(), base.getMonth() + 1, dueDay);
                    return toDateString(cand);
                };
                const rentAmountNum = parseFloat(formData.rent_amount) || 0;
                if (rentAmountNum > 0) {
                    standingRows.push({
                        user_id: activeUser!.id,
                        name: 'Rent',
                        amount: rentAmountNum,
                        frequency: formData.rent_frequency === 'weekly' ? 'weekly'
                            : formData.rent_frequency === 'monthly' ? 'monthly'
                            : 'yearly',
                        next_due_date: nextDueIso(parseInt(formData.rent_due_day, 10) || null),
                        source: 'onboarding',
                        currency_code: formData.currency_code,
                    });
                }
                for (const bill of (formData.bills as { name: string; amount: string; due_day: string }[])) {
                    const amountNum = parseFloat(bill.amount) || 0;
                    if (amountNum > 0 && bill.name.trim()) {
                        standingRows.push({
                            user_id: activeUser!.id,
                            name: bill.name.trim(),
                            amount: amountNum,
                            frequency: 'monthly',
                            next_due_date: nextDueIso(parseInt(bill.due_day, 10) || null),
                            source: 'onboarding',
                            currency_code: formData.currency_code,
                        });
                    }
                }
                if (standingRows.length > 0) {
                    await supabase
                        .from('recurring_payments')
                        .upsert(standingRows, { onConflict: 'user_id,name', ignoreDuplicates: true });
                }
            }

            // ── Step 4: Save AI-detected subscriptions from smart import ────────
            // Which bank the statements came from (asked at pick time). Becomes
            // a manual bank account — the same shape the in-app import screen's
            // account picker creates — so detected payments carry
            // source_bank_account_id. Best-effort: never blocks onboarding.
            let importAccountId: string | null = null;
            const statementBank = String(formData.statement_bank_name ?? '').trim();
            if (statementBank && scanAnalysis) {
                try {
                    const { data: existingAcct } = await supabase
                        .from('bank_accounts')
                        .select('id')
                        .eq('user_id', activeUser!.id)
                        .eq('account_name', statementBank)
                        .eq('is_manual', true)
                        .limit(1);
                    if (existingAcct?.[0]?.id) {
                        importAccountId = existingAcct[0].id;
                    } else {
                        const { data: connectionId } = await supabase.rpc(
                            'ensure_manual_bank_connection_for_institution',
                            { p_user_id: activeUser!.id, p_institution_name: statementBank },
                        );
                        if (connectionId) {
                            const { data: acctRow } = await supabase
                                .from('bank_accounts')
                                .insert(buildManualBankAccountPayload({
                                    userId: activeUser!.id,
                                    connectionId,
                                    accountLabel: statementBank,
                                    institutionDisplayName: statementBank,
                                    accountType: 'TRANSACTION',
                                    balance: '0',
                                    currency: formData.currency_code,
                                    cardColor: null,
                                }))
                                .select('id')
                                .single();
                            importAccountId = acctRow?.id ?? null;
                        }
                    }
                } catch { /* attribution is best-effort */ }
            }

            const selectedImportedSubscriptions = importedSubscriptions.filter(sub => sub.keep !== false);
            if (selectedImportedSubscriptions.length > 0) {
                // Resolve each subscription's real billing schedule from
                // last_transaction_date / next_due_date returned by the
                // analyze-bank-statement edge function. Never fall back to
                // first-of-next-month or today.getDate() — see bug-152.
                const resolvedSubs = selectedImportedSubscriptions.map(sub => ({
                    sub,
                    schedule: resolveBillingSchedule(sub),
                }));

                const subRows = resolvedSubs.map(({ sub, schedule }) => ({
                    user_id: activeUser!.id,
                    name: sub.name,
                    amount: sub.amount,
                    frequency: sub.frequency || 'monthly',
                    next_due_date: schedule.nextBillingDate,
                    source: 'ai_detected',
                    ...(importAccountId ? { source_bank_account_id: importAccountId } : {}),
                }));

                await supabase
                    .from('recurring_payments')
                    .upsert(subRows, { onConflict: 'user_id,name', ignoreDuplicates: true });

                // Also add to subscriptions table so they appear in billing/audit tabs.
                // billing_day is the resolved day-of-month, NOT today.getDate(),
                // so the carousel/billing worker rolls future cycles correctly.
                for (const { sub, schedule } of resolvedSubs) {
                    const { data: existing } = await supabase
                        .from('subscriptions')
                        .select('id')
                        .eq('user_id', activeUser!.id)
                        .eq('merchant', sub.name)
                        .limit(1);
                    if (!existing || existing.length === 0) {
                        await supabase.from('subscriptions').insert({
                            user_id: activeUser!.id,
                            name: sub.name,
                            merchant: sub.name,
                            amount: sub.amount,
                            cycle: (sub.frequency === 'yearly' || sub.frequency === 'annual') ? 'yearly' : 'monthly',
                            category: 'Subscriptions',
                            billing_day: schedule.billingDay,
                            next_billing_date: schedule.nextBillingDate,
                            is_active: true,
                            ...(importAccountId ? { source_bank_account_id: importAccountId } : {}),
                        });
                    }
                }
            }

            // Clear saved onboarding progress on completion
            clearDraft().catch(() => {});

            // Pull the new username/nickname into AuthContext so screens that
            // read useAuth().username (chat header, friend search) see the
            // updated value without waiting for a cold-start refetch.
            await refreshProfile().catch(() => {});

            // Refresh CurrencyContext so the app immediately reflects the user's chosen currency
            await refreshCurrency().catch(() => {});

            // Force-sync subscription status now so the link-card step's Pro
            // re-check (which decides whether the paywall shows) reads fresh.
            await getSubscriptionStatus({ forceSync: true });
            Analytics.onboardingCompleted({
                living_situation: formData.living_situation,
                primary_goal: formData.primary_goal,
            });
            // "You're In" celebration first; its onDone opens the link-card
            // interstitial (then the paywall for free users — handled in the
            // Modal's onContinue). Pro users skip only the paywall, not this.
            setShowCelebration(true);
        } catch (err: any) {
            console.error('Onboarding save error:', err);
            Alert.alert('Save Failed', 'Could not save your profile. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const updateField = (field: string, value: any) => {
        setFormData((prev: any) => ({ ...prev, [field]: value }));
    };

    // Discrete selection (chips, cards, segments) with a light haptic so every
    // choice gives instant tactile confirmation.
    const selectOption = (field: string, value: string) => {
        void Haptics.selectionAsync().catch(() => {});
        updateField(field, value);
    };

    // Single-choice steps (living situation, primary goal) advance on their
    // own shortly after a pick — the selection state stays visible for a beat,
    // then the flow carries the user forward without hunting for Next.
    // 'Other' opens a free-text field, so it never auto-advances.
    const selectAndAdvance = (field: string, value: string) => {
        selectOption(field, value);
        if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
        if (value === 'Other') { autoAdvanceTimer.current = null; return; }
        autoAdvanceTimer.current = setTimeout(() => {
            autoAdvanceTimer.current = null;
            handleNext();
        }, 450);
    };

    const dismissKeyboard = () => Keyboard.dismiss();

    const cleanIntegerInput = (text: string, maxLength?: number) => {
        const cleaned = text.replace(/[^0-9]/g, '');
        return typeof maxLength === 'number' ? cleaned.slice(0, maxLength) : cleaned;
    };

    const cleanDecimalInput = (text: string) => {
        const normalized = text.replace(/,/g, '.').replace(/[^0-9.]/g, '');
        const [whole, ...decimalParts] = normalized.split('.');
        if (decimalParts.length === 0) return whole;
        return `${whole}.${decimalParts.join('').slice(0, 2)}`;
    };

    // Format a raw numeric string with thousands-separators for display
    const formatWithCommas = (raw: string): string => {
        const stripped = raw.replace(/,/g, '');
        const num = parseFloat(stripped);
        if (isNaN(num)) return raw;
        // Only show decimals if the user typed them
        const hasDot = stripped.includes('.');
        if (hasDot) {
            const [intPart, decPart] = stripped.split('.');
            return `${Number(intPart).toLocaleString()}.${decPart}`;
        }
        return num.toLocaleString();
    };

    const currentStep = STEPS[currentStepIndex];
    const isStepValid = () => {
        // `field` maps a renamed step id (focus) onto the formData key it
        // validates (primary_goal) — without it the Continue button silently
        // disables forever.
        const stepField = currentStep.field ?? currentStep.id;
        const val = formData[stepField];
        if (currentStep.type === 'smart_import_upsell') return true;
        // Picking a statement is optional — the footer reads "Skip for now"
        // until a file is attached, then "Continue".
        if (currentStep.type === 'statement_upload') return true;
        if (currentStep.type === 'language_select') return true;
        if (currentStep.type === 'reveal') return true;
        // Display-only hook/tease — nothing to validate.
        if (currentStep.type === 'score_intro') return true;
        if (currentStep.type === 'score_tease') return true;
        // Name is optional (skippable); age carries the 13+ gate the signup
        // step used to enforce — same rule, asked earlier.
        if (currentStep.type === 'nickname') {
            const age = parseInt(formData.age);
            return !isNaN(age) && age >= 13 && age <= 120;
        }
        // The signup step owns its CTAs; the generic footer Next is hidden.
        if (currentStep.type === 'signup') return !!user;

        if (currentStep.type === 'standing') {
            if (!formData.living_situation) return false;
            // Overdraft amount only required once the toggle is on.
            if (formData.has_overdraft && !(parseFloat(formData.overdraft_limit) > 0)) return false;
            return true;
        }

        if (currentStep.type === 'identity') {
            const nickname = (formData.nickname ?? '').trim();
            const nickOk = nickname.length >= 2 && nickname.length <= 30;
            const usernameOk =
                usernameStatus.kind === 'available'
                || usernameStatus.kind === 'network_error';
            return nickOk && usernameOk;
        }

        if (currentStep.type === 'money_sources') {
            return incomeSources.length > 0;
        }

        if (currentStep.type === 'custom_income') {
            const isIrregular = isIrregularFrequency(formData.pay_frequency);
            // Salary still needs an amount. Everyone else can skip it and log
            // money from Home when it lands.
            const hourlyOK = !isHourlySetup || (
                rawIncomeAmount > 0 &&
                setupAverageWeeklyHours > 0 &&
                setupAverageWeeklyHours <= 168 &&
                !isIrregular
            );
            const incomeOK = (isNonSalarySetup || isIrregular || rawIncomeAmount > 0) && hourlyOK;
            const paydayOK = isIrregular || formData.next_payday instanceof Date;
            // Lump-funded (student_loan chip): the cadence chips replace any
            // funding-body question — an answer is required so the reveal
            // knows whether a countdown is honest.
            const cadenceOK = !incomeSources.includes('student_loan') || formData.lump_cadence !== null;
            return incomeOK && parseFloat(formData.current_balance) >= 0 && paydayOK && cadenceOK;
        }

        if (currentStep.type === 'card_selection' || currentStep.type === 'list_selection') {
            if (!val) return false;
            if (val === 'Other' && !formData[`other_${stepField}`]) return false;
            return true;
        }

        if (!val) return false;
        if (currentStep.type === 'number' && isNaN(parseInt(val))) return false;
        if (currentStep.type === 'currency' && (isNaN(parseFloat(val)) || parseFloat(val) <= 0)) return false;
        return true;
    };

    // What's missing, in words (clarity pass 2026-09-01). Rendered above the
    // footer whenever Continue is disabled — a faded anonymous chevron was the
    // single biggest "what am I supposed to do now?" complaint. Mirrors
    // isStepValid branch for branch; `scrollToEnd` marks fields that sit
    // below the fold on the long income form so a nudge can bring them up.
    const nextMissingHint = (): { text: string; scrollToEnd?: boolean } | null => {
        if (step !== 'form' || isStepValid()) return null;
        const stepField = currentStep.field ?? currentStep.id;
        switch (currentStep.type) {
            case 'card_selection':
            case 'list_selection':
                if (!formData[stepField]) return { text: 'Pick one to continue' };
                return { text: 'Tell us a little more to continue' };
            case 'nickname': {
                if (!formData.age) return { text: 'Add your age to continue — the name is optional' };
                const age = parseInt(formData.age);
                // A birth year or junk in the age field is not an under-13.
                if (isNaN(age) || age > 120) return { text: 'Enter your age in years' };
                return { text: 'You need to be 13 or over to use Stash' };
            }
            // The wall owns its own CTAs and hides the footer button — no
            // hint either, or an orphan line floats above an empty footer.
            case 'signup':
                return null;
            case 'money_sources':
                return { text: 'Pick at least one to continue' };
            case 'standing':
                if (!formData.living_situation) return { text: 'Choose where you live to continue' };
                return { text: 'Add your overdraft limit, or untick it' };
            case 'custom_income': {
                const isIrregular = isIrregularFrequency(formData.pay_frequency);
                if (incomeSources.includes('student_loan') && formData.lump_cadence === null) {
                    return { text: 'Choose how often it lands' };
                }
                if (isHourlySetup) {
                    if (isIrregular) return { text: 'Hourly pay needs a regular pay day' };
                    if (!(rawIncomeAmount > 0)) return { text: 'Add your hourly rate' };
                    if (!(setupAverageWeeklyHours > 0 && setupAverageWeeklyHours <= 168)) {
                        return { text: 'Add your average weekly hours', scrollToEnd: true };
                    }
                } else if (!isNonSalarySetup && !isIrregular && !(rawIncomeAmount > 0)) {
                    return { text: 'Add how much you get paid' };
                }
                if (!isIrregular && !(formData.next_payday instanceof Date)) {
                    return { text: 'Pick your next payday below', scrollToEnd: true };
                }
                if (!(parseFloat(formData.current_balance) >= 0)) {
                    return { text: 'Add your current balance below — 0 is fine', scrollToEnd: true };
                }
                return { text: 'Check the fields above to continue' };
            }
            case 'identity': {
                const nickname = (formData.nickname ?? '').trim();
                if (nickname.length < 2) return { text: 'Add a display name to continue' };
                if (nickname.length > 30) return { text: 'Display name is too long' };
                switch (usernameStatus.kind) {
                    case 'empty': return { text: 'Choose a username to continue' };
                    case 'checking': return { text: 'Checking that username…' };
                    case 'taken': return { text: 'That username is taken — try another' };
                    case 'reserved': return { text: 'That username isn’t available' };
                    case 'invalid':
                        if (usernameStatus.reason === 'too_short') return { text: 'Username is too short' };
                        if (usernameStatus.reason === 'too_long') return { text: 'Username is too long' };
                        return { text: 'Usernames use letters, numbers and underscores' };
                    default: return null;
                }
            }
            default:
                return { text: 'Fill this in to continue' };
        }
    };
    const footerHint = nextMissingHint();
    // Tapping a not-yet-enabled Continue explains instead of ignoring the tap:
    // hint turns amber for a beat, warning haptic, and the long income form
    // scrolls to the field that's missing.
    const [hintNudged, setHintNudged] = useState(false);
    const hintNudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const nudgeMissingHint = () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        setHintNudged(true);
        if (footerHint) AccessibilityInfo.announceForAccessibility(footerHint.text);
        if (hintNudgeTimer.current) clearTimeout(hintNudgeTimer.current);
        hintNudgeTimer.current = setTimeout(() => setHintNudged(false), 1600);
        if (footerHint?.scrollToEnd) scrollViewRef.current?.scrollToEnd({ animated: true });
    };
    useEffect(() => () => { if (hintNudgeTimer.current) clearTimeout(hintNudgeTimer.current); }, []);
    const stepCounter = step === 'form' ? questionProgress(STEPS, currentStepIndex) : null;
    // "Skip for now" is only true while there is something to skip: once a
    // statement is attached (pre-wall) or the scan has produced a score
    // (post-wall) the same footer button simply continues.
    const ctaLabel =
        (currentStep.type === 'statement_upload' && hasPendingStatement) ||
        (currentStep.type === 'smart_import_upsell' && smartImportDone)
            ? 'Continue'
            : (currentStep.cta ?? 'Continue');

    // Animate scaleX (left-anchored) instead of a width percentage: scaleX is a
    // pure GPU composite with no per-frame layout pass. The fill is a fixed
    // full-width bar revealed left-to-right.
    const progressStyle = useAnimatedStyle(() => ({
        transform: [{ scaleX: progress.value }],
    }));

    const renderUsernameHint = () => {
        switch (usernameStatus.kind) {
            case 'empty':
                return <Text style={styles.usernameMuted}>3–20 characters: letters, numbers, underscores</Text>;
            case 'checking':
                return (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <ActivityIndicator size="small" color="#9CA3AF" />
                        <Text style={styles.usernameMuted}>Checking…</Text>
                    </View>
                );
            case 'invalid':
                return (
                    <Text style={styles.usernameError}>
                        {usernameStatus.reason === 'too_short' ? 'Too short — needs 3+ characters'
                            : usernameStatus.reason === 'too_long' ? 'Too long — keep it under 20'
                            : 'Only letters, numbers, and underscores'}
                    </Text>
                );
            case 'available':
                return <Text style={styles.usernameOk}>✓ Available</Text>;
            case 'reserved':
                return <Text style={styles.usernameError}>That name is reserved — pick another</Text>;
            case 'taken':
                return (
                    <View style={{ gap: 6 }}>
                        <Text style={styles.usernameError}>Taken — try one of these:</Text>
                        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                            {usernameStatus.suggestions.map(s => (
                                <Pressable
                                    key={s}
                                    onPress={() => updateField('username', s)}
                                    style={styles.usernameChip}
                                >
                                    <Text style={styles.usernameChipText}>@{s}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>
                );
            case 'network_error':
                return <Text style={styles.usernameMuted}>Can't reach the server — you can still continue.</Text>;
        }
    };

    // The reveal's view model — pure, on-device, recomputed as answers change.
    // Only built once the user is standing on (or past) the reveal so earlier
    // steps never pay for it.
    const revealPreview = React.useMemo(() => {
        if (currentStep.type !== 'reveal' && currentStep.type !== 'signup') return null;
        try {
            return buildOnboardingPreview({
                currencyCode: formData.currency_code,
                currencySymbol: formData.currency_symbol,
                currentBalance: parseFloat(formData.current_balance) || 0,
                overdraftLimit: formData.has_overdraft ? (parseFloat(formData.overdraft_limit) || 0) : 0,
                incomeSources,
                payFrequency: formData.pay_frequency,
                nextPayday: formData.next_payday instanceof Date ? formData.next_payday : null,
                monthlyIncome: setupMonthlyIncome,
                perPeriodIncome: setupPaycheckAmount,
                lumpCadence: incomeSources.includes('student_loan') ? formData.lump_cadence : null,
                nextLumpDate: formData.next_payday instanceof Date ? formData.next_payday : null,
                stretchHorizonDays: formData.stretch_horizon_days || 30,
                livingSituation: formData.living_situation || '',
                rent: parseFloat(formData.rent_amount) > 0
                    ? {
                        amount: parseFloat(formData.rent_amount),
                        dueDay: parseInt(formData.rent_due_day, 10) || null,
                        frequency: formData.rent_frequency,
                    }
                    : null,
                bills: (formData.bills as { name: string; amount: string; due_day: string }[])
                    .filter((b) => parseFloat(b.amount) > 0)
                    .map((b) => ({
                        name: b.name,
                        amount: parseFloat(b.amount),
                        dueDay: parseInt(b.due_day, 10) || null,
                        frequency: 'monthly' as const,
                    })),
                primaryGoal: formData.primary_goal || '',
            });
        } catch {
            return null; // the reveal degrades to a plain continue, never a crash
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStep.type, formData, incomeSources.join(','), setupMonthlyIncome, setupPaycheckAmount]);

    // Reveal funnel: fire once per arrival on the payoff screen.
    const revealTracked = useRef(false);
    useEffect(() => {
        if (currentStep.type === 'reveal' && revealPreview && !revealTracked.current) {
            revealTracked.current = true;
            try {
                Analytics.onboardingRevealViewed({
                    framing: revealPreview.framing,
                    has_rent: revealPreview.committedBeforeTarget > 0,
                    has_overdraft: revealPreview.overdraftNote !== null,
                });
            } catch { /* best-effort */ }
        }
        if (currentStep.type === 'signup' && !user) {
            try { Analytics.signupPromptViewed(); } catch { /* best-effort */ }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStep.type]);

    const renderInput = () => {
        const val = formData[currentStep.field ?? currentStep.id];

        switch (currentStep.type) {
            case 'identity':
                return (
                    <View style={{ gap: 28 }}>
                        <View>
                            <Text style={styles.fieldLabel}>Display name</Text>
                            <TextInput
                                style={styles.underlinedInput}
                                value={formData.nickname}
                                onChangeText={(text) => updateField('nickname', text)}
                                placeholder="e.g. Alex"
                                placeholderTextColor="#666"
                                autoFocus
                                autoCapitalize="words"
                                autoCorrect={false}
                                maxLength={30}
                                returnKeyType="next"
                                inputAccessoryViewID="onboardingInput"
                                onFocus={scrollFocusedInputIntoView}
                                accessibilityLabel="Display name"
                            />
                        </View>
                        <View>
                            <Text style={styles.fieldLabel}>Username</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Text style={{ color: '#9CA3AF', fontSize: 18, marginRight: 4 }}>@</Text>
                                <TextInput
                                    style={[styles.underlinedInput, { flex: 1 }]}
                                    value={formData.username}
                                    onChangeText={(text) => updateField('username', text)}
                                    placeholder="yourname"
                                    placeholderTextColor="#666"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    maxLength={20}
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={scrollFocusedInputIntoView}
                                    accessibilityLabel="Username"
                                />
                            </View>
                            <View style={{ marginTop: 8 }}>{renderUsernameHint()}</View>
                        </View>
                        <View>
                            <Text style={styles.fieldLabel}>{translateUiString('Were you invited?')}</Text>
                            <Text style={{ color: '#9CA3AF', fontSize: 13, marginTop: 2, marginBottom: 10 }}>
                                {translateUiString('Got an invite code? Enter it to join their goal or split bill — or claim 14 days of Pro from a friend. No code? Just skip ahead.')}
                            </Text>
                            {clipboardOffer ? (
                                <View style={styles.clipboardOffer}>
                                    <Text style={{ color: '#E5E7EB', fontSize: 13, flex: 1 }}>
                                        {translateUiString('We found an invite code — use it?')}
                                    </Text>
                                    <Pressable
                                        onPress={acceptClipboardOffer}
                                        style={styles.clipboardOfferBtn}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Use code')}
                                    >
                                        <Text style={styles.clipboardOfferBtnText}>{translateUiString('Use code')}</Text>
                                    </Pressable>
                                    <Pressable
                                        onPress={() => setClipboardOffer(null)}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Dismiss')}
                                    >
                                        <Text style={{ color: '#9CA3AF', fontSize: 13 }}>{translateUiString('Dismiss')}</Text>
                                    </Pressable>
                                </View>
                            ) : null}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <TextInput
                                    style={[styles.underlinedInput, { flex: 1 }]}
                                    value={inviteCode}
                                    onChangeText={(t) => {
                                        inviteCaptureSource.current = 'typed';
                                        setInviteCode(t.toUpperCase());
                                    }}
                                    placeholder={translateUiString('Enter invite code (optional)')}
                                    placeholderTextColor="#666"
                                    autoCapitalize="characters"
                                    autoCorrect={false}
                                    maxLength={16}
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    onFocus={scrollFocusedInputIntoView}
                                    accessibilityLabel={translateUiString('Invite code')}
                                />
                                <Pressable
                                    onPress={() => { void handlePasteInviteCode(); }}
                                    style={styles.pasteBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Paste code')}
                                >
                                    <Text style={styles.pasteBtnText}>{translateUiString('Paste code')}</Text>
                                </Pressable>
                            </View>
                            <View style={{ marginTop: 8 }}>
                                {inviteStatus === 'checking' && (
                                    <Text style={{ color: '#9CA3AF', fontSize: 13 }}>{translateUiString('Checking…')}</Text>
                                )}
                                {inviteStatus === 'valid' && inviteKind === 'referral' && (
                                    <Text style={{ color: '#10B981', fontSize: 13 }}>{translateUiString("Code saved — we'll unlock 14 days of Pro for you both once you're set up.")}</Text>
                                )}
                                {inviteStatus === 'valid' && inviteKind === 'goal' && (
                                    <Text style={{ color: '#10B981', fontSize: 13 }}>You&apos;ll join {inviteGoalName ? `“${inviteGoalName}”` : 'the goal'} right after setup 🎯</Text>
                                )}
                                {inviteStatus === 'valid' && inviteKind === 'split' && (
                                    <Text style={{ color: '#10B981', fontSize: 13 }}>You&apos;ll be taken to the split bill right after setup 🧾</Text>
                                )}
                                {inviteStatus === 'invalid' && inviteCode.trim().length > 0 && (
                                    <Text style={{ color: '#F87171', fontSize: 13 }}>{translateUiString("That code isn't valid.")}</Text>
                                )}
                            </View>
                        </View>
                    </View>
                );

            case 'card_selection':
                return (
                    <View style={styles.cardGrid}>
                        {currentStep.options?.map((option) => (
                            <Pressable
                                key={option}
                                style={({ pressed }) => [
                                    styles.cardButton,
                                    val === option && styles.cardButtonSelected,
                                    pressed && styles.pressed,
                                ]}
                                onPress={() => selectAndAdvance(currentStep.field ?? currentStep.id, option)}
                            >
                                <Text
                                    style={[
                                        styles.cardText,
                                        val === option && styles.cardTextSelected,
                                    ]}
                                >
                                    {option}
                                </Text>
                                {val === option && <Check size={20} color="#000" />}
                            </Pressable>
                        ))}
                        {val === 'Other' && (
                            <Animated.View entering={FadeIn}>
                                <TextInput
                                    style={styles.underlinedInput}
                                    placeholder="Tell us more..."
                                    placeholderTextColor="#666"
                                    value={formData[`other_${currentStep.field ?? currentStep.id}`]}
                                    onChangeText={(text) => updateField(`other_${currentStep.field ?? currentStep.id}`, text)}
                                    autoFocus
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={scrollFocusedInputIntoView}
                                />
                            </Animated.View>
                        )}
                    </View>
                );

            case 'language_select':
                return (
                    <View style={styles.listContainer}>
                        {/* Arabic included (2026-08-24): translations are complete and
                            device-resolved ar users already get them. Layout stays LTR
                            until the full I18nManager.forceRTL mirroring project. */}
                        {LANGUAGES.map((item) => (
                            <Pressable
                                key={item.code}
                                style={({ pressed }) => [
                                    styles.listItem,
                                    language === item.code && styles.listItemSelected,
                                    pressed && styles.pressedRow,
                                ]}
                                onPress={() => {
                                    void Haptics.selectionAsync().catch(() => {});
                                    void setLanguage(item.code);
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={item.englishName}
                            >
                                <Text
                                    style={[
                                        styles.listItemText,
                                        language === item.code && styles.listItemTextSelected,
                                    ]}
                                    translate={false}
                                >
                                    {item.nativeName}  ·  {item.englishName}
                                </Text>
                                {language === item.code && <Check size={20} color="#10B981" />}
                            </Pressable>
                        ))}
                    </View>
                );

            case 'list_selection':
                return (
                    <View style={styles.listContainer}>
                        {currentStep.options?.map((option) => (
                            <Pressable
                                key={option}
                                style={({ pressed }) => [
                                    styles.listItem,
                                    val === option && styles.listItemSelected,
                                    pressed && styles.pressedRow,
                                ]}
                                onPress={() => selectAndAdvance(currentStep.field ?? currentStep.id, option)}
                            >
                                <Text
                                    style={[
                                        styles.listItemText,
                                        val === option && styles.listItemTextSelected,
                                    ]}
                                >
                                    {option}
                                </Text>
                                {val === option && <Check size={20} color="#10B981" />}
                            </Pressable>
                        ))}
                        {val === 'Other' && (
                            <Animated.View entering={FadeIn} style={{ paddingHorizontal: 4, paddingTop: 4 }}>
                                <TextInput
                                    style={[styles.underlinedInput, { fontSize: 18 }]}
                                    placeholder="Tell us more..."
                                    placeholderTextColor="#666"
                                    value={formData[`other_${currentStep.field ?? currentStep.id}`]}
                                    onChangeText={(text) => updateField(`other_${currentStep.field ?? currentStep.id}`, text)}
                                    autoFocus
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={scrollFocusedInputIntoView}
                                />
                            </Animated.View>
                        )}
                    </View>
                );

            case 'currency':
                return (
                    <View style={styles.inputWrapper}>
                        <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                        <TextInput
                            style={styles.largeInput}
                            value={val}
                            onChangeText={(text) => updateField(currentStep.id, cleanDecimalInput(text))}
                            placeholder="0.00"
                            placeholderTextColor="#666"
                            inputMode="decimal"
                            keyboardType="decimal-pad"
                            autoFocus
                            returnKeyType="done"
                            inputAccessoryViewID="onboardingInput"
                            blurOnSubmit
                            onSubmitEditing={dismissKeyboard}
                            onFocus={scrollFocusedInputIntoView}
                        />
                    </View>
                );

            case 'money_sources':
                return (
                    <View style={{ gap: 24 }}>
                        <IncomeSourceChips
                            value={incomeSources}
                            onChange={(next) => {
                                setFormData((prev: typeof formData) => {
                                    const prevMode = deriveIncomeMode(normalizeIncomeSources(prev.income_sources));
                                    const nextMode = deriveIncomeMode(next);
                                    if (nextMode === prevMode) {
                                        return { ...prev, income_sources: next };
                                    }
                                    // Only reset frequency when the *kind* of money changed
                                    // (job → pocket money), so going back to add "gifts"
                                    // doesn't wipe a Weekly tap they already made.
                                    return {
                                        ...prev,
                                        income_sources: next,
                                        pay_frequency: defaultOnboardingPayFrequency(nextMode),
                                        income_pay_type: nextMode === 'salary' ? prev.income_pay_type : 'fixed',
                                    };
                                });
                            }}
                        />
                    </View>
                );

            case 'standing':
                return (
                    <OnboardingStandingStep
                        currencySymbol={formData.currency_symbol}
                        hasOverdraft={formData.has_overdraft}
                        overdraftLimit={formData.overdraft_limit}
                        livingSituation={formData.living_situation}
                        rentAmount={formData.rent_amount}
                        rentDueDay={formData.rent_due_day}
                        rentFrequency={formData.rent_frequency}
                        bills={formData.bills}
                        statementAttached={hasPendingStatement}
                        onChange={updateField}
                        cleanDecimalInput={cleanDecimalInput}
                        cleanIntegerInput={cleanIntegerInput}
                    />
                );

            case 'nickname':
                return (
                    <View style={{ gap: 28 }}>
                        <View>
                            <View style={styles.labelRow}>
                                <Text style={styles.fieldLabel}>Your name</Text>
                                <Text style={styles.labelOptionalTag}>optional</Text>
                            </View>
                        <TextInput
                            style={styles.underlinedInput}
                            value={formData.nickname}
                            onChangeText={(t: string) => updateField('nickname', t)}
                            placeholder="e.g. Sam"
                            placeholderTextColor="#66748c"
                            autoCapitalize="words"
                            autoCorrect={false}
                            maxLength={30}
                            accessibilityLabel="Your first name or nickname"
                        />
                        </View>
                        {/* Age — moved here from the signup step (item 4): the
                            13+ rule gates Continue, exactly as it used to gate
                            account creation. */}
                        <View>
                            <Text style={styles.fieldLabel}>Your age</Text>
                            <TextInput
                                style={styles.underlinedInput}
                                value={formData.age}
                                onChangeText={(text) => updateField('age', cleanIntegerInput(text, 3))}
                                placeholder="e.g. 25"
                                placeholderTextColor="#66748c"
                                inputMode="numeric"
                                keyboardType="number-pad"
                                returnKeyType="done"
                                maxLength={3}
                                inputAccessoryViewID="onboardingInput"
                                blurOnSubmit
                                onSubmitEditing={dismissKeyboard}
                                onFocus={scrollFocusedInputIntoView}
                                accessibilityLabel="Your age"
                            />
                            <Text style={styles.fieldSubLabel}>
                                {(() => {
                                    const parsedAge = parseInt(formData.age);
                                    const ageOk = !isNaN(parsedAge) && parsedAge >= 13 && parsedAge <= 120;
                                    return ageOk || formData.age === ''
                                        ? 'Used to tailor advice to your life stage.'
                                        : 'You need to be 13 or over to use Stash.';
                                })()}
                            </Text>
                        </View>
                    </View>
                );

            case 'score_intro':
                return <OnboardingScoreIntroStep />;

            case 'score_tease':
                return <OnboardingScoreTeaseStep />;

            case 'reveal':
                return revealPreview ? (
                    revealCrunching ? (
                        <OnboardingRevealCrunch onDone={() => setRevealCrunching(false)} />
                    ) : (
                        <Animated.View entering={FadeIn.duration(320)}>
                            <OnboardingRevealStep
                                preview={revealPreview}
                                currencySymbol={formData.currency_symbol}
                            />
                        </Animated.View>
                    )
                ) : (
                    <Text style={styles.subtitle}>
                        Add a balance or some income on the earlier steps and your number appears here.
                    </Text>
                );

            case 'signup':
                return (
                    <OnboardingSignupStep
                        email={formData.signup_email}
                        password={formData.signup_password}
                        termsAccepted={formData.terms_accepted}
                        awaitingConfirmInitial={Boolean(formData.signup_awaiting_confirm)}
                        preview={revealPreview}
                        currencySymbol={formData.currency_symbol}
                        onChange={updateField}
                    />
                );

            case 'custom_income':
                return (
                    <View style={{ gap: 32 }}>
                        <View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={styles.fieldLabel}>Currency</Text>
                                <Text style={{ fontSize: 12, color: '#10B981', fontFamily: 'Inter_500Medium' }}>Scroll to see more →</Text>
                            </View>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={true}
                                contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                            >
                                {CURRENCY_LIST.map((c) => (
                                    <Pressable
                                        key={c.code}
                                        style={({ pressed }) => [
                                            styles.currencyChip,
                                            formData.currency_code === c.code && styles.currencyChipSelected,
                                            pressed && styles.pressed,
                                        ]}
                                        onPress={() => {
                                            void Haptics.selectionAsync().catch(() => {});
                                            updateField('currency_code', c.code);
                                            updateField('currency_symbol', c.symbol);
                                            setCurrencySymbol(c.symbol);
                                        }}
                                    >
                                        <Text style={[
                                            styles.currencyChipText,
                                            formData.currency_code === c.code && styles.currencyChipTextSelected,
                                        ]}>
                                            {c.code} {c.symbol}
                                        </Text>
                                    </Pressable>
                                ))}
                            </ScrollView>
                        </View>

                        {/* Lump-sum cadence — replaces any funding-body question.
                            Region-neutral by design (39% of users are outside the
                            UK): monthly covers SAAS/BAföG, termly covers SLC and
                            semester systems, "it varies" covers family transfers.
                            The answer decides whether the reveal shows an honest
                            countdown or the Runway horizon. */}
                        {incomeSources.includes('student_loan') && (
                            <View>
                                <Text style={styles.fieldLabel}>How often does it land?</Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                                    {([
                                        { key: 'monthly', label: 'Every month' },
                                        { key: 'termly', label: 'Each term or semester' },
                                        { key: 'yearly', label: 'Once a year' },
                                        { key: 'varies', label: 'It varies' },
                                    ] as { key: LumpCadence; label: string }[]).map((option) => {
                                        const selected = formData.lump_cadence === option.key;
                                        return (
                                            <Pressable
                                                key={option.key}
                                                style={[styles.cadenceChip, selected && styles.cadenceChipSelected]}
                                                onPress={() => updateField('lump_cadence', option.key)}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                            >
                                                <Text style={[styles.cadenceChipText, selected && styles.cadenceChipTextSelected]}>
                                                    {option.label}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            </View>
                        )}

                        {!isNonSalarySetup && (
                            <View>
                                <Text style={styles.fieldLabel}>How are you paid?</Text>
                                <View style={styles.segmentedControl}>
                                    {([
                                        { label: 'Fixed amount', value: 'fixed' },
                                        { label: 'Hourly', value: 'hourly' },
                                    ] as const).map((option) => (
                                        <Pressable
                                            key={option.value}
                                            style={({ pressed }) => [
                                                styles.segmentButton,
                                                formData.income_pay_type === option.value && styles.segmentButtonActive,
                                                pressed && styles.pressed,
                                            ]}
                                            onPress={() => {
                                                void Haptics.selectionAsync().catch(() => {});
                                                setFormData((prev: typeof formData) => ({
                                                    ...prev,
                                                    income_pay_type: option.value,
                                                    monthly_income: prev.income_pay_type === option.value ? prev.monthly_income : '',
                                                    pay_frequency: option.value === 'hourly' && isIrregularFrequency(prev.pay_frequency)
                                                        ? 'Weekly'
                                                        : prev.pay_frequency,
                                                }));
                                            }}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: formData.income_pay_type === option.value }}
                                        >
                                            <Text style={[
                                                styles.segmentText,
                                                formData.income_pay_type === option.value && styles.segmentTextActive,
                                            ]}>
                                                {option.label}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            </View>
                        )}

                        {/* How often — asked of everyone. Pocket money is often
                            weekly even though it isn't a paycheck. */}
                        <View>
                            <Text style={styles.fieldLabel}>{tSetup('profile_pay_frequency_label')}</Text>
                            <View style={styles.segmentedControl}>
                                {['Weekly', 'Bi-Weekly', 'Monthly', 'Irregular']
                                    .filter((freq) => !isHourlySetup || freq !== 'Irregular')
                                    .map((freq) => {
                                    const label = freq === 'Irregular'
                                        ? (isNonSalarySetup ? t('onboarding_freq_no_set_day') : 'Irregular')
                                        : freq;
                                    return (
                                        <Pressable
                                            key={freq}
                                            style={({ pressed }) => [
                                                styles.segmentButton,
                                                formData.pay_frequency === freq && styles.segmentButtonActive,
                                                pressed && styles.pressed,
                                            ]}
                                            onPress={() => selectOption('pay_frequency', freq)}
                                        >
                                            <Text style={[
                                                styles.segmentText,
                                                formData.pay_frequency === freq && styles.segmentTextActive
                                            ]}>{label}</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>

                        <View>
                            <Text style={styles.fieldLabel}>
                                {isHourlySetup
                                    ? 'Hourly rate'
                                    : isIrregularFrequency(formData.pay_frequency)
                                    ? (isNonSalarySetup ? 'Rough amount (optional)' : 'Rough monthly estimate (optional)')
                                    : formData.pay_frequency === 'Weekly'
                                        ? tSetup('onboarding_income_weekly_label')
                                        : formData.pay_frequency === 'Bi-Weekly'
                                            ? tSetup('onboarding_income_biweekly_label')
                                            : tSetup('onboarding_income_monthly_label')}
                            </Text>
                            {(isNonSalarySetup || isIrregularFrequency(formData.pay_frequency)) && (
                                <Text style={styles.fieldSubLabel}>{t('onboarding_income_amount_optional_hint')}</Text>
                            )}
                            <View style={styles.inputWrapper}>
                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={styles.largeInput}
                                    value={focusedIncomeField === 'monthly_income'
                                        ? formData.monthly_income
                                        : (formData.monthly_income ? formatWithCommas(formData.monthly_income) : '')}
                                    onChangeText={(text) => updateField('monthly_income', cleanDecimalInput(text))}
                                    placeholder={isNonSalarySetup || isIrregularFrequency(formData.pay_frequency) ? 'e.g. 50' : '0'}
                                    placeholderTextColor="#666"
                                    inputMode="decimal"
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={(e) => {
                                        setFocusedIncomeField('monthly_income');
                                        scrollFocusedInputIntoView(e);
                                    }}
                                    onBlur={() => setFocusedIncomeField(null)}
                                />
                            </View>
                        </View>

                        {isHourlySetup && (
                            <View>
                                <Text style={styles.fieldLabel}>Average weekly hours</Text>
                                <Text style={styles.fieldSubLabel}>
                                    This is for your budget estimate only. We will ask for your actual hours before every payday.
                                </Text>
                                <View style={styles.inputWrapper}>
                                    <TextInput
                                        style={styles.largeInput}
                                        value={formData.average_weekly_hours}
                                        onChangeText={(text) => updateField('average_weekly_hours', cleanDecimalInput(text))}
                                        placeholder="e.g. 20"
                                        placeholderTextColor="#666"
                                        inputMode="decimal"
                                        keyboardType="decimal-pad"
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                        blurOnSubmit
                                        onSubmitEditing={dismissKeyboard}
                                        onFocus={(e) => {
                                            setFocusedIncomeField('average_weekly_hours');
                                            scrollFocusedInputIntoView(e);
                                        }}
                                        onBlur={() => setFocusedIncomeField(null)}
                                        accessibilityLabel="Average weekly hours"
                                    />
                                </View>
                                {setupMonthlyIncome > 0 && (
                                    <Text style={[styles.fieldSubLabel, { marginTop: 8, color: '#10B981' }]}>
                                        Planning estimate: {currencySymbol}{setupMonthlyIncome.toLocaleString(undefined, { maximumFractionDigits: 2 })}/month
                                    </Text>
                                )}
                            </View>
                        )}

                        {!isIrregularFrequency(formData.pay_frequency) && (
                            <View>
                                <Text style={styles.fieldLabel}>{tSetup('profile_next_payday_label')}</Text>
                                <View ref={datePickerAnchorRef} collapsable={false} style={styles.datePickerWrapper}>
                                    <Pressable
                                        style={({ pressed }) => [styles.datePickerButton, pressed && styles.pressed]}
                                        onPress={() => {
                                            Keyboard.dismiss();
                                            setShowDatePicker(true);
                                            setTimeout(() => {
                                                const scrollView = scrollViewRef.current;
                                                const anchor = datePickerAnchorRef.current;
                                                const scrollHandle = findNodeHandle(scrollView);
                                                if (!scrollView || !anchor || scrollHandle == null) return;
                                                anchor.measureLayout(
                                                    scrollHandle as unknown as number,
                                                    (_x, y) => {
                                                        scrollView.scrollTo({ y: Math.max(0, y - 24), animated: true });
                                                    },
                                                    () => {},
                                                );
                                            }, 300);
                                        }}
                                    >
                                        <Text style={styles.datePickerButtonText}>
                                            {formData.next_payday.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                                        </Text>
                                    </Pressable>
                                    {showDatePicker && (
                                        <View style={styles.datePickerContainer}>
                                            <DateTimePicker
                                                value={formData.next_payday}
                                                mode="date"
                                                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                                onChange={(event: any, date?: Date) => {
                                                    if (Platform.OS === 'android') setShowDatePicker(false);
                                                    if (date) updateField('next_payday', date);
                                                }}
                                                themeVariant="dark"
                                            />
                                            {Platform.OS === 'ios' && (
                                                <Pressable style={styles.datePickerDone} onPress={() => setShowDatePicker(false)}>
                                                    <Text style={styles.datePickerDoneText}>Confirm Date</Text>
                                                </Pressable>
                                            )}
                                        </View>
                                    )}
                                </View>
                            </View>
                        )}

                        <View>
                            <Text style={styles.fieldLabel}>Current Balance</Text>
                            <Text style={styles.fieldSubLabel}>How much is in your main account right now?</Text>
                            <View style={styles.inputWrapper}>
                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={styles.largeInput}
                                    value={focusedIncomeField === 'current_balance'
                                        ? formData.current_balance
                                        : (formData.current_balance ? formatWithCommas(formData.current_balance) : '')}
                                    onChangeText={(text) => updateField('current_balance', cleanDecimalInput(text))}
                                    placeholder="0"
                                    placeholderTextColor="#666"
                                    inputMode="decimal"
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={(e) => {
                                        setFocusedIncomeField('current_balance');
                                        scrollFocusedInputIntoView(e);
                                    }}
                                    onBlur={() => setFocusedIncomeField(null)}
                                />
                            </View>
                        </View>

                        {/* Stretch Horizon — only when no set day AND no estimate */}
                        {isIrregularFrequency(formData.pay_frequency) && (parseFloat(formData.monthly_income) || 0) <= 0 && (
                            <View>
                                <Text style={styles.fieldLabel}>Stretch this for</Text>
                                <View style={styles.inputWrapper}>
                                    <TextInput
                                        style={styles.stretchInput}
                                        value={stretchHorizonDisplay(
                                            formData.stretch_horizon_days ?? 30,
                                            formData.stretch_horizon_unit ?? 'days',
                                        )}
                                        onChangeText={(t) => {
                                            const parsed = parseStretchHorizonInput(
                                                t,
                                                formData.stretch_horizon_unit ?? 'days',
                                            );
                                            if (parsed !== null) {
                                                updateField('stretch_horizon_days', parsed);
                                            }
                                        }}
                                        placeholder={formData.stretch_horizon_unit === 'weeks' ? '4' : '30'}
                                        placeholderTextColor="#666"
                                        keyboardType="number-pad"
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                        blurOnSubmit
                                        onSubmitEditing={dismissKeyboard}
                                        onFocus={scrollFocusedInputIntoView}
                                        accessible
                                        accessibilityLabel={`Stretch this for, in ${formData.stretch_horizon_unit === 'weeks' ? 'weeks' : 'days'}`}
                                    />
                                </View>
                                <View style={[styles.segmentedControl, { marginTop: 12 }]}>
                                    {(['days', 'weeks'] as const).map((unit) => (
                                        <Pressable
                                            key={unit}
                                            style={({ pressed }) => [
                                                styles.segmentButton,
                                                formData.stretch_horizon_unit === unit && styles.segmentButtonActive,
                                                pressed && styles.pressed,
                                            ]}
                                            onPress={() => {
                                                if (formData.stretch_horizon_unit === unit) return;
                                                void Haptics.selectionAsync().catch(() => {});
                                                updateField(
                                                    'stretch_horizon_days',
                                                    daysForStretchUnit(formData.stretch_horizon_days ?? 30, unit),
                                                );
                                                updateField('stretch_horizon_unit', unit);
                                            }}
                                            accessible
                                            accessibilityRole="button"
                                            accessibilityLabel={`Stretch in ${unit}`}
                                            accessibilityState={{ selected: formData.stretch_horizon_unit === unit }}
                                        >
                                            <Text style={[
                                                styles.segmentText,
                                                formData.stretch_horizon_unit === unit && styles.segmentTextActive,
                                            ]}>
                                                {unit === 'days' ? 'Days' : 'Weeks'}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            </View>
                        )}

                    </View>
                );

            case 'statement_upload':
                // Pre-wall pick only: no session yet, so no analyse button and
                // no upload — the files park in the draft and the scan fires
                // the moment the plan is saved.
                return (
                    <SmartImportStep
                        mode="pick"
                        files={formData.pending_statement_files}
                        analyzing={false}
                        maxFiles={SMART_IMPORT_MAX_FILES}
                        bankName={formData.statement_bank_name}
                        onBankNameChange={(v) => updateField('statement_bank_name', v)}
                        onAddFile={() => { void handleStandingAddStatement(); }}
                        onRemoveFile={(i) => updateField(
                            'pending_statement_files',
                            formData.pending_statement_files.filter((_: unknown, idx: number) => idx !== i),
                        )}
                    />
                );

            case 'smart_import_upsell':
                if (smartImportDone) return renderSmartImportResults();
                return (
                    <SmartImportStep
                        files={smartImportFiles}
                        analyzing={smartImportAnalyzing}
                        maxFiles={SMART_IMPORT_MAX_FILES}
                        bankName={formData.statement_bank_name}
                        onBankNameChange={(v) => updateField('statement_bank_name', v)}
                        onAddFile={handleSmartImportAddFile}
                        onRemoveFile={(i) => setSmartImportFiles(prev => prev.filter((_, idx) => idx !== i))}
                        onAnalyse={() => void handleSmartImportAnalyse()}
                        onSkip={handleNext}
                    />
                );

            case 'number':
                return (
                    <TextInput
                        style={styles.largeInput}
                        value={val}
                        onChangeText={(text) => updateField(currentStep.id, cleanIntegerInput(text, 3))}
                        placeholder={currentStep.placeholder}
                        placeholderTextColor="#666"
                        inputMode="numeric"
                        keyboardType="number-pad"
                        autoFocus
                        returnKeyType="done"
                        maxLength={3}
                        inputAccessoryViewID="onboardingInput"
                        blurOnSubmit
                        onSubmitEditing={dismissKeyboard}
                        onFocus={scrollFocusedInputIntoView}
                    />
                );

            case 'underlined_text':
                return (
                    <TextInput
                        style={styles.underlinedInput}
                        value={val}
                        onChangeText={(text) => updateField(currentStep.id, text)}
                        placeholder={currentStep.placeholder}
                        placeholderTextColor="#666"
                        autoFocus
                        returnKeyType="done"
                        inputAccessoryViewID="onboardingInput"
                        blurOnSubmit
                        onSubmitEditing={dismissKeyboard}
                        onFocus={scrollFocusedInputIntoView}
                    />
                );

            default:
                return null;
        }
    };

    // ── Spending Score presentation ──────────────────────────────────────
    // Shared by the post-scan review (smart_import step) and the final plan
    // review so one statement can never present two different scores. Thin
    // data changes how the score is PRESENTED, never the score itself:
    // hiding a number we genuinely computed is worse than qualifying it
    // with the word Provisional and a reassurance line (the numeral itself
    // reads clean — owner call, 2026-09-01).
    const renderScanScoreSection = () => {
        if (scanScore == null) return null;
        const scoreEvidence = {
            monthsCovered: scanAnalysis?.months_covered ?? null,
            transactionCount: scanAnalysis?.transaction_count ?? null,
            accountCount: scanAnalysis?.account_count ?? null,
        };
        const scanConfidence = confidenceLine(scoreEvidence);
        const scanProvisional = isProvisionalScan(scoreEvidence);
        const scanLowBand = (scanScore?.score ?? 100) < 45;
        const scanSubsCount = scanScore?.pillars.subscriptions.count ?? 0;
        // "1 subscription" / "7 subscriptions" — a line that says
        // "1 subscriptions" looks computed by a machine that isn't reading it.
        const scanMetaLine = translateUiString(
            scanSubsCount === 1
                ? '{n} subscription · {amount}/mo'
                : '{n} subscriptions · {amount}/mo',
        )
            .replace('{n}', String(scanSubsCount))
            .replace(
                '{amount}',
                formatIsolatedAmount(
                    currencySymbol || '£',
                    Math.round(scanScore?.pillars.subscriptions.monthly ?? 0).toLocaleString(),
                ),
            );
        return (
            <View style={styles.scoreSection}>
                <ScoreBlock
                    score={scanScore.score}
                    // The score reads green when it's good, amber when
                    // it's average and red when it's bad. Red stays
                    // reserved for below 45 so it keeps meaning something.
                    colorMode="band"
                    allowRed
                    metaLine={scanMetaLine}
                    confidence={scanConfidence}
                    variant={scanProvisional ? 'provisional' : 'normal'}
                    gradeWord={scanProvisional ? translateUiString('Provisional') : null}
                    reassurance={
                        scanProvisional
                            ? translateUiString(
                                'A few weeks of one account is a first look, not a verdict.',
                            )
                            : scanLowBand
                                ? translateUiString(
                                    'A starting line, not a verdict — every number here is one you can move.',
                                )
                                : null
                    }
                    accessibilityLabel={translateUiString('Spending Score')}
                />
                {/* The honest free layer: the three pillars the score
                    is actually made of. A bare number invites "why?",
                    and the answer is cheaper than the question. */}
                <PillarStack
                    pillars={pillarsFromScore(scanScore)}
                    // Same ramp as the ring above, so a weak pillar and
                    // a weak score read alike.
                    colorMode="band"
                    nullNote={translateUiString(
                        'No regular income in this statement, so savings rate is out. Its weight moved to the two above.',
                    )}
                    footnote={
                        scanProvisional
                            ? translateUiString(
                                'These are estimates — there is not enough here to be sure yet.',
                            )
                            : null
                    }
                />
                <BreakdownUnlocked
                    title={translateUiString('YOUR FULL BREAKDOWN')}
                    groups={buildScoreBreakdown(scanScore).allGroups}
                />
            </View>
        );
    };

    // Post-scan review, rendered in place on the smart_import step: the score
    // the wall promised, plus every subscription/bill/obligation the scan
    // found — with the option to add the ones not already tracked.
    const renderSmartImportResults = () => {
        const selectedCount = importedSubscriptions.filter(sub => sub.keep !== false).length;
        return (
            <Animated.View entering={FadeIn} style={{ width: '100%' }}>
                {renderScanScoreSection()}

                <View style={styles.importSection}>
                    <Text style={styles.importSectionTitle}>Subscriptions & bills we found</Text>
                    <Text style={styles.importSectionSubtitle}>Toggle off anything you don’t want tracked.</Text>
                    {importedSubscriptions.length === 0 ? (
                        <Text style={styles.importEmptyText}>No recurring subscriptions were found in this statement.</Text>
                    ) : (
                        <View style={styles.importSubsList}>
                            {importedSubscriptions.map((sub, idx) => (
                                <View key={`${sub.name}-${idx}`} style={styles.importSubItem}>
                                    <View style={styles.importSubInfo}>
                                        <Text style={styles.importSubName} numberOfLines={1}>{sub.name}</Text>
                                        <Text style={styles.importSubAmount}>
                                            {currencySymbol}{Number(sub.amount || 0).toFixed(2)} / {sub.frequency || 'monthly'}
                                        </Text>
                                        {sub.alreadyTracked ? (
                                            <Text style={styles.importSubTracked}>Already added</Text>
                                        ) : null}
                                    </View>
                                    <Switch
                                        value={sub.keep !== false}
                                        onValueChange={() => toggleImportedSubscription(idx)}
                                        trackColor={{ false: '#333333', true: '#10B981' }}
                                        thumbColor={sub.keep !== false ? '#FFFFFF' : '#666666'}
                                    />
                                </View>
                            ))}
                        </View>
                    )}
                </View>

                <Pressable
                    style={({ pressed }) => [siStyles.analyseBtn, { marginTop: 20 }, pressed && siStyles.pressed]}
                    onPress={handleNext}
                    accessibilityRole="button"
                    accessibilityLabel="Continue to next step"
                >
                    <Text style={siStyles.analyseBtnText}>
                        {selectedCount > 0
                            ? translateUiString('Add {n} & continue').replace('{n}', String(selectedCount))
                            : translateUiString('Continue')}
                    </Text>
                </Pressable>
            </Animated.View>
        );
    };

    const renderBudgetCard = (
        bucket: 'needs' | 'wants' | 'savings',
        label: string,
        color: string,
    ) => {
        const budget = editedBudget || aiBudget;
        if (!budget) return null;
        const section = budget[bucket];
        const isExpanded = expandedCard === bucket;

        return (
            <View style={[styles.planCard, { borderColor: color }]}>
                <Pressable
                    style={styles.planCardHeader}
                    onPress={() => toggleCard(bucket)}
                >
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.planLabel, { color }]}>
                            {label} ({section.percentage}%)
                        </Text>
                        <Text style={styles.planAmount}>
                            {currencySymbol}{section.amount.toFixed(0)}
                        </Text>
                    </View>
                    <View style={styles.editHint}>
                        <Pencil size={14} color="#666" />
                        <ChevronDown
                            size={16}
                            color="#666"
                            style={isExpanded ? { transform: [{ rotate: '180deg' }] } : undefined}
                        />
                    </View>
                </Pressable>

                {!isExpanded && (
                    <Text style={styles.planDetail}>
                        Tap to edit {section.breakdown.length} categories
                    </Text>
                )}

                {isExpanded && (
                    <View style={styles.breakdownList}>
                        {section.breakdown.map((item, idx) => (
                            <View key={idx} style={styles.breakdownRow}>
                                <Text style={styles.breakdownCategory} numberOfLines={1}>
                                    {item.category}
                                </Text>
                                <View style={styles.breakdownInputWrap}>
                                    <Text style={styles.breakdownCurrency}>{currencySymbol}</Text>
                                    <TextInput
                                        style={styles.breakdownInput}
                                        inputMode="decimal"
                                        keyboardType="decimal-pad"
                                        value={item.amount.toString()}
                                        onChangeText={(text) => updateCategoryAmount(bucket, idx, cleanDecimalInput(text))}
                                        selectTextOnFocus
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                        blurOnSubmit
                                        onSubmitEditing={dismissKeyboard}
                                        onFocus={scrollFocusedInputIntoView}
                                    />
                                </View>
                            </View>
                        ))}
                        <View style={styles.breakdownTotal}>
                            <Text style={styles.breakdownTotalLabel}>Total</Text>
                            <Text style={[styles.breakdownTotalAmount, { color }]}>
                                {currencySymbol}{section.amount.toFixed(0)}
                            </Text>
                        </View>
                    </View>
                )}
            </View>
        );
    };

    const renderPlanStep = () => {
        if (analyzing) {
            return <BudgetGeneratingLoader />;
        }

        if (!aiBudget) {
            return (
                <View style={styles.loadingContainer}>
                    <Text style={styles.errorText}>Could not generate plan.</Text>
                    <Pressable style={styles.retryButton} onPress={handleGeneratePlan}>
                        <Text style={styles.retryText}>Retry</Text>
                    </Pressable>
                </View>
            );
        }

        const hasSmartImportAnalysis = importedSubscriptions.length > 0 || importInsights.length > 0 || importWarnings.length > 0;
        const selectedSubscriptionCount = importedSubscriptions.filter(sub => sub.keep !== false).length;

        const planNickname = (formData.nickname ?? '').trim();
        return (
            <Animated.View entering={FadeIn} style={{ flex: 1 }}>
                {hasSmartImportAnalysis ? (
                    <Text style={styles.planTitle}>Review Your Import</Text>
                ) : planNickname ? (
                    // Name passes through untranslated; the static tail stays a
                    // single translatable fragment.
                    <Text style={styles.planTitle}>{planNickname}{', your plan is ready'}</Text>
                ) : (
                    <Text style={styles.planTitle}>Your Custom Stash Plan</Text>
                )}
                {renderScanScoreSection()}

                <View style={styles.atlasVerdict}>
                    <View style={styles.atlasVerdictHeader}>
                        <Sparkles size={13} color="#10B981" strokeWidth={2.5} />
                        <Text style={styles.atlasVerdictLabel}>ATLAS</Text>
                    </View>
                    <Text style={[styles.planSubtitle, { marginBottom: 12 }]}>{aiBudget.advice}</Text>
                    <Pressable
                        style={({ pressed }) => [styles.atlasVerdictCta, pressed && styles.pressed]}
                        onPress={handleAskAtlasAboutPlan}
                        accessibilityRole="button"
                        accessibilityLabel="Ask Atlas about my plan"
                    >
                        <Text style={styles.atlasVerdictCtaText}>Ask Atlas about my plan</Text>
                        <ChevronRight size={16} color="#10B981" />
                    </Pressable>
                </View>

                {hasSmartImportAnalysis && (
                    <View style={styles.importSection}>
                        <Text style={styles.importSectionTitle}>Found {importedSubscriptions.length} Subscriptions</Text>
                        <Text style={styles.importSectionSubtitle}>
                            {selectedSubscriptionCount} selected to add to your tracked recurring payments
                        </Text>
                        {importedSubscriptions.length === 0 ? (
                            <Text style={styles.importEmptyText}>No recurring subscriptions were found in this statement.</Text>
                        ) : (
                            <View style={styles.importSubsList}>
                                {importedSubscriptions.map((sub, idx) => (
                                    <View key={`${sub.name}-${idx}`} style={styles.importSubItem}>
                                        <View style={styles.importSubInfo}>
                                            <Text style={styles.importSubName} numberOfLines={1}>{sub.name}</Text>
                                            <Text style={styles.importSubAmount}>
                                                {currencySymbol}{Number(sub.amount || 0).toFixed(2)} / {sub.frequency || 'monthly'}
                                            </Text>
                                        </View>
                                        <Switch
                                            value={sub.keep !== false}
                                            onValueChange={() => toggleImportedSubscription(idx)}
                                            trackColor={{ false: '#333333', true: '#10B981' }}
                                            thumbColor={sub.keep !== false ? '#FFFFFF' : '#666666'}
                                        />
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>
                )}

                <View style={styles.importSection}>
                    <Text style={styles.importSectionTitle}>Spending Breakdown</Text>
                    <Text style={styles.importSectionSubtitle}>
                        Budget categories generated from the statement scan
                    </Text>
                    {/* "Plan Reveal" — an emerald spark draws each card's rail
                        as it passes; the final frame is the live, editable
                        cards. Ported from the Claude Design Piece 2 export. */}
                    <PlanRevealCascade
                        items={[
                            { accent: '#10B981', node: renderBudgetCard('needs', 'Needs', '#10B981') },
                            { accent: '#F59E0B', node: renderBudgetCard('wants', 'Wants', '#F59E0B') },
                            { accent: '#3B82F6', node: renderBudgetCard('savings', 'Savings', '#3B82F6') },
                        ]}
                    />
                </View>

                {importInsights.length > 0 && (
                    <View style={styles.importSection}>
                        <Text style={styles.importSectionTitle}>Personalised Insights</Text>
                        <Text style={styles.importSectionSubtitle}>Based on your actual spending patterns</Text>
                        <View style={styles.importInsightsList}>
                            {importInsights.map((insight, idx) => (
                                <View key={idx} style={styles.importInsightItem}>
                                    <Lightbulb color="#10B981" size={16} style={{ marginTop: 2 }} />
                                    <Text style={styles.importInsightText}>{insight}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {importWarnings.length > 0 && (
                    <View style={styles.importSection}>
                        <Text style={styles.importSectionTitle}>Spending Warnings</Text>
                        <Text style={styles.importSectionSubtitle}>Areas where you could cut back</Text>
                        <View style={styles.importInsightsList}>
                            {importWarnings.map((warning, idx) => (
                                <View key={idx} style={[styles.importInsightItem, styles.importWarningItem]}>
                                    <AlertTriangle color="#FBBF24" size={16} style={{ marginTop: 2 }} />
                                    <Text style={styles.importWarningText}>{warning}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                <View style={styles.aiBadge}>
                    <Sparkles size={16} color="#000" />
                    <Text style={styles.aiBadgeText}>Generative AI Analysis</Text>
                </View>

                <Text style={styles.editDisclaimer}>
                    Tap any card to adjust the amounts
                </Text>
            </Animated.View>
        );
    };

    // Shared exit from the link-card interstitial — also runs directly when
    // bank linking is flag-gated off (isBankLinkingEnabled defaults false until
    // the AISP production application is approved), so users never see a
    // "Connect a bank" step that isn't ready.
    const proceedPastLinkStep = async () => {
        setShowLinkCardStep(false);
        // Re-check Pro because connecting some bank flows can resolve a pending
        // RevenueCat sync. If already Pro, skip the paywall.
        try {
            const { isPro } = await getSubscriptionStatus({ forceSync: false });
            if (isPro) {
                onComplete();
                return;
            }
        } catch {
            // Fall through below on status-check failure.
        }
        // PMF activation fix 2026-06-29: don't gate the very first session
        // behind a paywall the user hasn't earned yet (shown to ~64%, converted
        // ~0%). Reversible via the deferOnboardingPaywall flag (OTA). Either
        // branch still reaches onComplete().
        if (isOnboardingPaywallDeferred()) {
            onComplete();
            return;
        }
        setShowEndPaywall(true);
    };

    // Where the celebration hands off once the notification soft-ask (if any)
    // is resolved — the pre-existing link-card → paywall → complete chain.
    const proceedAfterCelebration = () => {
        if (isBankLinkingEnabled()) {
            setShowLinkCardStep(true);
        } else {
            void proceedPastLinkStep();
        }
    };

    // True while the reveal's crunch beat is playing (and there is actually a
    // number to reveal afterwards — no preview means no theatre).
    const revealCrunchActive =
        step === 'form' && currentStep.type === 'reveal' && revealCrunching && !!revealPreview;

    // "Log in" escape hatch for returning users (Cleo pattern, 2026-09-01):
    // visible on every pre-wall step, not just the signup wall. A real
    // navigation out of the flow — the local draft survives for anonymous
    // users, and AuthContext discards it on a returning user's sign-in.
    const showLoginExit =
        step === 'form' && !user && currentStep.phase === 'pre_auth' && currentStep.type !== 'signup';

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={['#0b1220', '#0b1220']}
                style={styles.container}
            >
                {/* Header / Progress */}
                <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
                    <View style={styles.headerTop}>
                        {step === 'plan' && !analyzing ? (
                            <Text style={styles.stepText}>Review</Text>
                        ) : (
                            <View style={styles.progressBarBg}>
                                <Animated.View style={[styles.progressBarFill, progressStyle]} />
                            </View>
                        )}
                        {/* "2 of 5" only on the question steps (2026-09-01):
                            hook/reveal/wall steps show the bar alone, so the
                            counter never reads as homework past the questions. */}
                        {stepCounter && (
                            <Text style={styles.stepText} accessibilityLabel={`Question ${stepCounter.current} of ${stepCounter.total}`}>
                                {String(stepCounter.current)}{' of '}{String(stepCounter.total)}
                            </Text>
                        )}
                        {showLoginExit && (
                            <Pressable
                                style={({ pressed }) => [styles.loginExitPill, pressed && { opacity: 0.6 }]}
                                onPress={() => {
                                    try { Analytics.onboardingLoginExit({ step_id: currentStep.id }); } catch { /* best-effort */ }
                                    router.push('/(auth)/login');
                                }}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Log in to an existing account"
                            >
                                <Text style={styles.loginExitText}>Log in</Text>
                            </Pressable>
                        )}
                    </View>
                </View>

                {/* Content */}
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    keyboardVerticalOffset={Platform.OS === 'ios' ? 120 : 30}
                    style={{ flex: 1 }}
                >
                <ScrollView
                    ref={scrollViewRef}
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 170 }]}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {step === 'form' ? (
                        <Animated.View
                            key={currentStep.id}
                            entering={(navDirection.current === 'back' ? FadeInLeft : FadeInRight)
                                .springify().damping(18).stiffness(140)}
                            exiting={navDirection.current === 'back' ? FadeOutRight.duration(160) : FadeOutLeft.duration(160)}
                            style={styles.stepContainer}
                        >
                            {/* "First Hello" — ambient constellation that assembles
                                into the Stash mark; the app's opening breath. */}
                            {currentStep.id === 'language' && (
                                <View style={{ marginBottom: 24, marginHorizontal: -24 }}>
                                    <FirstHello />
                                </View>
                            )}
                            {/* Greet by name on the first step past the wall — the
                                fragments keep the static copy translatable while
                                the name passes through untouched. */}
                            {currentStep.id === 'smart_import' && (formData.nickname ?? '').trim() !== '' && (
                                <Text style={styles.greeting}>
                                    {'Nice to meet you, '}{(formData.nickname as string).trim()}{' 👋'}
                                </Text>
                            )}
                            {/* The step title is now neutral for everyone
                                ("Let's set up your money"), so only the subtitle
                                still needs a no-paycheck variant. */}
                            {/* The smart_import header follows the scan's state:
                                the upsell copy stops being true the moment the
                                scan is running or done. */}
                            <Text style={styles.question}>
                                {revealCrunchActive
                                    ? 'Crunching your numbers…'
                                    : currentStep.type === 'smart_import_upsell' && smartImportAnalyzing
                                        ? 'Building your Money Score'
                                        : currentStep.type === 'smart_import_upsell' && smartImportDone
                                            ? 'Here’s what we found'
                                            : currentStep.title}
                            </Text>
                            <Text style={styles.subtitle}>
                                {currentStep.type === 'smart_import_upsell' && smartImportAnalyzing
                                    ? ''
                                    : currentStep.type === 'smart_import_upsell' && smartImportDone
                                        ? 'Your Money Score, plus the recurring payments in your statements.'
                                        : currentStep.type === 'custom_income'
                                            ? tSetup('onboarding_income_details_subtitle')
                                            : currentStep.subtitle}
                            </Text>
                            <View style={styles.inputContainer}>
                                {renderInput()}
                            </View>
                        </Animated.View>
                    ) : (
                        renderPlanStep()
                    )}
                </ScrollView>
                </KeyboardAvoidingView>

                {/* Footer Actions — rides ABOVE the keyboard on text steps so the
                    Next button is always reachable (was pinned at bottom:0 and got
                    covered by the keyboard). */}
                <View style={[styles.footer, {
                    position: 'absolute',
                    bottom: keyboardHeight,
                    left: 0,
                    right: 0,
                    paddingBottom: keyboardHeight > 0 ? 14 : insets.bottom + 20,
                    backgroundColor: '#111827',
                }]}>
                    {footerHint && !analyzing && !revealCrunchActive && (
                        <Animated.View key={footerHint.text} entering={FadeIn.duration(180)} style={styles.footerHintWrap}>
                            <Text style={[styles.footerHint, hintNudged && styles.footerHintNudged]} accessibilityLiveRegion="polite">
                                {footerHint.text}
                            </Text>
                        </Animated.View>
                    )}
                    <View style={styles.footerRow}>
                    {!analyzing && ( // Hide back button during analysis
                        <Pressable
                            style={({ pressed }) => [
                                styles.navButton,
                                styles.backButton,
                                pressed && styles.pressed,
                                ((currentStepIndex === 0 || !canGoBackAcrossWall(STEPS, currentStepIndex, !!user)) && step === 'form') && styles.hidden,
                            ]}
                            onPress={handleBack}
                            disabled={(currentStepIndex === 0 || !canGoBackAcrossWall(STEPS, currentStepIndex, !!user)) && step === 'form'}
                            hitSlop={12}
                         accessibilityRole="button" accessibilityLabel="Go back to previous step">
                            <ChevronLeft size={24} color="#10B981" />
                        </Pressable>
                    )}

                    {!analyzing && !revealCrunchActive && (step === 'form' || aiBudget) && currentStep.type !== 'signup' && (
                        <Pressable
                            style={({ pressed }) => [
                                styles.navButton,
                                styles.nextButton,
                                step === 'plan' && styles.finishButton,
                                (step === 'form' && !isStepValid()) && styles.disabledButton,
                                pressed && styles.pressed,
                            ]}
                            // A not-yet-valid step keeps the button tappable so
                            // the tap can explain (hint + haptic + scroll)
                            // instead of silently doing nothing.
                            onPress={step === 'form' ? (isStepValid() ? handleNext : nudgeMissingHint) : handleFinalSave}
                            disabled={loading || isNavigating}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: step === 'form' && !isStepValid() }}
                            accessibilityLabel={step === 'plan' ? 'Save plan' : ctaLabel}
                            accessibilityHint={footerHint?.text}
                        >
                            {loading ? (
                                <ActivityIndicator color="#000" />
                            ) : step === 'plan' ? (
                                <Text style={styles.finishButtonText}>Save Plan</Text>
                            ) : (
                                <>
                                    <Text style={[styles.nextButtonText, !isStepValid() && styles.nextButtonTextDisabled]}>
                                        {ctaLabel}
                                    </Text>
                                    <ChevronRight size={20} color={isStepValid() ? '#000' : 'rgba(255,255,255,0.55)'} />
                                </>
                            )}
                        </Pressable>
                    )}
                    </View>
                </View>

                <KeyboardDoneBar nativeID="onboardingInput" />

                {/* "You're In" — full-screen save celebration; hands off to
                    the link-card interstitial when the moment completes. */}
                {showCelebration && (
                    <YoureInReveal
                        name={(formData.nickname ?? '').trim() || undefined}
                        onDone={() => {
                            setShowCelebration(false);
                            // Notification soft-ask first (Cleo pattern) — but
                            // only when OS permission isn't already granted;
                            // any check failure skips straight to the chain.
                            areNotificationsEnabled()
                                .then((enabled) => {
                                    if (enabled) proceedAfterCelebration();
                                    else setShowNotifPrimer(true);
                                })
                                .catch(() => proceedAfterCelebration());
                        }}
                    />
                )}

                {/* Notification soft-ask — a benefit demo of the payday nudge
                    before the one-shot OS dialog. Skipping continues the chain. */}
                <OnboardingNotifPrimerStep
                    visible={showNotifPrimer}
                    onFinish={() => {
                        setShowNotifPrimer(false);
                        proceedAfterCelebration();
                    }}
                />

                {/* Link-card interstitial — runs BEFORE the paywall so the
                    user lands in the dashboard with real transactions and a
                    subscription scan rather than a blank slate. */}
                <OnboardingLinkCardStep
                    visible={showLinkCardStep}
                    onContinue={proceedPastLinkStep}
                />

                {/* End-of-onboarding Pro paywall — dismissing proceeds to app */}
                <ProPaywallModal
                    visible={showEndPaywall}
                    onClose={() => {
                        setShowEndPaywall(false);
                        onComplete();
                    }}
                    onSubscribe={() => {
                        setShowEndPaywall(false);
                        onComplete();
                    }}
                />

                {/* Shown when the server says the onboarding allowance is spent. */}
                <ProPaywallModal
                    visible={showPaywall}
                    onClose={() => setShowPaywall(false)}
                    onSubscribe={() => {
                        setShowPaywall(false);
                    }}
                />

            </LinearGradient>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        // Navy screen surface from constants/designTokens — the auth screens
        // already use it, and the signup step now renders inside this flow.
        backgroundColor: '#0b1220',
    },
    header: {
        paddingHorizontal: 24,
        marginBottom: 24,
    },
    headerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    progressBarBg: {
        height: 6,
        backgroundColor: '#1F2937',
        borderRadius: 3,
        overflow: 'hidden',
        flex: 1,
    },
    loginExitPill: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#374151',
    },
    loginExitText: {
        color: '#9CA3AF',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    progressBarFill: {
        height: '100%',
        width: '100%',
        backgroundColor: '#10B981', // Emerald Green
        borderRadius: 3,
        transformOrigin: 'left',
    },
    stepCounter: {
        marginTop: 12,
        alignItems: 'flex-end',
    },
    stepText: {
        color: '#666',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: 40,
        paddingBottom: 120, // Space for footer
    },
    stepContainer: {
        width: '100%',
    },
    greeting: {
        fontSize: 15,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginBottom: 10,
    },
    question: {
        fontSize: 32,
        color: '#FFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 12,
        lineHeight: 40,
    },
    subtitle: {
        fontSize: 16,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginBottom: 40,
        lineHeight: 24,
    },
    inputContainer: {
        marginBottom: 20,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    currencyPrefix: {
        fontSize: 48,
        color: '#10B981',
        fontFamily: 'JetBrainsMono_700Bold',
        marginRight: 8,
    },
    currencyChip: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    currencyChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    currencyChipText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    currencyChipTextSelected: {
        color: '#000000',
    },
    largeInput: {
        fontSize: 48,
        color: '#10B981',
        fontFamily: 'JetBrainsMono_700Bold',
        width: '100%',
    },
    stretchInput: {
        fontSize: 48,
        color: '#10B981',
        fontFamily: 'JetBrainsMono_700Bold',
        flexShrink: 1,
        minWidth: 80,
        paddingRight: 8,
    },
    underlinedInput: {
        fontSize: 24,
        color: '#FFF',
        fontFamily: 'Inter_500Medium',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#374151',
    },
    clipboardOffer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 10,
        padding: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    clipboardOfferBtn: {
        backgroundColor: '#10B981',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    clipboardOfferBtnText: {
        color: '#020617',
        fontSize: 12,
        fontWeight: '700',
    },
    pasteBtn: {
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#374151',
    },
    pasteBtnText: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '600',
    },
    // Card Selection
    cardGrid: {
        gap: 12,
    },
    cardButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        padding: 24,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
    },
    cardButtonSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    cardText: {
        fontSize: 18,
        color: '#FFF',
        fontFamily: 'Inter_600SemiBold',
    },
    cardTextSelected: {
        color: '#000',
        fontWeight: '700',
    },
    // List Selection — each option is its own rounded card; the selected row
    // gets an emerald border + tint so the active choice reads at a glance.
    listContainer: {
        gap: 10,
    },
    listItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        paddingHorizontal: 18,
        backgroundColor: '#1F2937',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#374151',
    },
    listItemSelected: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: '#10B981',
    },
    listItemText: {
        flexShrink: 1,
        marginRight: 12,
        fontSize: 16,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
    },
    listItemTextSelected: {
        color: '#10B981',
        fontWeight: '600',
    },
    // Footer
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(0,0,0,0.9)', // Slight transparency
        paddingHorizontal: 32,
        paddingTop: 14,
        paddingBottom: 40,
    },
    footerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    footerHintWrap: {
        alignItems: 'flex-end',
        marginBottom: 10,
    },
    footerHint: {
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_500Medium',
        textAlign: 'right',
    },
    footerHintNudged: {
        color: '#FBBF24',
    },
    navButton: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    finishButton: {
        width: 'auto',
        // Explicit sides: nextButton's paddingLeft/Right would otherwise win
        // over a shorthand paddingHorizontal in the merged style.
        paddingLeft: 32,
        paddingRight: 32,
    },
    finishButtonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    backButton: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    nextButton: {
        width: 'auto',
        minWidth: 64,
        height: 56,
        borderRadius: 28,
        paddingLeft: 22,
        paddingRight: 16,
        flexDirection: 'row',
        gap: 6,
        backgroundColor: '#10B981',
        borderColor: '#10B981',
        shadowColor: '#10B981',
        shadowOpacity: 0.45,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
    },
    nextButtonText: {
        color: '#000',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    nextButtonTextDisabled: {
        color: 'rgba(255,255,255,0.55)',
    },
    disabledButton: {
        backgroundColor: 'rgba(16, 185, 129, 0.25)',
        borderColor: 'transparent',
        shadowOpacity: 0,
        elevation: 0,
    },
    hidden: {
        opacity: 0,
    },
    // Touch-down feedback: a subtle sink + dim on every primary touch target.
    pressed: {
        transform: [{ scale: 0.97 }],
        opacity: 0.9,
    },
    // Rows inside a card can't scale without clipping — dim only.
    pressedRow: {
        opacity: 0.7,
    },
    // Loading / Plan
    loadingContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    loadingText: {
        color: '#FFF',
        fontSize: 20,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginTop: 24,
    },
    loadingSubtext: {
        color: '#666',
        fontSize: 14,
        marginTop: 8,
        fontFamily: 'Inter_400Regular',
    },
    skeletonWrap: {
        width: '100%',
        marginTop: 32,
        gap: 12,
    },
    skeletonCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#374151',
    },
    skeletonDot: {
        width: 36,
        height: 36,
        borderRadius: 18,
    },
    skeletonLines: {
        flex: 1,
    },
    skeletonLine: {
        height: 12,
        borderRadius: 6,
        backgroundColor: '#374151',
    },
    planTitle: {
        fontSize: 28,
        color: '#FFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    planSubtitle: {
        fontSize: 16,
        color: '#BBB',
        fontFamily: 'Inter_400Regular',
        lineHeight: 24,
        marginBottom: 32,
    },
    atlasVerdict: {
        backgroundColor: '#0E1512',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
        borderRadius: 16,
        padding: 16,
        marginBottom: 28,
    },
    atlasVerdictHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
    },
    atlasVerdictLabel: {
        fontSize: 11,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 1.5,
    },
    atlasVerdictCta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
    },
    atlasVerdictCtaText: {
        fontSize: 14,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    planGrid: {
        gap: 16,
    },
    /** Score hero → pillars → breakdown, as one block above the Atlas verdict. */
    scoreSection: {
        marginBottom: 28,
        gap: 16,
    },
    importSection: {
        marginBottom: 28,
    },
    importSectionTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    importSectionSubtitle: {
        color: '#888888',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
        marginBottom: 14,
    },
    importEmptyText: {
        color: '#888888',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    importSubsList: {
        gap: 10,
    },
    importSubItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111111',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        padding: 14,
        gap: 12,
    },
    importSubInfo: {
        flex: 1,
    },
    importSubName: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    importSubAmount: {
        color: '#10B981',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    importSubTracked: {
        color: '#F59E0B',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginTop: 3,
    },
    importInsightsList: {
        gap: 10,
    },
    importInsightItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
        padding: 12,
        gap: 10,
    },
    importInsightText: {
        flex: 1,
        color: '#CCCCCC',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    importWarningItem: {
        backgroundColor: 'rgba(251, 191, 36, 0.08)',
        borderColor: 'rgba(251, 191, 36, 0.2)',
    },
    importWarningText: {
        flex: 1,
        color: '#CCCCCC',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    planCard: {
        backgroundColor: '#111',
        borderRadius: 16,
        padding: 20,
        borderLeftWidth: 4,
    },
    planLabel: {
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    planAmount: {
        fontSize: 24,
        color: '#FFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    planDetail: {
        fontSize: 13,
        color: '#666',
        marginTop: 4,
    },
    aiBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#10B981',
        alignSelf: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        marginTop: 40,
        gap: 6,
    },
    aiBadgeText: {
        color: '#000',
        fontWeight: '700',
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
    },
    editDisclaimer: {
        textAlign: 'center',
        color: '#555',
        fontSize: 13,
        marginTop: 12,
        fontFamily: 'Inter_400Regular',
    },
    planCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    editHint: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    breakdownList: {
        marginTop: 16,
        borderTopWidth: 1,
        borderTopColor: '#222',
        paddingTop: 12,
        gap: 10,
    },
    breakdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    breakdownCategory: {
        color: '#CCC',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        flex: 1,
        marginRight: 12,
    },
    breakdownInputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1A1A1A',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#333',
        paddingHorizontal: 10,
        paddingVertical: 6,
        minWidth: 100,
    },
    breakdownCurrency: {
        color: '#888',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        marginRight: 4,
    },
    breakdownInput: {
        color: '#FFF',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        minWidth: 50,
        padding: 0,
        textAlign: 'right',
    },
    breakdownTotal: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#333',
        paddingTop: 10,
        marginTop: 4,
    },
    breakdownTotalLabel: {
        color: '#888',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    breakdownTotalAmount: {
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    errorText: {
        color: '#EF4444',
        fontSize: 16,
        marginBottom: 16,
    },
    retryButton: {
        padding: 12,
        backgroundColor: '#222',
        borderRadius: 8,
    },
    retryText: {
        color: '#FFF',
    },
    // ---- Custom Inputs & Upsells ----
    fieldLabel: {
        fontSize: 16,
        color: '#FFF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
    },
    fieldSubLabel: {
        fontSize: 14,
        color: '#888',
        fontFamily: 'Inter_400Regular',
        marginBottom: 12,
    },
    labelRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 8,
    },
    labelOptionalTag: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        marginBottom: 8,
    },
    usernameMuted: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    usernameOk: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_500Medium',
    },
    usernameError: {
        fontSize: 13,
        color: '#F87171',
        fontFamily: 'Inter_500Medium',
    },
    usernameChip: {
        backgroundColor: '#1F2937',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: '#374151',
    },
    usernameChipText: {
        color: '#FFF',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    segmentedControl: {
        flexDirection: 'row',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        padding: 4,
        gap: 4,
        borderWidth: 1,
        borderColor: '#374151',
    },
    segmentButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 9,
    },
    segmentButtonActive: {
        backgroundColor: '#10B981',
    },
    segmentText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    segmentTextActive: {
        color: '#000',
        fontWeight: '700',
    },
    datePickerWrapper: {
        alignItems: 'flex-start',
    },
    datePickerButton: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: '#374151',
        minWidth: 120,
        alignItems: 'center',
    },
    datePickerButtonText: {
        color: '#10B981',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
    },
    datePickerContainer: {
        marginTop: 12,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        overflow: 'hidden',
        width: '100%',
    },
    datePickerDone: {
        backgroundColor: '#10B981',
        paddingVertical: 12,
        alignItems: 'center',
    },
    datePickerDoneText: {
        color: '#000',
        fontFamily: 'Inter_700Bold',
        fontSize: 16,
    },
    upsellContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
        paddingHorizontal: 20,
    },
    upsellGraphic: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 48,
    },
    upsellIconBox: {
        width: 80,
        height: 80,
        borderRadius: 20,
        backgroundColor: '#111',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#222',
    },
    upsellArrowBox: {
        marginHorizontal: 16,
    },
    proButton: {
        backgroundColor: '#10B981',
        paddingVertical: 16,
        paddingHorizontal: 32,
        borderRadius: 30,
        width: '100%',
        alignItems: 'center',
        marginBottom: 20,
    },
    proButtonText: {
        color: '#000',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        fontWeight: 'bold',
    },
    skipLink: {
        paddingVertical: 12,
    },
    skipLinkText: {
        color: '#666',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
        textDecorationLine: 'underline',
    },
    paywallOverlay: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'flex-end',
        elevation: 10,
        zIndex: 10,
    },
    paywallContent: {
        backgroundColor: '#111',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 32,
        alignItems: 'center',
    },
    paywallTitle: {
        fontSize: 24,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        marginBottom: 16,
    },
    paywallText: {
        fontSize: 16,
        color: '#CCC',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 24,
        marginBottom: 32,
    },
    paywallUpgradeButton: {
        backgroundColor: '#10B981',
        width: '100%',
        paddingVertical: 16,
        borderRadius: 30,
        alignItems: 'center',
        marginBottom: 16,
    },
    paywallUpgradeText: {
        color: '#000',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    paywallDismissButton: {
        paddingVertical: 12,
    },
    cadenceChip: {
        height: 42,
        paddingHorizontal: 15,
        borderRadius: 21,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cadenceChipSelected: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderColor: 'rgba(16,185,129,0.20)',
    },
    cadenceChipText: { fontSize: 13, fontWeight: '500', color: '#8493a8' },
    cadenceChipTextSelected: { color: '#34d399', fontWeight: '600' },
    paywallDismissText: {
        color: '#666',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },

});
