import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, Info, Lightbulb, Pencil, Plus, PoundSterling, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, LayoutAnimation, Modal, Platform, ScrollView, StyleSheet, Switch, UIManager, View } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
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
import { getCurrentOffering, getSubscriptionStatus } from '../../lib/subscription';
import { PACKAGE_TYPE } from 'react-native-purchases';
import { useProStatus } from '../../context/ProStatusContext';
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
import { saveOnboardingCards, MAX_ONBOARDING_CARDS, type OnboardingCard } from '../../lib/onboardingCards';
import { getBanksForCurrency } from '../../constants/onboardingBanks';
import { type StatementScore } from '../../lib/statementScore';
import { ScoreBlock } from '../score/ScoreBlock';
import { PillarStack } from '../score/PillarStack';
import { BreakdownLocked, BreakdownUnlocked } from '../score/BreakdownLocked';
import { pillarsFromScore } from '../../lib/scorePillars';
import { buildScoreBreakdown, confidenceLine, isProvisionalScan } from '../../lib/scoreBreakdown';
import {
    statementScoreFromAnalysis,
    subscriptionsMonthlyTotal,
    type StatementAnalysisLike,
} from '../../lib/statementAnalysis';
import {
    readCachedAnalysis,
    statementFingerprint,
    writeCachedAnalysis,
} from '../../lib/statementAnalysisCache';
import {
    ONBOARDING_STEPS,
    TOTAL_ONBOARDING_STEPS,
    PROGRESS_FLOOR,
    AGE_BANDS,
    DEFAULT_AGE_BAND,
} from '../../lib/onboardingSteps';
// Funnel chrome (header, progress, title slot, footer) follows the
// "Onboarding Batch 1 — Entry & System" specimen sheet.
import * as dt from '../../constants/designTokens';
import { parseFunctionInvokeError } from '../../lib/functionErrors';
import { isProRequiredError } from '../../lib/functionsErrorInfo';
import { supabase } from '../../lib/supabase';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import { getNormalizedMonthly, isIrregularFrequency, toAppPayFrequency, toDateString, toDbPayFrequency } from '../../utils/paydayLogic';
import {
    checkUsernameAvailable,
    getCachedAvailability,
    isReservedUsername,
    suggestUsernames,
    validateUsernameFormat,
    type AvailabilityResult,
    type FormatResult,
} from '../../lib/username';
import { ProPaywallModal } from '../ProPaywallModal';
import { OnboardingLinkCardStep } from './OnboardingLinkCardStep';


// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─── Step Configuration ──────────────────────────────────────
// ─── 5-step onboarding (down from 8) ─────────────────────────────────────────
// Removed: gender, occupation, dependents — not needed to get started and
// each extra step costs ~10 % of signups. Users can add details in Profile later.
// Age is kept as it tailors budgeting advice to the user's life stage.
//
// ONBOARDING_STEPS/TOTAL_ONBOARDING_STEPS/PROGRESS_FLOOR/AGE_BANDS live in
// lib/onboardingSteps.ts (pure data, no RN/expo imports) rather than here, so
// screens and tests can import the step math without dragging in
// expo-document-picker and the rest of this component's native dependencies —
// that cross-import previously broke authScreensKeyboard's jest mocking.
// ─── Onboarding v4 — auth-first ──────────────────────────────────────────────
// The account is created BEFORE this flow (signup entry screen → email/Apple/
// Google → session), so every step here runs authenticated. The v3 anonymous
// pre-phase + signup_gate are gone; ONBOARDING_STEPS is a single ordered array
// ending on statement_scan, whose success state is the flow's finale (public
// Spending Score + Pro-gated breakdown).

// Statement-scan (U7) detected-subscription shape — fed by the statement_scan
// step's analyse handler and consumed by renderPlanStep()'s keep-toggle list.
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


// ────────────────────────────────────────────────────────────────────────────

interface OnboardingFlowProps {
    onComplete: () => void;
    initialData?: any;
}

