import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Lightbulb, Pencil, Sparkles, Trash2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, LayoutAnimation, Platform, ScrollView, StyleSheet, Switch, UIManager, View } from 'react-native';
import { Pressable } from '../Pressable';
import { bytesToBase64 } from '../../lib/base64';
import { TextInput } from '../TextInput';
import { Text } from '../Text';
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
import { useLanguage } from '../../context/LanguageContext';
import { LANGUAGES } from '../../constants/i18n/languages';
import { generateStashBudget, StashBudgetResponse } from '../../lib/aiService';
import { foldBudgetLinesToCanonical } from '../../lib/budgetCategories';
import { CURRENCY_LIST, regionCodeForCurrency, roundMoney } from '../../constants/Currencies';
import { detectDefaultCurrency } from '../../lib/regionDetector';
import { resolveBillingSchedule } from '../../lib/importBillingSchedule';
import { getSubscriptionStatus } from '../../lib/subscription';
import { isOnboardingPaywallDeferred } from '../../lib/featureFlags';
import { cancelPaydayMidnightNotification, schedulePaydayMidnightNotification, schedulePaydayCheckinNotification } from '../../lib/notificationService';
import { Analytics, markActivatedOnce } from '../../lib/analytics';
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
import { getNormalizedMonthly, isIrregularFrequency, toAppPayFrequency, toDateString, toDbPayFrequency } from '../../utils/paydayLogic';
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
import { PaydayCheckinPreview } from './PaydayCheckinPreview';
// Funnel chrome (header, progress, title slot, footer) follows the
// "Onboarding Batch 1 — Entry & System" specimen sheet.
import * as dt from '../../constants/designTokens';


// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─── Step Configuration ──────────────────────────────────────
// ─── 5-step onboarding (down from 8) ─────────────────────────────────────────
// Removed: gender, occupation, dependents — not needed to get started and
// each extra step costs ~10 % of signups. Users can add details in Profile later.
// Age is kept as it tailors budgeting advice to the user's life stage.
type Step = {
    id: string;
    title: string;
    subtitle: string;
    type: string;
    options?: string[];
    placeholder?: string;
};

const STEPS: Step[] = [
    {
        id: 'language',
        title: 'Choose your language',
        subtitle: 'Stash and your AI assistant will use this language. You can change it later in Profile.',
        type: 'language_select',
    },
    {
        id: 'identity',
        title: 'How should we know you?',
        subtitle: 'Pick a display name we can greet you with, and a username so friends can find you on Stash.',
        type: 'identity',
    },
    {
        id: 'age',
        title: 'How old are you?',
        subtitle: 'This helps us tailor budgeting advice to your life stage.',
        type: 'age_input',
    },
    {
        id: 'income_details',
        title: 'Let\'s set up your income',
        subtitle: 'This helps us predict your cash flow.',
        type: 'custom_income',
    },
    {
        id: 'living_situation',
        title: 'What is your living situation?',
        subtitle: 'Helps us estimate your essential costs.',
        type: 'list_selection',
        options: [
            'Renting (Private)',
            'Renting (Social)',
            'Homeowner (Mortgage)',
            'Homeowner (Outright)',
            'Living with Family',
            'Flatshare',
            'Student Housing',
            'Other',
        ],
    },
    {
        id: 'primary_goal',
        title: 'What is your #1 financial goal?',
        subtitle: 'We will prioritize this in your dashboard.',
        type: 'card_selection',
        options: [
            'Saving Money',
            'Build Emergency Fund',
            'Save for a House',
            'Clear Debt',
            'Travel',
            'Other',
        ],
    },
    {
        id: 'smart_import',
        title: 'Smart Budget Generation',
        subtitle: 'Skip the manual math. Upload your last 3 months of bank statements (PDF or CSV) and Stash AI will build your perfect budget and detect all subscriptions.',
        type: 'smart_import_upsell',
    },
];

// ─── SmartImportStep ────────────────────────────────────────────────────────
interface SmartImportStepProps {
    files: { name: string; uri: string }[];
    analyzing: boolean;
    maxFiles: number;
    onAddFile: () => void;
    onRemoveFile: (index: number) => void;
    onAnalyse: () => void;
    onSkip: () => void;
    onShowPaywall: () => void;
    proRefreshKey?: number;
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
}

function SmartImportStep({ files, analyzing, maxFiles, onAddFile, onRemoveFile, onAnalyse, onSkip, onShowPaywall, proRefreshKey }: SmartImportStepProps) {
    const [isPro, setIsPro] = React.useState<boolean | null>(null);

    React.useEffect(() => {
        setIsPro(null); // show spinner while re-checking
        getSubscriptionStatus({ forceSync: true })
            .then(({ isPro: pro }) => setIsPro(pro))
            .catch(() => setIsPro(false));
    }, [proRefreshKey]);

    if (isPro === null) return <ActivityIndicator color="#10B981" style={{ marginTop: 40 }} />;

    if (!isPro) {
        return (
            <View style={siStyles.container}>
                <View style={siStyles.iconRow}>
                    <View style={siStyles.iconBox}><Text style={{ fontSize: 36 }}>📄</Text></View>
                    <ChevronRight size={28} color="#10B981" />
                    <View style={siStyles.iconBox}><Sparkles size={36} color="#10B981" /></View>
                </View>
                <Text style={siStyles.hint}>
                    Upload up to 3 months of bank statements and Atlas will build your entire budget and detect all subscriptions automatically.
                </Text>
                <Pressable style={({ pressed }) => [siStyles.proBtn, pressed && siStyles.pressed]} onPress={onShowPaywall}>
                    <Text style={siStyles.proBtnText}>👑 Unlock Smart Import (Pro)</Text>
                </Pressable>
                <Pressable style={({ pressed }) => [siStyles.skipLink, pressed && { opacity: 0.6 }]} onPress={onSkip}>
                    <Text style={siStyles.skipText}>Skip & set up manually</Text>
                </Pressable>
            </View>
        );
    }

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
                            <Pressable onPress={() => onRemoveFile(i)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove file">
                                <Trash2 color="#EF4444" size={16} />
                            </Pressable>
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

            <Text style={siStyles.hint}>
                Atlas will auto-detect subscriptions and build your budget from your real spending.
            </Text>

            {files.length > 0 && (
                <Pressable style={({ pressed }) => [siStyles.analyseBtn, pressed && siStyles.pressed]} onPress={onAnalyse}>
                    <Sparkles color="#000" size={18} />
                    <Text style={siStyles.analyseBtnText}>
                        Analyse & Build My Budget
                    </Text>
                </Pressable>
            )}

            <Pressable style={({ pressed }) => [siStyles.skipLink, pressed && { opacity: 0.6 }]} onPress={onSkip}>
                <Text style={siStyles.skipText}>Skip & set up manually</Text>
            </Pressable>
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
});