// v4 bumped 2026-07-22: auth-first restructure — the phase field is gone and the
// step order changed, so v3 blobs map to steps that no longer exist. Invalidate
// by changing the key AND best-effort clearing the older blobs on mount. The v3
// layout never shipped to users, so no real progress is lost.
const ONBOARDING_STATE_KEY = 'onboarding_saved_state_v4';
const ONBOARDING_STATE_KEYS_LEGACY = ['onboarding_saved_state_v3', 'onboarding_saved_state_v2'];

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
    // Pro status for the scan finale: the score is public, the breakdown is not.
    const { viewerIsPro, refreshProStatus } = useProStatus();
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
        // Preselected to the 25–34 band (U2) — Next is enabled immediately and
        // any tap (including the preselected band) auto-advances.
        age: String(DEFAULT_AGE_BAND.mid),
        // Smart defaults (U3): most users are renters trying to save money, so
        // both choice steps start on the modal answer already selected. Next is
        // enabled on arrival; tapping a different option still just selects it.
        living_situation: 'Renting (Private)',
        other_living_situation: '',
        monthly_income: '',
        pay_frequency: 'Monthly',
        next_payday: new Date(),
        // Hourly-pay check-in (2026-07-21) — weekly/bi-weekly only.
        pay_basis: 'fixed' as 'fixed' | 'hourly',
        hourly_rate: '',
        typical_hours: '20',
        // current_balance is retired in v3 — the starting wallet balance is now
        // derived from `cards` (non-credit accounts). Kept in state as '' so any
        // stray reference stays harmless; nothing writes it anymore.
        current_balance: '',
        // Onboarding v3 "Your cards" step. The your_cards UI (built later) fills
        // this; handleFinalSave sums non-credit balances into the wallet.
        cards: [] as OnboardingCard[],
        primary_goal: 'Saving Money',
        other_primary_goal: '',
        currency_code: defaultCurrency.code,
        currency_symbol: defaultCurrency.symbol,
        stretch_horizon_days: 30,
        ...initialData,
    });

    const activeSteps = ONBOARDING_STEPS;
    const currentStep = activeSteps[currentStepIndex] ?? activeSteps[activeSteps.length - 1];
    const globalStepNumber = currentStepIndex + 1;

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

    // Restore saved progress on mount — the account already exists (auth-first),
    // so this only covers an app kill/relaunch mid-onboarding. Older-layout blobs
    // are discarded (their step order no longer exists).
    useEffect(() => {
        for (const legacyKey of ONBOARDING_STATE_KEYS_LEGACY) {
            AsyncStorage.removeItem(legacyKey).catch(() => {});
        }

        AsyncStorage.getItem(ONBOARDING_STATE_KEY).then(saved => {
            if (!saved) return;
            let parsed: any;
            try { parsed = JSON.parse(saved); } catch { return; }

            const savedFormData = parsed?.savedFormData;
            const savedStepIndex = parsed?.stepIndex;

            if (savedFormData) {
                setFormData((prev: typeof formData) => ({
                    ...prev,
                    ...savedFormData,
                    next_payday: savedFormData.next_payday ? new Date(savedFormData.next_payday) : prev.next_payday,
                    cards: Array.isArray(savedFormData.cards) ? savedFormData.cards : prev.cards,
                }));
            }
            if (typeof savedStepIndex === 'number' && savedStepIndex > 0) {
                setCurrentStepIndex(Math.min(savedStepIndex, ONBOARDING_STEPS.length - 1));
            }
        });
    }, []);

    // Persist onboarding progress whenever step changes. Debounced 400ms so a
    // synchronous JSON.stringify + AsyncStorage write doesn't fire on every
    // keystroke (formData churns per character) — the first-impression screen.
    useEffect(() => {
        const t = setTimeout(() => {
            AsyncStorage.setItem(ONBOARDING_STATE_KEY, JSON.stringify({
                version: 4,
                stepIndex: currentStepIndex,
                savedFormData: { ...formData, next_payday: formData.next_payday.toISOString() },
            })).catch(() => {});
        }, 400);
        return () => clearTimeout(t);
    }, [currentStepIndex, formData]);

    const [showEndPaywall, setShowEndPaywall] = useState(false);
    const [showCelebration, setShowCelebration] = useState(false);
    const [showLinkCardStep, setShowLinkCardStep] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    // U1 — language bottom-sheet opened from the welcome_name "Change" chip.
    const [showLanguageModal, setShowLanguageModal] = useState(false);
    // U1 — currency bottom-sheet opened from the welcome_name "Change" chip.
    const [showCurrencyModal, setShowCurrencyModal] = useState(false);
    // U7 — statement scan (spending score) state. Kept separate from the
    // legacy smart-import state above so the 402/Pro-upsell UI and score
    // reveal can't be confused with the plan-review "Smart Import" concept.
    const [scanUiState, setScanUiState] = useState<'initial' | 'analysing' | 'success' | 'pro_required'>('initial');
    const [scanScore, setScanScore] = useState<number | null>(null);
    // Full score object (doingWell/watchOut/steps) — the finale's Pro-gated
    // breakdown. scanScore stays separate: the number is public, this is not.
    const [scanBreakdown, setScanBreakdown] = useState<StatementScore | null>(null);
    // Statement-observed dining-out spend (pre-scale wants.Food) — feeds the
    // personalized paywall hook ("Pro is just N% of your eating-out month").
    const [scanTakeoutMonthly, setScanTakeoutMonthly] = useState(0);
    const [proMonthlyPrice, setProMonthlyPrice] = useState<{ amount: number; currencyCode: string; priceString: string } | null>(null);
    const [scanSubscriptionCount, setScanSubscriptionCount] = useState(0);
    const [scanMonthlySpendTotal, setScanMonthlySpendTotal] = useState(0);
    // Regular deposits the statement showed. Turns the old "no score" dead end
    // into a one-tap confirmation of a number we already found (frame 1d).
    const [scanIncomeEstimate, setScanIncomeEstimate] = useState(0);
    // Scoring inputs kept from the analysis so confirming an income recomputes
    // the score locally — no second upload, no second edge-function call.
    const [scanIncomeDraft, setScanIncomeDraft] = useState('');
    // The WHOLE analysis is retained, not a hand-picked subset of scoring
    // inputs. Confirming an income later re-scores through the same single
    // function the first score came from (statementScoreFromAnalysis), so the
    // "before you told us your income" and "after" scores can never be computed
    // two different ways from the same statement.
    const [scanAnalysis, setScanAnalysis] = useState<StatementAnalysisLike | null>(null);
    const [showScanPaywall, setShowScanPaywall] = useState(false);
    // U6 — "Your cards" step: which bank the user tapped (opens the inline
    // add-card mini-form) and its draft fields, reset after each add.
    const [cardsSearchQuery, setCardsSearchQuery] = useState('');
    const [cardsSelectedBank, setCardsSelectedBank] = useState<string | null>(null);
    const [cardsDraftType, setCardsDraftType] = useState<OnboardingCard['accountType']>('checking');
    const [cardsDraftBalance, setCardsDraftBalance] = useState('');
    const [cardsDraftNickname, setCardsDraftNickname] = useState('');
    const [cardsDraftOtherName, setCardsDraftOtherName] = useState('');

    const [editedBudget, setEditedBudget] = useState<StashBudgetResponse | null>(null);
    const [expandedCard, setExpandedCard] = useState<'needs' | 'wants' | 'savings' | null>(null);

    // Statement-scan (U7) results — feeds both the score-reveal UI and (on
    // success) the plan-review step, exactly like the legacy smart-import path.
    const [importedSubscriptions, setImportedSubscriptions] = useState<ImportedSubscription[]>([]);
    const [importInsights, setImportInsights] = useState<string[]>([]);
    const [importWarnings, setImportWarnings] = useState<string[]>([]);
    const [isNavigating, setIsNavigating] = useState(false);
    // Keyboard visibility flag (stored as a height). The footer itself now sits
    // inside the KeyboardAvoidingView as a flex child, so this no longer POSITIONS
    // the footer — it only toggles the footer's bottom padding (tight when the
    // keyboard is up, safe-area inset when it's down; see the footer render).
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

    // Track the keyboard for the footer's padding toggle. iOS reports the frame
    // via the *Will* events (fire in step with the keyboard slide); LayoutAnimation
    // maps the padding change onto the keyboard's own easing/duration so the footer
    // settles in sync with the keyboard rather than snapping.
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

    // Update progress bar. Floor keeps the very first step visibly "started".
    React.useEffect(() => {
        if (step === 'form') {
            const raw = globalStepNumber / TOTAL_ONBOARDING_STEPS;
            progress.value = withSpring(Math.max(PROGRESS_FLOOR, raw), { damping: 18, stiffness: 120, mass: 0.7 });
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

    // U7 — statement_scan. No client-side Pro pre-check: the server decides
    // (context:'onboarding') and a 402/PRO_REQUIRED response renders the
    // step's own upsell variant, never an error alert.
    // The grade word and its colour now come from the canonical band scale
    // (lib/scoreBands) via <ScoreBlock>, so there is no local grade helper here
    // any more — one 80/65/45 scale for the whole app.

    // Frame 1d — the user confirms (or types) the monthly income we couldn't
    // infer, and the score is recomputed from the statement figures we already
    // hold. No re-upload, no second edge-function call.
    const applyScanIncome = (amount: number) => {
        if (!(amount > 0) || !scanAnalysis) return;
        setFormData((prev: typeof formData) => ({ ...prev, monthly_income: String(Math.round(amount)) }));
        const result = statementScoreFromAnalysis(scanAnalysis, {
            income: amount,
            currencySymbol: formData.currency_symbol || '£',
            currencyCode: formData.currency_code,
        });
        if (!result) return;
        setScanBreakdown(result);
        setScanScore(result.score);
    };

    // Personalized paywall hook ("Pro is just N% of what you spend eating out").
    // Only shown when the store price and the statement are in the SAME currency
    // (RevenueCat prices arrive in the storefront currency, which can differ),
    // the statement actually shows dining-out spend, and the ratio lands in a
    // persuasive range — never "Pro is 400% of your takeout".
    const scanTakeoutHook = (() => {
        if (!proMonthlyPrice || scanTakeoutMonthly <= 0) return null;
        if (proMonthlyPrice.currencyCode !== formData.currency_code) return null;
        const pct = Math.max(1, Math.round((proMonthlyPrice.amount / scanTakeoutMonthly) * 100));
        if (pct > 50) return null;
        return translateUiString('Pro is {price}/month — just {pct}% of what you spend eating out.')
            .replace('{price}', proMonthlyPrice.priceString)
            .replace('{pct}', String(pct));
    })();

    const handleStatementScanAnalyse = async (files: { name: string; uri: string }[]) => {
        setScanUiState('analysing');
        try {
            Analytics.smartImportStarted({ source: 'onboarding' });
            setImportedSubscriptions([]);
            setImportInsights([]);
            setImportWarnings([]);
            setEditedBudget(null);
            setExpandedCard(null);
            setScanBreakdown(null);
            setScanTakeoutMonthly(0);
            setScanIncomeEstimate(0);
            setScanAnalysis(null);

            const fileTexts: string[] = [];
            const filePdfs: string[] = []; // base64 encoded

            for (const file of files) {
                const ext = file.name.toLowerCase().split('.').pop();
                if (ext === 'pdf') {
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
                            Alert.alert(translateUiString('PDF Error'), translateUiString('Could not read "{name}". Please export it as CSV and try again.').replace('{name}', file.name));
                            setScanUiState('initial');
                            return;
                        }
                    }
                } else {
                    const response = await fetch(file.uri);
                    const text = await response.text();
                    if (!text || text.trim().length < 20) {
                        Alert.alert(translateUiString('Empty File'), translateUiString('"{name}" appears to be empty or unreadable.').replace('{name}', file.name));
                        setScanUiState('initial');
                        return;
                    }
                    fileTexts.push(text);
                }
            }

            // Content-addressed cache FIRST. Extraction is a model call, and a
            // model call can differ at the margins on a re-run — so "I uploaded
            // the same statement and got a different score" is prevented here,
            // not merely made unlikely. Keyed on file content, so the same
            // statement re-picked from another folder still hits, and an edited
            // statement never does.
            const fingerprint = statementFingerprint({ texts: fileTexts, pdfs: filePdfs });
            const cached = await readCachedAnalysis<any>(user?.id, fingerprint);

            const { data, error } = cached
                ? { data: { analysis: cached }, error: null }
                : await invokeAuthedFunction('analyze-bank-statement', {
                    body: {
                        file_texts: fileTexts,
                        file_pdfs: filePdfs,
                        context: 'onboarding',
                    },
                });

            if (error || !data?.analysis) {
                const rawErr = error ?? data?.error ?? 'Could not analyse your statements.';
                if (await isProRequiredError(rawErr)) {
                    setScanUiState('pro_required');
                    try { Analytics.onboardingScanProUpsellShown(); } catch { /* noop */ }
                    return;
                }
                const parsedError = await parseFunctionInvokeError(rawErr, {
                    defaultMessage: 'Could not analyse your statements.',
                    statusMessages: ANALYSIS_ERROR_MESSAGES,
                });
                Alert.alert(translateUiString('Analysis Failed'), parsedError.message);
                setScanUiState('initial');
                return;
            }

            const analysis = data.analysis;
            // Snapshot BEFORE the budget-scaling loop below mutates
            // suggested_budget in place — both the cache and the score must see
            // the statement as extracted, not as adapted to an income.
            const scoringAnalysis: StatementAnalysisLike = JSON.parse(JSON.stringify(analysis));
            if (!cached) void writeCachedAnalysis(user?.id, fingerprint, scoringAnalysis);
            setScanAnalysis(scoringAnalysis);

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

            // Unified Spending Score: ONE function, statementScoreFromAnalysis,
            // shared with the in-app Money Scan. It scores observed_spending
            // (what the user actually spent) rather than suggested_budget (a
            // recommendation derived from income and capped to it) — scoring the
            // recommendation was why the savings pillar read back the cap and
            // why a category counted twice when it appeared in two buckets.
            let score: number | null = null;
            setScanSubscriptionCount(detectedSubscriptions.length);
            // Monthly EQUIVALENTS: a £120/yr subscription is £10/mo, and reading
            // it as £120 was on its own enough to swing the subscription pillar
            // from full marks to zero.
            setScanMonthlySpendTotal(subscriptionsMonthlyTotal(scoringAnalysis.subscriptions));

            // Convert suggested_budget → StashBudgetResponse format, exactly like
            // the legacy smart-import success path (same scaling/income logic).
            const sb = analysis.suggested_budget;
            if (sb) {
                // Dining-out spend, captured BEFORE the income-scaling loop below
                // mutates sb in place — the paywall hook compares Pro's price to
                // what the statement actually shows, not a scaled-down figure.
                // (wants.Food = the AI's dining-out split; groceries live in
                // needs.Food — same key, different bucket.)
                setScanTakeoutMonthly(Number(sb.wants?.categories?.Food) || 0);

                const toBreakdown = (cats: Record<string, number>) =>
                    Object.entries(cats).map(([category, amount]) => ({ category, amount: Number(amount) }));

                const userIncome = parseFloat(formData.monthly_income) || 0;
                const aiIncome = analysis.monthly_income_estimate || 0;
                const income = userIncome > 0 ? userIncome : (aiIncome || 1);
                // Kept for the no-score variant's "Yes — use {amount}" tap.
                setScanIncomeEstimate(aiIncome > 0 ? aiIncome : 0);

                // Scored from the UNMUTATED snapshot, never from `sb` (the
                // scaling loop below rewrites it in place).
                //
                // `income` above falls back to 1 so the budget still scales when
                // nothing is known; scoring must NOT use that fallback, or an
                // unknown income yields a confident-looking score computed
                // against £1. When we genuinely have no income figure we render
                // the "one number away from your score" state instead (1d).
                const scoringIncome = userIncome > 0 ? userIncome : aiIncome;
                if (scoringIncome > 0) {
                    const scoreResult = statementScoreFromAnalysis(scoringAnalysis, {
                        income: scoringIncome,
                        currencySymbol: formData.currency_symbol || '£',
                        currencyCode: formData.currency_code,
                    });
                    if (scoreResult) {
                        score = scoreResult.score;
                        // Full object drives the finale's pillars + Pro-gated breakdown.
                        setScanBreakdown(scoreResult);
                    }
                }

                let needsAmt = sb.needs?.total || 0;
                let wantsAmt = sb.wants?.total || 0;
                let savingsAmt = sb.savings?.total || 0;

                const budgetTotal = needsAmt + wantsAmt + savingsAmt;
                if (income > 0 && budgetTotal > income) {
                    const scale = income / budgetTotal;
                    needsAmt = roundMoney(needsAmt * scale, formData.currency_code);
                    wantsAmt = roundMoney(wantsAmt * scale, formData.currency_code);
                    savingsAmt = roundMoney(savingsAmt * scale, formData.currency_code);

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
            }
            setScanScore(score);

            Analytics.smartImportCompleted({ source: 'onboarding', subscriptions_detected: detectedSubscriptions.length });
            try { Analytics.onboardingScanScoreShown({ score, subscriptions: detectedSubscriptions.length }); } catch { /* noop */ }
            markActivatedOnce('smart_import').catch(() => {});
            void redeemPendingReferral({ force: true });

            // Best-effort: the live monthly Pro price for the personalized
            // paywall hook. Fire-and-forget — the finale renders without it and
            // the hook line only appears once (and if) this resolves.
            void (async () => {
                try {
                    const offering = await getCurrentOffering();
                    const monthly = offering?.availablePackages?.find((p) => p.packageType === PACKAGE_TYPE.MONTHLY);
                    if (monthly) {
                        setProMonthlyPrice({
                            amount: monthly.product.price,
                            currencyCode: monthly.product.currencyCode,
                            priceString: monthly.product.priceString,
                        });
                    }
                } catch { /* no price → no hook line */ }
            })();

            setScanUiState('success');
        } catch (e: any) {
            if (await isProRequiredError(e)) {
                setScanUiState('pro_required');
                try { Analytics.onboardingScanProUpsellShown(); } catch { /* noop */ }
                return;
            }
            const parsedError = await parseFunctionInvokeError(e, {
                defaultMessage: 'Something went wrong while analysing your statements.',
                statusMessages: ANALYSIS_ERROR_MESSAGES,
            });
            Alert.alert(translateUiString('Analysis Failed'), parsedError.message);
            setScanUiState('initial');
        }
    };

    const handleChooseStatement = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['text/csv', 'text/plain', 'application/pdf', 'public.comma-separated-values-text', 'public.plain-text'],
                copyToCacheDirectory: true,
                multiple: true,
            });
            if (result.canceled) return;
            const picked = (result.assets ?? []).slice(0, 3).map((f) => ({ name: f.name, uri: f.uri }));
            if (picked.length === 0) return;
            await handleStatementScanAnalyse(picked);
        } catch {
            Alert.alert(translateUiString('Error'), translateUiString('Failed to pick the file.'));
        }
    };

    // The scan finale ends onboarding. On success the statement-derived budget
    // is already in aiBudget, so "Finish setup" saves directly — it must NOT go
    // through handleNext() → handleGeneratePlan(), which would overwrite the
    // real statement budget with a fresh AI guess from income/goal. The plan
    // review step remains only for the skip-scan path.
    const handleScanContinue = async () => {
        if (scanUiState === 'success' && aiBudget) {
            Keyboard.dismiss();
            await handleFinalSave();
            return;
        }
        await handleNext();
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
        try { Analytics.onboardingStepCompleted(activeSteps[currentStepIndex]?.id ?? `step_${currentStepIndex}`); } catch {}
        // Brief tap-lock to swallow double-taps — the step itself advances
        // instantly; the old 300ms pre-advance wait read as lag, not polish.
        setIsNavigating(true);
        setTimeout(() => setIsNavigating(false), 350);
        navDirection.current = 'forward';
        if (currentStepIndex < activeSteps.length - 1) {
            setCurrentStepIndex(prev => prev + 1);
        } else {
            // End of the flow without a successful scan → generate the AI plan.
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
        // v3: the opening wallet balance is the SUM of non-credit card balances
        // (credit cards are debt — they never add to spendable money). One
        // aggregate figure feeds the single Starting Balance transaction and
        // manual_wallet_balance below, exactly as current_balance did in v2.
        const onboardingCards: OnboardingCard[] = Array.isArray(formData.cards) ? formData.cards : [];
        const baseBalance = roundMoney(
            onboardingCards
                .filter(c => c.accountType !== 'credit')
                .reduce((sum, c) => sum + (Number(c.balance) || 0), 0),
            formData.currency_code,
        );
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
            const hourlyTypicalHoursValue = isHourlyOnboarding ? (parseFloat(formData.typical_hours) || 0) : 0;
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

            // ── Persist onboarding cards (metadata) — best-effort ─────────────
            // The wallet math above (transaction + manual_wallet_balance) is the
            // source of truth for spendable money; these bank_accounts rows are
            // the connected-accounts list. A failure here must never block
            // onboarding completion, so it only logs.
            if (onboardingCards.length > 0) {
                try {
                    await saveOnboardingCards(activeUser.id, onboardingCards, formData.currency_code);
                } catch (cardErr) {
                    console.warn('[onboarding] saveOnboardingCards failed:', cardErr);
                }
            }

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
                    schedulePaydayCheckinNotification(formData.next_payday).catch(() => {});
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

    const isStepValid = () => {
        const val = formData[currentStep.id];
        if (currentStep.type === 'language_select') return true;
        // your_cards + statement_scan render their own primary CTAs and are
        // skippable, so the footer Next is always passable on them.
        if (currentStep.type === 'your_cards') return true;
        if (currentStep.type === 'statement_scan') return true;

        // welcome_name (pre): display-name only.
        if (currentStep.type === 'welcome_name') {
            const nickname = (formData.nickname ?? '').trim();
            return nickname.length >= 2 && nickname.length <= 30;
        }

        // identity_finish (post): username availability gates; invite is optional.
        if (currentStep.type === 'identity_finish') {
            return usernameStatus.kind === 'available'
                || usernameStatus.kind === 'network_error';
        }

        if (currentStep.type === 'identity') {
            const nickname = (formData.nickname ?? '').trim();
            const nickOk = nickname.length >= 2 && nickname.length <= 30;
            const usernameOk =
                usernameStatus.kind === 'available'
                || usernameStatus.kind === 'network_error';
            return nickOk && usernameOk;
        }

        if (currentStep.type === 'age_bands') {
            const age = parseInt(formData.age);
            return !isNaN(age) && age >= 13 && age <= 120;
        }

        if (currentStep.type === 'custom_income') {
            const isIrregular = isIrregularFrequency(formData.pay_frequency);
            const cadence = toAppPayFrequency(formData.pay_frequency);
            const isHourlyOnboarding = (cadence === 'weekly' || cadence === 'biweekly') && formData.pay_basis === 'hourly';
            const incomeOK = isIrregular
                || (isHourlyOnboarding
                    ? (parseFloat(formData.hourly_rate) > 0 && parseFloat(formData.typical_hours) > 0)
                    : parseFloat(formData.monthly_income) > 0);
            const paydayOK = isIrregular || formData.next_payday instanceof Date;
            // v3: current balance moved to your_cards, so it no longer gates income.
            return incomeOK && paydayOK;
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

    // Shared list content for both the (dormant) language_select step type and
    // the U1 welcome_name "Change" bottom-sheet — one source, two call sites.
    const renderLanguageList = () => (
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

    const renderInput = () => {
        const val = formData[currentStep.id];

        switch (currentStep.type) {
            // v3 pre-signup: display name only (the username + invite pieces moved
            // to identity_finish, which needs an authenticated session).
            case 'welcome_name': {
                const currentLangObj = LANGUAGES.find((l) => l.code === language);
                return (
                    <View style={{ gap: 16 }}>
                        <View>
                            <Text style={styles.fieldLabel}>{translateUiString('What should we call you?')}</Text>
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
                                returnKeyType="done"
                                inputAccessoryViewID="onboardingInput"
                                blurOnSubmit
                                onSubmitEditing={dismissKeyboard}
                                accessibilityLabel="Display name"
                            />
                        </View>

                        {/* U1 — "already done for you" chips: progress starts >0 for a
                            reason the user can see (detected language + currency). */}
                        <View>
                            <Text style={styles.doneForYouLabel}>{translateUiString('Already done for you')}</Text>
                            <View style={styles.chipsRow}>
                                <View style={styles.doneChip}>
                                    <Check size={14} color="#10B981" />
                                    <Text style={styles.doneChipText} translate={false}>
                                        {currentLangObj?.nativeName ?? 'English'}
                                    </Text>
                                    <Pressable
                                        onPress={() => setShowLanguageModal(true)}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Change language')}
                                    >
                                        <Text style={styles.doneChipChange}>{translateUiString('Change')}</Text>
                                    </Pressable>
                                </View>
                                <View style={styles.doneChip}>
                                    <Check size={14} color="#10B981" />
                                    <Text style={styles.doneChipText}>
                                        {formData.currency_symbol} {formData.currency_code}
                                    </Text>
                                    <Pressable
                                        onPress={() => setShowCurrencyModal(true)}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Change currency')}
                                    >
                                        <Text style={styles.doneChipChange}>{translateUiString('Change')}</Text>
                                    </Pressable>
                                </View>
                            </View>
                        </View>

                        <Modal
                            visible={showLanguageModal}
                            animationType="slide"
                            transparent
                            onRequestClose={() => setShowLanguageModal(false)}
                        >
                            <Pressable
                                style={styles.modalBackdrop}
                                onPress={() => setShowLanguageModal(false)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Dismiss')}
                            />
                            <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
                                <View style={styles.modalHandle} />
                                <Text style={styles.modalTitle}>{translateUiString('Choose your language')}</Text>
                                <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                                    {renderLanguageList()}
                                </ScrollView>
                                <Pressable
                                    style={({ pressed }) => [styles.modalDoneBtn, pressed && styles.pressed]}
                                    onPress={() => setShowLanguageModal(false)}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Done')}
                                >
                                    <Text style={styles.modalDoneBtnText}>{translateUiString('Done')}</Text>
                                </Pressable>
                            </View>
                        </Modal>

                        <Modal
                            visible={showCurrencyModal}
                            animationType="slide"
                            transparent
                            onRequestClose={() => setShowCurrencyModal(false)}
                        >
                            <Pressable
                                style={styles.modalBackdrop}
                                onPress={() => setShowCurrencyModal(false)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Dismiss')}
                            />
                            <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
                                <View style={styles.modalHandle} />
                                <Text style={styles.modalTitle}>{translateUiString('Choose your currency')}</Text>
                                <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                                    <View style={styles.listContainer}>
                                        {CURRENCY_LIST.map((c) => (
                                            <Pressable
                                                key={c.code}
                                                style={({ pressed }) => [
                                                    styles.listItem,
                                                    formData.currency_code === c.code && styles.listItemSelected,
                                                    pressed && styles.pressedRow,
                                                ]}
                                                onPress={() => {
                                                    void Haptics.selectionAsync().catch(() => {});
                                                    updateField('currency_code', c.code);
                                                    updateField('currency_symbol', c.symbol);
                                                    setCurrencySymbol(c.symbol);
                                                }}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${c.code} — ${c.name}`}
                                            >
                                                <Text
                                                    style={[
                                                        styles.listItemText,
                                                        formData.currency_code === c.code && styles.listItemTextSelected,
                                                    ]}
                                                    translate={false}
                                                >
                                                    {c.symbol}  {c.code} — {c.name}
                                                </Text>
                                                {formData.currency_code === c.code && <Check size={20} color="#10B981" />}
                                            </Pressable>
                                        ))}
                                    </View>
                                </ScrollView>
                                <Pressable
                                    style={({ pressed }) => [styles.modalDoneBtn, pressed && styles.pressed]}
                                    onPress={() => setShowCurrencyModal(false)}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Done')}
                                >
                                    <Text style={styles.modalDoneBtnText}>{translateUiString('Done')}</Text>
                                </Pressable>
                            </View>
                        </Modal>
                    </View>
                );
            }

            // v3 post-signup: username availability + invite code (both need auth).
            case 'identity_finish':
                return (
                    <View style={{ gap: 28 }}>
                        {/* Login-cohort fallback: a user who signed in via an existing
                            account (not the welcome_name pre-signup step) never set a
                            display name — collect it here instead of leaving it blank. */}
                        {(formData.nickname ?? '').trim() === '' && (
                            <View>
                                <Text style={styles.fieldLabel}>{translateUiString('What should we call you?')}</Text>
                                <TextInput
                                    style={styles.underlinedInput}
                                    value={formData.nickname}
                                    onChangeText={(text) => updateField('nickname', text)}
                                    placeholder="e.g. Alex"
                                    placeholderTextColor="#666"
                                    autoCapitalize="words"
                                    autoCorrect={false}
                                    maxLength={30}
                                    returnKeyType="done"
                                    inputAccessoryViewID="onboardingInput"
                                    blurOnSubmit
                                    onSubmitEditing={dismissKeyboard}
                                    accessibilityLabel="Display name"
                                />
                            </View>
                        )}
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
                                    autoFocus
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

            // U4 — the signup handoff, restyled as an endowment-effect summary:
            // show everything the user already built, then make leaving feel like
            // a loss instead of "just another step".
            // U6 — "Your cards": search a curated, currency-region bank list,
            // fill a tiny inline form per card, repeat up to MAX_ONBOARDING_CARDS.
            // formData.cards is the final data contract handleFinalSave already
            // consumes (sum of non-credit balances → starting wallet balance).
            case 'your_cards': {
                const cards = formData.cards as OnboardingCard[];
                const atCap = cards.length >= MAX_ONBOARDING_CARDS;
                const allBanks = getBanksForCurrency(formData.currency_code);
                const query = cardsSearchQuery.trim().toLowerCase();
                const filteredBanks = query
                    ? allBanks.filter((b) => b === 'Other' || b.toLowerCase().includes(query))
                    : allBanks;

                const resetDraft = () => {
                    setCardsSelectedBank(null);
                    setCardsDraftType('checking');
                    setCardsDraftBalance('');
                    setCardsDraftNickname('');
                    setCardsDraftOtherName('');
                    setCardsSearchQuery('');
                };

                const handleAddCard = () => {
                    const bankName = cardsSelectedBank === 'Other'
                        ? (cardsDraftOtherName.trim() || 'Other')
                        : (cardsSelectedBank ?? 'Other');
                    const balance = parseFloat(cardsDraftBalance) || 0;
                    const newCard: OnboardingCard = {
                        id: uuidv4(),
                        bankName,
                        accountType: cardsDraftType,
                        nickname: cardsDraftNickname.trim() || undefined,
                        balance: Math.max(0, balance),
                    };
                    const next = [...cards, newCard].slice(0, MAX_ONBOARDING_CARDS);
                    updateField('cards', next);
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    try {
                        Analytics.onboardingCardsAdded({
                            count: next.length,
                            credit_count: next.filter((c) => c.accountType === 'credit').length,
                        });
                    } catch { /* noop */ }
                    resetDraft();
                };

                const bankInitialColor = (name: string) => {
                    const palette = ['#10B981', '#F59E0B', '#3B82F6', '#EC4899', '#8B5CF6', '#EF4444'];
                    let hash = 0;
                    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
                    return palette[hash % palette.length];
                };

                return (
                    <View style={{ gap: 16 }}>
                        {cards.length > 0 && (
                            <View style={styles.cardsAddedList}>
                                {cards.map((c) => (
                                    <View key={c.id} style={styles.cardsAddedRow}>
                                        <View style={[styles.cardAvatar, { backgroundColor: bankInitialColor(c.bankName) }]}>
                                            <Text style={styles.cardAvatarText}>{c.bankName.charAt(0).toUpperCase()}</Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.cardsAddedName} numberOfLines={1}>
                                                {c.bankName}{c.nickname ? ` · ${c.nickname}` : ''}
                                            </Text>
                                            <Text style={styles.cardsAddedMeta}>
                                                {c.accountType === 'credit'
                                                    ? translateUiString('Credit Card')
                                                    : c.accountType === 'savings'
                                                        ? translateUiString('Savings')
                                                        : translateUiString('Current')}
                                                {' · '}{formData.currency_symbol}{c.balance.toLocaleString()}
                                            </Text>
                                        </View>
                                        <Pressable
                                            onPress={() => updateField('cards', cards.filter((x) => x.id !== c.id))}
                                            hitSlop={10}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Remove card')}
                                        >
                                            <Text style={styles.cardsRemoveX}>×</Text>
                                        </Pressable>
                                    </View>
                                ))}
                            </View>
                        )}

                        {cardsSelectedBank ? (
                            <Animated.View entering={FadeIn} style={styles.cardsDraftForm}>
                                <Text style={styles.fieldLabel}>
                                    {cardsSelectedBank === 'Other' ? translateUiString('Bank name') : cardsSelectedBank}
                                </Text>
                                {cardsSelectedBank === 'Other' && (
                                    <TextInput
                                        style={[styles.underlinedInput, { marginBottom: 20 }]}
                                        value={cardsDraftOtherName}
                                        onChangeText={setCardsDraftOtherName}
                                        placeholder={translateUiString('e.g. My Credit Union')}
                                        placeholderTextColor="#666"
                                        autoFocus
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                    />
                                )}

                                <View style={styles.segmentedControl}>
                                    {([
                                        { key: 'checking' as const, label: translateUiString('Current') },
                                        { key: 'savings' as const, label: translateUiString('Savings') },
                                        { key: 'credit' as const, label: translateUiString('Credit Card') },
                                    ]).map((seg) => (
                                        <Pressable
                                            key={seg.key}
                                            style={({ pressed }) => [
                                                styles.segmentButton,
                                                cardsDraftType === seg.key && styles.segmentButtonActive,
                                                pressed && styles.pressed,
                                            ]}
                                            onPress={() => { void Haptics.selectionAsync().catch(() => {}); setCardsDraftType(seg.key); }}
                                        >
                                            <Text style={[styles.segmentText, cardsDraftType === seg.key && styles.segmentTextActive]}>
                                                {seg.label}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>

                                <View style={{ marginTop: 20 }}>
                                    <Text style={styles.fieldLabel}>
                                        {cardsDraftType === 'credit'
                                            ? translateUiString('Current balance owed')
                                            : translateUiString('Current balance')}
                                    </Text>
                                    <View style={styles.inputWrapper}>
                                        <Text style={styles.currencyPrefix}>{formData.currency_symbol}</Text>
                                        <TextInput
                                            style={styles.largeInput}
                                            value={cardsDraftBalance}
                                            onChangeText={(text) => setCardsDraftBalance(cleanDecimalInput(text))}
                                            placeholder="0.00"
                                            placeholderTextColor="#666"
                                            inputMode="decimal"
                                            keyboardType="decimal-pad"
                                            returnKeyType="done"
                                            inputAccessoryViewID="onboardingInput"
                                        />
                                    </View>
                                    {cardsDraftType === 'credit' && (
                                        <Text style={styles.cardsCreditCaption}>
                                            {translateUiString('Credit balances never count toward your spendable money')}
                                        </Text>
                                    )}
                                </View>

                                <View style={{ marginTop: 20 }}>
                                    <Text style={styles.fieldLabel}>{translateUiString('Nickname (optional)')}</Text>
                                    <TextInput
                                        style={styles.underlinedInput}
                                        value={cardsDraftNickname}
                                        onChangeText={setCardsDraftNickname}
                                        placeholder={translateUiString('e.g. Joint account')}
                                        placeholderTextColor="#666"
                                        maxLength={30}
                                        returnKeyType="done"
                                        inputAccessoryViewID="onboardingInput"
                                    />
                                </View>

                                <Pressable
                                    style={({ pressed }) => [styles.signupGateButton, { marginTop: 24 }, pressed && styles.pressed]}
                                    onPress={handleAddCard}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Add card')}
                                >
                                    <Text style={styles.signupGateButtonText}>{translateUiString('Add card')}</Text>
                                </Pressable>
                                <Pressable style={({ pressed }) => [styles.skipLinkSmall, pressed && { opacity: 0.6 }]} onPress={resetDraft}>
                                    <Text style={styles.skipLinkSmallText}>{translateUiString('Cancel')}</Text>
                                </Pressable>
                            </Animated.View>
                        ) : atCap ? (
                            <Text style={styles.subtitle}>
                                {translateUiString('You’ve reached the {max}-account limit for setup — you can add more later from Accounts.').replace('{max}', String(MAX_ONBOARDING_CARDS))}
                            </Text>
                        ) : (
                            <>
                                <TextInput
                                    style={[styles.underlinedInput, { fontSize: 18 }]}
                                    value={cardsSearchQuery}
                                    onChangeText={setCardsSearchQuery}
                                    placeholder={translateUiString('Search your bank…')}
                                    placeholderTextColor="#666"
                                    autoCorrect={false}
                                    returnKeyType="search"
                                    inputAccessoryViewID="onboardingInput"
                                />
                                <View style={styles.listContainer}>
                                    {filteredBanks.map((bank) => (
                                        <Pressable
                                            key={bank}
                                            style={({ pressed }) => [styles.listItem, pressed && styles.pressedRow]}
                                            onPress={() => { void Haptics.selectionAsync().catch(() => {}); setCardsSelectedBank(bank); }}
                                            accessibilityRole="button"
                                            accessibilityLabel={bank}
                                        >
                                            <Text style={styles.listItemText} translate={false}>
                                                {bank === 'Other' ? translateUiString('Other') : bank}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>
                            </>
                        )}

                        {!cardsSelectedBank && (
                            <Pressable
                                style={({ pressed }) => [styles.skipButton, pressed && styles.pressed]}
                                onPress={() => { void handleNext(); }}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Skip for now')}
                            >
                                <Text style={styles.skipButtonText}>{translateUiString('Skip for now')}</Text>
                            </Pressable>
                        )}
                    </View>
                );
            }

            // U7 — free statement scan → Spending Score.
            case 'statement_scan': {
                if (scanUiState === 'analysing') {
                    return (
                        <View style={styles.scanContainer}>
                            <ReadingTransactions />
                            <Text style={styles.scanAnalysingText}>{translateUiString('Atlas is reading your statement…')}</Text>
                            <Text style={styles.scanAnalysingSubtext}>{translateUiString('Building your Spending Score')}</Text>
                        </View>
                    );
                }

                if (scanUiState === 'pro_required') {
                    return (
                        <View style={styles.scanContainer}>
                            <Text style={styles.scanProBody}>
                                {translateUiString("Statement scanning is opening up soon. Meanwhile it's part of Stash Pro.")}
                            </Text>
                            <Pressable
                                style={({ pressed }) => [styles.signupGateButton, { width: '100%' }, pressed && styles.pressed]}
                                onPress={() => setShowScanPaywall(true)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Unlock with Pro')}
                            >
                                <Text style={styles.signupGateButtonText}>{translateUiString('Unlock with Pro')}</Text>
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [styles.skipLinkSmall, pressed && { opacity: 0.6 }]}
                                onPress={() => { try { Analytics.onboardingScanSkipped(); } catch { /* noop */ } void handleNext(); }}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Skip for now')}
                            >
                                <Text style={styles.skipLinkSmallText}>{translateUiString('Skip for now')}</Text>
                            </Pressable>
                        </View>
                    );
                }

                if (scanUiState === 'success') {
                    // Everything below the score is real, personalised content.
                    // One row of it is given away outright; the rest is veiled
                    // (components/score/BreakdownLocked — Direction B).
                    const breakdown = scanBreakdown
                        ? buildScoreBreakdown(scanBreakdown, {
                            extraInsights: importInsights.slice(1),
                            extraWarnings: importWarnings,
                        })
                        : null;
                    // "1 subscription" / "7 subscriptions" — the shipped line said
                    // "1 subscriptions", which is the kind of detail that makes a
                    // number look computed by a machine that isn't reading it.
                    const metaLine = translateUiString(
                        scanSubscriptionCount === 1
                            ? '{n} subscription · ~{amount}/mo'
                            : '{n} subscriptions · ~{amount}/mo',
                    )
                        .replace('{n}', String(scanSubscriptionCount))
                        .replace('{amount}', `${formData.currency_symbol}${Math.round(scanMonthlySpendTotal).toLocaleString()}`);
                    const lowBand = scanScore != null && scanScore < 45;
                    const evidence = {
                        monthsCovered: scanAnalysis?.months_covered ?? null,
                        transactionCount: scanAnalysis?.transaction_count ?? null,
                        accountCount: scanAnalysis?.account_count ?? null,
                    };
                    const confidence = confidenceLine(evidence);
                    // Thin data changes the score's PRESENTATION, not the score.
                    // Hiding a number we computed is worse than qualifying it.
                    const provisional = isProvisionalScan(evidence);
                    const incomeLabel = `${formData.currency_symbol}${Math.round(scanIncomeEstimate).toLocaleString()}`;
                    // Two very different reasons for "no score", and they must
                    // not share a screen. If we know an income but still have no
                    // score, the blocker is the SPENDING — asking for income
                    // again would be a dead end, and "We read your spending
                    // fine" would be untrue. (Live 2026-07-26: a statement came
                    // back with bucket totals but every category at zero.)
                    const knownIncome = (parseFloat(formData.monthly_income) || 0) > 0 || scanIncomeEstimate > 0;
                    const spendingUnreadable = scanScore == null && knownIncome;
                    const duplicateGroups = scanBreakdown?.pillars.subscriptions.duplicateGroups ?? 0;
                    // The sentence that does the selling. Names the money where we
                    // can prove it; falls back to the price-anchored takeout hook;
                    // never invents a figure.
                    const unlockHook = duplicateGroups > 0
                        ? translateUiString(
                            '{n} of your subscriptions look like duplicates. Pro names them and shows what cancelling saves.',
                        ).replace('{n}', String(duplicateGroups))
                        : scanTakeoutHook
                            ?? translateUiString(
                                "What you're doing well, what's quietly costing you, and your next moves.",
                            );

                    return (
                        <View style={{ gap: 24 }}>
                            {scanScore != null ? (
                                <ScoreBlock
                                    score={scanScore}
                                    // Owner call (2026-07-26): the score reads
                                    // green when it's good, amber when it's
                                    // average and red when it's bad, here as
                                    // well as in-app. Red stays reserved for
                                    // below 45 so it keeps meaning something.
                                    colorMode="band"
                                    allowRed
                                    metaLine={metaLine}
                                    confidence={confidence}
                                    variant={provisional ? 'provisional' : 'normal'}
                                    gradeWord={provisional ? translateUiString('Provisional') : null}
                                    reassurance={
                                        provisional
                                            ? translateUiString(
                                                'A few weeks of one account is a first look, not a verdict.',
                                            )
                                            : lowBand
                                                ? translateUiString(
                                                    'A starting line, not a verdict — every number here is one you can move.',
                                                )
                                                : null
                                    }
                                    accessibilityLabel={translateUiString('Spending Score')}
                                />
                            ) : spendingUnreadable ? (
                                /* We have their income but could not read a
                                   single category of spend, so there is nothing
                                   honest to score. Say that, and offer the one
                                   thing that fixes it. */
                                <ScoreBlock
                                    score={null}
                                    ringGlyph="unreadable"
                                    title={translateUiString("We couldn't read the spending in this one")}
                                    subtitle={translateUiString(
                                        'The statement came through, but not in a shape we could total up. A CSV export usually works first time.',
                                    )}
                                />
                            ) : (
                                /* 1d — no income, so no score. The ring reports
                                   progress (2 of 3 pillars) instead of absence and
                                   the way forward is confirming a number we already
                                   found, not filling in a form. */
                                <ScoreBlock
                                    score={null}
                                    pillarsReady={2}
                                    pillarsTotal={3}
                                    title={translateUiString('One number away from your score')}
                                    subtitle={translateUiString(
                                        'We read your spending fine. Scoring it needs what comes in each month.',
                                    )}
                                />
                            )}

                            {/* Retry, not a dead end — and it reuses the same
                                picker the step opened with. */}
                            {spendingUnreadable && (
                                <View style={styles.scanThinDataCard}>
                                    <Pressable
                                        style={({ pressed }) => [styles.scanThinDataBtn, pressed && styles.pressed]}
                                        onPress={() => { void handleChooseStatement(); }}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Try another statement')}
                                    >
                                        <Plus size={15} color="#f2f0ea" />
                                        <Text style={styles.scanThinDataBtnText}>
                                            {translateUiString('Try another statement')}
                                        </Text>
                                    </Pressable>
                                </View>
                            )}

                            {scanScore == null && !spendingUnreadable && scanAnalysis && (
                                <View style={styles.scanIncomeCard}>
                                    {scanIncomeEstimate > 0 ? (
                                        <>
                                            <View style={styles.scanIncomeRow}>
                                                <PoundSterling size={18} color="#34d399" style={{ marginTop: 2 }} />
                                                <Text style={styles.scanIncomeQuestion}>
                                                    {translateUiString(
                                                        'Your statement shows regular deposits of {amount}. Is that your monthly income?',
                                                    ).replace('{amount}', incomeLabel)}
                                                </Text>
                                            </View>
                                            <Pressable
                                                style={({ pressed }) => [styles.signupGateButton, { width: '100%' }, pressed && styles.pressed]}
                                                onPress={() => applyScanIncome(scanIncomeEstimate)}
                                                accessibilityRole="button"
                                                accessibilityLabel={translateUiString('Yes — use {amount}').replace('{amount}', incomeLabel)}
                                            >
                                                <Text style={styles.signupGateButtonText}>
                                                    {translateUiString('Yes — use {amount}').replace('{amount}', incomeLabel)}
                                                </Text>
                                            </Pressable>
                                        </>
                                    ) : (
                                        <View style={styles.scanIncomeRow}>
                                            <PoundSterling size={18} color="#34d399" style={{ marginTop: 2 }} />
                                            <Text style={styles.scanIncomeQuestion}>
                                                {translateUiString('What usually comes in each month?')}
                                            </Text>
                                        </View>
                                    )}
                                    <View style={styles.scanIncomeInputRow}>
                                        <Text style={styles.scanIncomeCurrency}>{formData.currency_symbol}</Text>
                                        <TextInput
                                            style={styles.scanIncomeInput}
                                            value={scanIncomeDraft}
                                            onChangeText={setScanIncomeDraft}
                                            keyboardType="numeric"
                                            placeholder={translateUiString('Enter a different amount')}
                                            placeholderTextColor="#7c8aa0"
                                            returnKeyType="done"
                                            onSubmitEditing={() => applyScanIncome(parseFloat(scanIncomeDraft) || 0)}
                                            accessibilityLabel={translateUiString('Enter a different amount')}
                                        />
                                        <Pressable
                                            style={({ pressed }) => [
                                                styles.scanIncomeApply,
                                                !(parseFloat(scanIncomeDraft) > 0) && { opacity: 0.4 },
                                                pressed && styles.pressed,
                                            ]}
                                            disabled={!(parseFloat(scanIncomeDraft) > 0)}
                                            onPress={() => applyScanIncome(parseFloat(scanIncomeDraft) || 0)}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Use this amount')}
                                        >
                                            <Check size={18} color="#04140e" />
                                        </Pressable>
                                    </View>
                                </View>
                            )}

                            {/* The honest free layer: the three pillars the score
                                is actually made of. A bare number invites "why?",
                                and answering it for free is what the Pro
                                breakdown gets measured against. */}
                            {scanBreakdown && (
                                <PillarStack
                                    pillars={pillarsFromScore(scanBreakdown)}
                                    // Same ramp as the ring above, so a weak
                                    // pillar and a weak score read alike. Bars
                                    // stop at amber — red on all three at once
                                    // would drown the one signal that matters.
                                    colorMode="band"
                                    showFreeBadge={!viewerIsPro}
                                    nullNote={translateUiString(
                                        'No regular income in this statement, so savings rate is out. Its weight moved to the two above.',
                                    )}
                                    nullCtaLabel={translateUiString('Add your monthly income')}
                                    onNullCtaPress={() => {
                                        if (scanIncomeEstimate > 0) applyScanIncome(scanIncomeEstimate);
                                    }}
                                    footnote={
                                        provisional
                                            ? translateUiString(
                                                'These are estimates — there is not enough here to be sure yet.',
                                            )
                                            : null
                                    }
                                />
                            )}

                            {importInsights.length > 0 && (
                                <View style={styles.scanInsightCard}>
                                    <Lightbulb size={18} color="#34d399" style={{ marginTop: 2 }} />
                                    <Text style={styles.scanInsightText}>{importInsights[0]}</Text>
                                </View>
                            )}

                            {/* 1e — we would rather be honestly rough than
                                confidently wrong, and the fix is one tap. */}
                            {provisional && (
                                <View style={styles.scanThinDataCard}>
                                    <View style={styles.scanIncomeRow}>
                                        <Info size={16} color="#8493a8" style={{ marginTop: 2 }} />
                                        <Text style={styles.scanThinDataText}>
                                            {translateUiString(
                                                'We would rather show you a rough score than a confident wrong one. Add a second statement and we re-score across both.',
                                            )}
                                        </Text>
                                    </View>
                                    <Pressable
                                        style={({ pressed }) => [styles.scanThinDataBtn, pressed && styles.pressed]}
                                        onPress={() => { void handleChooseStatement(); }}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Add another statement')}
                                    >
                                        <Plus size={15} color="#f2f0ea" />
                                        <Text style={styles.scanThinDataBtnText}>
                                            {translateUiString('Add another statement')}
                                        </Text>
                                    </Pressable>
                                </View>
                            )}

                            {breakdown && breakdown.total > 0 && (
                                viewerIsPro ? (
                                    <BreakdownUnlocked groups={breakdown.allGroups} />
                                ) : breakdown.free ? (
                                    <BreakdownLocked
                                        countLabel={translateUiString('{n} insights · 1 free')
                                            .replace('{n}', String(breakdown.total))}
                                        freeKind={breakdown.free.kind}
                                        freeLabel={breakdown.free.label}
                                        freeText={breakdown.free.text}
                                        freeFootnote={breakdown.free.footnote}
                                        boundaryCaption={translateUiString(
                                            '{n} more insights, in these three groups',
                                        ).replace('{n}', String(breakdown.lockedCount))}
                                        groups={breakdown.lockedGroups}
                                        hook={unlockHook}
                                        ctaLabel={translateUiString('Unlock {n} insights')
                                            .replace('{n}', String(breakdown.lockedCount))}
                                        ctaPrice={proMonthlyPrice?.priceString ?? null}
                                        ctaFootnote={translateUiString(
                                            'Cancel anytime. Your score and these pillars stay free.',
                                        )}
                                        onUnlock={() => setShowScanPaywall(true)}
                                        horizontalInset={dt.space.screenH * 2}
                                    />
                                ) : null
                            )}
                        </View>
                    );
                }

                // 'initial'
                return (
                    <View style={styles.scanContainer}>
                        <Text style={styles.scanTrustRow}>
                            {translateUiString('Read-only · Analysed once · Never stored')}
                        </Text>
                        <Pressable
                            style={({ pressed }) => [styles.signupGateButton, { width: '100%' }, pressed && styles.pressed]}
                            onPress={() => { void handleChooseStatement(); }}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Choose statement')}
                        >
                            <Text style={styles.signupGateButtonText}>{translateUiString('Choose statement')}</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [styles.skipLinkSmall, pressed && { opacity: 0.6 }]}
                            onPress={() => { try { Analytics.onboardingScanSkipped(); } catch { /* noop */ } void handleNext(); }}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Skip for now')}
                        >
                            <Text style={styles.skipLinkSmallText}>{translateUiString('Skip for now')}</Text>
                        </Pressable>
                    </View>
                );
            }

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
                return renderLanguageList();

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

            // U2 — age collected as a life-stage band instead of a raw number.
            // 25–34 arrives preselected (Next enabled immediately); tapping ANY
            // band, including the preselected one, auto-advances like the other
            // single-choice steps.
            case 'age_bands':
                return (
                    <View style={styles.cardGrid}>
                        {AGE_BANDS.map((band) => {
                            const selected = formData.age === String(band.mid);
                            return (
                                <Pressable
                                    key={band.label}
                                    style={({ pressed }) => [
                                        styles.cardButton,
                                        selected && styles.cardButtonSelected,
                                        pressed && styles.pressed,
                                    ]}
                                    onPress={() => {
                                        void Haptics.selectionAsync().catch(() => {});
                                        updateField('age', String(band.mid));
                                        if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
                                        autoAdvanceTimer.current = setTimeout(() => {
                                            autoAdvanceTimer.current = null;
                                            handleNext();
                                        }, 450);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={band.label}
                                >
                                    <Text style={[styles.cardText, selected && styles.cardTextSelected]}>
                                        {band.label}
                                    </Text>
                                    {selected && <Check size={20} color="#000" />}
                                </Pressable>
                            );
                        })}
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
                                    <Text style={styles.fieldLabel}>Usual hours between paydays</Text>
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

                        {/* v3: the Current Balance field moved to the your_cards
                            step — the wallet opening balance is now the sum of the
                            user's non-credit card balances. */}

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
                                <Text style={styles.fieldLabel}>Next Payday</Text>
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
                                        <Text style={styles.datePickerButtonText}>
                                            {formData.next_payday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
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
                {/* U7 — carries the statement-scan result onto the plan header. */}
                {scanScore != null && (
                    <View style={styles.scanScoreChip}>
                        <Text style={styles.scanScoreChipText}>
                            {translateUiString('Spending Score: {score}').replace('{score}', String(scanScore))}
                        </Text>
                    </View>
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

    // Back is hidden on the first step (nothing to go back to) and while the
    // statement is being analysed / the plan generated (the request is already
    // in flight).
    const showBack = !analyzing && scanUiState !== 'analysing'
        && !(step === 'form' && currentStepIndex === 0);

    return (
        <View style={styles.container}>
            {/* Canvas matches the auth screens' navy (#0b1220) so signup →
                funnel is one continuous surface. The gradient is a flat
                two-stop fill; it stays for the LinearGradient mount rather
                than for any colour transition. */}
            <LinearGradient
                colors={[dt.surface.screen, dt.surface.screen]}
                style={styles.container}
            >
                {/* Header, scroll, and footer all live inside ONE
                    KeyboardAvoidingView (offset 0). The footer is a flex child,
                    so it lifts with the content and sits just above the keyboard
                    instead of floating as an absolute overlay that covers the
                    focused field (the mid-screen-float bug on the username/cards
                    steps). */}
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    keyboardVerticalOffset={0}
                    style={{ flex: 1 }}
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
                                : `Step ${globalStepNumber} of ${TOTAL_ONBOARDING_STEPS}`}
                        </Text>
                    </View>
                    <View style={styles.progressBarBg}>
                        <Animated.View style={[styles.progressBarFill, progressStyle]} />
                    </View>
                </View>

                <ScrollView
                    ref={scrollViewRef}
                    contentContainerStyle={styles.scrollContent}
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
                                into the Stash mark; the app's opening breath. Now
                                on welcome_name (the v3 first step; language dropped). */}
                            {currentStep.id === 'welcome_name' && (
                                // Tight marginBottom keeps the name input + chips
                                // comfortably above the fold on the first screen.
                                <View style={{ marginBottom: 8, marginHorizontal: -24 }}>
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
                            {/* The score reveal has no headline: "Get your
                                Spending Score" and the upload subtitle both
                                describe the upload, which is over by the time
                                the score exists. The hero panel is the title. */}
                            {!(currentStep.type === 'statement_scan' && scanUiState === 'success') && (
                                <View style={keyboardHeight > 0 ? undefined : styles.titleSlot}>
                                    <Text style={[styles.question, keyboardHeight > 0 && styles.questionCompact]}>
                                        {currentStep.title}
                                    </Text>
                                    {keyboardHeight > 0 ? null : (
                                        <Text style={styles.subtitle}>{currentStep.subtitle}</Text>
                                    )}
                                </View>
                            )}
                            <View style={styles.inputContainer}>
                                {renderInput()}
                            </View>
                        </Animated.View>
                    ) : (
                        renderPlanStep()
                    )}
                </ScrollView>

                {/* Footer — one full-width primary action, separated from the
                    content by a hairline. Back now lives in the header.

                    Still a flex child below the scroll area, NOT an absolute
                    overlay: the KeyboardAvoidingView lifts the whole stack, so
                    the footer rides just above the keyboard and never covers
                    the focused input (the mid-screen-float bug). Do not
                    reintroduce `position: 'absolute' / bottom: keyboardHeight`
                    here — that double-compensates against the avoider.

                    statement_scan builds its own CTAs inline before the score
                    exists (choose statement / skip), so the generic Continue
                    would duplicate them. Its SUCCESS state is the exception and
                    gets the footer below: the unlock lives inside the breakdown
                    card, and the footer holds exactly one thing — the exit. */}
                {currentStep?.type === 'statement_scan' && scanUiState === 'success' && (
                    <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.primaryButton,
                                pressed && styles.primaryButtonPressed,
                                loading && { opacity: 0.6 },
                            ]}
                            onPress={() => { void handleScanContinue(); }}
                            disabled={loading}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Finish setup')}
                            accessibilityState={{ disabled: loading, busy: loading }}
                        >
                            {loading ? (
                                <ActivityIndicator color={dt.accent.on} />
                            ) : (
                                <Text style={styles.primaryButtonText}>{translateUiString('Finish setup')}</Text>
                            )}
                        </Pressable>
                        {/* Leaving is the completion of step 8, not the refusal
                            of an offer. No "maybe later", no dismissal language. */}
                        <Text style={styles.footerReassurance}>
                            {translateUiString('Your score is saved. You can unlock the breakdown anytime.')}
                        </Text>
                    </View>
                )}

                {!analyzing && scanUiState !== 'analysing' && (step === 'form' || aiBudget)
                    && currentStep?.type !== 'statement_scan' && (
                    <View style={[styles.footer, {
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
                </KeyboardAvoidingView>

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

                {/* U7 — statement_scan Pro upsell (402/PRO_REQUIRED, or "unlock every
                    insight") — source 'onboarding_scan' for paywall funnel attribution. */}
                <ProPaywallModal
                    visible={showScanPaywall}
                    trigger="onboarding_scan"
                    contextLine={scanTakeoutHook ?? undefined}
                    onClose={() => setShowScanPaywall(false)}
                    onSubscribe={() => {
                        setShowScanPaywall(false);
                        // Unlock the finale breakdown in place.
                        void refreshProStatus();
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
        paddingBottom: 24, // breathing room above the footer (a flex sibling)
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
    // Reserved height for title + subtitle, so the control below lands on the
    // same baseline on every step instead of jumping with the copy length.
    titleSlot: {
        minHeight: dt.metric.titleSlot,
        gap: dt.space.titleToSubtitle,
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
    // Footer
    footer: {
        // Flex child of the KeyboardAvoidingView (not an absolute overlay), so
        // it rides above the keyboard with the content. paddingBottom is set
        // inline: safe-area inset when the keyboard is down, tight when it's up.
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
    footerReassurance: {
        marginTop: 10,
        fontFamily: 'Inter_400Regular',
        fontSize: 11.5,
        lineHeight: 16,
        color: '#7c8aa0',
        textAlign: 'center',
    },
    // Primary CTA button styles shared across the authenticated onboarding
    // steps (add card, unlock-with-pro, finish setup, choose statement).
    signupGateButton: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
    },
    signupGateButtonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    skipButton: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: 'rgba(16, 185, 129, 0.35)',
        borderWidth: 1,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
    },
    skipButtonText: {
        color: '#10B981',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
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

    // ── U1 welcome_name: "already done for you" chips + login link + modal ──
    doneForYouLabel: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
        marginBottom: 10,
    },
    chipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    doneChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    doneChipText: {
        color: '#E5E7EB',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    doneChipChange: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 2,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    modalSheet: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    modalHandle: {
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#374151',
        marginBottom: 16,
    },
    modalTitle: {
        color: '#FFF',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        marginBottom: 16,
    },
    modalDoneBtn: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 16,
    },
    modalDoneBtnText: {
        color: '#000',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },

    // ── U6 your_cards: added-cards list + inline draft form ──
    cardsAddedList: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#374151',
        overflow: 'hidden',
    },
    cardsAddedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#374151',
    },
    cardAvatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardAvatarText: {
        color: '#000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    cardsAddedName: {
        color: '#FFF',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    cardsAddedMeta: {
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    cardsRemoveX: {
        color: '#EF4444',
        fontSize: 22,
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 4,
    },
    cardsDraftForm: {
        backgroundColor: '#1F2937',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 18,
    },
    cardsCreditCaption: {
        color: '#F59E0B',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
        lineHeight: 17,
    },
    skipLinkSmall: {
        alignItems: 'center',
        paddingVertical: 10,
    },
    skipLinkSmallText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },

    // ── U7 statement_scan: initial / analysing / success / locked rows ──
    scanContainer: {
        alignItems: 'center',
        gap: 16,
        width: '100%',
    },
    scanTrustRow: {
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
    },
    scanAnalysingText: {
        color: '#10B981',
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        marginTop: 16,
    },
    scanAnalysingSubtext: {
        color: '#666',
        fontSize: 13,
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },
    scanProBody: {
        color: '#9CA3AF',
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    // Hero insight — emerald wash, radius 16, padding 14/16 (Batch 2 spec).
    scanInsightCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.07)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.12)',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    scanInsightText: {
        flex: 1,
        color: '#f2f0ea',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    // The one free breakdown row. Group colour is an 11/1.2px header, not a
    // container — the row itself sits on the page, unboxed.
    scanFreeWinGroup: { gap: 10 },
    scanFreeWinHeader: {
        color: '#34d399',
        fontSize: 11,
        letterSpacing: 1.2,
        fontFamily: 'Inter_600SemiBold',
    },
    scanFreeWinRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    scanFreeWinText: {
        flex: 1,
        color: '#f2f0ea',
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    // 1d — confirm the income we already found (accent panel #101b2a).
    scanIncomeCard: {
        backgroundColor: '#101b2a',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.12)',
        borderRadius: 20,
        paddingVertical: 16,
        paddingHorizontal: 18,
        gap: 12,
    },
    scanThinDataCard: {
        gap: 12,
        backgroundColor: 'rgba(148,163,184,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.10)',
        borderRadius: 16,
        padding: 16,
    },
    scanThinDataText: {
        flex: 1,
        color: '#f2f0ea',
        fontSize: 13.5,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    scanThinDataBtn: {
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.24)',
    },
    scanThinDataBtnText: {
        color: '#f2f0ea',
        fontSize: 14,
        letterSpacing: -0.15,
        fontFamily: 'Inter_700Bold',
    },
    scanIncomeRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    scanIncomeQuestion: {
        flex: 1,
        color: '#f2f0ea',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    scanIncomeInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(148,163,184,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.10)',
        borderRadius: 14,
        paddingHorizontal: 14,
        height: 48,
    },
    scanIncomeCurrency: {
        color: '#8493a8',
        fontSize: 15,
        fontFamily: 'JetBrainsMono_500Medium',
    },
    scanIncomeInput: {
        flex: 1,
        color: '#f2f0ea',
        fontSize: 15,
        fontFamily: 'JetBrainsMono_500Medium',
        paddingVertical: 0,
    },
    scanIncomeApply: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#10b981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    scanLockedRow: {
        height: 40,
        borderRadius: 10,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    scanLockedBlur: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(31, 41, 55, 0.85)',
    },
    scanLockedIcon: {
        fontSize: 14,
        opacity: 0.6,
    },
    scanUnlockBtn: {
        marginTop: 12,
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.4)',
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
    },
    scanUnlockBtnText: {
        color: '#F59E0B',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    // Finale breakdown — unlocked (Pro) rows.
    scanBreakdownRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        paddingRight: 8,
    },
    scanBreakdownText: {
        flex: 1,
        color: '#E5E7EB',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    // Finale breakdown — locked tease captions.
    scanLockedCount: {
        marginTop: 10,
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        lineHeight: 19,
    },
    scanHookText: {
        marginTop: 6,
        color: '#10B981',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 19,
    },
    scanScoreChip: {
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
        borderRadius: 20,
        paddingVertical: 6,
        paddingHorizontal: 12,
        marginBottom: 12,
    },
    scanScoreChipText: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
    },
});