// ────────────────────────────────────────────────────────────────────────────

interface OnboardingFlowProps {
    onComplete: () => void;
    initialData?: any;
}

// v2 bumped 2026-05-18: the step order changed when we folded
// username/nickname collection into onboarding as the new step 0. Old saved
// state would restore users on the wrong step, so we invalidate by changing
// the key. Anything saved under the old key is forgotten — no migration.
const ONBOARDING_STATE_KEY = 'onboarding_saved_state_v2';

/** Budgeting fallback when an hourly earner leaves "usual hours" blank — their
 *  real hours come from the payday check-in, not from this field. Mirrors
 *  DEFAULT_TYPICAL_HOURS in app/(tabs)/profile.tsx. */
const ONBOARDING_DEFAULT_TYPICAL_HOURS = 20;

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
    'Reading your income & goals…',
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
    const { user, refreshProfile } = useAuth();
    const { refreshCurrency } = useCurrency();
    const { language, setLanguage } = useLanguage();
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
        pay_frequency: 'Monthly',
        next_payday: new Date(),
        // Hourly-pay check-in (2026-07-21) — weekly/bi-weekly only.
        pay_basis: 'fixed' as 'fixed' | 'hourly',
        hourly_rate: '',
        typical_hours: '20',
        current_balance: '',
        primary_goal: '',
        other_primary_goal: '',
        currency_code: defaultCurrency.code,
        currency_symbol: defaultCurrency.symbol,
        stretch_horizon_days: 30,
        ...initialData,
    });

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

                // 1. Referral code → this user gets 14 days of Pro on activation
                //    (the referrer earns on their own tiered 14/7/7 allowance).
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

    // Restore saved onboarding progress on mount (so phone timeout doesn't reset progress)
    useEffect(() => {
        AsyncStorage.getItem(ONBOARDING_STATE_KEY).then(saved => {
            if (!saved) return;
            try {
                const { stepIndex, savedFormData } = JSON.parse(saved);
                if (typeof stepIndex === 'number' && stepIndex > 0) {
                    setCurrentStepIndex(stepIndex);
                }
                if (savedFormData) {
                    setFormData((prev: typeof formData) => ({
                        ...prev,
                        ...savedFormData,
                        next_payday: savedFormData.next_payday ? new Date(savedFormData.next_payday) : prev.next_payday,
                    }));
                }
            } catch { /* ignore corrupt state */ }
        });
    }, []);

    // Persist onboarding progress whenever step changes. Debounced 400ms so a
    // synchronous JSON.stringify + AsyncStorage write doesn't fire on every
    // keystroke (formData churns per character) — the first-impression screen.
    useEffect(() => {
        const t = setTimeout(() => {
            AsyncStorage.setItem(ONBOARDING_STATE_KEY, JSON.stringify({
                stepIndex: currentStepIndex,
                savedFormData: { ...formData, next_payday: formData.next_payday.toISOString() },
            })).catch(() => {});
        }, 400);
        return () => clearTimeout(t);
    }, [currentStepIndex, formData]);

    const [showPaywall, setShowPaywall] = useState(false);
    // "See what we'll ask you on payday" — inert preview of the check-in sheet.
    const [showCheckinPreview, setShowCheckinPreview] = useState(false);
    const [showEndPaywall, setShowEndPaywall] = useState(false);
    const [showCelebration, setShowCelebration] = useState(false);
    const [showLinkCardStep, setShowLinkCardStep] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);

    const [editedBudget, setEditedBudget] = useState<StashBudgetResponse | null>(null);
    const [expandedCard, setExpandedCard] = useState<'needs' | 'wants' | 'savings' | null>(null);

    // Smart import state
    const [smartImportFiles, setSmartImportFiles] = useState<{ name: string; uri: string }[]>([]);
    const [smartImportAnalyzing, setSmartImportAnalyzing] = useState(false);
    const [importedSubscriptions, setImportedSubscriptions] = useState<ImportedSubscription[]>([]);
    const [importInsights, setImportInsights] = useState<string[]>([]);
    const [importWarnings, setImportWarnings] = useState<string[]>([]);
    const [smartImportProRefreshKey, setSmartImportProRefreshKey] = useState(0);
    const SMART_IMPORT_MAX_FILES = 3;
    const [isNavigating, setIsNavigating] = useState(false);
    // Keyboard height so the footer (Back/Next) rides ABOVE the keyboard on
    // text steps instead of hiding behind it. Previously the footer was pinned
    // at bottom:0 outside the KeyboardAvoidingView, so on the identity/age/
    // income steps the keyboard covered the Next button — users tapped it,
    // nothing happened, and they "kept tapping around". (bug: blocked Next.)
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    // Track which income field is currently focused so we show raw vs. formatted value
    const [focusedIncomeField, setFocusedIncomeField] = useState<'monthly_income' | 'current_balance' | null>(null);

    const progress = useSharedValue(0);
    const scrollViewRef = useRef<ScrollView>(null);
    // Direction of the last step change so the slide animation matches:
    // forward slides in from the right, back slides in from the left.
    const navDirection = useRef<'forward' | 'back'>('forward');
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
            // Floor at 12%: one eighth of the bar is visible but ambiguous, and
            // a step-1 bar that reads as empty makes the flow feel longer than
            // it is.
            const pct = Math.max(0.12, (currentStepIndex + 1) / STEPS.length);
            progress.value = withSpring(pct, { damping: 18, stiffness: 120, mass: 0.7 });
        } else {
            progress.value = withTiming(1, { duration: 500 });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentStepIndex, step]);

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

    const handleSmartImportAddFile = async () => {
        if (smartImportFiles.length >= SMART_IMPORT_MAX_FILES) return;
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/plain', 'application/pdf', 'public.comma-separated-values-text', 'public.plain-text'],
                copyToCacheDirectory: true,
                multiple: false,
            });
            if (result.canceled) return;
            const file = result.assets[0];
            if (smartImportFiles.some(f => f.name === file.name)) {
                Alert.alert('Already added', 'This file is already in your list.');
                return;
            }
            setSmartImportFiles(prev => [...prev, { name: file.name, uri: file.uri }]);
        } catch {
            Alert.alert('Error', 'Failed to pick the file.');
        }
    };

    const handleSmartImportAnalyse = async () => {
        if (smartImportFiles.length === 0) return;
        setSmartImportAnalyzing(true);

        try {
            const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
            if (!liveIsPro) {
                setShowPaywall(true);
                return;
            }

            Analytics.smartImportStarted({ source: 'onboarding' });

            setImportedSubscriptions([]);
            setImportInsights([]);
            setImportWarnings([]);
            setEditedBudget(null);
            setExpandedCard(null);

            // Separate text files and PDFs
            const fileTexts: string[] = [];
            const filePdfs: string[] = []; // base64 encoded

            for (const file of smartImportFiles) {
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
                            filePdfs.push(bytesToBase64(buffer));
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
                Alert.alert('Analysis Failed', parsedError.message);
                return;
            }

            const analysis = data.analysis;

            // Store subscriptions to insert on final save
            const detectedSubscriptions = Array.isArray(analysis.subscriptions)
                ? analysis.subscriptions.map((sub: any) => ({
                    name: String(sub.name || 'Unknown subscription'),
                    amount: Number(sub.amount) || 0,
                    frequency: sub.frequency || 'monthly',
                    last_transaction_date: sub.last_transaction_date || null,
                    next_due_date: sub.next_due_date || null,
                    keep: true,
                }))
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

            // Use the user's set income first, fall back to AI estimate
            const userIncome = parseFloat(formData.monthly_income) || 0;
            const aiIncome = analysis.monthly_income_estimate || 0;
            const income = userIncome > 0 ? userIncome : (aiIncome || 1);

            let needsAmt = sb.needs?.total || 0;
            let wantsAmt = sb.wants?.total || 0;
            let savingsAmt = sb.savings?.total || 0;

            // Cap the budget to not exceed monthly income
            const budgetTotal = needsAmt + wantsAmt + savingsAmt;
            if (income > 0 && budgetTotal > income) {
                const scale = income / budgetTotal;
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

            const budget: StashBudgetResponse = {
                needs: {
                    amount: needsAmt,
                    percentage: Math.round((needsAmt / income) * 100),
                    breakdown: toBreakdown(sb.needs?.categories || {}),
                },
                wants: {
                    amount: wantsAmt,
                    percentage: Math.round((wantsAmt / income) * 100),
                    breakdown: toBreakdown(sb.wants?.categories || {}),
                },
                savings: {
                    amount: savingsAmt,
                    percentage: Math.round((savingsAmt / income) * 100),
                    breakdown: toBreakdown(sb.savings?.categories || {}),
                },
                advice: analysis.insights?.[0] || 'Budget generated from your bank statements.',
            };
            setEditedBudget(null);
            setAiBudget(budget);

            Analytics.smartImportCompleted({ source: 'onboarding', subscriptions_detected: detectedSubscriptions.length });
            markActivatedOnce('smart_import').catch(() => {});
            // Smart import is an activation value-moment — redeem any invite code
            // entered on the identity step so the referral reward lands now.
            void redeemPendingReferral({ force: true });

            // Jump straight to the budget review plan view
            setStep('plan');
        } catch (e: any) {
            const parsedError = await parseFunctionInvokeError(e, {
                defaultMessage: 'Something went wrong while analysing your statements.',
                statusMessages: ANALYSIS_ERROR_MESSAGES,
            });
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
        // Brief tap-lock to swallow double-taps — the step itself advances
        // instantly; the old 300ms pre-advance wait read as lag, not polish.
        setIsNavigating(true);
        setTimeout(() => setIsNavigating(false), 350);
        navDirection.current = 'forward';
        if (currentStepIndex < STEPS.length - 1) {
            setCurrentStepIndex(prev => prev + 1);
        } else {
            // Form complete, trigger AI
            await handleGeneratePlan();
        }
    };

    const handleBack = () => {
        if (autoAdvanceTimer.current) { clearTimeout(autoAdvanceTimer.current); autoAdvanceTimer.current = null; }
        if (step === 'plan') {
            setStep('form');
            setEditedBudget(null); // Reset so it re-syncs on next generate
            setExpandedCard(null);
            return;
        }
        if (currentStepIndex > 0) {
            navDirection.current = 'back';
            setCurrentStepIndex(prev => prev - 1);
        }
    };

    const handleGeneratePlan = async () => {
        Keyboard.dismiss(); // Dismiss keyboard before showing loading/plan
        setAnalyzing(true);
        setStep('plan'); // Switch to plan view (will show loading initially)

        try {
            const income = parseFloat(formData.monthly_income) || 0;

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
                const alreadyIn = window.confirm(
                    "🎉 It's your payday!\n\nHave you already received your pay today?\n\nOK = Yes, it's in my account\nCancel = Not yet, getting paid later",
                );
                currentBalance = alreadyIn ? baseBalance : baseBalance + income;
            } else {
                currentBalance = await new Promise<number>((resolve) => {
                    Alert.alert(
                        "🎉 It's your payday!",
                        "Have you already received your pay today?",
                        [
                            {
                                text: "Yes, it's in my account",
                                onPress: () => resolve(baseBalance),
                            },
                            {
                                text: "Not yet, getting paid later",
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

            const pay_frequency = toDbPayFrequency(formData.pay_frequency);
            const isIrregular = isIrregularFrequency(formData.pay_frequency);

            // Hourly-pay check-in (2026-07-21): weekly/bi-weekly only. Same
            // semantics as the Profile → Income "By the hour" toggle —
            // income_amount is the per-cycle estimate (rate × usual hours),
            // monthly_income is that normalized for the cadence.
            const onboardingCadence = toAppPayFrequency(formData.pay_frequency);
            const isHourlyOnboarding = !isIrregular
                && (onboardingCadence === 'weekly' || onboardingCadence === 'biweekly')
                && formData.pay_basis === 'hourly';
            const hourlyRateValue = isHourlyOnboarding ? (parseFloat(formData.hourly_rate) || 0) : 0;
            // Blank/zero usual hours falls back to the default rather than
            // saving a £0 income estimate (safe-to-spend reads this).
            const hourlyTypicalHoursValue = isHourlyOnboarding
                ? ((parseFloat(formData.typical_hours) || 0) > 0
                    ? parseFloat(formData.typical_hours)
                    : ONBOARDING_DEFAULT_TYPICAL_HOURS)
                : 0;
            const hourlyIncomeAmount = isHourlyOnboarding
                ? Math.round(hourlyRateValue * hourlyTypicalHoursValue * 100) / 100
                : 0;
            const mainMonthlyIncome = isHourlyOnboarding
                ? getNormalizedMonthly(hourlyIncomeAmount, onboardingCadence)
                : (parseFloat(formData.monthly_income) || 0);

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
                    monthly_income: mainMonthlyIncome,
                    // income_amount is a pre-existing legacy column (unlike
                    // pay_basis/hourly_rate/typical_hours_per_week, which are
                    // NOT part of this update — see the best-effort update below).
                    ...(isHourlyOnboarding && { income_amount: hourlyIncomeAmount }),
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
                    working_days_only: isIrregular ? false : (regionCode === 'GB' || regionCode === 'EU'),
                    stretch_horizon_days: formData.stretch_horizon_days ?? 30,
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

            // ── Hourly-pay columns — best-effort, SEPARATE from the main
            // update above. pay_basis/hourly_rate/typical_hours_per_week may
            // not exist yet on prod (staged migration 20260721120000); any
            // failure here is swallowed so it can never fail onboarding —
            // the main update already landed everything else.
            let hourlyModeSaved = false;
            if (isHourlyOnboarding) {
                try {
                    const { error: hourlyColsError } = await supabase
                        .from('profiles')
                        .update({
                            pay_basis: 'hourly',
                            hourly_rate: hourlyRateValue,
                            typical_hours_per_week: hourlyTypicalHoursValue,
                        })
                        .eq('id', activeUser.id);
                    hourlyModeSaved = !hourlyColsError;
                    if (hourlyColsError && __DEV__) {
                        console.warn('[onboarding] hourly-pay columns not available yet:', hourlyColsError.message);
                    }
                } catch (hourlyErr) {
                    if (__DEV__) console.warn('[onboarding] hourly-pay columns update failed:', hourlyErr);
                }
            }

            // ── Payday notification ───────────────────────────────────────────
            // Only schedule for users with a real payday. Irregular users get
            // any previously-scheduled push cancelled (defensive — covers users
            // re-doing onboarding after switching to irregular).
            if (isIrregular) {
                cancelPaydayMidnightNotification().catch(() => {});
            } else if (isHourlyOnboarding && formData.next_payday instanceof Date) {
                // Amount isn't known until the check-in — invite it instead of
                // announcing a fixed figure. Only when hourly mode actually
                // persisted: pre-migration the columns don't exist, the user
                // is effectively fixed-pay, and a "log your hours" push would
                // lead nowhere (review P2). Scheduling nothing is safe — the
                // in-app payday check still fires on open.
                if (hourlyModeSaved) {
                    schedulePaydayCheckinNotification(
                        formData.next_payday,
                        onboardingCadence === 'biweekly' ? 'biweekly' : 'weekly',
                    ).catch(() => {});
                }
            } else if (formData.next_payday instanceof Date && income > 0) {
                schedulePaydayMidnightNotification(
                    formData.next_payday,
                    income,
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

            // ── Step 4: Save AI-detected subscriptions from smart import ────────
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
                        });
                    }
                }
            }

            // Clear saved onboarding progress on completion
            AsyncStorage.removeItem(ONBOARDING_STATE_KEY).catch(() => {});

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

    // Stable so the memoized preview doesn't re-render on every keystroke in
    // the rate/hours fields behind it.
    const handleCloseCheckinPreview = useCallback(() => setShowCheckinPreview(false), []);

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
    // Back is hidden on the first step (nothing to go back to) and while the
    // plan is being analysed (the request is already in flight).
    const showBack = !analyzing && !(step === 'form' && currentStepIndex === 0);
    const isStepValid = () => {
        const val = formData[currentStep.id];
        if (currentStep.type === 'smart_import_upsell') return true;
        if (currentStep.type === 'language_select') return true;

        if (currentStep.type === 'identity') {
            const nickname = (formData.nickname ?? '').trim();
            const nickOk = nickname.length >= 2 && nickname.length <= 30;
            const usernameOk =
                usernameStatus.kind === 'available'
                || usernameStatus.kind === 'network_error';
            return nickOk && usernameOk;
        }

        if (currentStep.type === 'age_input') {
            const age = parseInt(formData.age);
            return !isNaN(age) && age >= 13 && age <= 120;
        }

        if (currentStep.type === 'custom_income') {
            const isIrregular = isIrregularFrequency(formData.pay_frequency);
            const cadence = toAppPayFrequency(formData.pay_frequency);
            const isHourlyOnboarding = (cadence === 'weekly' || cadence === 'biweekly') && formData.pay_basis === 'hourly';
            const incomeOK = isIrregular
                || (isHourlyOnboarding
                    // Usual hours is a budgeting estimate only (it defaults to
                    // ONBOARDING_DEFAULT_TYPICAL_HOURS) — the real hours come from
                    // the payday check-in, so it must never block Continue.
                    ? parseFloat(formData.hourly_rate) > 0
                    : parseFloat(formData.monthly_income) > 0);
            const paydayOK = isIrregular || formData.next_payday instanceof Date;
            return incomeOK && parseFloat(formData.current_balance) >= 0 && paydayOK;
        }

        if (currentStep.type === 'card_selection' || currentStep.type === 'list_selection') {
            if (!val) return false;
            if (val === 'Other' && !formData[`other_${currentStep.id}`]) return false;
            return true;
        }

        if (!val) return false;
        if (currentStep.type === 'number' && isNaN(parseInt(val))) return false;
        if (currentStep.type === 'currency' && (isNaN(parseFloat(val)) || parseFloat(val) <= 0)) return false;
        return true;
    };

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

    const renderInput = () => {
        const val = formData[currentStep.id];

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
                                    <Text style={{ color: '#10B981', fontSize: 13 }}>{translateUiString("Code saved — we'll unlock 14 days of Pro for you once you're set up.")}</Text>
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
                                onPress={() => selectAndAdvance(currentStep.id, option)}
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
                                    value={formData[`other_${currentStep.id}`]}
                                    onChangeText={(text) => updateField(`other_${currentStep.id}`, text)}
                                    autoFocus
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={() => setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 300)}
                                />
                            </Animated.View>
                        )}
                    </View>
                );

            case 'language_select':
                return (
                    <View style={styles.listContainer}>
                        {/* RTL languages hidden until the dedicated RTL layout pass ships. */}
                        {LANGUAGES.filter((l) => !l.rtl).map((item) => (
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
                                onPress={() => selectAndAdvance(currentStep.id, option)}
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
                                    value={formData[`other_${currentStep.id}`]}
                                    onChangeText={(text) => updateField(`other_${currentStep.id}`, text)}
                                    autoFocus
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    onFocus={() => setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 300)}
                                />
                            </Animated.View>
                        )}
                    </View>
                );

            case 'age_input':
                return (
                    <View style={styles.inputWrapper}>
                        <TextInput
                            style={styles.largeInput}
                            value={formData.age}
                            onChangeText={(text) => {
                                const cleaned = cleanIntegerInput(text, 3);
                                updateField('age', cleaned);
                            }}
                            placeholder="e.g. 25"
                            placeholderTextColor="#666"
                            inputMode="numeric"
                            keyboardType="number-pad"
                            autoFocus
                            returnKeyType="done"
                            inputAccessoryViewID="onboardingInput"
                            blurOnSubmit
                            onSubmitEditing={dismissKeyboard}
                        />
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
                        />
                    </View>
                );

            case 'custom_income': {
                const customIncomeCadence = toAppPayFrequency(formData.pay_frequency);
                const isShortCycleOnboarding = customIncomeCadence === 'weekly' || customIncomeCadence === 'biweekly';
                const isHourlyStep = isShortCycleOnboarding && formData.pay_basis === 'hourly';
                const onboardingHourlyRate = parseFloat(formData.hourly_rate) || 0;
                const onboardingHourlyEstimate = isHourlyStep && onboardingHourlyRate > 0
                    ? Math.round(
                        onboardingHourlyRate
                        * ((parseFloat(formData.typical_hours) || 0) > 0
                            ? parseFloat(formData.typical_hours)
                            : ONBOARDING_DEFAULT_TYPICAL_HOURS)
                        * 100,
                    ) / 100
                    : 0;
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

                        {/* Paid by the hour? — weekly/bi-weekly only. Hourly earners
                            get a 3-second payday check-in instead of an
                            auto-credited fixed amount (same semantics as the
                            Profile → Income "By the hour" toggle). */}
                        {isShortCycleOnboarding && (
                            <View>
                                <Text style={styles.fieldLabel}>Paid by the hour?</Text>
                                <View style={styles.segmentedControl}>
                                    {(['fixed', 'hourly'] as const).map((basis) => (
                                        <Pressable
                                            key={basis}
                                            style={({ pressed }) => [
                                                styles.segmentButton,
                                                formData.pay_basis === basis && styles.segmentButtonActive,
                                                pressed && styles.pressed,
                                            ]}
                                            onPress={() => selectOption('pay_basis', basis)}
                                        >
                                            <Text style={[
                                                styles.segmentText,
                                                formData.pay_basis === basis && styles.segmentTextActive,
                                            ]}>
                                                {basis === 'hourly' ? 'By the hour' : 'Fixed amount'}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            </View>
                        )}

                        {isShortCycleOnboarding && formData.pay_basis === 'hourly' ? (
                            <>
                                <View>
                                    <Text style={styles.fieldLabel}>Hourly rate</Text>
                                    <View style={styles.inputWrapper}>
                                        <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                        <TextInput
                                            style={styles.largeInput}
                                            value={formData.hourly_rate}
                                            onChangeText={(text) => updateField('hourly_rate', cleanDecimalInput(text))}
                                            placeholder="0.00"
                                            placeholderTextColor="#666"
                                            inputMode="decimal"
                                            keyboardType="decimal-pad"
                                            returnKeyType="done"
                                            inputAccessoryViewID="onboardingInput"
                                            blurOnSubmit
                                            onSubmitEditing={dismissKeyboard}
                                            onFocus={() => scrollViewRef.current?.scrollTo({ y: 120, animated: true })}
                                        />
                                    </View>
                                </View>
                                <View>
                                    <Text style={styles.fieldLabel}>Usual hours (estimate)</Text>
                                    <Text style={styles.fieldSubLabel}>
                                        Work 20 hours one week and 40 the next? A rough guess is fine — we ask what you
                                        actually worked before every payday.
                                    </Text>
                                    <View style={styles.inputWrapper}>
                                        <TextInput
                                            style={styles.largeInput}
                                            value={formData.typical_hours}
                                            onChangeText={(text) => updateField('typical_hours', cleanDecimalInput(text))}
                                            placeholder="20"
                                            placeholderTextColor="#666"
                                            keyboardType="decimal-pad"
                                            returnKeyType="done"
                                            inputAccessoryViewID="onboardingInput"
                                            blurOnSubmit
                                            onSubmitEditing={dismissKeyboard}
                                        />
                                    </View>
                                    {onboardingHourlyEstimate > 0 && (
                                        <Text style={styles.fieldSubLabel}>
                                            ≈ {currencySymbol}{onboardingHourlyEstimate.toFixed(2)}
                                            {customIncomeCadence === 'biweekly' ? ' every 2 weeks' : ' a week'} — just an
                                            estimate for your budget.
                                        </Text>
                                    )}
                                    {onboardingHourlyRate > 0 && (
                                        <Pressable
                                            style={({ pressed }) => [styles.checkinPreviewLink, pressed && styles.pressed]}
                                            onPress={() => {
                                                Keyboard.dismiss();
                                                void Haptics.selectionAsync().catch(() => {});
                                                setShowCheckinPreview(true);
                                            }}
                                            accessibilityRole="button"
                                            accessibilityLabel="See what we'll ask you on payday"
                                        >
                                            <Text style={styles.checkinPreviewLinkText}>
                                                See what we&apos;ll ask you on payday →
                                            </Text>
                                        </Pressable>
                                    )}
                                </View>
                            </>
                        ) : (
                            <View>
                                <Text style={styles.fieldLabel}>
                                    {isIrregularFrequency(formData.pay_frequency)
                                        ? 'Rough monthly estimate (optional)'
                                        : 'Monthly Income'}
                                </Text>
                                <View style={styles.inputWrapper}>
                                    <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                    <TextInput
                                        style={styles.largeInput}
                                        value={focusedIncomeField === 'monthly_income'
                                            ? formData.monthly_income
                                            : (formData.monthly_income ? formatWithCommas(formData.monthly_income) : '')}
                                        onChangeText={(text) => updateField('monthly_income', cleanDecimalInput(text))}
                                        placeholder={isIrregularFrequency(formData.pay_frequency) ? 'e.g. 1200 (or leave blank)' : '0'}
                                        placeholderTextColor="#666"
                                        inputMode="decimal"
                                        keyboardType="decimal-pad"
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                        blurOnSubmit
                                        onSubmitEditing={dismissKeyboard}
                                        onFocus={() => {
                                            setFocusedIncomeField('monthly_income');
                                            scrollViewRef.current?.scrollTo({ y: 120, animated: true });
                                        }}
                                        onBlur={() => setFocusedIncomeField(null)}
                                    />
                                </View>
                            </View>
                        )}

                        {/* Stretch Horizon — only when irregular AND no estimate */}
                        {isIrregularFrequency(formData.pay_frequency) && (parseFloat(formData.monthly_income) || 0) <= 0 && (
                            <View>
                                <Text style={styles.fieldLabel}>Stretch this for</Text>
                                <View style={styles.inputWrapper}>
                                    <TextInput
                                        style={styles.largeInput}
                                        value={String(formData.stretch_horizon_days ?? 30)}
                                        onChangeText={(t) => {
                                            const cleaned = t.replace(/[^0-9]/g, '');
                                            const n = parseInt(cleaned, 10);
                                            if (cleaned === '') {
                                                updateField('stretch_horizon_days', 0);
                                            } else if (Number.isFinite(n) && n >= 1 && n <= 365) {
                                                updateField('stretch_horizon_days', n);
                                            }
                                        }}
                                        placeholder="30"
                                        placeholderTextColor="#666"
                                        keyboardType="number-pad"
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                        blurOnSubmit
                                        onSubmitEditing={dismissKeyboard}
                                    />
                                    <Text style={styles.currencyPrefix}>days</Text>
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
                                    onFocus={() => {
                                        setFocusedIncomeField('current_balance');
                                        scrollViewRef.current?.scrollToEnd({ animated: true });
                                    }}
                                    onBlur={() => setFocusedIncomeField(null)}
                                />
                            </View>
                        </View>

                        <View>
                            <Text style={styles.fieldLabel}>Pay Frequency</Text>
                            <View style={styles.segmentedControl}>
                                {['Weekly', 'Bi-Weekly', 'Monthly', 'Irregular'].map((freq) => (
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
                                        ]}>{freq}</Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>

                        {!isIrregularFrequency(formData.pay_frequency) && (
                            <View>
                                <Text style={styles.fieldLabel}>
                                    {isHourlyStep ? 'Which day should we ask you?' : 'Next Payday'}
                                </Text>
                                {isHourlyStep && (
                                    <Text style={styles.fieldSubLabel}>
                                        {customIncomeCadence === 'biweekly'
                                            ? 'Pick your next payday — we\'ll ask how many hours you worked every 2 weeks from then on.'
                                            : 'Pick your next payday — we\'ll ask how many hours you worked that day every week.'}
                                    </Text>
                                )}
                                <View style={styles.datePickerWrapper}>
                                    <Pressable
                                        style={({ pressed }) => [styles.datePickerButton, pressed && styles.pressed]}
                                        onPress={() => {
                                            Keyboard.dismiss();
                                            setShowDatePicker(true);
                                            // Scroll down enough to show the date picker without overshooting
                                            setTimeout(() => {
                                                scrollViewRef.current?.scrollTo({ y: 420, animated: true });
                                            }, 300);
                                        }}
                                    >
                                        <Text style={styles.datePickerButtonText} numberOfLines={1}>
                                            {formData.next_payday.toLocaleDateString(
                                                'en-GB',
                                                isShortCycleOnboarding
                                                    ? { weekday: 'short', day: 'numeric', month: 'short' }
                                                    : { day: 'numeric', month: 'short' },
                                            )}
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
                    </View>
                );
            }

            case 'smart_import_upsell':
                return (
                    <SmartImportStep
                        files={smartImportFiles}
                        analyzing={smartImportAnalyzing}
                        proRefreshKey={smartImportProRefreshKey}
                        maxFiles={SMART_IMPORT_MAX_FILES}
                        onAddFile={handleSmartImportAddFile}
                        onRemoveFile={(i) => setSmartImportFiles(prev => prev.filter((_, idx) => idx !== i))}
                        onAnalyse={handleSmartImportAnalyse}
                        onSkip={handleNext}
                        onShowPaywall={() => setShowPaywall(true)}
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
                        onFocus={() => setTimeout(() => scrollViewRef.current?.scrollTo({ y: 0, animated: true }), 200)}
                    />
                );

            default:
                return null;
        }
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

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={['#111827', '#111827']}
                style={styles.container}
            >
                {/* Header — back button and step label share one 40pt row, with
                    the progress bar full-width underneath. Putting the bar in
                    the same row as the chevron squeezes it to ~230pt, which
                    makes the early steps read as no progress at all. */}
                <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
                    <View style={styles.headerRow}>
                        {showBack ? (
                            <Pressable
                                style={({ pressed }) => [styles.headerBack, pressed && styles.pressedRow]}
                                onPress={handleBack}
                                hitSlop={2}
                                accessibilityRole="button"
                                accessibilityLabel="Go back to previous step"
                            >
                                <ChevronLeft size={20} color={dt.text.primary} strokeWidth={1.5} />
                            </Pressable>
                        ) : (
                            <View style={styles.headerBackPlaceholder} />
                        )}
                        <Text style={styles.stepText}>
                            {step === 'plan' && !analyzing
                                ? 'Review'
                                : `Step ${currentStepIndex + 1} of ${STEPS.length}`}
                        </Text>
                    </View>
                    <View style={styles.progressBarBg}>
                        <Animated.View style={[styles.progressBarFill, progressStyle]} />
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
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 140 }]}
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
                            {/* Greet by name right after the identity step — the
                                fragments keep the static copy translatable while
                                the name passes through untouched. */}
                            {currentStep.id === 'age' && (formData.nickname ?? '').trim() !== '' && (
                                <Text style={styles.greeting}>
                                    {'Nice to meet you, '}{(formData.nickname as string).trim()}{' 👋'}
                                </Text>
                            )}
                            {/* Fixed-height title slot: sized for a 2-line title
                                plus a 3-line subtitle at the longest German
                                copy, so the control below never shifts between
                                steps. That stillness is what makes the flow
                                feel calm. It collapses when the keyboard is up,
                                where there simply isn't room. */}
                            <View style={keyboardHeight > 0 ? undefined : styles.titleSlot}>
                                <Text style={[styles.question, keyboardHeight > 0 && styles.questionCompact]}>
                                    {currentStep.title}
                                </Text>
                                {keyboardHeight > 0 ? null : (
                                    <Text style={styles.subtitle}>{currentStep.subtitle}</Text>
                                )}
                            </View>
                            <View style={styles.inputContainer}>
                                {renderInput()}
                            </View>
                        </Animated.View>
                    ) : (
                        renderPlanStep()
                    )}
                </ScrollView>
                </KeyboardAvoidingView>

                {/* Footer — one full-width primary action, separated from the
                    content by a hairline. It rides ABOVE the keyboard on text
                    steps so it is always reachable (it used to be pinned at
                    bottom:0 and got covered). Back now lives in the header. */}
                {!analyzing && (step === 'form' || aiBudget) && (
                    <View style={[styles.footer, {
                        position: 'absolute',
                        bottom: keyboardHeight,
                        left: 0,
                        right: 0,
                        paddingBottom: keyboardHeight > 0 ? 16 : insets.bottom + 8,
                    }]}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.primaryButton,
                                (step === 'form' && !isStepValid()) && styles.primaryButtonDisabled,
                                pressed && step === 'form' && isStepValid() && styles.primaryButtonPressed,
                                pressed && step === 'plan' && styles.primaryButtonPressed,
                            ]}
                            onPress={step === 'form' ? handleNext : handleFinalSave}
                            disabled={(step === 'form' && !isStepValid()) || loading || isNavigating}
                            accessibilityRole="button"
                            accessibilityLabel={step === 'plan' ? 'Save plan' : 'Continue to next step'}
                            accessibilityState={{
                                disabled: (step === 'form' && !isStepValid()) || loading || isNavigating,
                                busy: loading,
                            }}
                        >
                            {loading ? (
                                <ActivityIndicator color={dt.accent.on} />
                            ) : (
                                <Text
                                    style={[
                                        styles.primaryButtonText,
                                        (step === 'form' && !isStepValid()) && styles.primaryButtonTextDisabled,
                                    ]}
                                >
                                    {step === 'plan' ? 'Save Plan' : 'Continue'}
                                </Text>
                            )}
                        </Pressable>
                    </View>
                )}

                <KeyboardDoneBar nativeID="onboardingInput" />

                {/* "You're In" — full-screen save celebration; hands off to
                    the link-card interstitial when the moment completes. */}
                {showCelebration && (
                    <YoureInReveal
                        name={(formData.nickname ?? '').trim() || undefined}
                        onDone={() => {
                            setShowCelebration(false);
                            setShowLinkCardStep(true);
                        }}
                    />
                )}

                {/* Link-card interstitial — runs BEFORE the paywall so the
                    user lands in the dashboard with real transactions and a
                    subscription scan rather than a blank slate. */}
                <OnboardingLinkCardStep
                    visible={showLinkCardStep}
                    onContinue={async () => {
                        setShowLinkCardStep(false);
                        // Re-check Pro because connecting some bank flows can
                        // resolve a pending RevenueCat sync. If already Pro,
                        // skip the paywall.
                        try {
                            const { isPro } = await getSubscriptionStatus({ forceSync: false });
                            if (isPro) {
                                onComplete();
                                return;
                            }
                        } catch {
                            // Fall through below on status-check failure.
                        }
                        // PMF activation fix 2026-06-29: don't gate the very first
                        // session behind a paywall the user hasn't earned yet — it
                        // was shown to ~64% of new users and converted ~0% because
                        // it blocked the affordability AHA. Hand straight off to the
                        // seeded aha instead; the existing value-moment + Atlas-limit
                        // paywalls capture the upsell AFTER first value. Reversible
                        // via the deferOnboardingPaywall flag (OTA) if conversion
                        // regresses. Either branch still reaches onComplete().
                        if (isOnboardingPaywallDeferred()) {
                            onComplete();
                            return;
                        }
                        setShowEndPaywall(true);
                    }}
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

                {/* Payday check-in preview — inert twin of PaydayCheckinSheet,
                    so hourly earners see the 3-second flow before they finish
                    onboarding rather than meeting it cold on their first payday. */}
                <PaydayCheckinPreview
                    visible={showCheckinPreview}
                    onClose={handleCloseCheckinPreview}
                    currencySymbol={currencySymbol}
                    hourlyRate={parseFloat(formData.hourly_rate) || 0}
                    typicalHours={(parseFloat(formData.typical_hours) || 0) > 0
                        ? parseFloat(formData.typical_hours)
                        : ONBOARDING_DEFAULT_TYPICAL_HOURS}
                    cadence={toAppPayFrequency(formData.pay_frequency) === 'biweekly' ? 'biweekly' : 'weekly'}
                />

                {/* Paywall Modal — Smart Statement Import is a Pro feature */}
                <ProPaywallModal
                    visible={showPaywall}
                    onClose={() => setShowPaywall(false)}
                    onSubscribe={() => {
                        setShowPaywall(false);
                        // Signal SmartImportStep to re-check its own Pro state
                        setSmartImportProRefreshKey(k => k + 1);
                    }}
                />

            </LinearGradient>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: dt.surface.screen,
    },
    header: {
        paddingHorizontal: dt.space.screenH,
        gap: 16,
        marginBottom: 8,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: dt.metric.iconButton,
    },
    headerBack: {
        width: dt.metric.iconButton,
        height: dt.metric.iconButton,
        borderRadius: dt.radius.control,
        backgroundColor: dt.surface.subtle,
        borderWidth: 1,
        borderColor: dt.border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Keeps the step label pinned right on step 1, where there is no back button.
    headerBackPlaceholder: {
        width: dt.metric.iconButton,
        height: dt.metric.iconButton,
    },
    progressBarBg: {
        height: dt.metric.bar,
        backgroundColor: dt.surface.track,
        borderRadius: dt.radius.bar,
        overflow: 'hidden',
        width: '100%',
    },
    progressBarFill: {
        height: '100%',
        width: '100%',
        backgroundColor: dt.accent.base,
        borderRadius: dt.radius.bar,
        transformOrigin: 'left',
    },
    stepText: {
        ...dt.type.step,
        color: dt.text.secondary,
        fontFamily: 'Inter_500Medium',
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: dt.space.screenH,
        paddingTop: dt.space.markToTitle,
        paddingBottom: 120, // Space for footer
    },
    titleSlot: {
        minHeight: dt.metric.titleSlot,
        gap: dt.space.titleToSubtitle,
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
        ...dt.type.title,
        color: dt.text.bright,
        fontFamily: 'Inter_700Bold',
    },
    // With ~291pt of keyboard there isn't room for a 28pt two-line title, the
    // field and the footer.
    questionCompact: {
        fontSize: dt.type.titleCompact.fontSize,
        lineHeight: dt.type.titleCompact.lineHeight,
    },
    subtitle: {
        ...dt.type.body,
        color: dt.text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    inputContainer: {
        marginTop: dt.space.subtitleToControl,
        marginBottom: 20,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    currencyPrefix: {
        fontSize: 48,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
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
        fontFamily: 'Inter_700Bold',
        width: '100%',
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
    // Footer — hairline-separated tray holding a single full-width action.
    footer: {
        backgroundColor: dt.surface.screen,
        borderTopWidth: 1,
        borderTopColor: dt.border.divider,
        paddingHorizontal: dt.space.screenH,
        paddingTop: 16,
    },
    primaryButton: {
        height: dt.metric.control,
        borderRadius: dt.radius.control,
        backgroundColor: dt.accent.base,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
    },
    primaryButtonPressed: {
        backgroundColor: dt.accent.pressed,
    },
    // Disabled drops to the inert grey fill rather than a dimmed green — a
    // washed-out version of the live colour still reads as tappable.
    primaryButtonDisabled: {
        backgroundColor: dt.surface.subtle,
        borderWidth: 1,
        borderColor: dt.border.hairline,
    },
    primaryButtonText: {
        ...dt.type.button,
        color: dt.accent.on,
        fontFamily: 'Inter_600SemiBold',
    },
    primaryButtonTextDisabled: {
        color: dt.text.muted,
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
    checkinPreviewLink: {
        alignSelf: 'flex-start',
        paddingVertical: 6,
    },
    checkinPreviewLinkText: {
        fontSize: 14,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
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
    paywallDismissText: {
        color: '#666',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },

});
