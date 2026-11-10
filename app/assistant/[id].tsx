import { promptSafeName, resolvePreferredName } from '../../lib/preferredName';
import { WHITE_OWN_BUBBLE, isWhiteTheme } from '../../lib/theme/applyTheme';
import { WHITE_FAINT, WHITE_INK } from '../../lib/theme/themeColors';
import { resolveStretchEnd } from '../../lib/stretchHorizon';
import { stopVoicePlayback } from '../../lib/voice/tts';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { buildSpendingReview, type SpendingReview } from '../../lib/spendingReview';
import { loadActiveRunwayState } from '../../lib/runwayStore';
import { runwayAiContextLine } from '../../lib/runway';
import { localShoppingAtlasSnapshot } from '../../lib/shoppingAtlasContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BottomSheet from '@gorhom/bottom-sheet';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { ArrowRight, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronUp, Flame, Lock, MapPin, Menu, Phone, Plus, RefreshCw, ScanLine, Share2, ShoppingBasket, Sparkles, Square, Target } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { useChatPane, usePaneParams } from '../../context/ChatPaneContext';
import { pushSolonCall } from '@/lib/solonCallRoute';
import { windowHistory, normalizeHistoryRoles, type ChatTurn } from '@/lib/voiceTurnLogic';
import { historyTextWithCardState, restoredSolonProposal, solonCardStatesForMessages, type CardWriteState } from '@/lib/solonCardPersistence';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, FlatList, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View, type View as RNView } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { ScreenOverlay } from '../../components/ScreenOverlay';
import { ProUpsellPanel } from '../../components/ProUpsellPanel';
import { useProUpsellSheet } from '../../components/ProUpsellSheet';
import { TextInput } from '../../components/TextInput';
import { onLanguageChange, captureLanguageRequest, assertLanguageRequestCurrent, type LanguageRequest } from '../../lib/languageService';
import { Text } from '../../components/Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { useNetwork } from '../../context/NetworkContext';
import { AffordabilityCard } from '../../components/AffordabilityCard';
import { RevealText } from '../../components/chat/RevealText';
import { BubbleEnter } from '../../components/chat/BubbleEnter';
import { C, RADIUS, GROUP_WINDOW_MS } from '../../components/chat/chatTokens';
import { accent as accentTok, border as borderTok, control, radius as radiusTok, surface, text as textTok, type as typeTok, spacing } from '../../constants/designTokens';
import { CascadeCard } from '../../components/CascadeCard';
import ConversationDrawer, { Conversation } from '../../components/ConversationDrawer';
import { GoalBottomSheet } from '../../components/GoalBottomSheet';
import { SimulationCard } from '../../components/SimulationCard';
import { AiThinkingDots } from '../../components/animations/AiThinkingDots';
import { AffordabilitySearching } from '../../components/animations/AffordabilitySearching';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { VoicePlaybackButton } from '../../components/VoicePlaybackButton';
import { useAuth } from '../../context/AuthContext';
import { chatHistoryContentFor, envelopeHasStructure, safeParseGeminiResponse, scrubAtlasReply, type ActionProposal } from '../../lib/api/geminiWrapper';
import { ActionProposalCard, type ProposalGoalRef } from '../../components/chat/ActionProposalCard';
import { MemoryNotice } from '../../components/chat/MemoryNotice';
import { MemoryOptInCard } from '../../components/chat/MemoryOptInCard';
import { MemoryForgetCard } from '../../components/chat/MemoryForgetCard';
import { MemoryFocusChip } from '../../components/chat/MemoryFocusChip';
import { AtlasMemoryPrompt } from '../../components/chat/AtlasMemoryPrompt';
import {
    createTurnRefStore,
    fetchMemoryById,
    isMemoryUuid,
    memoryEnvelopeHasUi,
    memoryNoticeCount,
    memoryNoticeKind,
    memoryOfferToShow,
    subscribeMemoriesChanged,
} from '../../lib/atlasMemory';
import { AffordabilityResultCard } from '../../components/chat/AffordabilityResultCard';
import { parseAffordabilityResult, type AffordabilityResultV1 } from '../../lib/affordabilityResult';
import { ReplyFeedback } from '../../components/chat/ReplyFeedback';
import { QueuedAskFooter } from '../../components/chat/QueuedAskFooter';
import {
    INITIAL_AUTO_ASK_STATE,
    arm,
    begin,
    canFire,
    createContextDeadline,
    keepAsDraft,
    retryNow,
    settle,
    statusFor,
    type AskSource,
    type AutoAskState,
    type SendOutcome,
} from '../../lib/atlasAutoAsk';
import { atlasDiag } from '../../lib/atlasDiag';
import { resolveStarter, startersFor } from '../../lib/atlasStarters';
import { affordabilityAllowedForIntent, formatPlainAmount, seedFromHandoffParams, suppressAffordabilityForIntent } from '../../lib/atlasHandoffSeeds';
import { runBoundariesAt } from '../../lib/chatRunGrouping';
import { resolveCurrencyPair } from '../../lib/currencyPair';
import { SolonVerdictBadge } from '../../components/chat/SolonVerdictBadge';
import { NEW_CONVERSATION_INACTIVITY_MS, shouldResumeConversation, shouldSkipAdoptionReload, shouldWipeOnConversationChange, withOptimisticSend } from '../../lib/chatSession';
import { AtlasResponse, getAtlasResponse, isAtlasErrorReply, newAtlasRequestId } from '../../lib/gemini_v2';
import { runCancellableRequest, throwIfRequestCancelled } from '../../lib/requestCancellation';
import { prepareAtlasSend } from '../../lib/atlasSendFlow';
import { canUseAtlas, canUseSolonCall, getSubscriptionStatus, ensureStashProSync, canCreateNewConversation, formatTimeUntilReset } from '../../lib/subscription';
import { Analytics, markActivatedOnce, track } from '../../lib/analytics';
import { amountBand, currencyIso, errorCode, safeEmit } from '../../lib/analyticsPolicy';
import { markFirstReadDone } from '../../lib/firstWins';
import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS } from '../../lib/featureNudges';
import { claimReferrerRewardOnce } from '../../lib/referral';
import { safeGoBack } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { fetchLastCreditedPayday, withLastCreditedPayday } from '../../lib/lastCreditedPayday';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { chatMonthSpend, chatSpendForModel } from '../../lib/atlasChatSpend';
import { fetchGoalsForAiContext } from '../../lib/aiGoalsFetch';
import { computeSafeToSpend, loadSafeToSpendInputs, type LoadedSafeToSpendInputs } from '../../lib/safeToSpendInputs';
import { weeklyAiFigures, type WeeklyAiFigures } from '../../lib/weeklySafeToSpend';
import { resolveGoalPriority } from '../../lib/goalPriority';
import { goalHoldPerDayForAtlas } from '../../lib/goalReserve';
import { fetchGoalPlans } from '../../lib/goalPlans';
import { goalPlanFactsForAtlas, type AtlasPlanFacts } from '../../lib/goalCoach/atlasFacts';
import { localDayKey } from '../../lib/goalCoach/schedule';
import { buildAtlasPlansContext, type AtlasPlansContextFields } from '../../lib/atlasPlansContext';
import { atlasComposerState } from '../../lib/atlasComposerState';
import { effectiveIncomeMode, incomeModeAiContextLine, type IncomeMode } from '../../lib/incomeMode';
import { buildCategorySpendingHistory, type CategorySpendingHistory } from '../../lib/categorySpendingHistory';
import { computeMerchantAverages, type MerchantAverage } from '../../lib/merchantAverages';
import { getNearbyCoords, hasLocationPermission, type NearbyCoords } from '../../lib/locationService';
import { fetchHalalPreference, maybeOfferHalalPreference } from '../../lib/halalPreference';
import { useFreeTries } from '../../lib/freeTries';
import { PlacesCard } from '../../components/PlacesCard';
import { manualWalletFromProfile } from '../../lib/wallet';
import { currencyMinorUnitFactor, formatMoneyAnyCurrency } from '../../constants/Currencies';
import { FEATURE_FLAGS } from '../../constants/featureFlags';
import {
    fetchCheckin,
    requestCheckinAdvice,
    updateCheckinStatus,
    type AtlasCheckin,
    type CheckinAdvice,
    type CheckinItem,
} from '../../lib/atlasCheckin';
import { readCapturedReceiptImages, scanReceipt } from '../../lib/receiptScan';
import { useStashCamera } from '../../components/StashCamera';
import { AFFILIATE_DISCLOSURE, buildProductUrl, wrapAffiliate } from '../../lib/affiliate';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatLimit } from '../../components/shopping/offerText';
import { makeKeyedSingleFlight } from '../../lib/singleFlight';
import { isDuplicateTxnInsertError, txnExternalIdForLocalId } from '../../lib/txnIdempotency';
import { currencyCodeField, resolveWalletCurrency } from '../../lib/walletCurrency';
import { requestBudgetModalOpen } from '../../lib/dashboardEvents';
import { getPayCycle } from '../../utils/payCycle';
import { hasIncomeEstimate, isIrregularFrequency } from '../../utils/paydayLogic';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { evaluateAffordability, resolveAffordabilityDaily } from '../../lib/affordability';
import type { AffordabilityInput, AffordabilityResult } from '../../lib/affordability';
import { classifyShoppingReply, emptyShoppingState, getShoppingSuggestions, offerTargetUrl } from '../../lib/productSuggestions';
import { buildShoppingRequest, impactFromResult, moneyStampOf, parseAffordabilityData, pilotCountryFor, refineTemplateFor, shoppingRequestFromResult, verdictMoneyChanged } from '../../lib/shoppingIntent';
import type { ShoppingCardOffer, ShoppingCardState } from '../../lib/shoppingCardState';
import type { ShoppingRequestV1 } from '../../supabase/functions/_shared/shoppingContract';
import { useTranslation } from '../../context/LanguageContext';
import { useCurrency } from '../../context/CurrencyContext';
import FindMoneyCard from '../../components/FindMoneyCard';
import { CoachMarks, type CoachStep } from '../../components/CoachMarks';
import { findMoney, isFindMoneyEmpty, type FindMoneyResult } from '../../lib/findMoney';
import {
    checkRoastData,
    DEFAULT_ROAST_LEVEL,
    getLastRoastLevel,
    hasSeenRoastHeatSheet,
    isRoastLevel,
    markRoastHeatSheetSeen,
    setLastRoastLevel,
    type RoastLevel,
} from '../../lib/roastMode';
import { RoastHeatSheet } from '../../components/RoastHeatSheet';
import { SolonCharacterPickerSheet } from '../../components/SolonCharacterPicker';
import { SolonCharacterAvatar } from '../../components/SolonCharacterAvatar';
import { hasCharacterArt } from '../../components/solonAvatar/art';
import { ShareSolonSheet, type SolonShareTarget } from '../../components/share/ShareCardSolon';
import { useCoachIntensity } from '../../hooks/useCoachIntensity';
import { useAtlasMemoryPrompt } from '../../hooks/useAtlasMemoryPrompt';
import { useSolonSwearing } from '../../hooks/useSolonSwearing';
import { useSolonCharacter } from '../../hooks/useSolonCharacter';
import { COACH_INTENSITY_META } from '../../lib/coachIntensity';
import {
    SOLON_CHARACTER_CHIP_A11Y,
    SOLON_CHARACTER_META,
    SOLON_SHARE_A11Y,
    type SolonCharacter,
} from '../../lib/solonCharacter';
import type { CashflowSummary } from '../../hooks/useCashflowSummary';
import type { NetWorthResponse } from '../../hooks/useNetWorth';
import { PERSONA_META, type Persona } from '../../constants/personaMeta';

const ATLAS_INTRO_KEY = 'atlas_intro_shown';
/** Where a roast was invited from. Only 'chat_chip' is already on a fresh thread. */
type RoastSource = 'dashboard_popup' | 'chat_retry' | 'chat_chip';
/** One-time coach-mark on the header persona pill (own key, independent of the tour). */
const PERSONA_COACH_SEEN_KEY = 'atlas_persona_coachmark_v1';
const FREE_ATLAS_LIMIT = 5;
// Growth #8 — fire the warm "Want this every day?" soft paywall after this many
// genuinely useful Atlas answers (a real value moment, kept clear of the 5/day
// hard cap). Lifetime count, so even light daily users eventually reach it; a
// shared nudge key then ensures the warm paywall is seen at most once, ever.
const SOFT_PAYWALL_ATLAS_THRESHOLD = 3;
const ATLAS_ANSWER_COUNT_KEY = '@stashai:atlas_answer_count_v1';
// Atlas Nearby — device-persisted toggle (not per-user: a boolean UI
// preference, not user data, so surviving a sign-out into another account on
// the same device is an acceptable trade-off here).
const ATLAS_NEARBY_ENABLED_KEY = 'atlasNearbyEnabled';
/** The character badge in the chat header chip (the old emoji glyph was 11pt). */
const CHARACTER_CHIP_AVATAR = 20;
// B3 — shared colors for the failed-send retry bubble (no shared error-color
// constants exist elsewhere in the app to reuse).
const ERROR_BORDER = '#EF4444';
const ERROR_TEXT = '#FCA5A5';
/**
 * Consecutive failed check-in advice calls before the interview releases the
 * composer on its own. Two is the point at which "try again" stops being a
 * plausible fix and starts being a trap the user can't type their way out of.
 */
const CHECKIN_MAX_ADVICE_FAILURES = 2;
/** Hard ceiling on opener re-seeds, so no state can produce a seeding loop. */
const CHECKIN_MAX_SEED_ATTEMPTS = 3;

function resolvePersona(raw: string | string[] | undefined): Persona {
    const v = Array.isArray(raw) ? raw[0] : raw;
    return v === 'solon' ? 'solon' : 'atlas';
}

/**
 * 60-second cache for the `cashflow-summary` edge function so re-opening
 * the chat (or any focus-triggered fetchContext rebuild) does not hammer
 * the endpoint. Keyed by userId. Mirrors the in-module cache inside
 * `hooks/useChatContext.ts` for parity across both Atlas context paths.
 */
const CHAT_CASHFLOW_CACHE_TTL_MS = 60 * 1000;
interface ChatCashflowCacheEntry { data: CashflowSummary; timestamp: number }
const chatCashflowCache: Map<string, ChatCashflowCacheEntry> = new Map();

async function fetchCashflowForChatContext(userId: string): Promise<CashflowSummary | null> {
    const cached = chatCashflowCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CHAT_CASHFLOW_CACHE_TTL_MS) {
        return cached.data;
    }
    try {
        const { data, error } = await supabase.functions.invoke<CashflowSummary>(
            'cashflow-summary',
            { body: { cycle: 'current' } },
        );
        if (error || !data) return cached?.data ?? null;
        chatCashflowCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch {
        return cached?.data ?? null;
    }
}

/**
 * 60-second cache for the `net-worth` edge function, same rationale as the
 * cashflow cache above. Keyed by userId; chat always uses the default '30d'
 * window so window is not part of the key. Mirrors the in-module cache
 * inside `hooks/useChatContext.ts`.
 */
const CHAT_NET_WORTH_CACHE_TTL_MS = 60 * 1000;
interface ChatNetWorthCacheEntry { data: NetWorthResponse; timestamp: number }
const chatNetWorthCache: Map<string, ChatNetWorthCacheEntry> = new Map();

async function fetchNetWorthForChatContext(userId: string): Promise<NetWorthResponse | null> {
    const cached = chatNetWorthCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CHAT_NET_WORTH_CACHE_TTL_MS) {
        return cached.data;
    }
    try {
        const { data, error } = await supabase.functions.invoke<NetWorthResponse>(
            'net-worth',
            { body: { window: '30d' } },
        );
        if (error || !data) return cached?.data ?? null;
        chatNetWorthCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch {
        return cached?.data ?? null;
    }
}

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
    conversation_id?: string;
    /** Optimistic user bubble that failed chat_history insert — tap to retry. */
    sendFailed?: boolean;
    /** Ephemeral assistant bubble — never persisted to chat_history. */
    localOnly?: boolean;
    /**
     * A transient AI failure bubble the user can tap to resend. Carries the
     * persisted user row it belongs to: the retry deletes that orphaned row
     * and re-sends the text, so the thread never shows the same question twice
     * with nothing between them.
     */
    retry?: { userMessageId: string; text: string };
    /**
     * "Find me money" answer. Rendered as a structured card below the bubble
     * (same pattern as places_data) — the deep links come from validated
     * catalogue ids, never from the model's prose.
     */
    findMoney?: FindMoneyResult;
    /**
     * This assistant bubble is a ROAST reply — renders the follow-up CTAs
     * (build me a budget / cheaper swaps) underneath. Set from the send that
     * carried the roast flag, never inferred from the prose.
     */
    roast?: boolean;
    /**
     * Roast was requested but there isn't enough logged spend to be specific
     * about. Local-only bubble that renders the statement-scanner CTA instead.
     */
    roastThin?: boolean;
    /**
     * Atlas check-in advice — cheaper swaps for what the user said they buy.
     * Same contract as findMoney/places_data: the rows (and the ONLY tappable
     * links) render from this validated payload, never from the prose.
     */
    checkinAdvice?: CheckinAdvice;
    /** ISO currency of the check-in the advice belongs to (prices are in it). */
    checkinCurrency?: string;
    /**
     * A concrete money action proposed on this reply (log this expense, create
     * this pot, add to this goal). Atlas: client-only, so an action offered last
     * Tuesday is not still sitting there with a live Confirm when the thread is
     * reopened. Solon: rebuilt from the stored envelope on reopen
     * (lib/solonCardPersistence.ts), because a Solon reply says "confirm when
     * you're ready" and must never point at a card that is gone; its done state
     * comes from the write's receipt.
     */
    actionProposal?: ActionProposal | null;
    /** The card was rebuilt from the stored row: it checks the write's receipt once. */
    restoredCard?: boolean;
    /**
     * The full structured reply for THIS session. `content` now stores plain
     * text (see saveMessage at the send site), so the cards that used to be
     * recovered by re-parsing a stored JSON envelope read this instead. Absent
     * on rows loaded from the DB — those render as plain bubbles, which is the
     * point: a card is an offer made in the moment, not history.
     */
    structured?: AtlasResponse | null;
}

// Human-readable "Resets in 23h 45m" / "Resets in 5h" / "Resets in 12m".
// Falls back to "soon" when no window is active yet (i.e. user has full quota).
function getResetCountdown(resetAt: Date | null): string {
    return formatTimeUntilReset(resetAt);
}

// Translate an interpolation template (placeholders preserved verbatim in the
// supplementalStrings key), then substitute live values — same pattern as the
// chat opener's local `fill`. Lets the cap/free-call banners render in the
// user's language while live counts/countdowns stay accurate.
function fillTemplate(key: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(key),
    );
}

/**
 * Bidi-safe money for Atlas check-in copy.
 *
 * Every check-in amount is INTERPOLATED into a sentence, which is exactly where
 * an Arabic-script currency symbol (AED "د.إ", OMR "ر.ع.") flips the token and,
 * via bidi rule W2, reverses the digits themselves — "د.إ50" reading as "05".
 * The whole formatted amount rides inside an LTR isolate, the same way
 * DebtSummaryCard wraps formatMoney. Never hand-build symbol + number.
 */
/**
 * Cap on clientMetaRef — the client-only meta a reload would otherwise strip.
 * 50 turns is far more than any reload window needs to re-decorate.
 */
const MAX_CLIENT_META_ENTRIES = 50;
/**
 * Waits before each background retry of an assistant reply whose chat_history
 * insert failed. Short first (a blip), then long enough to outlast a brief
 * outage; after the last one the reply stays on screen for this session only.
 */
const REPLY_SAVE_RETRY_DELAYS_MS = [2_000, 8_000, 30_000];

function checkinMoney(amount: number, currencyCode: string): string {
    return formatIsolatedAmount('', formatMoneyAnyCurrency(amount, currencyCode));
}

interface FinancialContext {
    spendingReview?: SpendingReview;
    spendingReviewThreeMonths?: SpendingReview;
    hasActiveRunway?: boolean;
    /** The runway line voice already sends (lib/atlasContext.ts); null without a runway. */
    runwayNote?: string | null;
    walletBalance: number;
    /** What is left today. 0 when `safeToSpendKnown` is false — a placeholder for
     *  local UI only, NEVER to be presented to the model as a real figure. */
    safeToSpend: number;
    /** False when the safe-to-spend inputs failed to load and no runway is active:
     *  `safeToSpend` above is then a placeholder, not "£0 left" (audit B8 #8). */
    safeToSpendKnown?: boolean;
    /** The day's whole allowance before today's spending; null when unknown. */
    dailyAllowance?: number | null;
    /** The week the home hero headlines (lib/weeklySafeToSpend.ts); null with a runway or when unknown. */
    safeToSpendWeek?: WeeklyAiFigures | null;
    /** What was already spent today against the allowance (deriveSafeToSpend().todaySpending /
     *  the runway's everyday spend today); unclamped, so an overspent day carries into the
     *  affordability pool. null when unknown. */
    todaySpending?: number | null;
    /** Days left in the active runway (>= 1), when one is active. The runway's allowance
     *  is spread over ITS days, not the pay cycle's. */
    runwayDaysLeft?: number | null;
    /** deriveSafeToSpend().cycleBudget; null when the figure couldn't be derived
     *  (runway active / inputs failed). Gates the affordability wallet fallback. */
    cycleBudget?: number | null;
    /** deriveSafeToSpend().limitingConstraint; null = the engine could not compute an
     *  allowance at all (no budget AND cash unknown) — the only case the affordability
     *  wallet fallback may fire. undefined when there is no derived figure. */
    limitingConstraint?: 'budget' | 'cash' | null;
    isStretchMode?: boolean;
    /** deriveSafeToSpend().startOfDayLiquid: the cash the stretch allowance was
     *  spread from. Caps the affordability pool in stretch mode (money there IS
     *  cash). null/undefined when there is no derived figure or cash is unknown. */
    startOfDayLiquid?: number | null;
    trueSafeToSpend: number;
    monthlyIncome: number;
    /** 0 when `spentThisMonthKnown` is false — a placeholder for local UI only,
     *  NEVER to be presented to the model as a real figure. */
    totalSpentThisMonth: number;
    /** False when the safe-to-spend inputs (the shared loader) failed to load:
     *  `totalSpentThisMonth` is then a placeholder, not "£0 spent" — even when the
     *  failing read had nothing to do with spending (bank_accounts, goals, ...). */
    spentThisMonthKnown?: boolean;
    totalLocked: number;
    totalGoalContributions: number;
    upcomingObligationsTotal: number;
    pots: { name: string; amount_locked: number }[];
    /** `id` lets the model context match a goal to the engine's hold for it
     *  (goalHoldPerDay below); gemini_v2 never sends it to the model. */
    goals: { id?: string; name: string; target_amount: number; current_amount: number; target_date?: string | null; is_shared?: boolean | null; priority?: string | null; currency_code?: string | null }[];
    /** false = opted out of reserving for targets (profiles.sts_reserve_basis). */
    reserveForTargets: boolean;
    /** goal id -> the per-day pace the safe-to-spend ENGINE actually holds for
     *  it, AFTER the cap and the cash-side limit (lib/goalReserve.ts
     *  goalHoldPerDayForAtlas). Undefined when
     *  there is no engine result (runway / inputs failed) or the user opted out. */
    goalHoldPerDay?: Record<string, number>;
    /** goal id -> the viewer's planning facts (lib/goalCoach/atlasFacts.ts). */
    goalPlanFacts?: Record<string, AtlasPlanFacts>;
    /** The safe-to-spend plan fields (planned days, the room to plan today, the comeback,
     *  whether plans exist for this user), built by lib/atlasPlansContext.ts: the same
     *  builder voice Solon uses. {} when unknown. */
    plansContext?: AtlasPlansContextFields;
    obligations: { name: string; total_amount: number; next_due_date: string; frequency: string }[];
    upcomingObligations: { name: string; total_amount: number; next_due_date: string }[];
    subscriptions: { merchant: string; amount: number; cycle: string; currency_code?: string | null }[];
    currencySymbol: string;
    currencyCode: string;
    region: string;
    firstName: string;
    // Irregular-income flags surfaced to Atlas so it adjusts framing
    isIrregularIncome: boolean;
    incomeMode: string;
    incomeModeNote: string | null;
    hasIncomeEstimate: boolean;
    stretchHorizonDays: number;
    // Credit-card summary — derived from bank_accounts rows where
    // account_type='CREDIT_CARD' and is_hidden=false. balance_minor for
    // these rows is DEBT (positive = owed), NOT cash. Surface so Atlas
    // can flag high utilization or imminent payments due.
    totalCreditLimitMinor: number;
    totalCreditUsedMinor: number;
    cardsWithPaymentDueSoon: number;
    nextCardPaymentDate: string | null;
    nextCardPaymentMinor: number | null;
    // 30-day card-spend aggregates — surfaces "where does my card money go"
    // grounding fields to Atlas (see lib/gemini_v2.ts::AtlasFinancialContext).
    cardSpend30dMinor: number;
    topCardCategory30d: string | null;
    // Active smart card alerts (undismissed, last 14d) — from `card_alerts`
    // table populated by `notify-card-alerts`. Atlas leads with the most
    // critical one and must never invent alerts outside this array.
    activeCardAlerts: {
        alert_type: 'utilization' | 'sub_price_increase' | 'overdue_payment';
        severity: 'info' | 'warning' | 'critical';
        title: string;
        body: string;
    }[];
    // Cashflow Hub rollup (from `cashflow-summary` edge function, 60s
    // chat-context cache). Atlas grounds "where is my money going" and
    // "how can I save more" answers in these. All amounts in minor units.
    cycleExpensesMinor: number;
    cycleIncomeMinor: number;
    cycleDaysRemaining: number;
    topGrowingCategory: string | null;
    topGrowingCategoryDeltaPct: number | null;
    // Net Worth Hub rollup (from `net-worth` edge function, 60s chat-context
    // cache). Atlas uses these to ground "how am I doing financially" /
    // "what's my net worth" answers. Null fields are surfaced as-is so
    // Atlas honestly says data isn't available yet rather than inventing.
    netWorthMinor: number | null;
    netWorthLiquidMinor: number | null;
    netWorthDebtMinor: number | null;
    netWorthChange30dMinor: number | null;
    netWorthChange30dPct: number | null;
    // Per-card breakdown so Atlas can answer single-card questions
    // ("what's on my Amex?", "which card to pay first?"). Empty array means
    // no non-hidden credit cards on file.
    cards: {
        id: string;
        name: string;
        network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
        is_manual: boolean;
        last4: string | null;
        // Per-card currency. Forwarded to Atlas so each card's amounts are
        // formatted in their own symbol — mixed-currency portfolios stay
        // readable instead of being collapsed onto the user's primary £/$/€.
        currency: string;
        balance_minor: number | null;
        credit_limit_minor: number | null;
        available_credit_minor: number | null;
        utilization_pct: number | null;
        apr: number | null;
        last_statement_balance_minor: number | null;
        last_statement_date: string | null;
        minimum_payment_minor: number | null;
        payment_due_date: string | null;
        spend_30d_minor: number;
        top_category_30d: string | null;
    }[];
    // Per-cash-account breakdown for questions like "what's in my Monzo
    // current?". Excludes credit cards, debit cards, and hidden accounts.
    // balance_minor here is CASH (positive = available).
    cashAccounts: {
        id: string;
        name: string;
        account_type: string | null;
        institution: string | null;
        is_manual: boolean;
        last4: string | null;
        balance_minor: number | null;
        overdraft_minor: number | null;
        apr: number | null;
        currency: string;
    }[];
    // Tracked debts (pots with goal_type='debt_payoff'). MAJOR units — see
    // lib/gemini_v2.ts::AtlasFinancialContext['debts'].
    debts: {
        name: string;
        amount_locked: number;
        interest_rate: number | null;
        minimum_payment: number | null;
        strategy: 'avalanche' | 'snowball' | null;
    }[];
    // Per-debit-card breakdown for questions like "how much is on my
    // Halifax debit card?" / "what did I spend on the Visa debit this month?".
    // balance_minor is CASH (positive = available — not debt).
    debitCards: {
        id: string;
        name: string;
        network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
        institution: string | null;
        is_manual: boolean;
        last4: string | null;
        balance_minor: number | null;
        available_balance_minor: number | null;
        currency: string;
        spend_30d_minor: number;
        top_category_30d: string | null;
    }[];
    // Trailing 3-calendar-month per-category spend history so Atlas can answer
    // multi-month insight seeds ("analyse my food spending over the last 3
    // months", "where am I overspending") with real numbers. Built by
    // lib/categorySpendingHistory.ts. null until the context load completes.
    categorySpendingHistory: CategorySpendingHistory | null;
    // Atlas Nearby — per-merchant visit/spend rollup, built from the same
    // 3-month fetch as categorySpendingHistory. See lib/merchantAverages.ts.
    merchantAverages: MerchantAverage[];
}

/**
 * Rotating "Atlas is …" / "Solon is …" ticker shown next to the typing dots.
 * Owns its own interval + state so the 2.5s tick re-renders ONLY this label,
 * not the ~2000-line Chat tree. Mounted only while a reply is in flight.
 */
const ThinkingLabel = memo(function ThinkingLabel({ labels }: { labels: readonly string[] }) {
    // Picked ONCE per reply and held for the whole wait. This used to reshuffle
    // at random every 2.5s, which could show the same phrase twice running and
    // jumped between unrelated jokes — three gags in a six-second wait reads as
    // a screensaver rather than as work happening. One phrase actually gets read.
    const [phrase] = useState(() => labels[Math.floor(Math.random() * labels.length)]);

    // The proxy sends no progress signal, so a staged "reading… checking…
    // finishing…" progression would be a lie. Elapsed time is real, though, and
    // once a wait gets long it is the only thing the user actually wants to know.
    const [stalled, setStalled] = useState(false);
    useEffect(() => {
        const id = setTimeout(() => setStalled(true), 6000);
        return () => clearTimeout(id);
    }, []);

    return (
        <Text style={styles.typingText}>
            {translateUiString(stalled ? 'Still working…' : phrase)}
        </Text>
    );
});

export default function Chat() {
    const memoLanguage = useUiLanguage();
    const { user } = useAuth();
    const { t, language } = useTranslation();
    // App-wide user currency (profiles.currency_code behind the root provider).
    // The chat `context` object carries its own copy for the prompt; this is the
    // fallback for the window before that fetch lands — never a hardcoded 'GBP'.
    const { currencyCode: userCurrencyCode } = useCurrency();
    const { open: openCamera, cameraElement } = useStashCamera();
    // Embedded beside the list on a wide Chat tab, the params come from the pane.
    const pane = useChatPane();
    const params = usePaneParams<{
        id?: string;
        ask?: string;
        shoppingList?: string;
        findMoney?: string;
        roast?: string;
        /**
         * Heat picked upstream. NO producer passes this today — every current
         * entry (dashboard RoastMeModal, deck CTA) sends bare ?roast=1 and this
         * screen owns the slider. The param is the forward path for a caller
         * that shows its own heat UI; note proceedRoast marks the sheet "seen"
         * on every fire, so such a caller must show a slider, not skip it.
         * Present+valid → fire at that level with no sheet. Absent → the
         * deep-link effect decides whether to ask.
         */
        roast_level?: string;
        /**
         * Atlas check-in id — stashai://assistant/atlas?checkin=<uuid>, sent by
         * the check-in push and the dashboard card. Consumed by the seeding
         * effect below; cleared from the URL the same way ?ask= is so going
         * back can't re-open the same check-in.
         */
        checkin?: string;
        /**
         * Atlas memory id from Profile -> Atlas memory -> "Discuss with Atlas".
         * Shows an "About: <fact>" chip above the composer and rides along as
         * focus_memory_id while the chip is shown. Never auto-sends.
         */
        memory?: string;
        /** Solon impulse "Discuss" hand-off (JSON); decoded by lib/atlasHandoffSeeds. */
        solonImpulse?: string;
        /** Dashboard Solon flag hand-off (JSON); decoded by lib/atlasHandoffSeeds. */
        solonFlag?: string;
    }>();
    const shoppingListRef = useRef(params.shoppingList);
    shoppingListRef.current = params.shoppingList;
    const persona: Persona = useMemo(() => resolvePersona(params.id), [params.id]);
    const personaMeta = PERSONA_META[persona];
    // ── Atlas memory (private Atlas text chat only) ─────────────────────────
    // One turn ref per user message, reused on a retry so the server can never
    // process (or re-save a forgotten memory from) the same message twice.
    const memoryTurnRefs = useRef(createTurnRefStore(() => Crypto.randomUUID()));
    // R9: one request id per logical user message (every persona, roast too: they
    // all spend a free message), reused by tap-to-retry so a retry after a timeout
    // the server already answered is never charged twice. Settled like the memory ref.
    const atlasRequestIds = useRef(createTurnRefStore(() => newAtlasRequestId()));
    const memoryParam = typeof params.memory === 'string' && isMemoryUuid(params.memory) ? params.memory : null;
    const [focusMemory, setFocusMemory] = useState<{ id: string; fact: string } | null>(null);
    // A REF too: executeSend is captured by the sendMessage useCallback, so state
    // read there can be a render stale (same reason as roastModeRef).
    const focusMemoryIdRef = useRef<string | null>(null);
    focusMemoryIdRef.current = persona === 'atlas' ? focusMemory?.id ?? null : null;
    useEffect(() => {
        if (persona !== 'atlas' || !memoryParam) return;
        let live = true;
        fetchMemoryById(memoryParam)
            .then((row) => { if (live && row) setFocusMemory({ id: row.id, fact: row.fact }); })
            .catch(() => { /* no chip: the chat itself is unaffected */ });
        return () => { live = false; };
    }, [persona, memoryParam]);
    // The focused memory was forgotten (here or on Profile): the chip goes too.
    useEffect(() => {
        const id = focusMemory?.id;
        if (!id) return;
        return subscribeMemoriesChanged(() => {
            fetchMemoryById(id)
                .then((row) => { if (!row) setFocusMemory((cur) => (cur?.id === id ? null : cur)); })
                .catch(() => { /* keep the chip when we cannot tell */ });
        });
    }, [focusMemory?.id]);
    const clearFocusMemory = useCallback(() => {
        setFocusMemory(null);
        try { router.setParams({ memory: '' } as never); } catch { /* non-fatal */ }
    }, []);
    const openAtlasMemory = useCallback(() => { router.push('/profile/atlas-memory' as never); }, []);
    const insets = useSafeAreaInsets();
    // Embedded, the tab's header already sits above this screen.
    const topInset = pane.embedded ? 0 : insets.top;
    // Global connectivity (NetworkProvider is the outermost app provider) —
    // used only as a send pre-flight; nothing else on this screen renders from it.
    const { isOnline } = useNetwork();
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputText, setInputText] = useState('');
    const [contextError, setContextError] = useState(false);
    // One-shot question dispatcher (lib/atlasAutoAsk): starter chips, ?ask= deep
    // links, handoff seeds and tap-to-retry all go through arm() and leave only
    // via settle() / keepAsDraft(). askStateRef mirrors the state so effects and
    // async settles read the latest value (setAsk keeps both in step).
    const [askState, setAskState] = useState<AutoAskState>(() => {
        const ask = typeof params.ask === 'string' ? params.ask.trim() : '';
        if (!ask) return INITIAL_AUTO_ASK_STATE;
        return arm(INITIAL_AUTO_ASK_STATE, { key: 'deep_link:0', text: ask, source: 'deep_link' }, Date.now()).state;
    });
    const askStateRef = useRef<AutoAskState>(askState);
    const askSeqRef = useRef(0);
    const setAsk = useCallback((next: AutoAskState) => {
        askStateRef.current = next;
        setAskState(next);
    }, []);
    // The bubble/footer render from the text; the dispatcher owns the lifecycle.
    const queuedAsk = askState.queued?.text ?? null;
    // Bumped whenever a send releases isSendingRef, so a 'busy' requeue (which
    // waits on a ref the render cycle cannot see) always gets another chance.
    const [sendIdleTick, setSendIdleTick] = useState(0);
    // The context wait deadline (R3): true once an ask has waited 15 s for it.
    const [contextSlow, setContextSlow] = useState(false);
    const [deadlineEpoch, setDeadlineEpoch] = useState(0);
    // Mirrors of state the stable armAutoAsk needs to read.
    const inputTextRef = useRef('');
    inputTextRef.current = inputText;
    const personaRef = useRef(persona);
    personaRef.current = persona;
    // tap -> visible feedback timing (dev/diag only; ids and numbers, no text).
    const tapMarkRef = useRef<{ intentId: string; t0: number } | null>(null);
    // The stable intent id of the queued ask that is going out RIGHT NOW, paired
    // with its text. Armed in the fire effect in the same tick as the send it
    // belongs to and consumed (once, only for the same text) on entry to
    // executeSend, so a typed message can never inherit it. Today it is how a
    // Solon FLAG hand-off (a purchase already made) is kept from growing an
    // affordability card; routing is by id, never by the localized text.
    const sendIntentRef = useRef<{ text: string; intentId: string } | null>(null);
    const consumeSendIntent = (text: string): string | undefined => {
        const cur = sendIntentRef.current;
        sendIntentRef.current = null;
        return cur && cur.text === text ? cur.intentId : undefined;
    };
    // Arm a one-shot auto-send. The text lives ONLY in the dispatcher (rendered
    // as a pending user bubble + status footer) — never in the composer.
    // "Discuss with Atlas" / a chip / a retry is a question the user already
    // asked, not a draft they are still writing; parking it in the input box
    // showed it twice (bubble + composer) until the context finished loading.
    // The fire effect hands it to sendMessage(text) once context is ready;
    // "Keep as draft" is the only path that moves it into the composer. A newer
    // unsent ask replaces an older one; an ask already in flight is never
    // replaced: the new text goes to an EMPTY composer, otherwise it is dropped.
    const armAutoAsk = useCallback((text: string, source: AskSource, intentId?: string) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        const key = `${source}:${++askSeqRef.current}`;
        const res = arm(askStateRef.current, { key, text: trimmed, source, intentId }, Date.now());
        if (res.accepted) {
            setAsk(res.state);
            atlasDiag('ask.arm', { route: personaRef.current, convId: currentConversationIdRef.current, requestKey: key, intentId });
            if (res.replaced) {
                atlasDiag('ask.drop', { route: personaRef.current, requestKey: res.replaced.key, intentId: res.replaced.intentId, outcome: 'replaced' });
            }
            return;
        }
        atlasDiag('ask.drop', { route: personaRef.current, requestKey: key, intentId, outcome: res.reason ?? 'rejected' });
        if (res.reason === 'in_flight') {
            if (!inputTextRef.current.trim()) {
                setInputText(trimmed);
                requestAnimationFrame(() => composerRef.current?.focus());
            } else {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            }
        }
    }, [setAsk]);
    // The composer, so a Solon starter chip can hand the user the keyboard.
    const composerRef = useRef<TextInput | null>(null);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    // Which thread is on screen is only known once the conversation list is in and
    // that thread's history has been read. Until then the first-chat home (title and
    // starters) must not show: it flashed on every open, then history replaced it.
    const [conversationsLoaded, setConversationsLoaded] = useState(false);
    // `sending` stays true while the reply is post-processed. The reply takes the
    // thinking bubble's place the moment it lands: with both on screen the thread
    // rose by the bubble's height, then dropped back when `sending` cleared.
    const [replyLanded, setReplyLanded] = useState(false);
    const [threadLoadedFor, setThreadLoadedFor] = useState<string | null | undefined>(undefined);
    // The composer stays usable during a send, so a draft restored after a failed
    // one joins whatever has been typed since instead of replacing it.
    const restoreDraft = useCallback((draft: string) => {
        setInputText((typed) => (typed.trim() ? `${draft} ${typed.trim()}` : draft));
    }, []);
    // "Stop waiting": the controller of the one Atlas/Solon reply in flight.
    // Set only once the AI request itself is under way (not during the
    // conversation / user-message saves before it: those settle on their own),
    // cleared the moment the reply arrives, so the button can never appear
    // halfway through saving one. activeRequestRef below is registered earlier,
    // so leaving the screen still aborts the send during those saves.
    const [cancellableRequest, setCancellableRequest] = useState<AbortController | null>(null);
    const [cancelledRequestConversationId, setCancelledRequestConversationId] = useState<string | null>(null);
    const activeRequestRef = useRef<AbortController | null>(null);
    // Bumped on every send, so a quota re-read from an older send that lands
    // late cannot overwrite the counter a newer send already set.
    const requestVersionRef = useRef(0);
    // False once the screen has unmounted (set in the effect body too, so a
    // dev StrictMode remount does not leave it false). executeSend refuses to
    // start when the user left during sendMessage's entitlement preflight.
    const isMountedRef = useRef(true);
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            activeRequestRef.current?.abort();
        };
    }, []);
    // Signed-in identity for stale-reply checks. A ref of the id (never the user object, and
    // not contextRequestRef, which is null while context loads and reset on language change).
    const signedInUserIdRef = useRef<string | null>(user?.id ?? null);
    signedInUserIdRef.current = user?.id ?? null;
    const contextRequestRef = useRef<LanguageRequest | null>(null);
    const refreshContextRef = useRef<(() => Promise<void>) | null>(null);
    useEffect(() => onLanguageChange(() => {
        activeRequestRef.current?.abort();
        void stopVoicePlayback().catch(() => {});
        contextRequestRef.current = null;
        contextGenRef.current++;
        contextInFlightRef.current = null;
        contextOwnerRef.current = null;
        contextJsonRef.current = null;
        setContext(null);
        setGoalRefs([]);
        setIsPro(null);
        setAtlasIntroVisible(false);
        setAtlasIntroChecked(false);
        setSolonFreeCallAvailable(false);
        void refreshContextRef.current?.();
    }), []);
    const bumpIdle = useCallback(() => {
        if (isMountedRef.current) setSendIdleTick((n) => n + 1);
    }, []);
    const [context, setContext] = useState<FinancialContext | null>(null);
    // Context fetch bookkeeping (see fetchContext): generation counter + the
    // one in-flight call, so older results are dropped and focus reuses it.
    const contextGenRef = useRef(0);
    const contextInFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
    const contextOwnerRef = useRef<string | null>(null);
    const contextJsonRef = useRef<string | null>(null);
    const userId = user?.id ?? null;
    // Skip the screen-wide setContext when a focus refetch produced identical
    // data. A different user/persona never skips (owner key differs).
    const commitContext = useCallback((next: FinancialContext) => {
        const owner = `${userId}:${persona}`;
        let json: string | null = null;
        try { json = JSON.stringify(next); } catch { json = null; }
        if (json !== null && contextOwnerRef.current === owner && contextJsonRef.current === json) return;
        contextOwnerRef.current = owner;
        contextJsonRef.current = json;
        setContext(next);
    }, [userId, persona]);
    // A4 — state (not just a ref) so the empty-state ListEmptyComponent
    // re-renders once the synthesized opener message has landed, instead of
    // flashing the persona intro card for one frame before the opener appears.
    const [openerResolved, setOpenerResolved] = useState(false);
    // B1 — pagination. `hasMoreOlder` starts true (unknown) and flips false once
    // a fetch returns fewer than a full page. `loadingOlder` guards re-entry.
    const [hasMoreOlder, setHasMoreOlder] = useState(true);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const loadingOlderRef = useRef(false);

    // Conversation management
    const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [drawerVisible, setDrawerVisible] = useState(false);
    // Header persona switcher — tap the ATLAS/SOLON pill for a dropdown that
    // swaps between the two coaches without going back to the chats list.
    const [personaMenuVisible, setPersonaMenuVisible] = useState(false);

    // Modal state
    const bottomSheetRef = useRef<BottomSheet>(null);
    const [goalData, setGoalData] = useState<{ name: string; targetAmount: string; targetDate: Date | null }>({ name: '', targetAmount: '', targetDate: null });
    const [paywallVisible, setPaywallVisible] = useState(false);
    // What surfaced the shared paywall ('atlas_limit' | 'conversation_limit' |
    // 'solon_call' | 'value_moment'). Drives both the paywall_viewed trigger and
    // the warm copy variant (value_moment → "Want this every day?").
    const [paywallTrigger, setPaywallTrigger] = useState<string | undefined>(undefined);
    // Atlas free-tier UI state
    const [atlasIntroVisible, setAtlasIntroVisible] = useState(false);
    // True once the entitlement read has decided whether the intro shows (or failed).
    const [atlasIntroChecked, setAtlasIntroChecked] = useState(false);
    const [atlasRemaining, setAtlasRemaining] = useState(FREE_ATLAS_LIMIT);
    const [atlasResetAt, setAtlasResetAt] = useState<Date | null>(null);
    // null = not yet resolved; false = free user; true = Pro.
    // The hard-block banner must NOT render until this is resolved (not null).
    const [isPro, setIsPro] = useState<boolean | null>(null);
    // Atlas Nearby — device-persisted toggle (atlas persona only; Pro, or a
    // free user's one free try — see nearbyActive below).
    const [nearbyEnabled, setNearbyEnabled] = useState(false);
    // A REF TWIN of nearbyEnabled, for the same reason as halalOnlyRef below:
    // executeSend is captured by the sendMessage useCallback (whose deps omit
    // nearbyEnabled), so the state read there goes stale — "type message → tap
    // pin → send" ran a closure where nearbyEnabled was still false, sent no
    // coords, and the server could only reply "tap the location pin" while the
    // pin sat there lit. State stays for rendering; sends read the ref.
    const nearbyEnabledRef = useRef(false);
    const [nearbyRequesting, setNearbyRequesting] = useState(false);
    // A free user gets ONE free Nearby search (lib/freeTries.ts). While it is
    // left, their pin works like Pro's; once spent (or unknown: null tries),
    // the pin is locked and opens the paywall, exactly as before.
    const { tries: freeTries, loading: freeTriesLoading, refresh: refreshFreeTries, markSpent: markFreeTrySpent } = useFreeTries(persona === 'atlas' && isPro === false);
    const nearbyFreeTry = isPro === false && (freeTries?.nearby ?? 0) > 0;
    // A free user turns the pin on themselves, in this screen. The saved
    // toggle is per device (a Pro period, another account), so on its own it
    // never sends a free user's location or spends their try.
    const [freeNearbyOptIn, setFreeNearbyOptIn] = useState(false);
    const nearbyFreeLive = nearbyFreeTry && freeNearbyOptIn;
    // Ref twin for executeSend, same reason as nearbyEnabledRef above.
    const nearbyFreeTryRef = useRef(false);
    nearbyFreeTryRef.current = nearbyFreeLive;
    // Nearby is only live for Pro or a free try the user switched on here.
    const nearbyActive = nearbyEnabled && (isPro === true || nearbyFreeLive);
    const showNearbyTryPill = isPro === false && freeTries?.nearby === 1;
    // Halal-only food search preference (profiles.dietary_halal). A REF, not
    // state: executeSend is captured by the sendMessage useCallback, so state
    // read there can go stale — the first search right after opting in would
    // send halalOnly=false. Nothing renders from it. Refetched on focus so a
    // Profile toggle applies without a remount.
    const halalOnlyRef = useRef(false);
    // ── "Roast Me" ─────────────────────────────────────────────────────────────
    // A REF, not state, for exactly the same reason as halalOnlyRef: executeSend
    // is captured by the sendMessage useCallback, so state read there can be one
    // render stale — and a roast that silently sends as a normal turn is the
    // whole feature failing. Set immediately before the seeded send and consumed
    // (reset to false) on the first line of executeSend, so it can never leak
    // into the user's NEXT message.
    const roastModeRef = useRef(false);
    // Seed text of a roast whose auto-send hasn't fired yet. The roast flag is
    // armed in the SAME tick as that send (see the auto-ask effect); arming it
    // when the seed is queued leaked it into the user's next manual message
    // whenever the auto-send never fired (composer edited, context still null).
    const pendingRoastSeedRef = useRef<string | null>(null);
    // One-shot guard for the ?roast=1 deep link.
    const roastFiredRef = useRef(false);
    const [roastPreparing, setRoastPreparing] = useState(false);
    // Synchronous twin of roastPreparing: the state value is captured in
    // handleRoast's closure, so a double-tap re-entered and created a SECOND
    // conversation before the first render landed.
    const roastPreparingRef = useRef(false);
    // Heat of the roast currently going out. A ref for the SAME reason as
    // roastModeRef (executeSend reads it from a captured closure), and read only
    // when roastModeRef said this turn is a roast, so a stale value can never
    // colour a normal message.
    const roastLevelRef = useRef<RoastLevel>(DEFAULT_ROAST_LEVEL);
    // Heat of a roast whose auto-send hasn't fired yet — armed onto
    // roastLevelRef in the same tick as the send, exactly like the roast flag.
    const pendingRoastLevelRef = useRef<RoastLevel | null>(null);
    // RoastHeatSheet ("how hard?") — shown before the roast, never after a gate
    // would have blocked it. The ref twin guards re-entry from a second tap in
    // the same tick, since roastPreparing is released while the sheet is up.
    const [heatSheetVisible, setHeatSheetVisible] = useState(false);
    const heatSheetVisibleRef = useRef(false);
    const [heatSheetInitialLevel, setHeatSheetInitialLevel] = useState<RoastLevel>(DEFAULT_ROAST_LEVEL);
    // ── Solon characters ──────────────────────────────────────────────────────
    // profiles.solon_character — one shared copy with the call screen and the
    // Profile row. The SERVER reads the column itself (gemini-proxy for the
    // prompt, tts-stream for the voice), so the only client obligation is that
    // the write has landed before the next turn goes out; see handleHeatConfirm.
    const { character: solonCharacter, setCharacter: setSolonCharacter } = useSolonCharacter(user?.id);
    // Solon's style (Gentle / Balanced / Roast me) — the same shared copy as the
    // dashboard card and the Profile row. Set from the segments in the sheet
    // below; only 'roast' (Roast me) gets a 🔥 on the header chip — a legacy
    // stored 'direct' is blunt but never insulting, so it gets none.
    const { level: coachLevel, setLevel: setCoachLevel } = useCoachIntensity(user?.id);
    const { on: solonSwearing, saving: solonSwearingSaving, setOn: setSolonSwearing } = useSolonSwearing(user?.id);
    // The roast sheet is presentational, so it edits this pending copy and the
    // commit happens on confirm — a dismissed sheet must change nothing.
    const [pendingCharacter, setPendingCharacter] = useState<SolonCharacter>(solonCharacter);
    const [characterSheetVisible, setCharacterSheetVisible] = useState(false);
    // Assistant message ids whose reply came out of a roast turn. `roast` is
    // also stamped onto the appended Message, but that field is client-only and
    // is lost the moment the thread is re-read from the DB — this ref is the
    // per-session record the share affordance checks.
    const roastReplyIdsRef = useRef<Set<string>>(new Set());
    // The reply currently being shared (null = sheet closed).
    const [sharePayload, setSharePayload] = useState<
        { text: string; verdict: 'go' | 'wait' | 'skip' | null; kind: 'roast' | 'verdict'; character: SolonCharacter } | null
    >(null);

    // Keep the pending pick in step with the stored value: the hook loads async,
    // so a sheet opened before the load would otherwise commit the default.
    useEffect(() => { setPendingCharacter(solonCharacter); }, [solonCharacter]);
    // ── Atlas Check-ins ───────────────────────────────────────────────────────
    // The check-in currently being interviewed about: Atlas asked "what do you
    // pick up at X?", so the NEXT thing the user does (a typed message or a
    // scanned receipt) is the answer to that question rather than a chat turn.
    // Null = normal chat, which is also the state after advice or a gate.
    const [activeCheckin, setActiveCheckin] = useState<AtlasCheckin | null>(null);
    // A REF TWIN of activeCheckin, for exactly the reason documented on
    // halalOnlyRef/roastModeRef: sendMessage is a useCallback whose deps omit
    // it, so the state read from that closure can be one render stale — and a
    // stale read here sends the user's ANSWER to Gemini as an ordinary chat
    // turn (spending a free-tier message) instead of into the check-in flow.
    const activeCheckinRef = useRef<AtlasCheckin | null>(null);
    // The LAST ?checkin= id captured from the URL. Latching per id rather than
    // per mount matters because a second check-in can be delivered to a screen
    // that is already mounted (a push tapped while Atlas is open): a per-mount
    // boolean would silently swallow it, and today that only appears to work
    // because router.push stacks a fresh screen — leaving a duplicate Atlas
    // chat behind, which is its own bug.
    const capturedCheckinIdRef = useRef<string | null>(null);
    // The check-in still owed an opener. Survives the param being cleared from
    // the URL, so the seeding effect can re-open the same row if the bubble it
    // appended gets wiped by the conversation auto-resume. Cleared when the
    // check-in is answered, dismissed, unusable, or explicitly abandoned.
    const pendingCheckinIdRef = useRef<string | null>(null);
    // Re-entry guard + FAILED-attempt cap for the seeding effect (it can legally
    // run more than once, so it needs both). Only failures count against the
    // cap: the success paths all block re-entry on their own (armed interview /
    // cleared pending id), so a retry budget spent on successes would just cut
    // recovery short after a couple of dropped connections.
    const checkinSeedingRef = useRef(false);
    const checkinSeedAttemptsRef = useRef(0);
    // Bumped whenever a NEW check-in id is captured, so an in-flight fetch for
    // the previous one can tell that it has been superseded and bail instead of
    // arming the wrong interview.
    const checkinSeedGenRef = useRef(0);
    // "Couldn't load that check-in" is said once per check-in, not once per
    // retry — the effect re-runs on every context/focus tick.
    const checkinLoadErrorShownRef = useRef(false);
    // The answer the Pro gate refused, held so a conversion can resume it.
    const pendingCheckinGateRef = useRef<
        { checkin: AtlasCheckin; items: CheckinItem[]; source: 'text' | 'receipt' } | null
    >(null);
    // checkin_opened is a funnel event: fire it once per row, not once per
    // re-seed after a wipe.
    const checkinOpenedTrackedRef = useRef<string | null>(null);
    // Consecutive advice failures for the ACTIVE check-in. Two in a row and the
    // interview releases the composer rather than trapping the user in a retry
    // loop; reset whenever a new check-in is armed or advice succeeds.
    const checkinFailuresRef = useRef(0);

    /**
     * Arm / disarm the check-in interview, keeping the ref twin in lockstep.
     * Declared HERE, above the conversation-reset effects that call it, because
     * a useCallback referenced from an effect's dep array further up the
     * component would be read before its initializer runs (TDZ).
     */
    const setInterviewCheckin = useCallback((row: AtlasCheckin | null) => {
        activeCheckinRef.current = row;
        setActiveCheckin(row);
        if (row) checkinFailuresRef.current = 0;
    }, []);

    /** Abandon the check-in entirely — nothing left pending, nothing armed. */
    const endCheckinInterview = useCallback(() => {
        pendingCheckinIdRef.current = null;
        activeCheckinRef.current = null;
        setActiveCheckin(null);
        checkinFailuresRef.current = 0;
    }, []);
    // Which entry point is waiting on the sheet, so onConfirm resumes the right
    // flow (only 'chat_chip' skips the new-conversation step).
    const heatSheetSourceRef = useRef<RoastSource | null>(null);
    // Measured target for the one-time chat-history coach-mark.
    const menuButtonRef = useRef<RNView>(null);
    const [historyCoachActive, setHistoryCoachActive] = useState(false);
    // Measured target for the one-time persona-switcher coach-mark (the
    // ATLAS/SOLON header pill — tappable, but nothing said so).
    const personaPillRef = useRef<RNView>(null);
    const [personaCoachActive, setPersonaCoachActive] = useState(false);

    // Load the persisted Atlas Nearby toggle once on mount (atlas persona only).
    useEffect(() => {
        if (persona !== 'atlas') return;
        (async () => {
            try {
                const saved = await AsyncStorage.getItem(ATLAS_NEARBY_ENABLED_KEY);
                if (saved === 'true') {
                    setNearbyEnabled(true);
                    nearbyEnabledRef.current = true;
                    // Warm the OS cache without prompting from a mount.
                    if (await hasLocationPermission()) void getNearbyCoords();
                }
            } catch { /* non-fatal — default off */ }
        })();
    }, [persona]);

    // The free Nearby try is gone: turn Nearby off everywhere (state, ref and
    // the saved toggle), so the pin locks and the next tap opens the paywall.
    const endNearbyFreeTry = useCallback(() => {
        nearbyFreeTryRef.current = false;
        setFreeNearbyOptIn(false);
        nearbyEnabledRef.current = false;
        setNearbyEnabled(false);
        AsyncStorage.setItem(ATLAS_NEARBY_ENABLED_KEY, 'false').catch(() => { /* non-fatal */ });
    }, []);
    // Same when a re-read says this free user has no Nearby try left.
    useEffect(() => {
        if (isPro === false && freeTries?.nearby === 0 && nearbyEnabled) endNearbyFreeTry();
    }, [isPro, freeTries?.nearby, nearbyEnabled, endNearbyFreeTry]);

    // Load the halal-only preference on focus — covers both first mount and
    // returning from the Profile toggle.
    useFocusEffect(
        useCallback(() => {
            if (!user?.id) return;
            let cancelled = false;
            void fetchHalalPreference(user.id).then((value) => {
                if (!cancelled && value != null) halalOnlyRef.current = value;
            });
            return () => { cancelled = true; };
        }, [user?.id]),
    );

    // Affordability engine — keyed by assistant message id so async product
    // discovery can settle independently without re-rendering the whole list.
    const [affordabilityById, setAffordabilityById] = useState<Record<string, {
        result: AffordabilityResult;
        itemLabel: string | null;
        // Product discovery settles AFTER the card mounts, so its state lives on
        // the entry: 'loading' first, then the result (offers / empty / error /
        // rate_limited …). Undefined = no shopping section for this card.
        shopping?: ShoppingCardState;
        // The EXACT evaluateAffordability input that produced `result`, kept so
        // every offer's impact is scored against the same figures as the card
        // (null = finances unknown → impact 'unknown', never 'safe').
        affordabilityInput: AffordabilityInput | null;
        // What was searched, and which fallback named the item (analytics only).
        shoppingRequest: ShoppingRequestV1 | null;
        querySource: 'item_query' | 'item_label' | 'default';
        region: string;
    }>>({});
    // Latest shopping-search revision per message id. A reply whose revision is
    // no longer the latest (a retry started, or a newer search) is ignored.
    const shoppingRevisionRef = useRef<Record<string, number>>({});
    // Message ids whose product-discovery fetch is still in flight — drives the
    // AffordabilitySearching placeholder (orb + skeleton rows) until the
    // AffordabilityCard resolves.
    const [affSearchingIds, setAffSearchingIds] = useState<Set<string>>(() => new Set());

    // Run (or re-run) the shopping search for one affordability card. Publishes
    // 'loading' first, then the result; a reply that is no longer the latest
    // revision for this message — or that lands after the screen is gone or the
    // account changed — is ignored, so a late answer can never overwrite a
    // newer search.
    const runShoppingSearch = useCallback(async (
        messageId: string,
        p: {
            request: ShoppingRequestV1;
            affordabilityInput: AffordabilityInput | null;
            result: AffordabilityResult;
            region: string;
            querySource: 'item_query' | 'item_label' | 'default';
        },
    ) => {
        // Shop search is tap-only: this old card must never start one by itself.
        if (FEATURE_FLAGS.shoppingSearchV1) return;
        const revision = (shoppingRevisionRef.current[messageId] ?? 0) + 1;
        shoppingRevisionRef.current[messageId] = revision;
        const requestKey = `${messageId}:${revision}`;
        const accountId = signedInUserIdRef.current;
        const patch = (shopping: ShoppingCardState | undefined) =>
            setAffordabilityById(prev => {
                const entry = prev[messageId];
                return entry ? { ...prev, [messageId]: { ...entry, shopping } } : prev;
            });

        patch(emptyShoppingState('loading', p.request));
        const { requestKey: echoed, state } = await getShoppingSuggestions({
            request: p.request,
            affordabilityInput: p.affordabilityInput,
            greenCeiling: p.result.greenCeiling,
            amberCeiling: p.result.amberCeiling,
            region: p.region,
            requestKey,
        });
        const verdict = classifyShoppingReply({
            mounted: isMountedRef.current,
            latestRevision: shoppingRevisionRef.current[messageId],
            revision,
            echoedKey: echoed,
            requestKey,
            startedAccountId: accountId,
            currentAccountId: signedInUserIdRef.current,
        });
        if (verdict === 'ignore') return;
        if (verdict === 'fail') {
            // Cannot be applied but the card is still on screen: never leave it loading.
            patch(emptyShoppingState('error', p.request));
            return;
        }

        // A switched-off feature shows nothing, not an error.
        patch(state.status === 'disabled' ? undefined : state);
        if (state.offers.length + state.unconfirmedDelivery.length > 0) {
            try {
                Analytics.productDiscoveryView({
                    query_source: p.querySource,
                    count: state.offers.length + state.unconfirmedDelivery.length,
                });
            } catch { /* best-effort */ }
        }
    }, []);

    // The LIVE verdict card (affordability_result.v1) has its own, tap-started
    // shopping search: state per message id, empty until the user taps
    // "Find options". It never runs by itself (a search costs money and quota).
    const [resultShoppingById, setResultShoppingById] = useState<Record<string, ShoppingCardState>>({});
    // Same-frame double-tap latch: ids whose search is in flight.
    const resultShoppingInFlightRef = useRef<Set<string>>(new Set());
    // The server's kill switch answered 'disabled': stop offering "Find options" on the other
    // cards for the rest of this session (the card that was tapped keeps a plain line instead).
    const [shoppingSwitchedOff, setShoppingSwitchedOff] = useState(false);
    // Each verdict's money figures when first shown: once they move, its ceiling is out of date.
    const verdictMoneyRef = useRef<Record<string, string>>({});
    // Latest connectivity for the callbacks below, which are created once.
    const isOnlineRef = useRef(isOnline);
    isOnlineRef.current = isOnline;

    // Start (or retry) the search for one verdict card. Same stale-reply guard as
    // runShoppingSearch: only the latest revision for the message, on a mounted
    // screen, for the same account, may publish. Offers are scored from the
    // server's own numbers on the card (impactFromResult), never a model.
    const runResultShoppingSearch = useCallback(async (
        messageId: string,
        request: ShoppingRequestV1,
        result: AffordabilityResultV1,
        isRetry = false,
    ) => {
        if (resultShoppingInFlightRef.current.has(messageId)) return;
        resultShoppingInFlightRef.current.add(messageId);
        const revision = (shoppingRevisionRef.current[messageId] ?? 0) + 1;
        shoppingRevisionRef.current[messageId] = revision;
        const requestKey = `${messageId}:${revision}`;
        const accountId = signedInUserIdRef.current;
        const startedAt = Date.now();
        const publish = (state: ShoppingCardState | undefined) =>
            setResultShoppingById(prev => {
                if (state) return { ...prev, [messageId]: state };
                const { [messageId]: _dropped, ...rest } = prev;
                return rest;
            });
        // Status, duration and counts only: never the query, the cap, a balance or chat text.
        const report = (state: ShoppingCardState) => {
            try {
                Analytics.shoppingSearchResult({
                    status: state.status === 'loading' ? 'error' : state.status,
                    elapsed_ms: Date.now() - startedAt,
                    offers: state.offers.length,
                    unconfirmed: state.unconfirmedDelivery.length,
                    retry: isRetry,
                });
            } catch { /* best-effort */ }
        };

        try {
            // No connection: say so and spend nothing. The verdict above stays usable.
            if (!isOnlineRef.current) {
                const offline = emptyShoppingState('offline', request, 'shopping_search');
                publish(offline);
                report(offline);
                return;
            }

            publish(emptyShoppingState('loading', request, 'shopping_search'));
            const { requestKey: echoed, state } = await getShoppingSuggestions({
                request,
                impactForTotal: (total) => impactFromResult(total, result),
                shoppingSearchOnly: true,
                requestKey,
            });
            const verdict = classifyShoppingReply({
                mounted: isMountedRef.current,
                latestRevision: shoppingRevisionRef.current[messageId],
                revision,
                echoedKey: echoed,
                requestKey,
                startedAccountId: accountId,
                currentAccountId: signedInUserIdRef.current,
            });
            if (verdict === 'ignore') return;
            if (verdict === 'fail') {
                // The reply cannot be applied but this message is still on screen: end the
                // spinner with a Try again state.
                const failed = emptyShoppingState('error', request, 'shopping_search');
                publish(failed);
                report(failed);
                return;
            }

            // Switched off server-side: a plain line on this card, and no button on the others.
            if (state.status === 'disabled') setShoppingSwitchedOff(true);
            publish(state);
            report(state);
            if (state.offers.length + state.unconfirmedDelivery.length > 0) {
                try {
                    Analytics.productDiscoveryView({
                        query_source: 'item_label',
                        count: state.offers.length + state.unconfirmedDelivery.length,
                    });
                } catch { /* best-effort */ }
            }
        } finally {
            resultShoppingInFlightRef.current.delete(messageId);
        }
    }, []);

    // Growth plan #7 — a free Solon voice call is available (free user, first 7
    // days, not yet used). Drives the celebratory banner + ungates the Phone button.
    const [solonFreeCallAvailable, setSolonFreeCallAvailable] = useState(false);
    // Fire the `solon_free_call_offered` funnel event once per mount.
    const solonOfferedRef = useRef(false);
    // The question a free user tried to send after their free chats ran out.
    // The composer is hidden while locked, so it is shown above the Pro panel
    // and sent as soon as they go Pro (or handed back when the window resets).
    const [heldQuestion, setHeldQuestion] = useState<string | null>(null);
    // The held question we auto-sent on going Pro (guards a double send).
    const heldAutoSentRef = useRef<string | null>(null);
    // The sheet's button opens THIS screen's paywall: its onSubscribe flips
    // isPro and lifts the quota lock here, which the root paywall would not.
    const proSheet = useProUpsellSheet({
        onUpgrade: (trigger) => {
            setPaywallTrigger(trigger);
            setPaywallVisible(true);
        },
    });
    const openProSheet = proSheet.open;
    const proSheetVisible = proSheet.visible;
    // Unit A1 — synchronous double-send guard. `sending` state doesn't flip true
    // until after two awaits inside executeSend, leaving a window where a fast
    // double-tap (or the auto-ask effect racing a manual tap) fires two sends.
    // This ref flips synchronously on the very first line of sendMessage.
    const isSendingRef = useRef(false);
    // Unit A2 — bumped every time loadMessages runs (which happens on every
    // currentConversationId change). Also used by A3/executeSend as a cheap
    // "has the visible thread changed since I started" generation check.
    const loadGenRef = useRef(0);
    // Set by executeSend the moment it adopts the conversation it just created
    // for the user's first message. That thread's bubbles are already on screen,
    // so the A2 "wipe on conversation change" must not run for it.
    const adoptedConversationIdRef = useRef<string | null>(null);
    // Same id, consumed by loadMessages instead of the A2 effect (which clears
    // the adopted ref first): the history fetch for that one adoption is skipped,
    // because the on-screen thread is already the conversation's full content.
    // A late fetch could otherwise merge a question the user has since retried
    // back in beside its replacement.
    const skipReloadConversationIdRef = useRef<string | null>(null);
    // CLIENT-ONLY message fields (roast CTA flag, action proposal, this
    // session's structured reply) keyed by message id. These never persist to
    // chat_history, so any DB reload — including the one triggered when
    // executeSend's finally commits a newly created conversation id — would
    // silently strip them from the on-screen objects. Every path that sets
    // messages from DB rows re-applies this map.
    const clientMetaRef = useRef<Map<string, {
        roast?: boolean;
        actionProposal?: ActionProposal | null;
        structured?: AtlasResponse | null;
    }>>(new Map());
    /**
     * Hard cap on that map. It is keyed by message id and nothing ever deletes
     * from it, so a long-lived thread would grow one full envelope per turn for
     * the life of the screen. Only rows still on screen can be re-decorated
     * after a reload, and the reveal window is far shorter than 50 turns.
     */
    const trimClientMeta = useCallback(() => {
        const map = clientMetaRef.current;
        const overflow = map.size - MAX_CLIENT_META_ENTRIES;
        if (overflow <= 0) return;
        // Map iterates in insertion order — the first keys are the oldest turns.
        for (const key of Array.from(map.keys()).slice(0, overflow)) map.delete(key);
    }, []);
    /**
     * Assistant messages that should render through RevealText's word-by-word
     * path. Only replies that landed during THIS screen session are added, so
     * scrolling back through history never re-cascades an old message.
     *
     * Ids are never removed: membership decides which renderer a row uses, not
     * whether it is mid-animation. Dropping an id after the animation finished
     * would swap a settled row from the word-split tree back to a single Text
     * and reflow it for no reason.
     */
    const revealIdsRef = useRef<Set<string>>(new Set());
    /**
     * id + name for the user's owned AND joined-shared goals.
     *
     * Kept OUT of the AI context object on purpose — `context.goals` is
     * deliberately id-free so row UUIDs never ride into a prompt payload. But
     * an action proposal names a goal, and writing to it needs its id, so the
     * ids live here and are resolved locally by exact name.
     */
    const [goalRefs, setGoalRefs] = useState<ProposalGoalRef[]>([]);
    // Read by the send path (a stale closure there) to resolve a contribution card's goal.
    const goalRefsRef = useRef<ProposalGoalRef[]>([]);
    useEffect(() => { goalRefsRef.current = goalRefs; }, [goalRefs]);
    // The wallet currency, read by the card rebuild below without making every
    // loader depend on the context object.
    const restoreCurrencyRef = useRef<string | null>(null);
    const restoreCurrency = context?.currencyCode ?? userCurrencyCode ?? null;
    useEffect(() => { restoreCurrencyRef.current = restoreCurrency; }, [restoreCurrency]);
    const applyClientMeta = useCallback((m: Message): Message => {
        const meta = clientMetaRef.current.get(m.id);
        const decorated = meta ? { ...m, ...meta } : m;
        // Solon: a stored reply that carried a card gets it back on reopen.
        if (persona !== 'solon' || decorated.actionProposal) return decorated;
        const restored = restoredSolonProposal(decorated, restoreCurrencyRef.current);
        return restored ? { ...decorated, actionProposal: restored, restoredCard: true } : decorated;
    }, [persona]);
    // Unit A3 — mirrors currentConversationId so executeSend (a plain async
    // function, not itself reactive) can read the *latest* value instead of
    // whatever was captured in its closure at call time.
    const currentConversationIdRef = useRef<string | null>(null);

    const hasFetchedOpener = useRef(false);
    // When the user explicitly opens a specific conversation (drawer pick, or a
    // future conversation deep-link), set this so the "new chat if stale" logic
    // in loadConversations never overrides their choice. Reset per persona.
    const explicitConversationRef = useRef(false);


    const handleCreateSinkingFund = (simData: NonNullable<AtlasResponse['simulation_data']>) => {
        // Calculate a realistic target date from monthly_requirement and impact_amount
        let targetDate: Date | null = null;
        if (simData.monthly_requirement > 0 && simData.impact_amount > 0) {
            const monthsNeeded = Math.ceil(simData.impact_amount / simData.monthly_requirement);
            const date = new Date();
            date.setMonth(date.getMonth() + monthsNeeded);
            targetDate = date;
        }
        setGoalData({
            name: simData.fund_name || 'AI Suggested Goal',
            targetAmount: String(simData.impact_amount || simData.monthly_requirement || 0),
            targetDate,
        });
        bottomSheetRef.current?.expand();
    };

    // Affordability RED → "Start a Save Plan": prefill + open the same goal sheet
    // the simulation flow uses (stays in chat — no navigation away). Target date is
    // derived from the save plan's weeks so the goal sheet shows a realistic horizon.
    // "Refine search": drop a short, EDITABLE request into the composer. It is
    // never sent automatically. The template is translated first, then filled
    // (template literals never translate).
    const handleRefineSearch = (request: ShoppingRequestV1) => {
        // The shopping text's own limit format: whole amounts read "£50", bidi-isolated.
        const tpl = refineTemplateFor(request, (n) => formatLimit(Math.round(n * currencyMinorUnitFactor(request.currency)), request.currency));
        setInputText(fillTokens(translateUiString(tpl.template), tpl.tokens));
        requestAnimationFrame(() => composerRef.current?.focus());
    };

    // Opening an offer: retailer name + impact kind only (never the query or any
    // amount), then the affiliate link when there is one, else the direct URL. Only a
    // validated https address is ever opened, and a browser that fails to open it is
    // swallowed: a tap must never crash the chat.
    const handleOfferPress = (offer: ShoppingCardOffer) => {
        const target = offerTargetUrl(offer);
        if (!target) return;
        try {
            Analytics.productCardTap({
                retailer: offer.merchant,
                fit_tag: offer.impact.kind,
                sponsored: false,
            });
            if (target === offer.affiliateUrl) Analytics.affiliateLinkClick({ retailer: offer.merchant });
        } catch { /* best-effort */ }
        void WebBrowser.openBrowserAsync(target).catch(() => undefined);
    };

    const handleCreateSavePlan = (result: AffordabilityResult, itemLabel: string | null) => {
        let targetDate: Date | null = null;
        const weeks = result.savePlan?.weeks ?? 0;
        if (weeks > 0) {
            const d = new Date();
            d.setDate(d.getDate() + weeks * 7);
            targetDate = d;
        }
        const label = itemLabel ? itemLabel.replace(/^an?\s+/i, '') : translateUiString('this purchase');
        setGoalData({
            name: `${translateUiString('Save for')} ${label}`.trim(),
            targetAmount: String(result.price ?? 0),
            targetDate,
        });
        bottomSheetRef.current?.expand();
    };

    // Fetch financial context — called on focus and after mutations (e.g. adding a pot)
    // Implementation. `gen` is the generation this call belongs to: every
    // state write below goes through live(), so a result from an older call (or
    // from another user / persona / language) can never land after a newer one.
    const fetchContextImpl = useCallback(async (gen: number) => {
                if (!userId) return;
                const request = await captureLanguageRequest();
                const live = () => {
                    if (gen !== contextGenRef.current || !isMountedRef.current) return false;
                    try { assertLanguageRequestCurrent(request); } catch { return false; }
                    return request.accountId === userId;
                };
                const assertCurrentContext = () => {
                    if (!live()) {
                        const error = new Error('Context belongs to a superseded session');
                        error.name = 'AbortError';
                        throw error;
                    }
                };
                if (!live()) return;
                setContextError(false);

                // Entitlement resolves independently of the context queries and
                // gates visible chrome (the Nearby pin's lock). Run it
                // concurrently — sequenced after the context fetch it left
                // isPro === null for the whole load. Awaited at the end so
                // callers of fetchContext still see a resolved entitlement.
                const proRefresh = (async () => {
                    try {
                        const { isPro: proStatus } = await getSubscriptionStatus({ forceSync: true });
                        assertCurrentContext();
                        setIsPro(proStatus);
                        const atlasStatus = await canUseAtlas();
                        assertCurrentContext();
                        setAtlasResetAt(atlasStatus.resetAt);
                        if (proStatus) {
                            // Pro user — unlimited, clear any banners
                            setAtlasRemaining(Infinity);
                        } else {
                            // Not Pro — enforce limits and reset UI
                            const remaining = Math.max(0, atlasStatus.limit - atlasStatus.used);
                            setAtlasRemaining(remaining);
                            const introSeen = await AsyncStorage.getItem(`${ATLAS_INTRO_KEY}_${userId}`);
                            assertCurrentContext();
                            if (!introSeen) {
                                setAtlasIntroVisible(true);
                            }
                        }
                        // The intro question is answered either way: other first-run
                        // prompts (the Atlas memory popup) wait for this.
                        setAtlasIntroChecked(true);

                        // Growth plan #7 — is a free Solon call available? Only the
                        // Solon persona surfaces the call button + banner.
                        if (persona === 'solon') {
                            const solon = await canUseSolonCall();
                            assertCurrentContext();
                            const offer = solon.allowed && solon.isFreeCall;
                            setSolonFreeCallAvailable(offer);
                            if (offer && !solonOfferedRef.current) {
                                solonOfferedRef.current = true;
                                try { Analytics.solonFreeCallOffered(); } catch {}
                            }
                        } else {
                            setSolonFreeCallAvailable(false);
                        }
                    } catch { /* non-fatal */ }
                    // A failed entitlement read must not hold the popup back forever.
                    try { assertCurrentContext(); } catch { return; }
                    setAtlasIntroChecked(true);
                })();

                try {
                    const historyStart = new Date();
                    historyStart.setMonth(historyStart.getMonth() - 2, 1);
                    historyStart.setHours(0, 0, 0, 0);
                    const enrichment = Promise.all([
                        fetchCashflowForChatContext(userId),
                        fetchNetWorthForChatContext(userId),
                        supabase.from('transactions')
                            .select('amount, category, created_at, merchant, description, currency_code, bank_account_id, exclude_from_budget')
                            .eq('user_id', userId).lt('amount', 0).gte('created_at', historyStart.toISOString()),
                    ]);
                    // Fetch all data in parallel
                    const fourteenDaysAgo = new Date();
                    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
                    const [profileRes, potsRes, goalsRes, obligationsRes, subsRes, cardsRes, alertsRes, cashAccountsRes, debitCardsRes, debtPotsRes] = await Promise.all([
                        supabase
                            .from('profiles')
                            .select('monthly_income, monthly_budget, manual_wallet_balance, wallet_balance, currency_symbol, currency_code, region, full_name, nickname, pay_day, next_payday, working_days_only, pay_frequency, stretch_horizon_days, income_mode')
                            .eq('id', userId)
                            .single(),
                        supabase
                            .from('pots')
                            .select('name, amount_locked')
                            .eq('user_id', userId)
                            .neq('goal_type', 'debt_payoff'),
                        // Owned + joined-shared goals (see lib/aiGoalsFetch) — same
                        // fetch as the voice-call context (lib/atlasContext.ts) so
                        // text-Atlas and voice-Solon never disagree on the goal list.
                        // .eq('user_id') alone would drop shared goals the user
                        // contributes to but doesn't own.
                        // `id` is fetched for the LOCAL goal index only (action
                        // proposals resolve a goal name to a row); it is stripped
                        // before the goals reach the AI context below.
                        // `priority` is optional (a client can reach a DB that
                        // predates the column) and `is_shared` decides whether
                        // it is read from the goal row or the viewer's prefs.
                        fetchGoalsForAiContext<{ id: string; user_id: string; name: string; target_amount: number; current_amount: number; target_date: string | null; is_shared?: boolean | null; priority?: string | null; currency_code?: string | null }>(
                            userId,
                            'id, user_id, name, target_amount, current_amount, target_date, is_shared',
                            ['priority', 'currency_code'],
                        ),
                        supabase
                            .from('obligations')
                            .select('name, total_amount, next_due_date, frequency')
                            .eq('user_id', userId)
                            .eq('is_active', true)
                            .order('next_due_date', { ascending: true }),
                        supabase
                            .from('subscriptions')
                            .select('merchant, amount, cycle, currency_code')
                            .eq('user_id', userId)
                            .eq('is_active', true),
                        // Credit cards live in bank_accounts with account_type='CREDIT_CARD'.
                        // We only want non-hidden cards. balance_minor here is DEBT, not cash.
                        // Full per-card detail is forwarded to Atlas so it can answer
                        // single-card questions ("what's on my Amex?", "due date on
                        // my Visa?") rather than only see aggregates.
                        supabase
                            .from('bank_accounts')
                            .select('id, account_name, card_name, card_network, account_number_last4, is_manual, currency, balance_minor, credit_limit_minor, available_credit_minor, payment_due_date, minimum_payment_minor, last_statement_balance_minor, last_statement_date, apr')
                            .eq('user_id', userId)
                            .eq('account_type', 'CREDIT_CARD')
                            .eq('is_hidden', false),
                        // Active smart card alerts — undismissed, last 14d.
                        // Populated by `notify-card-alerts`. Atlas uses these
                        // to open with the most critical one.
                        supabase
                            .from('card_alerts')
                            .select('alert_type, severity, title, body')
                            .eq('user_id', userId)
                            .is('dismissed_at', null)
                            .gte('created_at', fourteenDaysAgo.toISOString())
                            .order('created_at', { ascending: false }),
                        // Non-card cash accounts (current, savings, manual cash).
                        // balance_minor is CASH (positive = available). Hidden
                        // accounts are excluded so they don't bias Atlas's
                        // per-account answers. institution_name joins through
                        // bank_connections so Atlas can refer to "Monzo current
                        // account", "Chase savings", etc.
                        supabase
                            .from('bank_accounts')
                            .select('id, account_name, account_type, account_number_last4, is_manual, currency, balance_minor, overdraft_minor, apr, bank_connections(institution_name)')
                            .eq('user_id', userId)
                            .neq('account_type', 'CREDIT_CARD')
                            .neq('account_type', 'DEBIT_CARD')
                            .eq('is_hidden', false),
                        // Debit cards live in bank_accounts with account_type='DEBIT_CARD'.
                        // Currently only manual; TrueLayer Open Banking surfaces the
                        // underlying account, not a debit-card row. balance_minor here
                        // is CASH (positive = available). Atlas treats this list
                        // separately from cash_accounts so it can answer
                        // "how much is on my Halifax debit?" precisely.
                        supabase
                            .from('bank_accounts')
                            .select('id, account_name, card_name, card_network, account_number_last4, is_manual, currency, balance_minor, available_balance_minor, bank_connections(institution_name)')
                            .eq('user_id', userId)
                            .eq('account_type', 'DEBIT_CARD')
                            .eq('is_hidden', false),
                        // Debt pots — the pots query above deliberately EXCLUDES
                        // goal_type='debt_payoff' (a debt is not money saved), so
                        // they need their own read. Same query as the voice-call
                        // context (lib/atlasContext.ts) so text-Atlas and
                        // voice-Solon never disagree on the debt list.
                        supabase
                            .from('pots')
                            .select('id, name, amount_locked, interest_rate, minimum_payment, strategy')
                            .eq('user_id', userId)
                            .eq('goal_type', 'debt_payoff'),
                    ]);

                    const profile = profileRes.data;
                    // A supported code wins, else a unique symbol; otherwise the
                    // currency stays unknown ('' / ''), never '$' or USD, so the
                    // server resolves the profile itself (lib/atlasContext.ts).
                    const homeCurrency = resolveCurrencyPair(profile?.currency_symbol, profile?.currency_code);
                    const pots = potsRes.data;
                    const goals = goalsRes; // fetchGoalsForAiContext returns rows directly
                    assertCurrentContext();
                    setGoalRefs(
                        (goals ?? [])
                            .filter(g => typeof g.id === 'string' && typeof g.name === 'string')
                            .map(g => ({ id: g.id, name: g.name })),
                    );
                    const obligations = obligationsRes.data;
                    const subscriptions = subsRes.data ?? [];
                    const cards = (cardsRes.data ?? []) as {
                        id: string;
                        account_name: string | null;
                        card_name: string | null;
                        card_network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
                        account_number_last4: string | null;
                        is_manual: boolean | null;
                        currency: string;
                        balance_minor: number | null;
                        credit_limit_minor: number | null;
                        available_credit_minor: number | null;
                        payment_due_date: string | null;
                        minimum_payment_minor: number | null;
                        last_statement_balance_minor: number | null;
                        last_statement_date: string | null;
                        apr: number | null;
                    }[];
                    // Supabase types this join as an array even when the FK is
                    // 1:1, so accept both shapes and normalise to one object.
                    const cashAccountRows = (cashAccountsRes.data ?? []) as unknown as {
                        id: string;
                        account_name: string | null;
                        account_type: string | null;
                        account_number_last4: string | null;
                        is_manual: boolean | null;
                        currency: string;
                        balance_minor: number | null;
                        overdraft_minor: number | null;
                        apr: number | null;
                        bank_connections:
                            | { institution_name: string | null }
                            | { institution_name: string | null }[]
                            | null;
                    }[];
                    const debitCardRows = (debitCardsRes.data ?? []) as unknown as {
                        id: string;
                        account_name: string | null;
                        card_name: string | null;
                        card_network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
                        account_number_last4: string | null;
                        is_manual: boolean | null;
                        currency: string;
                        balance_minor: number | null;
                        available_balance_minor: number | null;
                        bank_connections:
                            | { institution_name: string | null }
                            | { institution_name: string | null }[]
                            | null;
                    }[];

                    // Filter + narrow card alerts to the discriminated-union type
                    // we forward to Atlas. Defensive against unexpected DB values.
                    const validAlertTypes: readonly FinancialContext['activeCardAlerts'][number]['alert_type'][] = [
                        'utilization',
                        'sub_price_increase',
                        'overdue_payment',
                    ];
                    const validSeverities: readonly FinancialContext['activeCardAlerts'][number]['severity'][] = [
                        'info',
                        'warning',
                        'critical',
                    ];
                    const rawAlerts = (alertsRes.data ?? []) as {
                        alert_type: string;
                        severity: string;
                        title: string;
                        body: string;
                    }[];
                    const activeCardAlerts: FinancialContext['activeCardAlerts'] = rawAlerts
                        .filter(a => validAlertTypes.includes(a.alert_type as FinancialContext['activeCardAlerts'][number]['alert_type']))
                        .filter(a => validSeverities.includes(a.severity as FinancialContext['activeCardAlerts'][number]['severity']))
                        .map(a => ({
                            alert_type: a.alert_type as FinancialContext['activeCardAlerts'][number]['alert_type'],
                            severity: a.severity as FinancialContext['activeCardAlerts'][number]['severity'],
                            title: a.title,
                            body: a.body,
                        }));

                    // Fetch spending. We need calendar-month spend for AI
                    // context ("you've spent X this month") AND pay-cycle
                    // spend for safe-to-spend math (which must spread the
                    // remaining budget across days-until-the-user's-next-payday).
                    const now = new Date();
                    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

                    // Shared loader (lib/safeToSpendInputs.ts): the SAME transactions
                    // (full column set), subscriptions (with merchant), visible bank
                    // accounts and goals the dashboard feeds the engine, so Atlas
                    // quotes exactly what the hero shows (audit 2026-09-29 B1).
                    // Fails closed like the dashboard: no inputs = no derived figure.
                    let stsInputs: LoadedSafeToSpendInputs | null = null;
                    try {
                        stsInputs = await loadSafeToSpendInputs(supabase, userId, { now });
                    } catch (stsError) {
                        if (__DEV__) console.warn('fetchContext: safe-to-spend inputs failed:', stsError);
                    }

                    // Internal transfers (Manual Stash / Goal) already reduce
                    // safe-to-spend via totalLocked / goalContributions — never
                    // double-count them as outbound spend.
                    // Foreign-currency linked-account rows can't be summed into a
                    // home-currency total (a €50 charge is NOT £50) — same exclusion
                    // as the dashboard and lib/atlasContext.ts so "spent this month"
                    // can never disagree between text-Atlas, voice-Solon, and the hero.
                    // The loader throws when ANY of its reads fails, so a null
                    // `stsInputs` means the month is UNKNOWN, not £0: `spentThisMonthKnown`
                    // carries that to the model payload (lib/atlasChatSpend.ts).
                    const homeCurrencyCode = (profile as { currency_code?: string })?.currency_code;
                    const { spent, known: spentThisMonthKnown } = chatMonthSpend(stsInputs, homeCurrencyCode, startOfMonth);
                    const totalLocked = pots?.reduce((sum, p) => sum + p.amount_locked, 0) ?? 0;
                    // Owned goals only: a shared goal's current_amount includes
                    // co-members' money — counting it would overstate what THIS
                    // user has put away.
                    const goalContributions = goals
                        ?.filter(g => g.user_id === userId)
                        .reduce((sum, g) => sum + g.current_amount, 0) ?? 0;

                    // Wallet balance — shared rule (see lib/wallet.ts).
                    const walletBalance = manualWalletFromProfile(profile);

                    // Irregular-income flags surfaced to Atlas for framing only.
                    const income = profile?.monthly_income ?? 0;
                    const isIrregularIncome = isIrregularFrequency((profile as any)?.pay_frequency);
                    const hasEstimate = hasIncomeEstimate(profile);
                    const stretchHorizonDays = resolveStretchEnd(profile as any, new Date()).daysLeft;
                    // How money actually reaches this user, so Atlas stops assuming a salary.
                    const rawIncomeMode = (profile as any)?.income_mode as IncomeMode | null | undefined;
                    const incomeMode = effectiveIncomeMode(rawIncomeMode);
                    const incomeModeNote = incomeModeAiContextLine(rawIncomeMode);

                    // Daily safe-to-spend — THE single source of truth
                    // (lib/safeToSpend.ts), identical to the dashboard
                    // (useDashboardData) and useChatContext so Atlas can never
                    // report a different figure than the dashboard.
                    const activeRunway = await loadActiveRunwayState(userId, true);
                    const derivedSafe = activeRunway || !stsInputs
                        ? null
                        : computeSafeToSpend(stsInputs, now);
                    const safeToSpend = activeRunway?.todaySafeToSpend ?? derivedSafe?.safeToSpend ?? 0;
                    // The loader failed (no derived figure, no runway): the 0 above is
                    // a placeholder for local UI, not "£0 left today". Carried as an
                    // explicit flag so nothing downstream mistakes it for a real zero.
                    const safeToSpendKnown = !!activeRunway || !!derivedSafe;
                    // What is left today is not a per-day rate: send the whole
                    // day's allowance too, so "before payday" counts full days.
                    const dailyAllowance = activeRunway?.dailyAllowance ?? derivedSafe?.dailyAllowance ?? null;
                    // The week the home hero headlines (a runway hero is per day: no week).
                    const safeToSpendWeek = weeklyAiFigures(derivedSafe?.weekly);
                    // Same opt-out the engine just honoured (it arrives through the
                    // shared loader); unknown (loader failed) reads as "reserve".
                    const reserveForTargets = stsInputs?.reserveForTargets !== false;
                    // The per-goal pace the ENGINE holds (after the cap, and limited to
                    // what the headline really loses when cash is short), so Atlas's
                    // days-to-goal matches the dashboard exactly like voice Solon's
                    // (lib/atlasContext.ts). Without it gemini_v2 falls back to each
                    // goal's uncapped legacy line.
                    const goalHoldPerDay = goalHoldPerDayForAtlas(derivedSafe, reserveForTargets);
                    // The viewer's accepted goal plans + checked capacity, so Atlas
                    // explains code-computed amounts instead of inventing them.
                    const goalPlans = await fetchGoalPlans(userId, (goals ?? []).map((g) => g.id));
                    const goalPlanFacts = goalPlanFactsForAtlas({
                        goals: goals ?? [],
                        plans: goalPlans,
                        stsInputs: activeRunway ? null : stsInputs,
                        homeCurrency: homeCurrencyCode || stsInputs?.homeCurrency || 'GBP',
                        todayKey: localDayKey(now),
                        now,
                    });
                    // Planned days, the room to plan today, the comeback and whether plans
                    // exist for this user, from the same engine result: one builder shared
                    // with voice (lib/atlasPlansContext.ts), so text and voice agree.
                    const plansContext = buildAtlasPlansContext({
                        result: derivedSafe,
                        inputs: stsInputs,
                        activeRunway: !!activeRunway,
                        now,
                        currencyCode: homeCurrencyCode,
                    });

                    // Upcoming obligations (due within 30 days)
                    const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);
                    const horizon = new Date(todayMidnight); horizon.setDate(horizon.getDate() + 30);

                    const obligationsList = (obligations ?? []).map(o => ({
                        name: o.name,
                        total_amount: Number(o.total_amount),
                        next_due_date: o.next_due_date,
                        frequency: o.frequency,
                    }));

                    const upcomingObs = obligationsList.filter(o => {
                        const due = new Date(o.next_due_date);
                        return due >= todayMidnight && due <= horizon;
                    });
                    const upcomingObsTotal = upcomingObs.reduce((sum, o) => sum + o.total_amount, 0);

                    // True safe-to-spend: what's left in the wallet after covering imminent bills
                    const trueSafeToSpend = activeRunway?.spendableRemaining ?? Math.max(0, walletBalance - upcomingObsTotal);

                    // Credit-card aggregates. balance_minor here is DEBT, not cash.
                    const totalCreditLimitMinor = cards.reduce(
                        (sum, c) => sum + (Number(c.credit_limit_minor) || 0),
                        0,
                    );
                    const totalCreditUsedMinor = cards.reduce(
                        (sum, c) => sum + (Number(c.balance_minor) || 0),
                        0,
                    );

                    const dueSoonCutoff = new Date(todayMidnight);
                    dueSoonCutoff.setDate(dueSoonCutoff.getDate() + 14);
                    const cardsWithPaymentDueSoon = cards.filter(c => {
                        if (!c.payment_due_date) return false;
                        const due = new Date(c.payment_due_date);
                        return due >= todayMidnight && due <= dueSoonCutoff;
                    }).length;

                    const upcomingDueCards = cards
                        .filter(c => c.payment_due_date && new Date(c.payment_due_date) >= todayMidnight)
                        .sort((a, b) => new Date(a.payment_due_date as string).getTime() - new Date(b.payment_due_date as string).getTime());
                    const nextDueCard = upcomingDueCards[0];
                    const nextCardPaymentDate: string | null = nextDueCard?.payment_due_date ?? null;
                    const nextCardPaymentMinor: number | null = nextDueCard?.minimum_payment_minor ?? null;

                    // 30-day card-spend aggregates. We fetch transactions for
                    // BOTH credit and debit card IDs in one query, then split
                    // the rollups: credit-only totals feed the aggregate
                    // credit_cards block (the historical fields), while the
                    // per-card maps cover both types so Atlas can answer
                    // single-card questions for either ("Amex this month?",
                    // "Halifax debit this month?") without re-fetching.
                    const creditCardIds = cards.map(c => c.id).filter((id): id is string => !!id);
                    const debitCardIds = debitCardRows.map(d => d.id).filter((id): id is string => !!id);
                    const allCardIds = [...creditCardIds, ...debitCardIds];
                    const creditIdSet = new Set(creditCardIds);
                    // Per-card currency lookup — each card's own currency (not the
                    // user's primary currency) so a transaction's minor-unit
                    // derivation uses the right factor (OMR is x1000, not x100).
                    const cardCurrencyById = new Map<string, string>();
                    for (const c of cards) if (c.id) cardCurrencyById.set(c.id, c.currency || 'GBP');
                    for (const d of debitCardRows) if (d.id) cardCurrencyById.set(d.id, d.currency || 'GBP');
                    let cardSpend30dMinor = 0;
                    let topCardCategory30d: string | null = null;
                    const spendByCardId = new Map<string, number>();
                    const topCategoryByCardId = new Map<string, string | null>();
                    if (allCardIds.length > 0) {
                        const thirtyDaysAgo = new Date();
                        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                        const { data: cardTxData } = await supabase
                            .from('transactions')
                            .select('amount, category, bank_account_id')
                            .eq('user_id', userId)
                            .in('bank_account_id', allCardIds)
                            .lt('amount', 0)
                            .gte('created_at', thirtyDaysAgo.toISOString());
                        const cardTx = (cardTxData ?? []) as {
                            amount: number;
                            category: string | null;
                            bank_account_id: string | null;
                        }[];
                        const creditCategoryTotals: Record<string, number> = {};
                        const perCardCategoryTotals = new Map<string, Map<string, number>>();
                        for (const t of cardTx) {
                            const cardId = t.bank_account_id;
                            const txCurrency = (cardId && cardCurrencyById.get(cardId)) || 'GBP';
                            const minor = Math.round(Math.abs(Number(t.amount)) * currencyMinorUnitFactor(txCurrency));
                            const cat = t.category || 'Other';
                            // Credit-only aggregate fields keep their original
                            // semantics (used by `card_spend_30d` / `top_card_category_30d`).
                            if (cardId && creditIdSet.has(cardId)) {
                                cardSpend30dMinor += minor;
                                creditCategoryTotals[cat] = (creditCategoryTotals[cat] || 0) + minor;
                            }
                            if (!cardId) continue;
                            spendByCardId.set(cardId, (spendByCardId.get(cardId) ?? 0) + minor);
                            if (!perCardCategoryTotals.has(cardId)) {
                                perCardCategoryTotals.set(cardId, new Map());
                            }
                            const m = perCardCategoryTotals.get(cardId)!;
                            m.set(cat, (m.get(cat) ?? 0) + minor);
                        }
                        const sortedCats = Object.entries(creditCategoryTotals).sort(([, a], [, b]) => b - a);
                        topCardCategory30d = sortedCats[0]?.[0] ?? null;
                        for (const [cardId, catMap] of perCardCategoryTotals) {
                            const top = [...catMap.entries()].sort(([, a], [, b]) => b - a)[0]?.[0] ?? null;
                            topCategoryByCardId.set(cardId, top);
                        }
                    }

                    // Build the per-card list forwarded to Atlas. Sorted by
                    // utilization descending so the most-stressed card sits
                    // first — makes Atlas's prompt-side priority work cleanly.
                    const cardsForAtlas = cards.map(c => {
                        const limit = Number(c.credit_limit_minor) || 0;
                        const used = Number(c.balance_minor) || 0;
                        const utilization_pct = limit > 0
                            ? Math.round((used / limit) * 100)
                            : null;
                        return {
                            id: c.id,
                            name: (c.card_name ?? c.account_name ?? 'Credit card').toString(),
                            network: c.card_network,
                            is_manual: c.is_manual === true,
                            last4: c.account_number_last4,
                            // Each card's own currency so Atlas formats per-card
                            // amounts in the right symbol — vital for users with
                            // a UK Amex AND a US Visa, etc.
                            currency: c.currency,
                            balance_minor: c.balance_minor,
                            credit_limit_minor: c.credit_limit_minor,
                            available_credit_minor: c.available_credit_minor,
                            utilization_pct,
                            apr: c.apr,
                            last_statement_balance_minor: c.last_statement_balance_minor,
                            last_statement_date: c.last_statement_date,
                            minimum_payment_minor: c.minimum_payment_minor,
                            payment_due_date: c.payment_due_date,
                            spend_30d_minor: spendByCardId.get(c.id) ?? 0,
                            top_category_30d: topCategoryByCardId.get(c.id) ?? null,
                        };
                    }).sort((a, b) => (b.utilization_pct ?? -1) - (a.utilization_pct ?? -1));

                    // Build the per-cash-account list forwarded to Atlas.
                    const cashAccountsForAtlas = cashAccountRows.map(a => {
                        const conn = Array.isArray(a.bank_connections)
                            ? a.bank_connections[0] ?? null
                            : a.bank_connections;
                        return {
                            id: a.id,
                            name: a.account_name ?? 'Account',
                            account_type: a.account_type,
                            institution: conn?.institution_name ?? null,
                            is_manual: a.is_manual === true,
                            last4: a.account_number_last4,
                            balance_minor: a.balance_minor,
                            // Arranged overdraft limit + EAR — feeds the
                            // contextJSON.overdrafts section in lib/gemini_v2.ts.
                            overdraft_minor: a.overdraft_minor,
                            apr: a.apr,
                            currency: a.currency,
                        };
                    });

                    // Debt pots. MAJOR units throughout (amount_locked /
                    // minimum_payment are the same scale as a savings pot,
                    // NOT minor units like bank_accounts). Mirrors
                    // lib/atlasContext.ts::debtsForAtlas line for line.
                    const debtsForAtlas = ((debtPotsRes.data ?? []) as {
                        id: string;
                        name: string | null;
                        amount_locked: number | null;
                        interest_rate: number | null;
                        minimum_payment: number | null;
                        strategy: string | null;
                    }[]).map(d => ({
                        name: (d.name ?? 'Debt').toString().trim() || 'Debt',
                        amount_locked: Number(d.amount_locked) || 0,
                        interest_rate: d.interest_rate != null ? Number(d.interest_rate) : null,
                        minimum_payment: d.minimum_payment != null ? Number(d.minimum_payment) : null,
                        strategy: (d.strategy === 'snowball' || d.strategy === 'avalanche' ? d.strategy : null) as 'avalanche' | 'snowball' | null,
                    }));

                    // Build the per-debit-card list. Debit cards are cash you
                    // can spend (positive balance) so they DON'T have a
                    // utilization / credit-limit concept — but they DO have
                    // per-card 30d spend, which is useful for "where did my
                    // Halifax debit money go?" questions.
                    const debitCardsForAtlas = debitCardRows.map(d => {
                        const conn = Array.isArray(d.bank_connections)
                            ? d.bank_connections[0] ?? null
                            : d.bank_connections;
                        return {
                            id: d.id,
                            name: (d.card_name ?? d.account_name ?? 'Debit card').toString(),
                            network: d.card_network,
                            institution: conn?.institution_name ?? null,
                            is_manual: d.is_manual === true,
                            last4: d.account_number_last4,
                            balance_minor: d.balance_minor,
                            available_balance_minor: d.available_balance_minor,
                            currency: d.currency,
                            spend_30d_minor: spendByCardId.get(d.id) ?? 0,
                            top_category_30d: topCategoryByCardId.get(d.id) ?? null,
                        };
                    });

                    // Cashflow Hub rollup — 60s cache. Atlas grounds
                    // "where is my money going" / "save more" answers here.
                    const [cashflow, netWorth, historyResult] = await enrichment;
                    const cycleExpensesMinor = cashflow?.expenses.totalMinor ?? 0;
                    const cycleIncomeMinor = cashflow?.income.actualMinor ?? 0;
                    const cycleDaysRemaining = cashflow?.daysRemaining ?? 0;
                    const topGrowingCategory = cashflow?.comparison?.topGrowingCategory?.category ?? null;
                    const topGrowingCategoryDeltaPct = cashflow?.comparison?.topGrowingCategory?.deltaPct ?? null;

                    // Net Worth Hub rollup — 60s cache. Atlas grounds
                    // "how am I doing financially" / "what's my net worth"
                    // answers and reinforces / diagnoses 30d direction.

                    const netWorthMinor = netWorth?.netWorthMinor ?? null;
                    const netWorthLiquidMinor = netWorth?.liquidMinor ?? null;
                    const netWorthDebtMinor = netWorth?.debtMinor ?? null;
                    const netWorthChange30dMinor = netWorth?.change.change30d?.deltaMinor ?? null;
                    const netWorthChange30dPct = netWorth?.change.change30d?.deltaPct ?? null;

                    // Trailing 3-calendar-month per-category spend history. A
                    // dedicated, lightweight query (amount/category/created_at
                    // only) — deliberately SEPARATE from the cycle/month query
                    // above so it never perturbs the sensitive safe-to-spend
                    // math. This is what lets Atlas answer the Aggregation-to-
                    // Action insight seeds ("analyse my food spending over the
                    // last 3 months") instead of refusing for lack of history.
                    const historyTx = historyResult.data;
                    const categorySpendingHistory = buildCategorySpendingHistory(
                        (historyTx ?? []) as { amount: number; category: string | null; created_at: string }[],
                        now,
                        3,
                        homeCurrency.code,
                    );
                    // Atlas Nearby — repeat-merchant grounding, built from the SAME
                    // 3-month fetch above (see lib/merchantAverages.ts).
                    const merchantAverages = computeMerchantAverages(
                        (historyTx ?? []) as { amount: number; category: string | null; created_at: string; merchant: string | null }[],
                        { now },
                    );

                    if (!live()) return;
                    contextRequestRef.current = request;
                    commitContext({
                        spendingReviewThreeMonths: historyResult.error || !homeCurrency.code ? undefined : buildSpendingReview(historyTx ?? [], homeCurrency.code, now, 3),
                        spendingReview: historyResult.error || !homeCurrency.code ? undefined : buildSpendingReview(historyTx ?? [], homeCurrency.code, now),
                        hasActiveRunway: !!activeRunway,
                        runwayNote: runwayAiContextLine(activeRunway),
                        walletBalance,
                        safeToSpend,
                        safeToSpendKnown,
                        dailyAllowance,
                        safeToSpendWeek,
                        todaySpending: activeRunway ? activeRunway.everydaySpentToday : (derivedSafe?.todaySpending ?? null),
                        runwayDaysLeft: activeRunway && activeRunway.daysLeft >= 1 ? activeRunway.daysLeft : null,
                        cycleBudget: derivedSafe?.cycleBudget ?? null,
                        limitingConstraint: derivedSafe?.limitingConstraint,
                        isStretchMode: derivedSafe?.isStretchMode ?? false,
                        startOfDayLiquid: derivedSafe?.startOfDayLiquid ?? null,
                        trueSafeToSpend,
                        monthlyIncome: income,
                        totalSpentThisMonth: spent,
                        spentThisMonthKnown,
                        totalLocked,
                        totalGoalContributions: goalContributions,
                        upcomingObligationsTotal: upcomingObsTotal,
                        pots: pots ?? [],
                        // Strip user_id — it exists only to split owned vs shared
                        // above; no reason to leak row UUID-keyed fields into the
                        // AI prompt payload.
                        // The RESOLVED priority per goal (viewer's own prefs for
                        // shared goals, the row otherwise) — the same read the
                        // list and the reserve use. Without it every goal reached
                        // the model as "medium".
                        goals: (goals ?? []).map((g) => ({
                            // The id only pairs the goal with goalHoldPerDay below.
                            id: g.id,
                            name: g.name,
                            target_amount: g.target_amount,
                            current_amount: g.current_amount,
                            target_date: g.target_date,
                            is_shared: !!g.is_shared,
                            priority: resolveGoalPriority(g, stsInputs?.goalPriorityPrefs),
                            currency_code: g.currency_code ?? null,
                        })),
                        reserveForTargets,
                        goalHoldPerDay,
                        plansContext,
                        goalPlanFacts,
                        obligations: obligationsList,
                        upcomingObligations: upcomingObs,
                        subscriptions: subscriptions.map(s => ({
                            merchant: s.merchant,
                            amount: Number(s.amount),
                            cycle: s.cycle || 'monthly',
                            currency_code: (s as { currency_code?: string | null }).currency_code ?? null,
                        })),
                        currencySymbol: homeCurrency.symbol,
                        currencyCode: homeCurrency.code,
                        region: profile?.region ?? 'Unknown',
                        firstName: promptSafeName(resolvePreferredName(profile)) ?? '',
                        isIrregularIncome,
                        incomeMode,
                        incomeModeNote,
                        hasIncomeEstimate: hasEstimate,
                        stretchHorizonDays,
                        totalCreditLimitMinor,
                        totalCreditUsedMinor,
                        cardsWithPaymentDueSoon,
                        nextCardPaymentDate,
                        nextCardPaymentMinor,
                        cardSpend30dMinor,
                        topCardCategory30d,
                        activeCardAlerts,
                        cycleExpensesMinor,
                        cycleIncomeMinor,
                        cycleDaysRemaining,
                        topGrowingCategory,
                        topGrowingCategoryDeltaPct,
                        netWorthMinor,
                        netWorthLiquidMinor,
                        netWorthDebtMinor,
                        netWorthChange30dMinor,
                        netWorthChange30dPct,
                        cards: cardsForAtlas,
                        cashAccounts: cashAccountsForAtlas,
                        debts: debtsForAtlas,
                        debitCards: debitCardsForAtlas,
                        categorySpendingHistory,
                        merchantAverages,
                    });
                } catch (error) {
                    if (live()) setContextError(true);
                    if (__DEV__) console.error('Error fetching context:', error);
                }

                await proRefresh;
    }, [userId, persona, commitContext]);

    // Single-flight + generation wrapper (R2/R8). A focus (or Retry) while a
    // fetch for the SAME user+persona is in flight reuses it; a different
    // user/persona bumps the generation so the older result is discarded.
    const fetchContext = useCallback((): Promise<void> => {
        if (!userId) return Promise.resolve();
        const key = `${userId}:${persona}`;
        const inflight = contextInFlightRef.current;
        if (inflight && inflight.key === key) return inflight.promise;
        const gen = ++contextGenRef.current;
        const startedAt = Date.now();
        const promise: Promise<void> = fetchContextImpl(gen)
            .then(() => {
                atlasDiag('context.fetch', { route: persona, gen, ms: Date.now() - startedAt, outcome: gen === contextGenRef.current ? 'ok' : 'superseded' });
            })
            .catch(() => {
                atlasDiag('context.fetch', { route: persona, gen, ms: Date.now() - startedAt, outcome: 'error' });
            })
            .finally(() => {
                if (contextInFlightRef.current?.promise === promise) contextInFlightRef.current = null;
            });
        contextInFlightRef.current = { key, promise };
        return promise;
    }, [userId, persona, fetchContextImpl]);
    useEffect(() => {
        refreshContextRef.current = fetchContext;
        return () => { refreshContextRef.current = null; };
    }, [fetchContext]);

    // Re-fetch whenever the screen gains focus
    useFocusEffect(useCallback(() => { fetchContext(); }, [fetchContext]));

    // Affordability AMBER → "Go ahead" / "Add as planned expense": the user has
    // decided to make the purchase, so we log it as a one-off expense (type drives
    // the balance update — see cerebrum transactions.type) and refresh the chat
    // context so safe-to-spend immediately reflects it.
    // One idempotency key per CARD, not per press: the user's intent is "add
    // this suggestion once". The key is DERIVED from the persisted assistant-
    // message id (already a DB uuid), so it survives re-renders, screen
    // re-entry, and app restarts — tapping the same card next week still hits
    // the same external_id and the transactions dedup index rejects it.
    // Synchronous claim so a double-tap can't reach the insert twice while the
    // first request is still in flight (this button has no disabled state).
    // Keyed by CARD (review F3): one shared guard would coalesce two DIFFERENT
    // cards' adds — tapping card B while card A's insert (plus its chat-context
    // refetch) was in flight silently dropped B.
    const guardPlannedExpenseRef = useRef(makeKeyedSingleFlight<void>());
    const addPlannedExpense = useCallback(async (result: AffordabilityResult, itemLabel: string | null, cardId: string) => {
        if (!user || result.price == null || result.price <= 0) return;
        const label = itemLabel ? itemLabel.replace(/^an?\s+/i, '').trim() : translateUiString('Planned purchase');
        const externalId = txnExternalIdForLocalId(cardId);
        try {
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);
            const { error } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -Math.abs(result.price),
                merchant: label,
                category: 'Shopping',
                type: 'expense',
                is_one_off: true,
                created_at: new Date().toISOString(),
                external_id: externalId,
                ...currencyCodeField(walletCurrency),
            });
            // 23505 on the dedup index = this card was already added (earlier
            // tap, possibly last week — the key derives from the persisted
            // message id). Say so honestly (review F4): nothing was inserted
            // this time, so claiming "Added" would lie to someone who deleted
            // the expense and expects a re-add. Skip analytics/round-up — the
            // insert that landed owns them; this surface has no balance RPC.
            if (error && isDuplicateTxnInsertError(error, { sentExternalId: true })) {
                await fetchContext();
                Alert.alert(
                    translateUiString('Already added'),
                    translateUiString('This suggestion is already logged as a planned expense. To log it again, add it from Quick Expense.'),
                );
                return;
            }
            if (error) throw error;
            try { Analytics.transactionLogged({ category: 'Shopping', amount: result.price, currency: context?.currencySymbol ?? '£' }); } catch { /* best-effort */ }
            // Before the context refresh: if that throws, the row still landed.
            emitDashboardInvalidate('atlas-planned-expense');
            await fetchContext();
            Alert.alert(
                translateUiString('Added'),
                translateUiString('Logged as a planned expense — your safe-to-spend is updated.'),
            );
        } catch {
            Alert.alert(translateUiString('Could not add'), translateUiString('Please try again.'));
        }
    }, [user, fetchContext, context?.currencySymbol]);
    const handleAddPlannedExpense = useCallback((result: AffordabilityResult, itemLabel: string | null, cardId: string) => (
        guardPlannedExpenseRef.current(cardId, () => addPlannedExpense(result, itemLabel, cardId))
    ), [addPlannedExpense]);

    // Funnel: fire once per mount when the user opens the Atlas assistant.
    const atlasOpenedRef = useRef(false);
    useEffect(() => {
        if (atlasOpenedRef.current) return;
        atlasOpenedRef.current = true;
        try { Analytics.atlasChatOpened({ persona }); } catch {}
    }, [persona]);


    const dismissIntro = useCallback(async () => {
        setAtlasIntroVisible(false);
        await AsyncStorage.setItem(`${ATLAS_INTRO_KEY}_${user?.id}`, 'true');
    }, [user?.id]);

    // Growth plan #7 — start a Solon voice call. Pro is unlimited; a free user
    // gets ONE call, ever. canUseSolonCall() is the read-side
    // gate; the authoritative consume happens server-side (consume_solon_call in
    // gemini-proxy) per voice turn. Shared by the Phone button + the free-call
    // banner so both behave identically.
    const startSolonCall = useCallback(async () => {
        const access = await canUseSolonCall();
        if (!access.allowed) {
            // paywall_viewed (with trigger + arm) is fired centrally by the modal.
            setPaywallTrigger('solon_call');
            setPaywallVisible(true);
            return;
        }
        if (access.isFreeCall) {
            try { Analytics.solonFreeCallTaken(); } catch {}
        }
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        // Flag the FREE call so the call screen can fire the warm value-moment
        // paywall when it ends (growth plan #8).
        pushSolonCall((path) => router.push(path), access.isFreeCall);
    }, []);

    // Growth #8 — after a few genuinely useful Atlas answers, warmly ask free
    // users if they want this every day. A lifetime answer counter triggers it,
    // and the shared value-moment nudge key ensures the warm paywall is seen at
    // most once, ever (so it never nags). Pro/unresolved users are excluded.
    // Best-effort: any failure simply skips the upsell.
    const maybeShowValueMomentPaywall = useCallback(async () => {
        if (isPro !== false) return;
        try {
            const raw = await AsyncStorage.getItem(ATLAS_ANSWER_COUNT_KEY);
            const count = (parseInt(raw ?? '', 10) || 0) + 1;
            await AsyncStorage.setItem(ATLAS_ANSWER_COUNT_KEY, String(count));
            if (count < SOFT_PAYWALL_ATLAS_THRESHOLD) return;
            if (!user?.id) return;
            if (await hasSeenNudge(user.id, NUDGE_KEYS.valueMomentPaywall)) return;
            await markNudgeSeen(user.id, NUDGE_KEYS.valueMomentPaywall, 'acted');
            setPaywallTrigger('value_moment');
            setPaywallVisible(true);
        } catch {
            // best-effort — never block the chat
        }
    }, [isPro, user?.id]);

    // Load conversations list (scoped to this persona)
    const loadConversations = useCallback(async () => {
        if (!user) return;

        const { data, error } = await supabase
            .from('conversations')
            .select('*')
            .eq('user_id', user.id)
            .eq('persona', persona)
            .order('updated_at', { ascending: false })
            .limit(50);

        if (!error && data) {
            setConversations(data);
            // Default open: resume the most-recent conversation ONLY if it has been
            // active within the inactivity window (conversations.updated_at is bumped
            // on every message). If it's stale, leave it unselected — the persona
            // intro/empty state shows and a fresh conversation is created lazily on
            // the user's first send (no empty rows). An explicit drawer/deep-link
            // selection bypasses this entirely.
            if (!currentConversationId && data.length > 0 && !explicitConversationRef.current) {
                if (shouldResumeConversation(data[0].updated_at, Date.now(), NEW_CONVERSATION_INACTIVITY_MS)) {
                    setCurrentConversationId(data[0].id);
                }
            }
        }
        setConversationsLoaded(true);
    }, [user, currentConversationId, persona]);

    // Load chat history for current conversation
    const loadMessages = useCallback(async () => {
        if (!user) return;

        // Adoption of a conversation this very send just created: nothing to
        // fetch, the thread on screen is authoritative. One-shot, so any later
        // reload of the same conversation (applyClientMeta identity change)
        // fetches normally. Deliberately does NOT bump loadGenRef: the thread
        // continues unchanged, so an in-flight send's stillCurrent() and a
        // loadOlderMessages fetch must stay valid (a bump would drop their
        // writes). Any earlier load was already invalidated by the null-id
        // load that preceded the first send, so nothing stale can land.
        if (shouldSkipAdoptionReload(currentConversationId, skipReloadConversationIdRef.current)) {
            skipReloadConversationIdRef.current = null;
            setLoading(false);
            setThreadLoadedFor(currentConversationId);
            return;
        }

        // A2 — generation guard. If another loadMessages call starts (a fast
        // conversation switch) before this one's fetch resolves, `gen` goes
        // stale and this call must bail without touching state — otherwise a
        // slow older fetch can land its DB rows on top of a newer conversation.
        const gen = ++loadGenRef.current;

        setLoading(true);

        if (currentConversationId) {
            // Load messages for specific conversation
            const { data, error } = await supabase
                .from('chat_history')
                .select('*')
                .eq('user_id', user.id)
                .eq('conversation_id', currentConversationId)
                .order('created_at', { ascending: false })
                .limit(40);

            if (gen !== loadGenRef.current) return; // stale — a newer load has started

            if (!error && data) {
                setHasMoreOlder(data.length === 40);
                // Use DB as authoritative source; dedup by ID in case local state
                // already has some of these messages from optimistic updates.
                setMessages(prev => {
                    const dbIds = new Set(data.map((m: Message) => m.id));
                    // Keep any locally-added messages not yet in DB (shouldn't happen but safe)
                    const localOnly = prev.filter(m => !dbIds.has(m.id));
                    // Re-apply client-only fields (roast flag, proposal card) —
                    // the DB rows never carry them, and this reload races the
                    // send that recorded them.
                    return [...data.map(applyClientMeta), ...localOnly].sort(
                        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                    );
                });
            }
        } else {
            // No conversation selected - show empty state
            setMessages([]);
            setHasMoreOlder(true);
        }

        if (gen !== loadGenRef.current) return;
        setLoading(false);
        setThreadLoadedFor(currentConversationId);
    }, [user, currentConversationId, applyClientMeta]);

    // B1 — fetch the next 40 older messages once the user scrolls to the top
    // of the (inverted) thread. Appends to the END of `messages` — index 0 is
    // newest (renders at the visual bottom in an inverted list), so older rows
    // belong at higher indices, which render further up the screen.
    const loadOlderMessages = useCallback(async () => {
        if (!user || !currentConversationId) return;
        if (loadingOlderRef.current || !hasMoreOlder) return;
        if (messages.length === 0) return;
        const oldest = messages[messages.length - 1];
        if (!oldest?.created_at) return;

        loadingOlderRef.current = true;
        setLoadingOlder(true);
        // Respect the A2 generation guard — bail silently if the conversation
        // changes while this older-page fetch is in flight.
        const gen = loadGenRef.current;

        try {
            const { data, error } = await supabase
                .from('chat_history')
                .select('*')
                .eq('user_id', user.id)
                .eq('conversation_id', currentConversationId)
                .lt('created_at', oldest.created_at)
                .order('created_at', { ascending: false })
                .limit(40);

            if (gen !== loadGenRef.current) return;

            if (!error && data) {
                setHasMoreOlder(data.length === 40);
                if (data.length > 0) {
                    setMessages(prev => {
                        const existingIds = new Set(prev.map(m => m.id));
                        const olderOnly = data.filter((m: Message) => !existingIds.has(m.id)).map(applyClientMeta);
                        return [...prev, ...olderOnly];
                    });
                }
            }
        } finally {
            // Unconditional: loadingOlderRef allows one older fetch at a time, so
            // there is no newer fetch to clobber. A gen bump mid-flight (adopting a
            // just-created conversation reloads it) used to skip this and leave the
            // footer spinner stuck. The gen guard above still protects the merge.
            setLoadingOlder(false);
            loadingOlderRef.current = false;
        }
    }, [user, currentConversationId, messages, hasMoreOlder, applyClientMeta]);

    // Reset conversation state when switching personas (Atlas <-> Solon)
    useEffect(() => {
        setCurrentConversationId(null);
        setMessages([]);
        setConversations([]);
        setConversationsLoaded(false);
        hasFetchedOpener.current = false;
        setOpenerResolved(false);
        // New persona → re-evaluate staleness fresh for that persona's chat.
        explicitConversationRef.current = false;
        adoptedConversationIdRef.current = null;
        skipReloadConversationIdRef.current = null;
        // Check-ins are an Atlas thing; switching coach abandons the interview
        // outright (Solon must never inherit an armed composer).
        endCheckinInterview();
    }, [persona, endCheckinInterview]);

    // A2 — clear stale messages the instant the visible conversation changes
    // (drawer pick, new chat, or the auto-resume in loadConversations), before
    // loadMessages's fetch has a chance to resolve. Without this, a different
    // conversation's ids never collide with the old ones in the localOnly
    // dedup above, so the old bubbles quietly "bleed" into the new thread.
    const prevConversationIdRef = useRef<string | null>(null);
    useEffect(() => {
        if (prevConversationIdRef.current === currentConversationId) return;
        // First send in a fresh chat: executeSend created this conversation
        // itself and the thread on screen (your message + the reply) is
        // already its content. Wiping it would flash the intro/home state
        // until the reload lands, so just record the id and keep the bubbles.
        // (Check-in state needs no touching: an armed interview answers
        // locally and never reaches executeSend, and a still-pending one
        // re-seeds off currentConversationId as usual.)
        const adoptedId = adoptedConversationIdRef.current;
        const wipe = shouldWipeOnConversationChange(prevConversationIdRef.current, currentConversationId, adoptedId);
        // Consumed either way: a stale adopted id must never suppress the wipe
        // for a later, unrelated switch (a drawer pick landing in the same frame).
        adoptedConversationIdRef.current = null;
        if (!wipe) {
            prevConversationIdRef.current = currentConversationId;
            return;
        }
        // A real switch: its load must fetch, so drop any unconsumed skip.
        skipReloadConversationIdRef.current = null;
        setMessages([]);
        setOpenerResolved(false);
        // Atlas check-in: the seeded opener has just been wiped along with
        // everything else, so the interview must NOT stay armed — the first
        // message the user types in the new thread would be swallowed as
        // the answer to a question they can no longer see.
        //
        // Whether the check-in survives depends on WHY the thread changed.
        // An EXPLICIT switch (drawer pick, new chat, persona swap) means
        // the user walked away from it: drop it. The silent auto-resume
        // that lands just after mount is not a decision at all, so the row
        // stays pending and the seeding effect re-opens it in the resumed
        // thread — which is the only reason the two refs are distinct.
        if (activeCheckinRef.current) {
            activeCheckinRef.current = null;
            setActiveCheckin(null);
        }
        if (explicitConversationRef.current) pendingCheckinIdRef.current = null;
        prevConversationIdRef.current = currentConversationId;
    }, [currentConversationId]);

    // A4 — flips true once we know whether the empty state can safely render:
    // either the thread already has content, or the opener-injection effect
    // below has had its chance to run (it flips hasFetchedOpener.current
    // synchronously the moment it fires, before any state update lands).
    // Keeps the persona-intro ListEmptyComponent from flashing for one frame
    // before a fresh conversation's synthesized opener message appears.
    useEffect(() => {
        if (messages.length > 0) {
            setOpenerResolved(true);
            return;
        }
        if (!loading && (!currentConversationId || hasFetchedOpener.current)) {
            setOpenerResolved(true);
        }
    }, [loading, messages.length, currentConversationId]);

    // A3 — keep a ref mirror of currentConversationId so the plain-async
    // executeSend can always read the latest value instead of a stale closure.
    useEffect(() => {
        currentConversationIdRef.current = currentConversationId;
    }, [currentConversationId]);

    // Initial load
    useEffect(() => {
        loadConversations();
    }, [loadConversations]);

    // Load messages when conversation changes
    useEffect(() => {
        loadMessages();
    }, [loadMessages]);

    // Mark the conversation as opened (powers the chat-list "Opened" status).
    useEffect(() => {
        if (!user || !currentConversationId) return;
        const nowIso = new Date().toISOString();
        void supabase
            .from('conversations')
            .update({ last_opened_at: nowIso })
            .eq('id', currentConversationId)
            .eq('user_id', user.id);
    }, [user, currentConversationId]);

    // Show Atlas opening suggestion when a new empty chat is opened
    useEffect(() => {
        if (!currentConversationId || !context) return;
        const hasOnlyOpener = messages.length === 1 && messages[0].id === `opener-${currentConversationId}`;
        if (hasFetchedOpener.current && !hasOnlyOpener) return;

        // Only fire when messages list is empty after loading
        if (loading || (messages.length > 0 && !hasOnlyOpener)) return;

        hasFetchedOpener.current = true;

        // Amounts in the currency's own minor unit (OMR 3dp); an unknown
        // currency is a bare number, never a guessed symbol.
        const money = (n: number) => formatPlainAmount(n, { symbol: context.currencySymbol, code: context.currencyCode });
        const safe = context.safeToSpend;
        const week = context.safeToSpendWeek ?? null;
        const name = context.firstName;
        // Build a plain-text opener from context — no AI call to avoid simulation
        // format errors. Each static clause is run through translateUiString (with
        // {name}/{amount} placeholders preserved in the translation keys) so the
        // opener renders in the user's language while the injected values stay live.
        const fill = (key: string, vars: Record<string, string>) =>
            Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), translateUiString(key));
        const personalPrefix = name ? `${name} — ` : '';
        // One useful line is enough. The old opener introduced the persona,
        // repeated income + safe-to-spend, then added another invitation before
        // the user had said anything; it made every fresh chat feel like a report.
        const opener = persona === 'solon'
            ? `🦉 ${personalPrefix}${translateUiString("Tell me what you're eyeing and I'll tell you straight.")}`
            : week
                // The home hero headlines the week, so that is the number Atlas opens with.
                ? (week.left > 0
                    ? `👋 ${personalPrefix}${fill("Your safe-to-spend this week is {amount}.", { '{amount}': money(week.left) })}`
                    : `👋 ${personalPrefix}${translateUiString('Ask me anything — budgeting, saving goals, subscriptions, or just "how am I doing?"')}`)
            : safe > 0
                ? `👋 ${personalPrefix}${fill("Your safe-to-spend today is {amount}.", { '{amount}': money(safe) })}`
                : `👋 ${personalPrefix}${translateUiString('Ask me anything — budgeting, saving goals, subscriptions, or just "how am I doing?"')}`;

        const openerMsg: Message = {
            id: `opener-${currentConversationId}`,
            role: 'assistant',
            content: opener,
            created_at: new Date().toISOString(),
            conversation_id: currentConversationId,
        };
        setMessages(prev => prev.length === 0 || (prev.length === 1 && prev[0].id === openerMsg.id && prev[0].content !== opener) ? [openerMsg] : prev);
    }, [currentConversationId, loading, messages, context, persona, language]);

    // Create new conversation
    const createNewConversation = useCallback(async (firstMessage?: string) => {
        if (!user) return null;

        const title = firstMessage
            ? firstMessage.slice(0, 50) + (firstMessage.length > 50 ? '...' : '')
            : 'New Chat';

        const { data, error } = await supabase
            .from('conversations')
            .insert({
                user_id: user.id,
                title,
                persona,
            })
            .select()
            .single();

        if (error) {
            if (__DEV__) console.error('Error creating conversation:', error);
            return null;
        }

        // Add to conversations list
        setConversations(prev => [data, ...prev.slice(0, 4)]);
        return data;
    }, [user, persona]);

    // Start a new chat.
    //
    // The body lives here and reports whether a conversation was actually
    // created, because the roast entry point needs to know: if the Pro / quota
    // gate above surfaced the paywall instead, seeding a roast message into the
    // OLD thread would be wrong. The exported `startNewChat` keeps its original
    // `() => Promise<void>` shape so every existing call site (header +, drawer
    // onNewChat) is untouched.
    const startNewChatInternal = useCallback(async (): Promise<boolean> => {
        // Live Pro check before creating a new chat
        const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
        setIsPro(liveIsPro);

        const atlasCheck = await canUseAtlas();
        setAtlasResetAt(atlasCheck.resetAt);
        if (!atlasCheck.allowed) {
            setAtlasRemaining(0);
            Analytics.atlasLimitReached();
            // paywall_viewed (with trigger + arm) is fired centrally by the modal.
            setPaywallTrigger('atlas_limit');
            setPaywallVisible(true);
            return false;
        }

        // Enforce per-month new conversation limit for free users
        const convCheck = await canCreateNewConversation();
        if (!convCheck.allowed) {
            setPaywallTrigger('conversation_limit');
            setPaywallVisible(true);
            return false;
        }

        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const newConv = await createNewConversation();
        if (newConv) {
            explicitConversationRef.current = true;
            setCurrentConversationId(newConv.id);
            clearFocusMemory();
            setMessages([]);
            hasFetchedOpener.current = false;
            // A deliberate fresh thread abandons any check-in interview — its
            // opener is not coming with us, so the arming must not either.
            endCheckinInterview();
            return true;
        }
        return false;
    }, [createNewConversation, endCheckinInterview, clearFocusMemory]);

    const startNewChat = useCallback(async () => {
        shoppingListRef.current = undefined;
        router.setParams({ shoppingList: undefined });
        await startNewChatInternal();
    }, [startNewChatInternal]);

    // Select a conversation
    const selectConversation = useCallback((conversationId: string) => {
        shoppingListRef.current = undefined;
        router.setParams({ shoppingList: undefined });
        // Explicit user pick (drawer) — never auto-override with a fresh chat,
        // even if the picked conversation is old.
        explicitConversationRef.current = true;
        setCurrentConversationId(conversationId);
        clearFocusMemory();
    }, [clearFocusMemory]);

    const saveMessage = async (role: 'user' | 'assistant', content: string, conversationId: string, id?: string) => {
        if (!user) return null;

        const { data, error } = await supabase
            .from('chat_history')
            .insert({
                ...(id ? { id } : {}),
                user_id: user.id,
                role,
                content,
                conversation_id: conversationId,
            })
            .select()
            .single();

        if (error) {
            if (__DEV__) console.error('Error saving message:', error);
            return null;
        }

        // Update conversation's updated_at
        await supabase
            .from('conversations')
            .update({ updated_at: new Date().toISOString() })
            .eq('id', conversationId);

        return data;
    };

    /**
     * Store an assistant reply whose first insert failed. The bubble is already
     * on screen under `row.id`; every retry uses that same id, and the time the
     * reply arrived, so the row sorts where it was shown. A duplicate-key error
     * means an earlier attempt landed and only its response was lost. Nothing
     * here touches React state: it may finish after the user has left the
     * thread, and the next load of that thread simply finds the row.
     */
    const persistReplyInBackground = (row: Message, userId: string) => {
        void (async () => {
            for (const waitMs of REPLY_SAVE_RETRY_DELAYS_MS) {
                await new Promise(resolve => setTimeout(resolve, waitMs));
                const { error } = await supabase.from('chat_history').insert({
                    id: row.id,
                    user_id: userId,
                    role: row.role,
                    content: row.content,
                    conversation_id: row.conversation_id,
                    created_at: row.created_at,
                });
                if (!error || error.code === '23505') {
                    await supabase
                        .from('conversations')
                        .update({ updated_at: new Date().toISOString() })
                        .eq('id', row.conversation_id);
                    return;
                }
            }
        })().catch(() => { /* best-effort: the reply is still on screen */ });
    };

    // Core send logic — called both by sendMessage and the last-message confirm modal
    // `onAccepted` runs in the SAME synchronous block that adds the optimistic
    // bubble, so a queued ask hands over to the real bubble in one render (never
    // both, never neither).
    const executeSend = async (userMessage: string, onAccepted?: () => void) => {
        // Unreachable from sendMessage (it checks first); never a silent no-op.
        // The context must also belong to this account and the current language.
        const contextRequest = ((): LanguageRequest | null => {
            const held = contextRequestRef.current;
            if (!context || !held || held.accountId !== user?.id) return null;
            try { assertLanguageRequestCurrent(held); } catch { return null; }
            return held;
        })();
        if (!contextRequest) {
            atlasDiag('send.no_context', { route: persona, convId: currentConversationIdRef.current });
            isSendingRef.current = false; bumpIdle();
            return;
        }
        const requestVersion = ++requestVersionRef.current;
        const turnIntentId = consumeSendIntent(userMessage);
        // Consume the roast flag SYNCHRONOUSLY on entry: this turn is (or isn't)
        // a roast, and the next one must not inherit it — even if this send
        // fails, times out, or the user navigates away mid-flight.
        const roastTurn = roastModeRef.current;
        roastModeRef.current = false;
        // Heat only exists for a roast turn; undefined everywhere else so the
        // request body omits roast_level entirely (server default = 3).
        const roastLevelForTurn: RoastLevel | undefined = roastTurn ? roastLevelRef.current : undefined;
        // The user left the screen during sendMessage's entitlement preflight
        // (RevenueCat sync + quota check): nothing has been written yet, so
        // there is nothing to do, and above all no AI request to start.
        if (!isMountedRef.current) { isSendingRef.current = false; bumpIdle(); return; }
        // Register the controller FIRST, before any await below. It used to be
        // created only after the conversation + user-message saves, so an unmount
        // (activeRequestRef was still null) during those saves could not cancel
        // anything and the request ran anyway. It is NOT offered as "Stop
        // waiting" yet (setCancellableRequest below, right before the AI
        // request): that button promises to stop the reply wait, and a stalled
        // save would not react to it until the save settled.
        const requestController = new AbortController();
        activeRequestRef.current = requestController;
        setSending(true);
        setCancelledRequestConversationId(null);
        setInputText('');

        // A3 — snapshot the "generation" at send time. loadGenRef bumps on
        // every conversation switch (persona change, drawer pick, new chat),
        // so comparing against it later tells us whether the user has since
        // navigated away from the thread this send belongs to. DB writes
        // always happen regardless (history stays correct); only the
        // on-screen appends below are conditional on this.
        const sendGen = loadGenRef.current;
        const stillCurrent = () => loadGenRef.current === sendGen;

        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

        const optimisticId = `pending-user-${Date.now()}`;
        const optimisticMsg: Message = {
            id: optimisticId,
            role: 'user',
            content: userMessage,
            created_at: new Date().toISOString(),
            conversation_id: currentConversationId ?? undefined,
        };
        // A resend of a restored failed draft replaces its failed bubble
        // instead of stacking a duplicate next to it.
        if (stillCurrent()) setMessages(prev => withOptimisticSend(prev, optimisticMsg));

        onAccepted?.();

        let convId = currentConversationId;
        let newlyCreatedConvId: string | null = null;
        // Set on the catch's behalf: null until the user message has been saved.
        let persistedUserMsg: Message | null = null;
        // True once the AI request itself has been handed to the network, i.e.
        // from when a chat or the free Nearby try could have been spent.
        let requestStarted = false;

        const reconcileAtlasCounter = async () => {
            if (isPro === true) return;
            try {
                const check = await canUseAtlas();
                if (requestVersionRef.current !== requestVersion) return;
                setAtlasResetAt(check.resetAt);
                if (check.limit !== Infinity) {
                    setAtlasRemaining(Math.max(0, check.limit - check.used));
                }
            } catch { /* non-fatal */ }
        };

        // Stop pressed, or the screen left, before the reply. Not a failure: no
        // error bubble, nothing reported.
        const handleStoppedWait = () => {
            if (stillCurrent()) setCancelledRequestConversationId(convId);
            // Re-read the real chat count: sendMessage already dropped it
            // optimistically. This restores nothing and promises no refund; it
            // only shows what the server says.
            void reconcileAtlasCounter();
            // Only a request that reached the network could have used the free
            // Nearby try; a stop during the saves spent nothing.
            if (requestStarted) void refreshFreeTries();
        };

        // One try/finally for the whole send, saves included: every early return
        // below (failed save, cancelled, error reply) clears the stop control,
        // `sending` and the double-tap guard in the `finally` at the end.
        try {
            assertLanguageRequestCurrent(contextRequest);
            const prep = await prepareAtlasSend<Message>({
                signal: requestController.signal,
                conversationId: convId,
                titleExistingThread: messages.length === 0,
                createConversation: () => createNewConversation(userMessage),
                titleConversation: async (existingConvId) => {
                    const title = userMessage.slice(0, 50) + (userMessage.length > 50 ? '...' : '');
                    await supabase.from('conversations').update({ title }).eq('id', existingConvId);
                    setConversations(prev => prev.map(c => c.id === existingConvId ? { ...c, title } : c));
                },
                saveUserMessage: (savedConvId) => saveMessage('user', userMessage, savedConvId),
            });

            if (prep.status === 'conversation_failed') {
                if (stillCurrent()) { setMessages(prev => prev.filter(m => m.id !== optimisticId)); restoreDraft(userMessage); }
                return;
            }
            convId = prep.convId ?? convId;
            newlyCreatedConvId = prep.newlyCreatedConvId;
            if (prep.status === 'save_failed') {
                if (stillCurrent()) {
                    setMessages(prev => prev.map(m =>
                        m.id === optimisticId ? { ...m, sendFailed: true } : m,
                    ));
                    restoreDraft(userMessage);
                }
                return;
            }
            if (prep.status === 'cancelled') {
                if (prep.savedUserMsg) {
                    // The write landed before the stop: the question stays in the thread.
                    const landed = prep.savedUserMsg;
                    if (stillCurrent()) setMessages(prev => prev.map(m => (m.id === optimisticId ? landed : m)));
                } else if (stillCurrent()) {
                    // Never saved: the message goes back in the box, not into limbo.
                    setMessages(prev => prev.filter(m => m.id !== optimisticId));
                    restoreDraft(userMessage);
                }
                handleStoppedWait();
                return;
            }
            const savedUserMsg = prep.savedUserMsg;
            persistedUserMsg = savedUserMsg;
            if (stillCurrent()) setMessages(prev => prev.map(m => (m.id === optimisticId ? savedUserMsg : m)));

            // Exclude local-only opener messages (id starts with "opener-") — they are
            // never persisted to DB and Gemini requires history to start with a user turn.
            // Also skip sendFailed bubbles: they never saved, so the model must not see them.
            // Cap the turns sent to the model (full scrollback stays in UI): 12 for
            // Atlas, whose prompt is already ~55k chars; 24 for Solon, matching the
            // voice call's MAX_HISTORY_TURNS, so a dislike or a price stated ten
            // turns ago is still in the model's memory (CONVERSATION MEMORY rules).
            // A Solon turn that carried a card says what is known about it (confirmed,
            // saving, partly saved, not confirmed, or unknown), from the device's own
            // records and, where those can't vouch for it, the write's receipts. So the
            // model never offers a saved card again (a second row) and never says
            // "nothing was saved" without evidence (lib/solonCardPersistence.ts).
            const sendable = [...messages].reverse().filter(m => !m.id.startsWith('opener-') && !m.sendFailed);
            const cardStates: Map<string, CardWriteState> = persona === 'solon' && user
                // Only the turns that can be sent (the 24-turn window): older cards are not in the history.
                ? await solonCardStatesForMessages(user.id, sendable.slice(-24), goalRefsRef.current)
                : new Map();
            let history = sendable
                .map(msg => {
                    let text = msg.content;
                    if (msg.role === 'assistant') {
                        try {
                            const parsed = safeParseGeminiResponse(msg.content);
                            if (parsed.text_reply) text = parsed.text_reply;
                        } catch { /* plain-text message from before the upgrade */ }
                        if (persona === 'solon' && msg.actionProposal && user) {
                            text = historyTextWithCardState(text, true, cardStates.get(msg.id) ?? { state: 'unknown' });
                        }
                    }
                    return { role: msg.role === 'user' ? 'user' : 'model', parts: [{ text }] };
                });
            // The proxy caps the whole serialized payload (MAX_TEXT_PAYLOAD_CHARS,
            // 250k) and counts history ITEMS, not bytes — so a wider window also
            // needs a byte trim or a long thread turns into a hard 413. Drop the
            // oldest turns until the history text fits comfortably.
            const MAX_HISTORY_CHARS = 40_000;
            if (persona === 'solon') {
                // Same window as the voice call. windowHistory carries the user's own
                // "don't call me that" / "no jokes" requests forward when old turns are
                // dropped, and normalizeHistoryRoles stops a saved message whose reply
                // never arrived from sending two user turns in a row.
                history = windowHistory(
                    normalizeHistoryRoles(history as ChatTurn[]),
                    { maxTurns: 24, maxChars: MAX_HISTORY_CHARS },
                );
            } else {
                history = history.slice(-12);
                let historyChars = history.reduce((n, h) => n + h.parts[0].text.length, 0);
                while (history.length > 2 && historyChars > MAX_HISTORY_CHARS) {
                    historyChars -= history[0].parts[0].text.length;
                    history = history.slice(1);
                }
                while (history.length > 0 && history[0].role !== 'user') {
                    history = history.slice(1);
                }
            }

            // The reply wait starts here: from now "Stop waiting" is real. Set only
            // after the saves above, so it never shows over a save that would
            // ignore it.
            setCancellableRequest(requestController);
            const atlasReply = await runCancellableRequest(async (signal) => {
                // The location service shares pending fixes and falls back only to
                // a recent OS fix after checking permission on every send.
                let nearbyForSend: NearbyCoords | null = null;
                let nearbyOnForSend = false;
                // nearbyEnabledRef (not state): this closure is captured by the
                // sendMessage useCallback, so the state here can be a render stale.
                if (nearbyEnabledRef.current && persona === 'atlas') {
                    // Pro guard: a device-persisted toggle can survive a Pro→free
                    // transition (or another account on the same device) — a free
                    // user's coords never leave the device unless the server says
                    // they have a free Nearby try left (nearbyFreeTryRef), which
                    // the server spends and re-checks itself.
                    // The captured isPro is trusted only when it's already true;
                    // null (entitlement still resolving — the fast-typer race) or a
                    // stale false get one cheap cached re-check, the same fix
                    // goal-chat's proForNearby got. sendMessage force-synced
                    // RevenueCat moments ago, so this hits the warm cache.
                    const proForNearby = isPro === true
                        ? true
                        : (await getSubscriptionStatus().catch(() => ({ isPro: false }))).isPro;
                    throwIfRequestCancelled(signal);
                    if (proForNearby === true || nearbyFreeTryRef.current) {
                        nearbyOnForSend = true;
                        nearbyForSend = await getNearbyCoords();
                    }
                }

                throwIfRequestCancelled(signal);
                const shoppingListSnapshot = persona === 'atlas' && user?.id
                    ? await localShoppingAtlasSnapshot(user.id, shoppingListRef.current)
                    : undefined;
                throwIfRequestCancelled(signal);
                // Unknown month spend (the loader failed) goes as null and is named in
                // data_incomplete_fields, never as a fake "£0 spent".
                assertLanguageRequestCurrent(contextRequest);
                const spendForModel = chatSpendForModel(context!);
                // From here a chat, or the free Nearby try, could be spent.
                requestStarted = true;
                return getAtlasResponse(
                    history,
                    {
                        wallet_balance: context!.walletBalance,
                        monthly_income: context!.monthlyIncome,
                        currency_symbol: context!.currencySymbol,
                        currency_code: context!.currencyCode,
                        region: context!.region,
                        // Unknown (loader failed, no runway) is OMITTED from the model
                        // payload, never sent as a fake "£0 left today" (audit B8 #8).
                        safe_to_spend_today: context!.safeToSpendKnown === false ? null : context!.safeToSpend,
                        safe_to_spend_week: context!.safeToSpendWeek ?? null,
                        daily_allowance: context!.dailyAllowance ?? null,
                        spent_today_discretionary: context!.todaySpending ?? null,
                        true_safe_to_spend: context!.trueSafeToSpend,
                        spent_this_month: spendForModel.spent_this_month,
                        data_incomplete_fields: spendForModel.data_incomplete_fields,
                        total_locked_in_pots: context!.totalLocked,
                        upcoming_obligations_total: context!.upcomingObligationsTotal,
                        pots: context!.pots,
                        goals: context!.goals,
                        reserve_for_targets: context!.reserveForTargets,
                        ...(context!.goalHoldPerDay ? { goal_hold_per_day: context!.goalHoldPerDay } : {}),
                        ...(context!.goalPlanFacts ? { goal_plan_facts: context!.goalPlanFacts } : {}),
                        // Safe-to-spend plans: planned_days, plan_room_today, usual_daily,
                        // comeback, plans_supported. Unknown fields are absent, never 0.
                        ...(context!.plansContext ?? {}),
                        upcoming_obligations: context!.upcomingObligations,
                        all_obligations: context!.obligations,
                        subscriptions: context!.subscriptions,
                        user_name: context!.firstName,
                        is_pro: isPro === null ? undefined : isPro,
                        is_irregular_income: context!.isIrregularIncome,
                        income_mode: context!.incomeMode,
                        income_mode_note: context!.incomeModeNote,
                        // Same runway line as voice, so text and voice answer alike.
                        runway_note: context!.runwayNote ?? null,
                        has_income_estimate: context!.hasIncomeEstimate,
                        stretch_horizon_days: context!.stretchHorizonDays,
                        total_credit_limit_minor: context!.totalCreditLimitMinor,
                        total_credit_used_minor: context!.totalCreditUsedMinor,
                        cards_with_payment_due_soon: context!.cardsWithPaymentDueSoon,
                        next_card_payment_date: context!.nextCardPaymentDate,
                        next_card_payment_minor: context!.nextCardPaymentMinor,
                        card_spend_30d_minor: context!.cardSpend30dMinor,
                        top_card_category_30d: context!.topCardCategory30d,
                        active_card_alerts: context!.activeCardAlerts,
                        cycle_expenses_minor: context!.cycleExpensesMinor,
                        cycle_income_minor: context!.cycleIncomeMinor,
                        cycle_days_remaining: context!.cycleDaysRemaining,
                        top_growing_category: context!.topGrowingCategory,
                        top_growing_category_delta_pct: context!.topGrowingCategoryDeltaPct,
                        net_worth_minor: context!.netWorthMinor ?? undefined,
                        net_worth_liquid_minor: context!.netWorthLiquidMinor ?? undefined,
                        net_worth_debt_minor: context!.netWorthDebtMinor ?? undefined,
                        net_worth_change_30d_minor: context!.netWorthChange30dMinor,
                        net_worth_change_30d_pct: context!.netWorthChange30dPct,
                        cards: context!.cards,
                        cash_accounts: context!.cashAccounts,
                        debts: context!.debts,
                        debit_cards: context!.debitCards,
                        category_spending_history: context!.categorySpendingHistory,
                        spending_review: context!.spendingReview,
                        spending_review_three_months: context!.spendingReviewThreeMonths,
                        merchant_averages: context!.merchantAverages,
                    },
                    userMessage,
                    persona,
                    {
                        signal,
                        shoppingListId: persona === 'atlas' ? shoppingListRef.current : undefined,
                        shoppingListSnapshot,
                        nearby: nearbyForSend,
                        nearbyEnabled: nearbyOnForSend,
                        halalOnly: halalOnlyRef.current,
                        roastMode: roastTurn,
                        roastLevel: roastLevelForTurn,
                        // Atlas text turns only (getAtlasResponse ignores it for
                        // Solon, voice and roast). Never memory text: ids only.
                        requestId: atlasRequestIds.current.refFor(userMessage, convId),
                        // A purchase already made (Solon flag) is never offered an
                        // affordability card; the reply suppressor below backs this up.
                        affordability: affordabilityAllowedForIntent(turnIntentId),
                        // Solon reads memory too (read-only on the server); focus is Atlas's.
                        memory: !roastTurn
                            ? {
                                turnRef: memoryTurnRefs.current.refFor(userMessage, convId),
                                conversationId: convId,
                                focusMemoryId: persona === 'atlas' ? focusMemoryIdRef.current : null,
                            }
                            : undefined,
                    },
                );
            }, requestController);
            // Once the reply has arrived, commit it normally. Stopping the wait
            // is offered only while waiting, never halfway through saving a reply.
            throwIfRequestCancelled(requestController.signal);
            setCancellableRequest(current => (current === requestController ? null : current));
            if (activeRequestRef.current === requestController) activeRequestRef.current = null;

            // A question about a purchase the user already made (a Solon flag) is
            // never answered with a "can I afford it" card or a what-if
            // projection, whatever type the model picked: by intent id, so it
            // holds in every language. The reply text is kept.
            const atlasResponse = suppressAffordabilityForIntent(atlasReply, turnIntentId);

            // Don't persist transient error fallbacks — they clutter conversation history
            // and appear as stale messages on next reload.
            if (isAtlasErrorReply(atlasResponse)) {
                // Transient failures get a tap-to-retry; a Pro gate, a dead
                // session or a misconfigured server would fail identically
                // again, so those stay plain.
                const retryable = atlasResponse.code === 'RATE_LIMIT'
                    || atlasResponse.code === 'SERVICE_UNAVAILABLE'
                    || atlasResponse.code === 'NETWORK'
                    || atlasResponse.code === 'UNKNOWN';
                // A final failure (Pro gate, dead session) is a settled turn; only a
                // retryable one keeps its ref for the tap-to-retry resend.
                if (!retryable) {
                    memoryTurnRefs.current.settle(userMessage, convId);
                    atlasRequestIds.current.settle(userMessage, convId);
                }
                const localErrMsg: Message = {
                    id: `err-${Date.now()}`,
                    role: 'assistant',
                    content: atlasResponse.text,
                    created_at: new Date().toISOString(),
                    conversation_id: convId ?? undefined,
                    localOnly: true,
                    ...(retryable ? { retry: { userMessageId: savedUserMsg.id, text: userMessage } } : {}),
                };
                if (stillCurrent()) setMessages(prev => [localErrMsg, ...prev]);
                await reconcileAtlasCounter();
                setSending(false);
                if (newlyCreatedConvId && stillCurrent()) { adoptedConversationIdRef.current = newlyCreatedConvId; skipReloadConversationIdRef.current = newlyCreatedConvId; setCurrentConversationId(newlyCreatedConvId); setHasMoreOlder(false); }
                return;
            }

            // The reply arrived: this message is settled, so the next identical
            // message is a new one and gets a new ref.
            memoryTurnRefs.current.settle(userMessage, convId);
            atlasRequestIds.current.settle(userMessage, convId);

            if (atlasResponse.places_data?.halal_filter === true) {
                track('halal_search_shown', { surface: 'atlas' });
            }

            // This reply used the free user's one Nearby try: lock the pin now,
            // then re-read what is left.
            if (atlasResponse.nearby_free_try === 'spent') {
                endNearbyFreeTry();
                markFreeTrySpent('nearby');
                void refreshFreeTries();
            }

            // Measure whether the new brief-by-default contract is holding in
            // production without sending any financial or conversation text.
            const replyForMetrics = atlasResponse.text_reply.trim();
            const replyWordCount = replyForMetrics
                ? replyForMetrics.split(/\s+/).filter(Boolean).length
                : 0;
            const terminalPunctuationCount = replyForMetrics.match(/[.!?]+(?=\s|$)/g)?.length ?? 0;
            Analytics.atlasReplyReceived({
                persona,
                responseType: atlasResponse.type,
                wordCount: replyWordCount,
                sentenceCount: replyForMetrics ? Math.max(1, terminalPunctuationCount) : 0,
                ...(persona === 'solon' ? { verdict: atlasResponse.verdict ?? null } : {}),
            });

            // Plain text for a plain reply; the full envelope whenever the turn
            // carries a card payload — see chatHistoryContentFor. That keeps a
            // reloaded thread's simulation/cascade/affordability/complaint/
            // places cards intact while stopping ordinary chat from storing
            // (and risking leaking) raw JSON.
            const assistantContent = chatHistoryContentFor(atlasResponse);
            // The row id is minted here, not by the insert, so the bubble, any
            // card keyed on it (a proposal's idempotency reference) and every
            // retry of the insert share one identity.
            const assistantRowId = Crypto.randomUUID();
            const savedRow: Message | null = await saveMessage(
                'assistant',
                assistantContent,
                convId!,
                assistantRowId,
            );
            // This reply is paid for (a quota slot and a model call), so a
            // failed insert must never throw it away. Show it under the id the
            // row WILL have, and keep trying to store it in the background.
            const savedAssistantMsg: Message = savedRow ?? {
                id: assistantRowId,
                role: 'assistant',
                content: assistantContent,
                created_at: new Date().toISOString(),
                conversation_id: convId!,
            };
            if (!savedRow) persistReplyInBackground(savedAssistantMsg, user!.id);

            // Record the client-only fields FIRST, outside the generation
            // guard: the reload triggered by committing a newly created
            // conversation id (finally block below) rebuilds messages from
            // DB rows, and applyClientMeta is what puts these back on.
            // The structured payload and any action proposal are client-only
            // too — `content` is now plain text, so this map is the ONLY
            // place they survive the reload the finally block triggers.
            const actionProposal = atlasResponse.action_proposal ?? null;
            // `atlasResponse` is ALWAYS truthy, so the old `|| atlasResponse`
            // arm made this branch unconditional and parked a full envelope
            // for every single turn in a Map that is never pruned. Keep the
            // envelope only when it carries something a card can render —
            // the same rule chatHistoryContentFor persists by.
            // ...plus the reply TYPE when it isn't a plain chat turn: the
            // affordability spinner at render time keys off `parsed.type`,
            // and a typed envelope whose *_data hasn't landed yet would
            // otherwise lose its type the moment the reload fires.
            const keepStructured =
                envelopeHasStructure(atlasResponse) || atlasResponse.type !== 'chat'
                // A memory receipt, offer or forget request is client-only too.
                || memoryEnvelopeHasUi(atlasResponse.memory);
            if (roastTurn || actionProposal || keepStructured) {
                clientMetaRef.current.set(savedAssistantMsg.id, {
                    ...(roastTurn ? { roast: true } : null),
                    ...(actionProposal ? { actionProposal } : null),
                    ...(keepStructured ? { structured: atlasResponse } : null),
                });
                trimClientMeta();
            }
            // This reply just arrived, so it gets the word-by-word reveal.
            // Marked here rather than in render: renderMessage must stay a
            // pure read, or a re-render mid-animation could flip the row
            // onto the static renderer and snap the words into place.
            revealIdsRef.current.add(savedAssistantMsg.id);
            setReplyLanded(true);
            if (stillCurrent()) {
                setMessages(prev => {
                    if (prev.some(m => m.id === savedAssistantMsg.id)) {
                        return prev.map(m => (m.id === savedAssistantMsg.id ? applyClientMeta(m) : m));
                    }
                    return [
                        {
                            ...savedAssistantMsg,
                            roast: roastTurn || undefined,
                            actionProposal,
                            structured: atlasResponse,
                        },
                        ...prev,
                    ];
                });
            }
            if (roastTurn) {
                // Remember which reply this was so the bubble can offer the
                // share card even after the client-only `roast` flag is gone.
                roastReplyIdsRef.current.add(savedAssistantMsg.id);
                try { Analytics.roastCompleted(); } catch { /* best-effort */ }
            }

            // ── Affordability engine (A5) ──────────────────────────────
            // Fire asynchronously so it never delays the message render.
            if (atlasResponse.type === 'affordability') {
                setAffSearchingIds(prev => {
                    const next = new Set(prev);
                    next.add(savedAssistantMsg.id);
                    return next;
                });
                void (async () => {
                    try {
                        // Build daysUntilPayday + committedBeforePayday.
                        // Use cycleDaysRemaining from context when present (> 0);
                        // otherwise fall back to a fresh profile fetch + getPayCycle.
                        let daysUntilPayday: number = context!.cycleDaysRemaining > 0
                            ? context!.cycleDaysRemaining
                            : 0;
                        let nextPaydayISO: string | null = null;
                        let committedBeforePayday = 0;
                        let payFrequency: string | null = null;

                        const [{ data: profileCycleRow }, creditedMarker] = await Promise.all([
                            supabase
                                .from('profiles')
                                .select('pay_day, next_payday, working_days_only, pay_frequency, stretch_horizon_days, monthly_income')
                                .eq('id', user!.id)
                                .single(),
                            // Own tolerant query: a pre-migration DB must not fail the select above.
                            fetchLastCreditedPayday(supabase, user!.id),
                        ]);
                        const profileCycle = withLastCreditedPayday(profileCycleRow, creditedMarker);
                        if (profileCycle) {
                            payFrequency = profileCycle.pay_frequency ?? null;
                            const cycle = getPayCycle(profileCycle, new Date());
                            if (daysUntilPayday <= 0) {
                                daysUntilPayday = cycle.daysRemaining;
                            }
                            nextPaydayISO = cycle.nextPayday?.toISOString() ?? null;
                        }

                        // Sum obligations due on or before nextPayday
                        if (nextPaydayISO) {
                            const nextPaydayDate = new Date(nextPaydayISO);
                            committedBeforePayday = (context!.upcomingObligations ?? [])
                                .filter(o => new Date(o.next_due_date) <= nextPaydayDate)
                                .reduce((sum, o) => sum + o.total_amount, 0);
                        } else {
                            // No nextPayday known — sum all upcoming obligations
                            committedBeforePayday = (context!.upcomingObligations ?? [])
                                .reduce((sum, o) => sum + o.total_amount, 0);
                        }

                        const expectedIncome = context!.isIrregularIncome
                            ? undefined
                            : context!.monthlyIncome;

                        // parseAffordabilityData: the optional shopping fields
                        // (price_min, price_max, …) are null on older replies.
                        const affData = parseAffordabilityData((atlasResponse as any).affordability_data);

                        // Daily figures. The pool is what is LEFT today plus the
                        // WHOLE-day allowance for each day after it — never
                        // `safeToSpend × days`: what is left shrinks as the day is
                        // spent, so it is not a rate (audit 2026-09-29 B3).
                        // The wallet-based fallback is only for accounts with NO
                        // budget configured (it used to fire on safeToSpend === 0,
                        // flipping an overspent day to a rosier verdict).
                        // An active runway spreads its allowance over ITS days left, not
                        // the pay cycle's (allowance × days must equal what is left).
                        const daysForCalc = context!.hasActiveRunway && context!.runwayDaysLeft != null
                            ? Math.max(1, context!.runwayDaysLeft)
                            : Math.max(1, daysUntilPayday);
                        const { dailyRate, leftToday, todaySpending } = resolveAffordabilityDaily({
                            hasActiveRunway: !!context!.hasActiveRunway,
                            safeToSpend: context!.safeToSpend,
                            dailyAllowance: context!.dailyAllowance,
                            cycleBudget: context!.cycleBudget,
                            limitingConstraint: context!.limitingConstraint,
                            isStretchMode: !!context!.isStretchMode,
                            walletBalance: context!.walletBalance,
                            committedBeforePayday,
                            days: daysForCalc,
                            todaySpending: context!.todaySpending,
                        });

                        const affordabilityInput: AffordabilityInput = {
                            price: affData?.price ?? null,
                            balance: context!.walletBalance,
                            safeToSpendDaily: dailyRate,
                            safeToSpendToday: leftToday,
                            todaySpending,
                            daysUntilPayday: daysForCalc,
                            // Stretch's allowance is spread over the horizon, not the
                            // pay cycle, and its money IS cash: without these the pool
                            // was allowance × pay-cycle days (audit 2026-09-29).
                            stretchHorizonDays: context!.isStretchMode ? context!.stretchHorizonDays : null,
                            startOfDayCash: context!.startOfDayLiquid ?? null,
                            committedBeforePayday,
                            expectedIncome,
                            payFrequency,
                            nextPaydayISO,
                            currency: context!.currencyCode,
                        };
                        const result = evaluateAffordability(affordabilityInput);
                        // The engine reports no allowance AT ALL (inputs failed to
                        // load): the card still renders, but no offer is ever scored
                        // against guessed figures — impact stays 'unknown'.
                        const financesUnknown = context!.cycleBudget == null && context!.limitingConstraint == null;
                        const shoppingInput: AffordabilityInput | null = financesUnknown ? null : affordabilityInput;

                        Analytics.affordabilityCheck({
                            verdict: result.verdict,
                            has_price: result.price != null,
                            is_pro: !!isPro,
                        });
                        // An affordability check is a core activation action
                        // (the anti-impulse wedge). Mark it so affordability-
                        // only users count as activated — the PMF activation
                        // definition. No-ops if already activated.
                        void markActivatedOnce('affordability_check');
                        void claimReferrerRewardOnce();

                        // Fetch product suggestions when: there's an item_query,
                        // verdict is red, or price is null (open-ended browse).
                        // Skip when GREEN/AMBER with a stated price and no item_query.
                        const shouldFetchProducts =
                            !!affData?.item_query ||
                            result.verdict === 'red' ||
                            result.price == null;

                        // Which fallback named the item; the query itself (AI text
                        // from the chat) never goes to analytics.
                        const querySource = affData?.item_query
                            ? 'item_query'
                            : affData?.item_label ? 'item_label' : 'default';

                        // What to search for, with the user's range and the suggested
                        // cap kept apart (lib/shoppingIntent.ts). A skip (nothing
                        // named, or no spending capacity) means no shopping section.
                        const intent = shouldFetchProducts
                            ? buildShoppingRequest({
                                atlas: affData,
                                currencyCode: context!.currencyCode,
                                region: context!.region,
                                affordabilityInput: shoppingInput,
                                result: shoppingInput ? result : null,
                            })
                            : null;
                        // With shoppingSearchV1 on, search is tap-only (runShoppingSearch does
                        // nothing), so this old card must not publish a loading state it can't end.
                        const request = intent?.kind === 'search' && !FEATURE_FLAGS.shoppingSearchV1 ? intent.request : null;

                        // Publish the card FIRST, with the shopping section marked
                        // in-flight, so a slow or failed search is visible rather than
                        // indistinguishable from one that never ran.
                        setAffordabilityById(prev => ({
                            ...prev,
                            [savedAssistantMsg.id]: {
                                result,
                                itemLabel: affData?.item_label ?? null,
                                shopping: request
                                    ? emptyShoppingState('loading', request)
                                    : intent?.kind === 'skip' && intent.reason === 'unsupported_market'
                                        ? emptyShoppingState('unsupported_market', null)
                                        : undefined,
                                affordabilityInput: shoppingInput,
                                shoppingRequest: request,
                                querySource,
                                region: context!.region,
                            },
                        }));

                        if (request) {
                            // Never throws — failures arrive as card states.
                            await runShoppingSearch(savedAssistantMsg.id, {
                                request,
                                affordabilityInput: shoppingInput,
                                result,
                                region: context!.region,
                                querySource,
                            });
                        }
                    } catch (e) {
                        // Non-fatal — the message still renders as a plain
                        // text_reply bubble — but no longer silent: if a card
                        // is already on screen, its shopping section says so.
                        if (__DEV__) console.warn('[affordability] card/product flow failed', e);
                        setAffordabilityById(prev => {
                            const entry = prev[savedAssistantMsg.id];
                            if (!entry) return prev;
                            return {
                                ...prev,
                                [savedAssistantMsg.id]: {
                                    ...entry,
                                    shopping: entry.shoppingRequest
                                        ? emptyShoppingState('error', entry.shoppingRequest)
                                        : entry.shopping,
                                },
                            };
                        });
                    } finally {
                        setAffSearchingIds(prev => {
                            const next = new Set(prev);
                            next.delete(savedAssistantMsg.id);
                            return next;
                        });
                    }
                })();
            }

            Analytics.atlasMessageSent({ isPro: isPro === true, persona });
            // Reaching the AI is the real activation moment for this product
            // (the funnel's biggest cliff), not logging a transaction. Mark it
            // so AI-first users count as activated; no-ops if already activated.
            void markActivatedOnce('atlas_message');
            // Credit the "first money read" win on the dashboard's First Wins
            // checklist — only Atlas counts as the read (Solon is the call).
            if (persona === 'atlas') void markFirstReadDone(user?.id);
            // Activation just fired — redeem any pending referral so the reward
            // is credited on activation, not install (growth plan #6).
            void claimReferrerRewardOnce();
            // A successful answer is a value moment — after a few, warmly upsell
            // free users once (growth plan #8). No-ops for Pro / once already seen.
            void maybeShowValueMomentPaywall();

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        } catch (error: any) {
            if (error?.name === 'AbortError') {
                // The user chose to stop waiting (or left the screen). A request
                // the server already accepted may still have used a chat or the
                // free Nearby try, so the real numbers are re-read rather than a
                // refunded turn being promised (handleStoppedWait).
                handleStoppedWait();
                return;
            }
            if (__DEV__) console.error('Atlas send error:', error);
            if (error?.message === 'ATLAS_QUOTA') {
                await reconcileAtlasCounter();
                setPaywallTrigger('atlas_limit');
                setPaywallVisible(true);
                return;
            }
            const isTimeout = error?.message === 'ATLAS_TIMEOUT';
            const isNetworkError = error?.message?.includes('network') || error?.message?.includes('fetch') || error?.message?.includes('Failed to fetch');
            let errContent: string;
            if (isTimeout) {
                errContent = translateUiString(persona === 'solon'
                    ? 'Solon is taking too long to respond. Please check your connection and try again.'
                    : 'Atlas is taking too long to respond. Please check your connection and try again.');
            } else if (isNetworkError) {
                errContent = translateUiString('No internet connection. Please check your network and try again.');
            } else {
                errContent = translateUiString(persona === 'solon'
                    ? 'Solon couldn\'t process that right now. Please try again in a moment.'
                    : 'Atlas couldn\'t process that right now. Please try again in a moment.');
            }
            const localErrMsg: Message = {
                id: `err-${Date.now()}`,
                role: 'assistant',
                content: errContent,
                created_at: new Date().toISOString(),
                conversation_id: convId ?? undefined,
                localOnly: true,
                // Everything that lands here (timeout, offline, unexpected
                // throw) is worth one more try.
                ...(persistedUserMsg ? { retry: { userMessageId: persistedUserMsg.id, text: userMessage } } : {}),
            };
            if (stillCurrent()) setMessages(prev => [localErrMsg, ...prev]);
            await reconcileAtlasCounter();
        } finally {
            if (activeRequestRef.current === requestController) activeRequestRef.current = null;
            setCancellableRequest(current => (current === requestController ? null : current));
            setSending(false);
            // Here, not at the start of a send: check-ins and Find Money set `sending` too,
            // and a reply left marked as landed would hide their thinking bubble.
            setReplyLanded(false);
            isSendingRef.current = false; bumpIdle();
            if (newlyCreatedConvId && stillCurrent()) { adoptedConversationIdRef.current = newlyCreatedConvId; skipReloadConversationIdRef.current = newlyCreatedConvId; setCurrentConversationId(newlyCreatedConvId); setHasMoreOlder(false); }
        }
    };

    // ── Atlas Check-ins ────────────────────────────────────────────────────────
    //
    // A push / dashboard card deep-links here with ?checkin=<uuid>. Atlas opens
    // the row and SPEAKS FIRST from a template — no model call, no daily-quota
    // spend — then the next thing the user does is treated as the answer to
    // that one question. Only the cheaper-swap research that follows is Pro.
    //
    // Every bubble in this flow is localOnly: the durable record of the
    // exchange is the atlas_checkins row (items + advice + status), not
    // chat_history, and persisting a summary line whose swap rows can't be
    // replayed would leave a stranded sentence (the same reason the "find me
    // money" answer is local-only).

    const appendCheckinBubble = useCallback((
        content: string,
        extra?: { advice?: CheckinAdvice; currency?: string },
    ) => {
        setMessages(prev => [{
            id: `checkin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            role: 'assistant' as const,
            localOnly: true,
            content,
            created_at: new Date().toISOString(),
            conversation_id: currentConversationIdRef.current ?? undefined,
            ...(extra?.advice ? { checkinAdvice: extra.advice } : {}),
            ...(extra?.currency ? { checkinCurrency: extra.currency } : {}),
        }, ...prev]);
    }, []);

    /**
     * Free user (or a server 402) → say what they'd get, then the shared
     * paywall.
     *
     * `resume` is the answer the gate just refused. It MUST be stashed: by this
     * point the row is already 'answered', and 'answered' is excluded from both
     * fetchPendingCheckins and the seeding effect — so a user who converts on
     * this very paywall would otherwise be left with their answer stranded and
     * no way back to it. The paywall's onSubscribe replays it.
     */
    const showCheckinGate = useCallback((
        checkinId: string,
        resume?: { checkin: AtlasCheckin; items: CheckinItem[]; source: 'text' | 'receipt' },
    ) => {
        // Only worth resuming when there is an actual answer to act on — the
        // pre-camera gate has no items yet, and that row is still 'opened', so
        // the dashboard card can simply offer it again.
        pendingCheckinGateRef.current = resume && resume.items.length > 0 ? resume : null;
        // Wind the row back to 'opened' so a user who closes the paywall and
        // subscribes some other day isn't stranded: 'answered' is invisible to
        // the dashboard card and the seed effect, 'opened' is re-offered. The
        // items already persisted on the row survive this status write.
        void updateCheckinStatus(checkinId, 'opened');
        try { track('checkin_gate_shown', { checkin_id: checkinId }); } catch { /* best-effort */ }
        appendCheckinBubble(t('checkin_gate_message'));
        setPaywallTrigger('atlas_checkin');
        setPaywallVisible(true);
    }, [appendCheckinBubble, t]);

    /**
     * "Not now" — the deliberate way out. Without it the only exits were
     * answering or a failure cascade, which is how a user ends up re-triggering
     * the same failing call forever. Writes the terminal 'dismissed' status so
     * the dashboard card and any future push stop offering this one too.
     */
    const handleCheckinDismiss = useCallback(() => {
        const checkin = activeCheckinRef.current;
        if (!checkin) return;
        endCheckinInterview();
        try { track('checkin_dismissed', { checkin_id: checkin.id, status_before: checkin.status }); } catch { /* best-effort */ }
        void updateCheckinStatus(checkin.id, 'dismissed');
        appendCheckinBubble(t('checkin_dismissed'));
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    }, [appendCheckinBubble, endCheckinInterview, t]);

    /**
     * Deliberately trivial: split on line breaks / commas / semicolons and pass
     * each fragment through as a name. "bread £1.20" stays "bread £1.20" —
     * price parsing is the server's job, and a half-clever client regex here
     * would silently drop the number it failed to understand.
     */
    const parseCheckinItems = useCallback((text: string): CheckinItem[] => {
        const items = text
            .split(/[\n,;]+/)
            .map(s => s.replace(/^[\s\-•*]+/, '').trim())
            .filter(s => s.length > 0)
            .slice(0, 25)
            .map(name => ({ name }));
        // Nothing splittable (one long sentence, or only punctuation) → send it
        // whole rather than an empty list the server can do nothing with.
        return items.length > 0 ? items : [{ name: text.trim() }];
    }, []);

    const runCheckinAdvice = useCallback(async (
        checkin: AtlasCheckin,
        items: CheckinItem[],
        source: 'text' | 'receipt',
        opts?: { proConfirmed?: boolean },
    ) => {
        try {
            track('checkin_answered', {
                checkin_id: checkin.id,
                source,
                item_count: items.length,
            });
        } catch { /* best-effort */ }
        setSending(true);
        try {
            // Persist the answer BEFORE the fallible advice call, so a failed
            // request costs a retry rather than everything they just typed.
            await updateCheckinStatus(checkin.id, 'answered', { items });

            if (!opts?.proConfirmed) {
                const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
                setIsPro(liveIsPro);
                if (!liveIsPro) {
                    endCheckinInterview();
                    showCheckinGate(checkin.id, { checkin, items, source });
                    return;
                }
            }

            // Budget snapshot rides along so "you're on track" is a grounded
            // judgment, not flattery. Reading via the ref-less state is fine
            // here: context is loaded before the interview can start (the
            // seed effect gates on it).
            const advice = await requestCheckinAdvice(checkin, items, language, {
                monthly_income: context?.monthlyIncome,
                // Unknown stays unknown: no figure beats a fabricated £0.
                safe_to_spend: context?.safeToSpendKnown === false ? undefined : context?.safeToSpend,
            });

            const parts: string[] = [];
            // Honest coaching cuts both ways: when the verdict is that the
            // habit is fair value and on budget, LEAD with the affirmation —
            // the user should hear they're doing something right.
            if (advice.verdict === 'fair') parts.push(t('checkin_fair_intro'));
            if (advice.summary) parts.push(advice.summary);
            if (advice.alternatives.length === 0) {
                if (!advice.summary && advice.verdict !== 'fair') parts.push(t('checkin_advice_empty'));
                // A 'fair' verdict has just told them this habit is good value.
                // Following that with "that's about £X back in your pocket"
                // takes it straight back — the prose must not argue with
                // itself. The per-item rows below can still stand: each one is
                // framed as a swap for that item, not as a verdict on the habit.
            } else if (
                advice.verdict !== 'fair'
                && advice.est_monthly_saving != null
                && advice.est_monthly_saving > 0
            ) {
                parts.push(fillTokens(t('checkin_advice_saving'), {
                    '{amount}': checkinMoney(advice.est_monthly_saving, checkin.currency_code),
                }));
            }
            const content = parts.join('\n\n')
                || (advice.alternatives.length > 0 ? t('checkin_advice_intro') : t('checkin_advice_empty'));

            // Answered → back to normal chat before the bubble lands, so a fast
            // follow-up message can never be swallowed as a second answer.
            checkinFailuresRef.current = 0;
            endCheckinInterview();
            appendCheckinBubble(content, {
                advice: advice.alternatives.length > 0 ? advice : undefined,
                currency: checkin.currency_code,
            });
            void updateCheckinStatus(checkin.id, 'advised', {
                items,
                advice,
                est_monthly_saving: advice.est_monthly_saving,
            });
            try {
                track('checkin_advised', {
                    checkin_id: checkin.id,
                    verdict: advice.verdict,
                    alternatives: advice.alternatives.length,
                    // Banded, with its currency: the exact saving never leaves the device.
                    est_monthly_saving_band: typeof advice.est_monthly_saving === 'number'
                        ? amountBand(advice.est_monthly_saving)
                        : undefined,
                    currency_iso: currencyIso(checkin.currency_code),
                });
            } catch { /* best-effort */ }
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        } catch (error: any) {
            const msg = error?.message ?? '';
            if (msg === 'PRO_REQUIRED') {
                endCheckinInterview();
                showCheckinGate(checkin.id, { checkin, items, source });
                return;
            }
            if (__DEV__) console.warn('[checkin] advice failed', error);
            const failures = checkinFailuresRef.current + 1;
            checkinFailuresRef.current = failures;
            try {
                track('checkin_error', {
                    checkin_id: checkin.id,
                    // The closed code, never the error text.
                    ...errorCode(error),
                    attempt: failures,
                });
            } catch { /* best-effort */ }
            // First failure: the row is already 'answered', so keeping the
            // interview armed makes the next thing they type a retry.
            // SECOND consecutive failure: stop. Whatever is broken is not going
            // to fix itself on attempt three, and an armed composer that keeps
            // swallowing messages into a failing call is worse than losing the
            // check-in. Status stays 'answered' — their answer is saved, and
            // the dashboard card can offer it again later.
            if (failures >= CHECKIN_MAX_ADVICE_FAILURES) {
                endCheckinInterview();
                appendCheckinBubble(t('checkin_error_final'));
            } else {
                appendCheckinBubble(t('checkin_error'));
            }
        } finally {
            setSending(false);
        }
    }, [appendCheckinBubble, showCheckinGate, endCheckinInterview, language, t, context]);

    /**
     * "Scan receipt" — the other half of the opener's offer. Reuses the
     * split-bill receipt scanner (gemini-proxy scan_receipt_items) and maps its
     * line items straight onto the check-in answer.
     *
     * The Pro check runs BEFORE the camera: shooting a receipt only to be told
     * the answer is Pro would be a rotten trade, and scan_receipt_items is
     * itself a Pro action that would 402 anyway.
     */
    const handleCheckinScan = useCallback(async () => {
        const checkin = activeCheckinRef.current;
        if (!checkin || sending || isSendingRef.current) return;
        isSendingRef.current = true;
        setSending(true);
        try {
            const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
            setIsPro(liveIsPro);
            if (!liveIsPro) {
                endCheckinInterview();
                showCheckinGate(checkin.id);
                return;
            }

            // [] = cancelled or permission denied — both are a silent no-op.
            const shots = await openCamera({
                mode: 'receipt',
                subject: translateUiString('Receipt'),
                maxShots: 1,
                footnote: translateUiString('Photos are read, then discarded — never stored'),
            });
            if (shots.length === 0) return;
            const images = await readCapturedReceiptImages(shots);

            const scanned = await scanReceipt(images, checkin.currency_code);
            const items: CheckinItem[] = scanned.lineItems
                // Drop the synthetic tax/service/discount rows — they aren't
                // things you can buy somewhere cheaper.
                .filter(li => li.kind === 'item')
                .map(li => ({ name: li.name, price: li.lineTotal, qty: li.quantity }));
            if (items.length === 0) {
                appendCheckinBubble(t('checkin_scan_empty'));
                return;
            }
            await runCheckinAdvice(checkin, items, 'receipt', { proConfirmed: true });
        } catch (error) {
            if (__DEV__) console.warn('[checkin] receipt scan failed', error);
            appendCheckinBubble(t('checkin_scan_failed'));
        } finally {
            setSending(false);
            isSendingRef.current = false; bumpIdle();
        }
    }, [sending, appendCheckinBubble, runCheckinAdvice, showCheckinGate, endCheckinInterview, openCamera, t, bumpIdle]);

    // Deep link: stashai://assistant/atlas?checkin=<uuid>.
    //
    // Gated on `loading` + `context` like the synthesized persona opener below,
    // because loadMessages replaces `messages` wholesale and a bubble seeded
    // before it settles is silently wiped. Those gates alone are NOT enough:
    // loadConversations resolves independently and may auto-resume a thread
    // AFTER loading has already gone false, wiping the opener a second time.
    //
    // Gating on a non-null currentConversationId (what the persona opener does)
    // would trade that race for a worse bug — currentConversationId legitimately
    // stays null when the user has no Atlas thread, or when the last one is too
    // stale to resume, which is the common case for someone arriving days later
    // from a check-in push. So instead this effect is RE-RUNNABLE: capturing the
    // param is one-shot, seeding is not. The conversation-change effect disarms
    // the interview but leaves the id pending on an auto-resume, and
    // currentConversationId in the deps brings us back here to re-open it in the
    // resumed thread. An explicit switch clears the pending id instead, so the
    // check-in can never follow the user into a thread they chose.
    useEffect(() => {
        // Capture the param once PER ID, then clear it from the URL so going
        // back can't re-open the same check-in. A different id arriving on an
        // already-mounted screen is a new check-in and re-arms everything.
        const linked = typeof params.checkin === 'string' ? params.checkin.trim() : '';
        if (linked && linked !== capturedCheckinIdRef.current) {
            // Whatever the previous check-in was doing, it is superseded.
            endCheckinInterview();
            capturedCheckinIdRef.current = linked;
            pendingCheckinIdRef.current = linked;
            // A new check-in must not inherit the previous one's exhausted
            // retry budget, its "already told them it failed" latch, or its
            // in-flight guard.
            checkinSeedAttemptsRef.current = 0;
            checkinSeedingRef.current = false;
            checkinLoadErrorShownRef.current = false;
            // Supersede any fetch still in flight for the previous id.
            checkinSeedGenRef.current += 1;
            try { router.setParams({ checkin: '' } as never); } catch { /* non-fatal */ }
        }

        const checkinId = pendingCheckinIdRef.current;
        if (!checkinId || persona !== 'atlas') return;
        if (loading || !context || !user?.id) return;
        if (checkinSeedingRef.current) return;      // fetch already in flight
        if (activeCheckinRef.current) return;       // already armed and on screen
        if (checkinSeedAttemptsRef.current >= CHECKIN_MAX_SEED_ATTEMPTS) return;

        checkinSeedingRef.current = true;
        // Suppress the generic "Hey, I'm Atlas" greeting SYNCHRONOUSLY: the
        // persona-opener effect runs in this same flush, so flipping this after
        // the awaited fetch below would let both greetings land. Reverted if the
        // row turns out to be unusable, so a stale deep link doesn't leave the
        // user with no opener at all.
        const openerWasPending = !hasFetchedOpener.current;
        hasFetchedOpener.current = true;
        const userId = user.id;
        const seedGen = checkinSeedGenRef.current;
        void (async () => {
            try {
                const result = await fetchCheckin(checkinId, userId);
                // A newer check-in was captured while this was in flight — its
                // seed owns the screen now, so drop this one entirely.
                if (seedGen !== checkinSeedGenRef.current) return;

                // The READ failed (offline, dropped connection). Do NOT burn
                // the deep link: keep it pending, say so once, and let the
                // effect's next context/focus tick retry. Only these failed
                // attempts count against the cap.
                if (!result.ok) {
                    checkinSeedAttemptsRef.current += 1;
                    if (openerWasPending) hasFetchedOpener.current = false;
                    if (!checkinLoadErrorShownRef.current) {
                        checkinLoadErrorShownRef.current = true;
                        appendCheckinBubble(t('checkin_load_error'));
                    }
                    return;
                }

                const row = result.row;
                // Genuinely missing, foreign, or already answered/advised/
                // dismissed → do nothing at all. No bubble, no alert, no crash;
                // the user just lands in a normal Atlas chat.
                if (!row || (row.status !== 'pending' && row.status !== 'opened')) {
                    pendingCheckinIdRef.current = null;
                    if (openerWasPending) hasFetchedOpener.current = false;
                    return;
                }

                void updateCheckinStatus(row.id, 'opened');
                // Funnel event — once per row, not once per re-seed.
                if (checkinOpenedTrackedRef.current !== row.id) {
                    checkinOpenedTrackedRef.current = row.id;
                    try {
                        track('checkin_opened', {
                            checkin_id: row.id,
                            cadence: row.cadence,
                        });
                    } catch { /* best-effort */ }
                }

                const openerKey = row.cadence === 'weekly'
                    ? 'checkin_opener_weekly'
                    : row.cadence === 'monthly'
                        ? 'checkin_opener_monthly'
                        : 'checkin_opener_biweekly';
                const opener = fillTokens(t(openerKey), {
                    '{amount}': checkinMoney(row.avg_amount, row.currency_code),
                    '{merchant}': row.merchant_label || row.merchant,
                    '{monthly}': checkinMoney(row.monthly_estimate, row.currency_code),
                });

                // Opened cleanly — a later transient failure on this same
                // check-in gets to speak up again.
                checkinLoadErrorShownRef.current = false;
                setInterviewCheckin(row);
                appendCheckinBubble(opener);
                setOpenerResolved(true);
            } finally {
                // Only release the guard if a newer capture hasn't already
                // reset it for its own seed.
                if (seedGen === checkinSeedGenRef.current) checkinSeedingRef.current = false;
            }
        })();
    }, [
        params.checkin, persona, loading, context, currentConversationId,
        user?.id, t, appendCheckinBubble, setInterviewCheckin, endCheckinInterview,
    ]);

    // `textOverride` is set by the one-shot auto-send (deep link / chip /
    // retry); a typed send reads the composer. The Send button passes the
    // press event here, hence the typeof guard rather than a truthiness check.
    const sendMessage = useCallback(async (textOverride?: unknown, opts?: { askKey?: string }): Promise<SendOutcome> => {
        const fromQueue = typeof textOverride === 'string';
        const userMessage = (fromQueue ? textOverride : inputText).trim();
        const done = (outcome: SendOutcome): SendOutcome => {
            atlasDiag('send.outcome', { route: persona, convId: currentConversationIdRef.current, requestKey: opts?.askKey, outcome });
            return outcome;
        };
        if (!userMessage) return done('empty');
        if (sending) return done('busy');
        if (!context) return done('no_context');
        // Pre-flight connectivity check — a known-offline device gets a clear
        // answer with the draft intact, instead of a 30s spinner ending in a
        // string-sniffed network error. Debounced isOnline can read stale-true;
        // that case still lands in the existing error path unchanged.
        if (!isOnline) {
            // A queued question stays queued (the footer already says so and
            // it fires on reconnect): no alert, no draft move. Only the composer
            // path alerts, where the text is genuinely still in the box.
            if (!fromQueue) {
                Alert.alert(
                    translateUiString('No internet connection'),
                    translateUiString("Atlas needs a connection to reply. Your message is still in the box — send it once you're back online."),
                );
            }
            return done('offline');
        }
        // A1 — synchronous guard against a fast double-tap. `sending` state
        // hasn't flipped yet at this point (executeSend sets it after two
        // awaits below), so a second tap landing in that window would
        // otherwise slip past the check above.
        if (isSendingRef.current) return done('busy');
        isSendingRef.current = true;

        // Settle the queued ask as 'started' the moment the optimistic bubble
        // is added (executeSend calls this in the same sync block), so the
        // queued bubble and the real one swap in one render.
        let accepted = false;
        const onAccepted = () => {
            accepted = true;
            const key = opts?.askKey;
            if (key && isMountedRef.current) setAsk(settle(askStateRef.current, key, 'started'));
        };

        try {
        // Check-in interview — Atlas asked a question, so this message is the
        // ANSWER to it, not a chat turn: handled entirely locally (no Gemini
        // chat call, no free-tier message spent) and read from the ref twin
        // because this closure's state can be one render stale.
        const interviewCheckin = activeCheckinRef.current;
        if (interviewCheckin) {
            setInputText('');
            setMessages(prev => [{
                id: `checkin-answer-${Date.now()}`,
                role: 'user' as const,
                localOnly: true,
                content: userMessage,
                created_at: new Date().toISOString(),
                conversation_id: currentConversationIdRef.current ?? undefined,
            }, ...prev]);
            await runCheckinAdvice(interviewCheckin, parseCheckinItems(userMessage), 'text');
            return done('handled_locally');
        }

        // Live Pro check — always re-check RevenueCat on every send
        const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
        // Left the screen during the preflight: send nothing (the `finally`
        // below releases the double-tap guard). executeSend re-checks too.
        if (!isMountedRef.current) return done('failed');
        setIsPro(liveIsPro);

        // Check Atlas message limit for free users
        const atlasCheck = await canUseAtlas();
        if (!isMountedRef.current) return done('failed');
        setAtlasResetAt(atlasCheck.resetAt);
        if (!atlasCheck.allowed) {
            // The per-message cap is the most common paywall trigger; instrument
            // it like startNewChat does, so the funnel isn't blind to it.
            // paywall_viewed (with trigger + arm) is fired centrally by the modal.
            Analytics.atlasLimitReached();
            // A held question auto-sent right after buying can be refused once
            // more while the entitlement syncs; don't put the paywall back in
            // front of someone who just paid (the question returns as a draft).
            if (heldAutoSentRef.current !== userMessage) {
                setPaywallTrigger('atlas_limit');
                setPaywallVisible(true);
            }
            setAtlasRemaining(0);
            isSendingRef.current = false; bumpIdle();
            // Refused send: the composer is about to give way to the Pro panel,
            // so a draft there would be invisible. Hold the question above the
            // panel instead; it sends when they go Pro.
            setHeldQuestion(userMessage);
            setInputText('');
            // This send is abandoned, so the roast flag must not survive into
            // whatever the user types next.
            roastModeRef.current = false;
            return done('refused_quota');
        }

        if (atlasCheck.limit !== Infinity) {
            const remaining = atlasCheck.limit - atlasCheck.used;

            // Optimistically reflect this send in the free-chat count
            // (atlasCheck.used is the pre-send count; the server consumes one on
            // send). Re-synced from the server on the next focus.
            setAtlasRemaining(Math.max(0, remaining - 1));
        }

        await executeSend(userMessage, onAccepted);
        // executeSend only declines before it adds the bubble (screen left, or
        // the context vanished): report that honestly instead of 'started'.
        if (!accepted) return done(isMountedRef.current ? 'no_context' : 'failed');
        return done('started');
        } catch (error) {
            // Same as before (the promise rejects); the fire effect turns this
            // into a recovered draft rather than a silent drop.
            atlasDiag('send.outcome', { route: persona, convId: currentConversationIdRef.current, requestKey: opts?.askKey, outcome: 'failed' });
            throw error;
        } finally {
            // A rejected RevenueCat sync / quota check above must never leave
            // the double-tap guard latched — that would silently block every
            // future send until remount. Redundant with executeSend's own
            // reset on the happy path; setting false twice is harmless.
            isSendingRef.current = false; bumpIdle();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inputText, sending, context, user, messages, currentConversationId, createNewConversation, saveMessage, isOnline, isPro, persona, setAsk, bumpIdle]);

    // They went Pro with a question held → send it through the normal path.
    // The ref remembers the one we auto-sent, so a second refusal of the same
    // question (entitlement still syncing) hands it back as a draft instead of
    // looping.
    useEffect(() => {
        // Never during a check-in interview: sendMessage would take the held
        // chat question as the interview's answer.
        if (isPro !== true || !heldQuestion || sending || !context) return;
        if (activeCheckinRef.current || isSendingRef.current) return;
        const question = heldQuestion;
        setHeldQuestion(null);
        if (heldAutoSentRef.current === question) {
            setInputText(question);
            return;
        }
        heldAutoSentRef.current = question;
        void sendMessage(question);
    }, [isPro, heldQuestion, sending, context, sendMessage]);

    // The free window reset while a question was held → it goes back in the
    // composer, which is showing again.
    useEffect(() => {
        if (isPro !== false || !heldQuestion || atlasRemaining <= 0) return;
        setInputText(heldQuestion);
        setHeldQuestion(null);
    }, [isPro, atlasRemaining, heldQuestion]);

    // Deep-link auto-ask. stashai://assistant/<persona>?ask=<question> (from an
    // iOS Shortcut / Siri phrase, "Discuss with Atlas" buttons) queues the
    // question as a pending bubble, then sends it automatically — so "Ask
    // Solon if I should buy this" lands as a real message instead of just
    // opening an empty chat. The composer stays empty throughout.
    //
    // Capture the param and clear it from the URL so navigating back doesn't
    // re-send. A newer ask replaces an unsent one (newest intent wins). The
    // initial ?ask= already seeded askState, so the same text is not re-armed.
    useEffect(() => {
        const ask = typeof params.ask === 'string' ? params.ask.trim() : '';
        if (!ask) return;
        const q = askStateRef.current.queued;
        if (!(q && q.source === 'deep_link' && q.text === ask)) armAutoAsk(ask, 'deep_link');
        try { router.setParams({ ask: '' } as never); } catch { /* non-fatal */ }
    }, [params.ask, armAutoAsk]);

    // Solon hand-offs (R5): the dashboard Solon flags push ?solonFlag=, the
    // impulse modal's "Discuss" pushes ?solonImpulse=. Decoded into ONE
    // localized question (needs the currency symbol, so it waits for context
    // rather than dropping the param), armed once per distinct value, and the
    // params are cleared so back/forward cannot re-send. Persona stays as routed.
    const handoffSeenRef = useRef<string | null>(null);
    useEffect(() => {
        const impulse = typeof params.solonImpulse === 'string' ? params.solonImpulse : '';
        const flag = typeof params.solonFlag === 'string' ? params.solonFlag : '';
        if (!impulse && !flag) return;
        const sig = `${impulse}\u0000${flag}`;
        if (handoffSeenRef.current === sig) {
            try { router.setParams({ solonImpulse: '', solonFlag: '' } as never); } catch { /* non-fatal */ }
            return;
        }
        // Wait for the context itself, not for a non-empty symbol: an unknown
        // currency has no symbol and must not block hand-offs forever. The
        // param stays until the context lands.
        const symbol = context?.currencySymbol;
        if (!context) return;
        handoffSeenRef.current = sig;
        const seeded = seedFromHandoffParams(
            { solonImpulse: impulse || undefined, solonFlag: flag || undefined },
            { currencySymbol: symbol ?? '', currencyCode: context.currencyCode },
        );
        try { router.setParams({ solonImpulse: '', solonFlag: '' } as never); } catch { /* non-fatal */ }
        if (seeded) armAutoAsk(seeded.text, 'handoff', seeded.intentId);
        else atlasDiag('ask.drop', { route: persona, outcome: 'handoff_unparsed' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `context` is read only for readiness; its symbol/code are the deps that matter
    }, [params.solonImpulse, params.solonFlag, !!context, context?.currencySymbol, context?.currencyCode, armAutoAsk, persona]);

    // Fire the queued ask once it can go: money context ready, online, no other
    // send running. The dispatcher HOLDS the ask while it is in flight and only
    // settle() (by key) removes it, so a refusal ('busy' / 'no_context' /
    // 'offline') re-queues instead of vanishing. sendIdleTick wakes this up when
    // a send releases isSendingRef (a ref the render cycle cannot see).
    // sendMessage applies the usual gating, so a free user over their limit sees
    // the paywall rather than a silent send.
    useEffect(() => {
        const st = askStateRef.current; // ref, not the closure: StrictMode runs this twice
        const env = { contextReady: !!context, online: isOnline, busy: sending || isSendingRef.current };
        if (!canFire(st, env)) return;
        const b = begin(st);
        if (!b.ask) return;
        const ask = b.ask;
        setAsk(b.state);
        atlasDiag('ask.begin', { route: persona, convId: currentConversationIdRef.current, requestKey: ask.key, intentId: ask.intentId, gen: ask.attempts });
        // Arm the roast flag in the SAME tick as the send it belongs to, and
        // only when the text actually going out is the roast seed. The heat
        // rides along on exactly the same condition — arming it any earlier
        // would let it survive into a send that isn't the roast.
        if (pendingRoastSeedRef.current !== null) {
            // By intent id, not text: the seed is localized and a language
            // change between arm and fire must not turn the roast into a chat.
            const isRoastSeed = ask.intentId === 'atlas.roast';
            roastModeRef.current = isRoastSeed;
            if (isRoastSeed) {
                // The pending level is always written alongside the seed; the
                // fallback only guards against a future caller breaking that
                // invariant — better a default heat than silently reusing the
                // previous roast's.
                roastLevelRef.current = pendingRoastLevelRef.current ?? DEFAULT_ROAST_LEVEL;
            }
            pendingRoastSeedRef.current = null;
            pendingRoastLevelRef.current = null;
        }
        const t0 = Date.now();
        sendIntentRef.current = ask.intentId ? { text: ask.text, intentId: ask.intentId } : null;
        void (async () => {
            let outcome: SendOutcome;
            try {
                outcome = await sendMessage(ask.text, { askKey: ask.key });
            } catch {
                outcome = 'failed';
            }
            // A refused send ('busy' / 'offline' / 'no_context') never reached executeSend: drop its intent.
            if (sendIntentRef.current?.text === ask.text) sendIntentRef.current = null;
            if (!isMountedRef.current) return; // no setState after unmount
            const cur = askStateRef.current;
            const stillOurs = cur.inFlightKey === ask.key;
            atlasDiag('ask.settle', { route: personaRef.current, requestKey: ask.key, intentId: ask.intentId, outcome, ms: Date.now() - t0 });
            setAsk(settle(cur, ask.key, outcome));
            // A throw before the optimistic bubble existed (e.g. the entitlement
            // check rejected) would otherwise lose the question silently: hand
            // it back as a draft when the composer is free.
            if (outcome === 'failed' && stillOurs && !inputTextRef.current.trim()) {
                setInputText(ask.text);
            }
        })();
    }, [askState, context, isOnline, sending, sendIdleTick, sendMessage, setAsk, persona]);

    // R3: an ask that has waited 15 s for the money context flips the footer to
    // "could not load" + Retry. Cancelled when the context lands, the ask goes,
    // or the screen unmounts; a later success still sends without user action.
    const hasContext = !!context;
    const hasQueuedAsk = !!askState.queued;
    useEffect(() => {
        if (hasContext) { setContextSlow(false); return; }
        if (!hasQueuedAsk) return;
        setContextSlow(false);
        return createContextDeadline(15000, () => setContextSlow(true));
    }, [hasContext, hasQueuedAsk, deadlineEpoch]);

    const askStatus = statusFor(askState, {
        contextReady: hasContext,
        online: isOnline,
        busy: false,
        contextError,
        contextSlow,
    });
    const handleAskRetry = useCallback(() => {
        setContextSlow(false);
        setDeadlineEpoch((n) => n + 1);
        setAsk(retryNow(askStateRef.current));
        void fetchContext();
    }, [setAsk, fetchContext]);
    const handleAskKeepDraft = useCallback(() => {
        const r = keepAsDraft(askStateRef.current);
        if (r.draft === null) return;
        setAsk(r.state);
        atlasDiag('ask.drop', { route: personaRef.current, outcome: 'kept_as_draft' });
        const draft = r.draft;
        setInputText((cur) => (cur.trim() ? `${cur.trim()} ${draft}` : draft));
    }, [setAsk]);

    // Tap-to-retry on a failed AI turn. The user's question was already saved
    // before the model call failed, so a naive "put it back in the composer"
    // would leave the thread reading question / error / question / answer.
    // Instead: drop the orphaned row (best-effort — RLS lets a user delete
    // their own chat_history), remove both bubbles from the list, then arm the
    // same one-shot auto-send the deep link and chips use, so the retry still
    // goes through every gate in sendMessage.
    const handleRetryTurn = useCallback((retry: { userMessageId: string; text: string }, errorId: string) => {
        if (sending || isSendingRef.current) return;
        try { Analytics.chatRetryTapped({ persona }); } catch { /* best-effort */ }
        setMessages(prev => prev.filter(m => m.id !== errorId && m.id !== retry.userMessageId));
        void supabase.from('chat_history').delete().eq('id', retry.userMessageId).then(({ error }) => {
            if (error && __DEV__) console.warn('[chat] could not delete orphaned user message', error.message);
        });
        armAutoAsk(retry.text, 'retry');
    }, [sending, persona, armAutoAsk]);

    // ── "Find me money" quick action ────────────────────────────────────────
    //
    // Deliberately NOT routed through sendMessage: this is a structured
    // one-shot (leaks + ideas + goal tie), not a chat turn, and its answer is a
    // card rather than prose. It shares sendMessage's re-entry guard so the two
    // can never run at once, and it costs one of the 5 free daily Atlas turns —
    // that's enforced server-side in the gemini-proxy allowlist, not here.
    const handleFindMoney = useCallback(async () => {
        if (!user?.id || isSendingRef.current) return;
        isSendingRef.current = true;
        setSending(true);
        const languageRequest = await captureLanguageRequest();
        try {
            const result = await findMoney(user.id);
            assertLanguageRequestCurrent(languageRequest);
            try {
                Analytics.atlasFindMoneyUsed({
                    income_mode: result.incomeMode,
                    has_high_goal: result.hasHighGoal,
                });
            } catch { /* best-effort */ }

            const opening = result.opening
                || translateUiString("Here's what I can see from your side of things.");
            const bubble: Message = {
                id: `find-money-${Date.now()}`,
                role: 'assistant',
                // Local-only: this answer is a card, and persisting the opening
                // line alone would replay as a stranded sentence with no card.
                localOnly: true,
                content: isFindMoneyEmpty(result)
                    ? translateUiString("I couldn't find a solid leak in your spending right now — which is genuinely good news. The ideas below are the better bet.")
                    : opening,
                created_at: new Date().toISOString(),
                conversation_id: currentConversationId ?? undefined,
                findMoney: result,
            };
            setMessages(prev => [bubble, ...prev]);
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        } catch (error: any) {
            if (error?.name === 'AbortError') return;
            if (__DEV__) console.error('Find money error:', error);
            if (error?.message === 'ATLAS_QUOTA') {
                setPaywallTrigger('atlas_limit');
                setPaywallVisible(true);
                return;
            }
            Alert.alert(translateUiString('Atlas'), t('find_money_failed'));
        } finally {
            setSending(false);
            isSendingRef.current = false; bumpIdle();
            // Free users just spent one of their five — keep the counter honest.
            if (isPro !== true) {
                try {
                    const check = await canUseAtlas();
                    setAtlasResetAt(check.resetAt);
                    if (check.limit !== Infinity) {
                        setAtlasRemaining(Math.max(0, check.limit - check.used));
                    }
                } catch { /* non-fatal */ }
            }
        }
    }, [user?.id, currentConversationId, isPro, t, bumpIdle]);

    // Deep link: stashai://assistant/atlas?findMoney=1 (from the hub's CTA).
    // Fires exactly once, and only after the financial context has loaded — the
    // answer is worthless without it.
    const findMoneyFiredRef = useRef(false);
    useEffect(() => {
        if (findMoneyFiredRef.current) return;
        if (params.findMoney !== '1' || persona !== 'atlas') return;
        if (!context || sending) return;
        findMoneyFiredRef.current = true;
        try { router.setParams({ findMoney: '' } as never); } catch { /* non-fatal */ }
        void handleFindMoney();
    }, [params.findMoney, persona, context, sending, handleFindMoney]);

    // ── "Roast Me" ─────────────────────────────────────────────────────────────
    //
    // Entry point for stashai://assistant/atlas?roast=1 (dashboard invite) and
    // for the in-chat retry after a statement scan. The roast is FREE — it runs
    // through the normal gated send path like any other Atlas turn, so a free
    // user over their daily cap sees the usual paywall rather than a dead button.
    //
    // Order matters: the thin-data check runs BEFORE any conversation is
    // created. A free user's monthly new-conversation quota must not be spent
    // just to be told "scan your statements first", and the redirect reads
    // better inline in the thread they're already in.
    //
    // Heat (RoastHeatSheet) sits between the gates and the send: every gate that
    // could refuse this roast — thin data, the daily Atlas cap, the monthly
    // new-conversation cap — is checked BEFORE the slider appears, so a user
    // never picks "No Mercy" and gets a paywall for their trouble.

    // The half of the flow that runs once the heat is known: remember it, get a
    // fresh thread if needed, and seed the send.
    const proceedRoast = useCallback(async (source: RoastSource, level: RoastLevel) => {
        if (!user?.id || isSendingRef.current) return;
        roastPreparingRef.current = true;
        setRoastPreparing(true);
        try {
            // Fire-and-forget: pre-set next time's slider, and record that the
            // sheet has done its teaching job so deep-link roasts stop asking.
            void setLastRoastLevel(user.id, level);
            void markRoastHeatSheetSeen(user.id);

            // A fresh thread — a roast landing mid-conversation reads as a
            // non-sequitur. If the Pro/quota gate fired instead, the paywall is
            // already up: bail rather than seeding into the previous chat.
            // The empty-thread chip is ALREADY on a fresh thread, so it skips
            // the new-conversation gate entirely — a free user at their monthly
            // conversation cap must not eat a paywall for a thread that needed
            // no new conversation.
            if (source !== 'chat_chip') {
                const started = await startNewChatInternal();
                if (!started) return;
            }

            // Seed the opening message through the SAME one-shot auto-send the
            // ?ask= deep link uses — so the free-tier cap and paywall are handled
            // exactly as for a typed message. The roast flag and its heat are
            // armed by that effect, in the same tick as the send.
            const seed = translateUiString('Roast my spending');
            pendingRoastSeedRef.current = seed;
            pendingRoastLevelRef.current = level;
            armAutoAsk(seed, source === 'chat_chip' ? 'starter' : 'deep_link', 'atlas.roast');
        } finally {
            roastPreparingRef.current = false;
            setRoastPreparing(false);
        }
    }, [user?.id, startNewChatInternal, armAutoAsk]);

    const handleRoast = useCallback(async (source: RoastSource, levelOverride?: RoastLevel) => {
        if (!user?.id || roastPreparingRef.current || roastPreparing || isSendingRef.current) return;
        if (heatSheetVisibleRef.current) return; // slider already up for this attempt
        roastPreparingRef.current = true;
        setRoastPreparing(true);
        // Any earlier attempt is abandoned the moment a new one starts, so no
        // stale roast arming can survive into this (or a later) send.
        pendingRoastSeedRef.current = null;
        pendingRoastLevelRef.current = null;
        roastModeRef.current = false;
        try {
            try { Analytics.roastOpened({ source }); } catch { /* best-effort */ }

            // Nothing to roast → point at the scanner instead of shipping a
            // generic "you like coffee" roast that burns the joke. Local-only:
            // it's a redirect, not a conversation turn worth replaying.
            const check = await checkRoastData(user.id);
            if (!check.enough) {
                try { Analytics.roastTooThin({ transactions: check.transactions }); } catch { /* best-effort */ }
                setMessages(prev => [{
                    id: `roast-thin-${Date.now()}`,
                    role: 'assistant',
                    localOnly: true,
                    roastThin: true,
                    content: translateUiString("I'd love to roast you, but I can barely see your spending — there's almost nothing logged in the last few months. Scan a bank statement and I'll have plenty of material."),
                    created_at: new Date().toISOString(),
                    conversation_id: currentConversationId ?? undefined,
                }, ...prev]);
                await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                return;
            }

            // How hard? An explicit level (the 🔥 chip's own sheet already asked,
            // or the dashboard passed ?roast_level=) skips straight to the roast.
            if (levelOverride !== undefined) {
                await proceedRoast(source, levelOverride);
                return;
            }

            const lastLevel = await getLastRoastLevel(user.id);
            // The chip ALWAYS asks (it's the deliberate "set the dial" entry
            // point); a deep link asks only until the user has seen the sheet
            // once, then trusts their last choice.
            const needsSheet = source === 'chat_chip' || !(await hasSeenRoastHeatSheet(user.id));
            if (!needsSheet) {
                await proceedRoast(source, lastLevel);
                return;
            }

            // Pre-gate BEFORE the slider: same checks the send (and, for the
            // non-chip sources, startNewChatInternal) would apply, so the
            // paywall lands instead of the sheet rather than after it. Both
            // helpers are read-only — nothing is consumed by asking.
            const atlasCheck = await canUseAtlas();
            setAtlasResetAt(atlasCheck.resetAt);
            if (!atlasCheck.allowed) {
                setAtlasRemaining(0);
                try { Analytics.atlasLimitReached(); } catch { /* best-effort */ }
                setPaywallTrigger('atlas_limit');
                setPaywallVisible(true);
                return;
            }
            if (source !== 'chat_chip') {
                const convCheck = await canCreateNewConversation();
                if (!convCheck.allowed) {
                    setPaywallTrigger('conversation_limit');
                    setPaywallVisible(true);
                    return;
                }
            }

            heatSheetSourceRef.current = source;
            setHeatSheetInitialLevel(lastLevel);
            heatSheetVisibleRef.current = true;
            // Start the keyboard down BEFORE the sheet mounts. The chip list
            // uses keyboardShouldPersistTaps, so arriving here with the
            // composer focused is a real path, and the sheet is laid out
            // inside this screen's root KeyboardAvoidingView — a raised
            // keyboard shrinks the box its 610pt card is measured against.
            // The sheet dismisses again on mount (it must stay correct if a
            // second caller ever appears); doing it here first is what buys
            // the retraction a head start on the mount.
            Keyboard.dismiss();
            setHeatSheetVisible(true);
            // The flow resumes in handleHeatConfirm / handleHeatDismiss.
        } finally {
            roastPreparingRef.current = false;
            setRoastPreparing(false);
        }
    }, [user?.id, roastPreparing, proceedRoast, currentConversationId]);

    // Slider confirmed → this IS a roast fire, at this heat, in this voice.
    const handleHeatConfirm = useCallback(async (level: RoastLevel) => {
        if (!heatSheetVisibleRef.current) return; // second tap on the same CTA
        const source = heatSheetSourceRef.current ?? 'chat_chip';
        heatSheetSourceRef.current = null;
        heatSheetVisibleRef.current = false;
        setHeatSheetVisible(false);
        try { Analytics.roastLevelChosen({ source, level }); } catch { /* best-effort */ }
        // The character lives on the PROFILE ROW the server reads, so the write
        // has to land before the prompt goes out — setCharacter resolves after
        // the write (or its rollback) and never throws. A failed write is not a
        // reason to withhold the roast: it just gets roasted in the old voice.
        if (pendingCharacter !== solonCharacter) {
            await setSolonCharacter(pendingCharacter, 'roast');
        }
        void proceedRoast(source, level);
    }, [proceedRoast, pendingCharacter, solonCharacter, setSolonCharacter]);

    // Dismissed without confirming → the roast never happened. Nothing was
    // seeded yet (proceedRoast is what seeds), so cancelling is just clearing
    // the arming refs and releasing the preparing flag.
    //
    // roastFiredRef is deliberately left latched: it is per-mount, and the
    // ?roast=1 param was already cleared, so this can't re-pop on this mount
    // while a LATER visit still gets a fresh ref and a fresh invitation. The
    // seen-flag stays unset too — a dismissed sheet taught nothing.
    const handleHeatDismiss = useCallback(() => {
        heatSheetSourceRef.current = null;
        heatSheetVisibleRef.current = false;
        setHeatSheetVisible(false);
        // An uncommitted character pick dies with the sheet, or the next open
        // would show a selection the profile never took.
        setPendingCharacter(solonCharacter);
        pendingRoastSeedRef.current = null;
        pendingRoastLevelRef.current = null;
        roastModeRef.current = false;
        roastPreparingRef.current = false;
        setRoastPreparing(false);
    }, [solonCharacter]);

    // Deep link: stashai://assistant/atlas?roast=1[&roast_level=N] (dashboard
    // RoastMeModal). Fires once, and only once the financial context has loaded
    // — a roast without the numbers is exactly the generic filler we're avoiding.
    //
    // roast_level is currently never sent (all producers push bare ?roast=1 —
    // see the params doc); if a future caller passes a valid one we fire at
    // that heat immediately, and without one handleRoast decides whether this
    // user still needs to be asked.
    useEffect(() => {
        if (roastFiredRef.current) return;
        if (params.roast !== '1' || persona !== 'atlas') return;
        if (!context || sending) return;
        roastFiredRef.current = true;
        const linkedLevel = Number(params.roast_level);
        const level = isRoastLevel(linkedLevel) ? linkedLevel : undefined;
        try { router.setParams({ roast: '', roast_level: '' } as never); } catch { /* non-fatal */ }
        void handleRoast('dashboard_popup', level);
    }, [params.roast, params.roast_level, persona, context, sending, handleRoast]);

    // Roast tail CTAs. No agentic actions system — these are plain navigations
    // and one seeded follow-up question.
    // ── Starters (R4/R6) ────────────────────────────────────────────────────
    //
    // Rows come from the intent registry (lib/atlasStarters): routing and
    // analytics use the stable id; the label and the text that is inserted or
    // sent are the English source run through the translation system, so a
    // Dutch user never sends English. prefill -> composer + keyboard (nothing
    // sends); send -> the queued, gated path; action -> the dedicated flow.
    const [suggestionsOpen, setSuggestionsOpen] = useState(false);
    const starterRows = useMemo(
        () => startersFor(persona).map((st) => resolveStarter(st)),
        // `language` re-resolves the labels when the app language changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [persona, language],
    );
    const handleStarter = useCallback((row: (typeof starterRows)[number], position: number) => {
        try {
            // `chip` is the stable intent id (not the localized label).
            Analytics.coachEmptyPromptTapped({ chip: row.id, position, persona });
        } catch { /* best-effort */ }
        setSuggestionsOpen(false);
        if (row.kind === 'action') {
            if (row.id === 'atlas.find_money') void handleFindMoney();
            else if (row.id === 'atlas.roast') void handleRoast('chat_chip');
            return;
        }
        tapMarkRef.current = { intentId: row.id, t0: Date.now() };
        if (row.kind === 'prefill') {
            setInputText(row.text);
            // Next frame: the composer may still be disabled by `sending` or
            // an unmounted keyboard; focusing synchronously can be a no-op.
            requestAnimationFrame(() => composerRef.current?.focus());
            return;
        }
        armAutoAsk(row.text, 'starter', row.id);
    }, [persona, handleFindMoney, handleRoast, armAutoAsk]);

    // First-thread rule: a fresh thread, nothing in flight, nothing typed
    // shows the list directly. Later in a thread the same list sits behind a
    // quiet "Suggested questions" disclosure (R6), so users never have to
    // start a new chat just to see the questions again.
    const threadPending = !conversationsLoaded || threadLoadedFor !== currentConversationId;
    const showStarters = !queuedAsk && messages.length <= 1 && !sending && !threadPending;
    const showSuggestionsToggle = !queuedAsk && messages.length > 1;
    // These sit at the foot of the inverted thread, so taking one away moves every
    // message on screen: the first letter typed dropped the thread, a send moved it
    // again and the reply a third time. While typing or waiting they keep their place,
    // unseen and untappable.
    const suggestionsAtRest = !sending && !inputText.trim();
    useEffect(() => { setSuggestionsOpen(false); }, [currentConversationId, persona]);
    useEffect(() => { if (sending || queuedAsk || inputText.trim()) setSuggestionsOpen(false); }, [sending, queuedAsk, inputText]);
    const suggestionsExpanded = showSuggestionsToggle && suggestionsAtRest && suggestionsOpen;
    const suggestionsSlotHidden = suggestionsAtRest ? undefined : ({
        style: styles.suggestionsAway,
        pointerEvents: 'none',
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
    } as const);

    // tap -> first visible feedback (the queued bubble, or the prefilled
    // composer). Ids and milliseconds only, never text. Marks older than 2 s
    // are discarded so an unrelated later change is not attributed to a tap.
    useEffect(() => {
        const mark = tapMarkRef.current;
        if (!mark || (!queuedAsk && !inputText)) return;
        tapMarkRef.current = null;
        const ms = Date.now() - mark.t0;
        if (ms < 2000) atlasDiag('ux.tap_feedback', { route: persona, intentId: mark.intentId, ms });
    }, [queuedAsk, inputText, persona]);

    const handleRoastBudgetCta = useCallback(() => {
        try { Analytics.roastBudgetCtaTapped(); } catch { /* best-effort */ }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        // Same hand-off the 'Adjust Budget' simulation CTA uses: the dashboard
        // owns EditBudgetModal.
        requestBudgetModalOpen();
        router.navigate('/(tabs)');
    }, []);

    const handleRoastSwapsCta = useCallback(() => {
        if (sending || isSendingRef.current) return;
        try { Analytics.roastSwapsCtaTapped(); } catch { /* best-effort */ }
        // Deliberately NOT a roast turn — the follow-up should be helpful, not
        // another beating.
        const text = translateUiString('Give me cheaper alternatives for my worst categories.');
        armAutoAsk(text, 'starter', 'roast.swaps');
    }, [sending, armAutoAsk]);

    const handleRoastScanCta = useCallback(() => {
        try { Analytics.roastScanCtaTapped(); } catch { /* best-effort */ }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        // The scanner screen keeps its own <ProGate featureKey="scanReceipts">;
        // nothing extra is gated here and the roast itself stays free.
        // Lazy require: this screen still loads (jest) before lib/expenseJourney.ts exists.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        safeEmit(() => require('../../lib/expenseJourney').noteExpenseEntryPoint('atlas_roast_cta'));
        router.push('/scan-expenses' as never);
    }, []);

    // ── Atlas memory opt-in popup ──────────────────────────────────────────────
    //
    // Asks once, in the private Atlas chat only, whether Atlas may remember what
    // the user tells it (hooks/useAtlasMemoryPrompt.ts, lib/atlasMemoryPrompt.ts).
    // It never competes with another surface: it waits for a calm screen, and it
    // sits out the whole visit when the user is already doing something (sending,
    // or arrived by a deep link: ?ask=, ?roast=, a check-in, "Discuss with
    // Atlas") or has just met the first-visit intro. Latched the moment a param
    // shows up (at mount, or on a link delivered to an already-open Atlas),
    // because those params are cleared as soon as they are consumed.
    const memoryPromptEntryRef = useRef(false);
    if (params.ask || params.roast || params.checkin || params.findMoney || params.memory) {
        memoryPromptEntryRef.current = true;
    }
    // A screen covered by another route must neither show the popup nor spend its
    // once-per-session ask.
    const isScreenFocused = useIsFocused();
    const memoryPrompt = useAtlasMemoryPrompt({
        userId: user?.id,
        eligible: persona === 'atlas' && !loading && atlasIntroChecked,
        blocked: !isScreenFocused || drawerVisible || paywallVisible || proSheetVisible || personaMenuVisible
            || historyCoachActive || personaCoachActive || heatSheetVisible || roastPreparing,
        engaged: sending || atlasIntroVisible || memoryPromptEntryRef.current,
    });

    // ── Chat-history coach-mark ────────────────────────────────────────────────
    //
    // The single most common "where did my chat go?" confusion: users tap + for
    // a new chat and assume the old thread is gone. One spotlight on the Menu
    // icon fixes it. Shown ONCE per user (its own AsyncStorage key, independent
    // of the dashboard walkthrough) and only when there is history worth
    // pointing at — spotlighting an empty drawer teaches nothing.
    const historyCoachSteps = useMemo<CoachStep[]>(() => [{
        targetRef: menuButtonRef,
        radius: 12,
        title: translateUiString('Your past chats live here', memoLanguage),
        body: translateUiString('Starting a new chat never deletes the old ones — tap the menu to jump back into any conversation.', memoLanguage),
    }], [memoLanguage]);

    // Latches on the first activation so CoachMarks' onClose (which fires even
    // when the seen-key already existed) can't bounce this back into a
    // true→false→true render loop.
    const historyCoachAttemptedRef = useRef(false);
    useEffect(() => {
        if (historyCoachActive || historyCoachAttemptedRef.current) return;
        if (!user?.id || loading) return;
        // ≥1 prior conversation besides the one currently open.
        const priorCount = conversations.filter(c => c.id !== currentConversationId).length;
        if (priorCount < 1) return;
        // Never stack on top of a focus-capturing surface — including the other
        // coach-mark and the roast heat sheet.
        if (drawerVisible || paywallVisible || atlasIntroVisible || sending || proSheetVisible) return;
        if (personaCoachActive || heatSheetVisible || memoryPrompt.shownThisVisit) return;
        const timer = setTimeout(() => {
            historyCoachAttemptedRef.current = true;
            setHistoryCoachActive(true);
        }, 900);
        return () => clearTimeout(timer);
    }, [
        user?.id, loading, conversations, currentConversationId,
        drawerVisible, paywallVisible, atlasIntroVisible, proSheetVisible,
        sending, historyCoachActive, personaCoachActive, heatSheetVisible,
        memoryPrompt.shownThisVisit,
    ]);

    // ── Persona-switcher coach-mark ────────────────────────────────────────────
    //
    // The ATLAS/SOLON header pill is a button, and nothing says so: users who
    // land in one coach never discover the other. One spotlight on the pill,
    // once per user, on its own AsyncStorage key (independent of both the
    // dashboard tour and the chat-history mark).
    const personaCoachSteps = useMemo<CoachStep[]>(() => [{
        targetRef: personaPillRef,
        radius: 999,
        title: translateUiString('Two coaches, one tap', memoLanguage),
        body: translateUiString('Tap here to switch between Atlas and Solon anytime.', memoLanguage),
    }], [memoLanguage]);

    // A roast entry in flight owns the screen — the deep-link param at mount, or
    // the heat sheet on its way up. Captured at mount because the param is
    // cleared as soon as the roast fires, and the roast itself continues well
    // after that.
    const roastEntryAtMountRef = useRef(params.roast === '1');

    // Same latch discipline as the history mark: set only when we actually
    // activate, so CoachMarks' already-seen onClose can't loop us.
    const personaCoachAttemptedRef = useRef(false);
    useEffect(() => {
        if (personaCoachActive || personaCoachAttemptedRef.current) return;
        if (!user?.id || loading) return;
        // No stacked teaching moments: a roast is a whole moment of its own.
        if (roastEntryAtMountRef.current || heatSheetVisible || roastPreparing) return;
        // Never stack on top of a focus-capturing surface (the history mark
        // wins if both are eligible — it fires on a shorter timer).
        if (drawerVisible || paywallVisible || atlasIntroVisible || sending || proSheetVisible) return;
        // One teaching moment per mount: if the history mark fired (or is up),
        // the persona mark waits for a future visit rather than queuing behind it.
        if (personaMenuVisible || historyCoachActive || historyCoachAttemptedRef.current) return;
        // The memory popup, once shown, is this visit's teaching moment.
        if (memoryPrompt.shownThisVisit) return;
        const timer = setTimeout(() => {
            personaCoachAttemptedRef.current = true;
            setPersonaCoachActive(true);
        }, 1400);
        return () => clearTimeout(timer);
    }, [
        user?.id, loading, heatSheetVisible, roastPreparing,
        drawerVisible, paywallVisible, atlasIntroVisible, proSheetVisible,
        sending, personaMenuVisible, historyCoachActive, personaCoachActive,
        memoryPrompt.shownThisVisit,
    ]);

    // The user found the pill on their own → the lesson is learnt. Burn the
    // seen-key directly (CoachMarks only writes it when IT closes) and pull the
    // mark down if it happened to be up.
    useEffect(() => {
        if (!personaMenuVisible || !user?.id) return;
        personaCoachAttemptedRef.current = true;
        setPersonaCoachActive(false);
        AsyncStorage.setItem(`${PERSONA_COACH_SEEN_KEY}_${user.id}`, '1').catch(() => { });
    }, [personaMenuVisible, user?.id]);

    // Atlas Nearby toggle — free users get the Pro sheet (unless they still
    // have their one free try); Pro users and free-try users get the
    // permission request (and a clear denial path) right when they tap the
    // pin, NOT discovered later at send time.
    const handleNearbyTogglePress = useCallback(async () => {
        // Entitlement not resolved yet — ignore the tap rather than flashing
        // the paywall at a user who may well be Pro.
        if (isPro === null) return;
        // Same for a free user whose free tries are still loading: the pin
        // shows no lock yet, so a tap must not open the paywall either.
        if (isPro === false && freeTriesLoading) return;
        if (isPro === false && !nearbyFreeTry) {
            openProSheet('nearbyRecommendations');
            return;
        }
        // What the pin SHOWS decides on/off: a free user's saved toggle alone
        // renders as off, so their tap turns Nearby on rather than off.
        if (isPro === true ? nearbyEnabled : nearbyActive) {
            setNearbyEnabled(false);
            nearbyEnabledRef.current = false;
            setFreeNearbyOptIn(false);
            nearbyFreeTryRef.current = false;
            try { await AsyncStorage.setItem(ATLAS_NEARBY_ENABLED_KEY, 'false'); } catch { /* non-fatal */ }
            return;
        }
        if (nearbyRequesting) return;
        setNearbyRequesting(true);
        nearbyEnabledRef.current = true;
        try {
            const coords = await getNearbyCoords();
            if (!coords) {
                nearbyEnabledRef.current = false;
                const permitted = await hasLocationPermission();
                Alert.alert(
                    translateUiString(permitted ? 'Location unavailable' : 'Location access needed'),
                    translateUiString(permitted ? 'Could not get your location. Please try again.' : 'Turn on location for Stash in Settings to get nearby recommendations from Atlas.'),
                );
                return;
            }
            setNearbyEnabled(true);
            nearbyEnabledRef.current = true;
            if (isPro === false) {
                setFreeNearbyOptIn(true);
                nearbyFreeTryRef.current = true;
            }
            try { await AsyncStorage.setItem(ATLAS_NEARBY_ENABLED_KEY, 'true'); } catch { /* non-fatal */ }
            if (user?.id) void maybeOfferHalalPreference(user.id, (enabled) => { halalOnlyRef.current = enabled; });
        } finally {
            setNearbyRequesting(false);
        }
    }, [isPro, freeTriesLoading, nearbyFreeTry, nearbyActive, nearbyEnabled, nearbyRequesting, user?.id, openProSheet]);

    // Atlas check-in — cheaper swaps for what the user told us they buy. Same
    // contract as PlacesCard/FindMoneyCard: rendered from the validated server
    // payload, never from the prose, and every outbound URL goes through
    // wrapAffiliate. A row with no url is plain text, never a dead tap target.
    // Lives OUTSIDE the main render path because check-in bubbles are
    // localOnly and take renderMessage's localOnly early return.
    const renderCheckinAdviceCard = (item: Message) => {
        if (!item.checkinAdvice || item.checkinAdvice.alternatives.length === 0) return null;
        return (
            <View style={styles.checkinAdviceCard}>
                {item.checkinAdvice.alternatives.map((alt, i) => {
                    const code = item.checkinCurrency || context?.currencyCode || userCurrencyCode;
                    // A null url is the NORMAL case for a grounded pick
                    // (lib/atlasCheckin strips the expiring Google redirect),
                    // not a reason to drop the link: with a merchant to search,
                    // buildProductUrl constructs a stable, affiliate-attributable
                    // URL instead. Only a row with neither gets no tap target.
                    const link = (alt.url || alt.merchant)
                        ? wrapAffiliate(buildProductUrl({
                            name: alt.suggestion,
                            retailer: alt.merchant,
                            url: alt.url ?? undefined,
                            regionCode: context?.region,
                        }))
                        : null;
                    const meta = [
                        alt.merchant || '',
                        // > 0, not != null: the model emits 0 for "price unknown"
                        // (e.g. the user never priced the item) and "instead of
                        // £0.00" is worse than saying nothing.
                        alt.est_price != null && alt.est_price > 0
                            ? fillTokens(t('checkin_advice_price'), { '{amount}': checkinMoney(alt.est_price, code) })
                            : '',
                        alt.current_est_price != null && alt.current_est_price > 0
                            ? fillTokens(t('checkin_advice_instead_of'), { '{amount}': checkinMoney(alt.current_est_price, code) })
                            : '',
                        alt.est_saving_per_cycle != null && alt.est_saving_per_cycle > 0
                            ? fillTokens(t('checkin_advice_saves'), { '{amount}': checkinMoney(alt.est_saving_per_cycle, code) })
                            : '',
                    ].filter(Boolean).join(' · ');
                    // "View at " with nothing after it is the tell of a blank
                    // merchant — fall back to the domain, then to a bare "View".
                    const linkName = alt.merchant || alt.merchant_domain || '';
                    const linkLabel = linkName
                        ? fillTokens(t('checkin_advice_view'), { '{merchant}': linkName })
                        : t('checkin_advice_view_generic');
                    return (
                        <View key={`${item.id}-alt-${i}`} style={styles.checkinAltRow}>
                            <Text style={styles.checkinAltTitle}>{alt.suggestion}</Text>
                            {!!meta && <Text style={styles.checkinAltMeta}>{meta}</Text>}
                            {!!alt.why && <Text style={styles.checkinAltWhy}>{alt.why}</Text>}
                            {!!link && (
                                <Pressable
                                    style={styles.checkinAltLink}
                                    onPress={() => {
                                        try { Analytics.affiliateLinkClick({ retailer: linkName || 'unknown' }); } catch { /* best-effort */ }
                                        void WebBrowser.openBrowserAsync(link);
                                    }}
                                    accessibilityRole="link"
                                    accessibilityLabel={linkLabel}
                                >
                                    <Text style={styles.checkinAltLinkText} numberOfLines={1}>{linkLabel}</Text>
                                </Pressable>
                            )}
                        </View>
                    );
                })}
                <Text style={styles.checkinDisclosure}>{translateUiString(AFFILIATE_DISCLOSURE)}</Text>
            </View>
        );
    };

    // Atlas memory: what happened to memory on this reply, under the bubble.
    // Receipts and cards come ONLY from the validated server block; the notice
    // lines exist only for confirmed writes.
    const renderMemoryExtras = (item: Message) => {
        if (persona !== 'atlas' || item.role !== 'assistant' || item.localOnly || !user) return null;
        const memory = item.structured?.memory;
        if (!memory) return null;
        const notice = memoryNoticeKind(memory);
        const offer = memoryOfferToShow(memory);
        const forget = memory.forget_request;
        const showOffer = !!offer;
        if (!notice && !showOffer && !forget) return null;
        const outcomeKey = `${user.id}:${item.id}`;
        return (
            <View style={[styles.bubbleWrapper, styles.atlasWrapper]} testID={`memory-extras-${item.id}`}>
                {notice ? <MemoryNotice kind={notice} count={memoryNoticeCount(memory)} onPress={notice === 'failed' ? undefined : openAtlasMemory} /> : null}
                {showOffer ? (
                    <MemoryOptInCard
                        candidate={offer.candidate}
                        turnRef={offer.turn_ref}
                        outcomeKey={`offer:${outcomeKey}`}
                        messageKey={outcomeKey}
                        conversationId={item.conversation_id ?? currentConversationId}
                        secondary={!!item.actionProposal}
                        onOpenMemory={openAtlasMemory}
                    />
                ) : null}
                {forget ? <MemoryForgetCard request={forget} outcomeKey={`forget:${outcomeKey}`} /> : null}
            </View>
        );
    };

    // One starter row. The Pressable keeps the long-standing testIDs and
    // ph-labels; the registry id rides on the label Text as `starter-<id>`.
    // No numberOfLines: long Dutch / large-text labels must stay fully readable.
    const renderStarterRow = (row: (typeof starterRows)[number], i: number) => {
        const solonIndex = persona === 'solon' ? i : -1;
        const testID =
            row.id === 'atlas.can_i_afford' ? 'atlas-afford-starter'
            : row.id === 'atlas.find_money' ? 'atlas-find-money-chip'
            : row.id === 'atlas.roast' ? 'atlas-roast-chip'
            : solonIndex >= 0 ? `solon-chip-${solonIndex}`
            : undefined;
        const phLabel =
            row.id === 'atlas.can_i_afford' ? 'atlas.chip-afford'
            : row.id === 'atlas.find_money' ? 'atlas.chip-find-money'
            : row.id === 'atlas.roast' ? 'atlas.chip-roast'
            : persona === 'solon' ? 'atlas.chip-solon'
            : 'atlas.chip-prompt';
        return (
            <Pressable
                ph-label={phLabel}
                key={row.id}
                style={styles.starterRow}
                onPress={() => handleStarter(row, i + 1)}
                disabled={row.id === 'atlas.roast' && roastPreparing}
                accessibilityRole="button"
                accessibilityLabel={row.label}
                testID={testID}
            >
                <Text style={styles.starterText} testID={`starter-${row.id}`}>{row.label}</Text>
                <ArrowRight size={16} color={textTok.muted} />
            </Pressable>
        );
    };

    // Memoised list data (R8): a new array identity every render re-diffed the
    // whole list on each keystroke. The queued row's timestamp is fixed at arm
    // time, so it does not change either.
    const queuedItem = useMemo<Message | null>(
        () => (askState.queued
            ? {
                id: 'queued-deep-link',
                role: 'user' as const,
                content: askState.queued.text,
                created_at: new Date(askState.queued.armedAt).toISOString(),
                localOnly: true,
            }
            : null),
        [askState.queued],
    );
    const listData = useMemo<Message[]>(
        () => (queuedItem ? [queuedItem, ...messages] : messages),
        [queuedItem, messages],
    );

    const renderMessage = (info: { item: Message; index: number }) => {
        const body = renderMessageBody(info);
        const extras = renderMemoryExtras(info.item);
        if (!extras) return body;
        return <View>{body}{extras}</View>;
    };

    const renderMessageBody = ({ item, index }: { item: Message; index: number }) => {
        const isUser = item.role === 'user';

        // Run grouping. Consecutive messages from one side, close in time, are
        // one utterance: they close up to `run` spacing and only the last of
        // the run grows a tail. Before this every bubble sat 8pt from the next
        // whether or not the speaker changed, so nothing grouped and a reply
        // split over two bubbles read as two separate answers.
        //
        // The list is inverted, so "older" is index+1 and the run ENDS at the
        // newer end — same convention as the group chat. `index` is the position
        // in the RENDERED list (listData, which has the queued-ask row prepended
        // while a question waits), so neighbours come from that same array:
        // `messages[index ± 1]` was off by one whenever the queued row existed.
        const { startsRun, endsRun } = runBoundariesAt(listData, index, GROUP_WINDOW_MS);
        const wrapSpacing = startsRun ? styles.turnWrapper : styles.runWrapper;
        const tail = endsRun ? (isUser ? styles.tailUser : styles.tailAtlas) : null;

        if (isUser) {
            if (item.sendFailed) {
                return (
                    <Pressable
                        style={[styles.bubbleWrapper, styles.userWrapper]}
                        onPress={() => {
                            setMessages(prev => prev.filter(m => m.id !== item.id));
                            setInputText(item.content);
                        }}
                    >
                        <View style={[styles.bubble, styles.userBubble, isWhiteTheme() && WHITE_OWN_BUBBLE, { borderColor: ERROR_BORDER, borderWidth: 1 }]}>
                            <Text style={[styles.userText, isWhiteTheme() && { color: WHITE_INK }]} translate={false}>{item.content}</Text>
                            <Text style={{ color: ERROR_TEXT, fontSize: 11, marginTop: 4 }}>
                                {translateUiString('Tap to retry')}
                            </Text>
                        </View>
                    </Pressable>
                );
            }
            return (
                <View style={[styles.bubbleWrapper, wrapSpacing, styles.userWrapper]}>
                    <View style={[styles.bubble, styles.userBubble, isWhiteTheme() && WHITE_OWN_BUBBLE, tail]}>
                        <Text style={[styles.userText, isWhiteTheme() && { color: WHITE_INK }]} translate={false}>{item.content}</Text>
                    </View>
                </View>
            );
        }

        if (item.localOnly) {
            if (item.retry) {
                const retry = item.retry;
                return (
                    <View style={[styles.bubbleWrapper, styles.atlasWrapper]}>
                        <Pressable
                            style={[styles.bubble, styles.atlasBubble, styles.retryBubble]}
                            onPress={() => handleRetryTurn(retry, item.id)}
                            disabled={sending}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Retry sending your message')}
                            testID="chat-retry-bubble"
                        >
                            <Text style={styles.atlasText}>{item.content}</Text>
                            <View style={styles.retryRow}>
                                <RefreshCw size={12} color={ERROR_TEXT} strokeWidth={2.5} />
                                <Text style={styles.retryText}>{translateUiString('Tap to retry')}</Text>
                            </View>
                        </Pressable>
                    </View>
                );
            }
            return (
                <View style={[styles.bubbleWrapper, styles.atlasWrapper]}>
                    <View style={[styles.bubble, styles.atlasBubble]}>
                        <Text style={styles.atlasText}>{item.content}</Text>
                    </View>
                    {/* SIBLING of the bubble, not a child: styles.bubble caps
                        width at 80% and adds 12pt of padding, which left the
                        card's own maxWidth dead and over-truncated every row on
                        a small screen. bubbleWrapper is full-width, so out here
                        the card's 320 actually applies. */}
                    {renderCheckinAdviceCard(item)}
                </View>
            );
        }

        // This session's structured reply wins; otherwise fall back to parsing
        // `content`. Both shapes reach here: rows written before this change
        // hold a JSON envelope, rows written after hold plain text — and
        // safeParseGeminiResponse returns plain text unchanged.
        let parsed: any = item.structured ?? null;
        if (!parsed) {
            try {
                parsed = safeParseGeminiResponse(item.content);
            } catch (e) {
                if (__DEV__) console.warn("Failed to parse atlas response:", e);
            }
        }

        // The server's purchase verdict. Live replies carry it raw (gemini_v2
        // passes it through); reloaded rows were parsed by
        // safeParseGeminiResponse. Validating again is cheap and idempotent.
        const affordabilityResult = parseAffordabilityResult(parsed?.affordability_result);

        // ── Affordability card ────────────────────────────────────────
        const affEntry = affordabilityById[item.id];
        if (parsed?.type === 'affordability' && !affEntry && affSearchingIds.has(item.id)) {
            return (
                <View style={[styles.bubbleWrapper, styles.atlasWrapper]}>
                    {parsed.text_reply ? (
                        <View style={[styles.bubble, styles.atlasBubble, { marginBottom: 8 }]}>
                            <Text style={styles.atlasText}>{scrubAtlasReply(parsed.text_reply)}</Text>
                        </View>
                    ) : null}
                    <AffordabilitySearching />
                </View>
            );
        }
        if (parsed?.type === 'affordability' && affEntry) {
            return (
                <View style={[styles.bubbleWrapper, styles.atlasWrapper]}>
                    {parsed.text_reply ? (
                        <View style={[styles.bubble, styles.atlasBubble, { marginBottom: 8 }]}>
                            <Text style={styles.atlasText} translate={false}>
                                {scrubAtlasReply(parsed.text_reply)}
                            </Text>
                        </View>
                    ) : null}
                    <AffordabilityCard
                        result={affEntry.result}
                        currencySymbol={context?.currencySymbol ?? '£'}
                        itemLabel={affEntry.itemLabel}
                        shopping={affEntry.shopping}
                        onOfferPress={handleOfferPress}
                        onRefineSearch={affEntry.shoppingRequest ? () => handleRefineSearch(affEntry.shoppingRequest!) : undefined}
                        onRetrySearch={affEntry.shoppingRequest ? () => {
                            void runShoppingSearch(item.id, {
                                request: affEntry.shoppingRequest!,
                                affordabilityInput: affEntry.affordabilityInput,
                                result: affEntry.result,
                                region: affEntry.region,
                                querySource: affEntry.querySource,
                            });
                        } : undefined}
                        onSavePlanPress={(r) => {
                            try {
                                Analytics.savePlanCreated({
                                    amount: r.price ?? 0,
                                    weeks: r.savePlan?.weeks ?? 0,
                                });
                            } catch { /* best-effort */ }
                            // Prefill + open the in-chat goal sheet (same flow as the
                            // simulation "Create Sinking Fund") — name "Save for <item>"
                            // and target = the price, horizon = the save plan's weeks.
                            handleCreateSavePlan(r, affEntry.itemLabel);
                        }}
                        onAddPlannedExpense={() => handleAddPlannedExpense(affEntry.result, affEntry.itemLabel, item.id)}
                        onRemindPress={undefined}
                    />
                </View>
            );
        }

        // When affordability type but entry not yet settled (async fetch in flight),
        // fall through to the plain text bubble below.

        // ── Complaint card ────────────────────────────────────────────
        // Complaint replies (the complaint assistant was removed 26 Oct 2026)
        // show as one plain reply bubble.
        if (parsed?.type === 'complaint') {
            return (
                <View style={[styles.bubbleWrapper, styles.atlasWrapper]}>
                    <View style={[styles.bubble, styles.atlasBubble]}>
                        <Text style={styles.atlasText} translate={false}>
                            {scrubAtlasReply(parsed.text_reply || item.content)}
                        </Text>
                    </View>
                </View>
            );
        }

        return (
            <View style={[styles.bubbleWrapper, wrapSpacing, styles.atlasWrapper]}>
                {parsed?.type === 'cascade' && parsed.cascade_data ? (
                    <View style={{ width: '100%' }}>
                        {parsed.text_reply ? (
                            <View style={[styles.bubble, styles.atlasBubble, { marginBottom: 8 }]}>
                                <Text style={styles.atlasText} translate={false}>
                                    {scrubAtlasReply(parsed.text_reply)}
                                </Text>
                            </View>
                        ) : null}
                        <CascadeCard data={parsed.cascade_data} currencySymbol={context?.currencySymbol} />
                    </View>
                ) : parsed?.type === 'simulation' && parsed.simulation_data ? (
                    <SimulationCard
                        is_affordable={parsed.simulation_data.is_affordable}
                        impact_summary={parsed.simulation_data.impact_summary}
                        suggested_action={parsed.simulation_data.suggested_action}
                        onActionPress={() => {
                            const action = parsed!.simulation_data!.suggested_action;
                            if (action === 'Create Sinking Fund') {
                                handleCreateSinkingFund(parsed!.simulation_data!);
                            } else if (action === 'Adjust Budget') {
                                // The only other server-prescribed action → hand
                                // off to the dashboard where category budgets are
                                // edited (EditBudgetModal), instead of a
                                // placeholder alert. Navigation is model-supplied
                                // data, so ONLY this exact value may leave the
                                // chat (R7); anything else is a no-op.
                                atlasDiag('nav.home', { route: persona, convId: currentConversationIdRef.current, outcome: 'adjust_budget' });
                                requestBudgetModalOpen();
                                router.navigate('/(tabs)');
                            } else {
                                atlasDiag('nav.home', { route: persona, convId: currentConversationIdRef.current, outcome: 'ignored_unknown_action' });
                            }
                        }}
                    />
                ) : (
                    <BubbleEnter
                        style={styles.atlasReplyRow}
                        animate={revealIdsRef.current.has(item.id)}
                    >
                        <View style={[styles.bubble, styles.atlasBubble, tail]}>
                            {/* Solon's go / wait / skip tag — from the validated
                                envelope field only, never sniffed from prose. */}
                            {persona === 'solon' && parsed?.verdict ? (
                                <SolonVerdictBadge verdict={parsed.verdict} />
                            ) : null}
                            <RevealText
                                text={scrubAtlasReply(parsed?.text_reply || item.content)}
                                style={styles.atlasText}
                                lineHeight={ATLAS_LINE_HEIGHT}
                                animate={revealIdsRef.current.has(item.id)}
                            />
                        </View>
                        <VoicePlaybackButton
                            messageText={scrubAtlasReply(parsed?.text_reply || item.content)}
                            language={parsed?.reply_language}
                            // Solon and roast replies are spoken BY the chosen
                            // character (tts-stream picks the voice off the id);
                            // Atlas's own replies pass nothing and keep the
                            // default voice.
                            character={
                                persona === 'solon' || item.roast === true || roastReplyIdsRef.current.has(item.id)
                                    ? solonCharacter
                                    : undefined
                            }
                            onProRequired={() => setPaywallVisible(true)}
                            onError={(msg) => Alert.alert('Voice Playback Failed', msg)}
                        />
                        {/* Share card — the point of the characters. Offered on
                            Solon's verdicts and on every roast reply. */}
                        {persona === 'solon' || item.roast === true || roastReplyIdsRef.current.has(item.id) ? (
                            <Pressable
                                onPress={() => setSharePayload({
                                    text: scrubAtlasReply(parsed?.text_reply || item.content),
                                    verdict: parsed?.verdict ?? null,
                                    // The character at share time — the reply's own
                                    // author is not persisted, and a swap after the
                                    // fact must not re-badge old replies later.
                                    character: solonCharacter,
                                    kind: item.roast === true || roastReplyIdsRef.current.has(item.id)
                                        ? 'roast'
                                        : 'verdict',
                                })}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel={SOLON_SHARE_A11Y}
                                testID={`solon-share-${item.id}`}
                                style={styles.replyShareBtn}
                            >
                                <Share2 color={textTok.weekday} size={16} strokeWidth={2} />
                            </Pressable>
                        ) : null}
                    </BubbleEnter>
                )}

                {/* "Can I afford it?" — the server's verdict, computed in code
                    and carried as data (affordability_result). The prose above
                    says the same verdict, so a malformed payload just means no
                    card. Log is offered only on replies from this session. */}
                {persona === 'atlas' && affordabilityResult && (() => {
                    // "Find options": only with the flag on and a request the pilot rules allow
                    // (named one-off, GBP wallet + UK country, a positive ceiling). The country is
                    // the profile's chosen one, so a GBP wallet set to Nigeria never sees it. The
                    // search starts on tap only. After the server reports the feature switched off
                    // the button goes away for the session (the tapped card keeps its plain line).
                    // Same live condition as Log: a reloaded card keeps the money it was
                    // built with (a ceiling from days ago), so it never offers a search.
                    const isLiveVerdict = item.structured != null;
                    const findRequest = FEATURE_FLAGS.shoppingSearchV1 && isLiveVerdict
                        ? shoppingRequestFromResult(affordabilityResult, {
                            country: pilotCountryFor(context?.region, affordabilityResult.currency),
                        })
                        : null;
                    const findShopping = findRequest ? resultShoppingById[item.id] : undefined;
                    const canFind = !!findRequest && (!shoppingSwitchedOff || !!findShopping);
                    return (
                        <AffordabilityResultCard
                            result={affordabilityResult}
                            userId={user?.id}
                            messageRef={item.id}
                            canLog={isLiveVerdict}
                            onLogged={() => { void fetchContext(); }}
                            moneyChanged={verdictMoneyChanged(verdictMoneyRef.current, item.id, moneyStampOf(context))}
                            onFindOptions={canFind && findRequest
                                ? () => { void runResultShoppingSearch(item.id, findRequest, affordabilityResult); }
                                : undefined}
                            shopping={findShopping}
                            onOfferPress={handleOfferPress}
                            onRefineSearch={findRequest ? () => handleRefineSearch(findShopping?.request ?? findRequest) : undefined}
                            // Same verdict, new limit or item: no new chat turn.
                            originalSearch={findRequest}
                            onAdjustSearch={findRequest
                                ? (next) => { void runResultShoppingSearch(item.id, next, affordabilityResult, true); }
                                : undefined}
                            onRetrySearch={findRequest
                                ? () => { void runResultShoppingSearch(item.id, findShopping?.request ?? findRequest, affordabilityResult, true); }
                                : undefined}
                        />
                    );
                })()}

                {/* Atlas Nearby — renders EXCLUSIVELY from places_data, never
                    from text_reply. Sits below the text bubble, same as every
                    other card type above. */}
                {parsed?.places_data && Array.isArray(parsed.places_data.venues) && parsed.places_data.venues.length > 0 && (
                    <PlacesCard data={parsed.places_data} currencySymbol={context?.currencySymbol ?? '£'} />
                )}

                {/* "Find me money" — structured answer with validated deep
                    links into the Get money in hub. Same contract as PlacesCard:
                    renders from the parsed payload, never from the prose. */}
                {item.findMoney && <FindMoneyCard result={item.findMoney} />}

                {/* Action proposal — Atlas describes a write, the USER performs
                    it. Same contract as every card above: rendered from the
                    validated payload, never sniffed out of the prose. */}
                {item.actionProposal && user && (
                    <ActionProposalCard
                        proposal={item.actionProposal}
                        userId={user.id}
                        proposalRef={item.id}
                        currencyCode={context?.currencyCode ?? userCurrencyCode}
                        goals={goalRefs}
                        verifyReceipt={item.restoredCard === true}
                        proposedAt={item.created_at}
                        onCompleted={() => { void fetchContext(); }}
                    />
                )}

                {/* Roast tail — the roast always ends by offering a budget or
                    cheaper swaps, so the offer gets real buttons instead of
                    asking the user to type it out. */}
                {item.roast && (
                    <View style={styles.roastCtaRow}>
                        <Pressable
                            style={styles.roastCtaPrimary}
                            onPress={handleRoastBudgetCta}
                            accessibilityRole="button"
                            accessibilityLabel="Build me a budget"
                        >
                            <Target size={14} color="#0B1220" />
                            <Text style={styles.roastCtaPrimaryText}>Build me a budget</Text>
                        </Pressable>
                        <Pressable
                            style={styles.roastCtaSecondary}
                            onPress={handleRoastSwapsCta}
                            accessibilityRole="button"
                            accessibilityLabel="Cheaper swaps"
                        >
                            <Sparkles size={14} color="#10B981" />
                            <Text style={styles.roastCtaSecondaryText}>Cheaper swaps</Text>
                        </Pressable>
                    </View>
                )}

                {/* Not enough logged spend to roast — route to the existing
                    screenshot/statement scanner, then they can ask again. */}
                {item.roastThin && (
                    <View style={styles.roastCtaRow}>
                        <Pressable
                            style={styles.roastCtaPrimary}
                            onPress={handleRoastScanCta}
                            accessibilityRole="button"
                            accessibilityLabel="Scan my statements"
                        >
                            <ScanLine size={14} color="#0B1220" />
                            <Text style={styles.roastCtaPrimaryText}>Scan my statements</Text>
                        </Pressable>
                        <Pressable
                            style={styles.roastCtaSecondary}
                            onPress={() => handleRoast('chat_retry')}
                            accessibilityRole="button"
                            accessibilityLabel="Try the roast again"
                        >
                            <Flame size={14} color="#10B981" />
                            <Text style={styles.roastCtaSecondaryText}>Try the roast again</Text>
                        </Pressable>
                    </View>
                )}

                {/* Was this any good? Sits last and quiet — an affordance, not a
                    survey. `replyRef` is the chat_history row id whenever the
                    reply was persisted, and the local id for the ephemeral ones
                    (errors, openers), so a rating always has a stable key. */}
                {!item.localOnly && (
                    <ReplyFeedback
                        surface="atlas_chat"
                        replyRef={item.id}
                        replyExcerpt={scrubAtlasReply(parsed?.text_reply || item.content)}
                    />
                )}
            </View>
        );
    };

    // Free user out of daily Atlas messages → composer locked. An armed
    // check-in interview is the one exception: that answer never reaches the
    // chat quota, so the lock would only stop the user replying to Atlas.
    // Stop waiting is independent of that lock: sendMessage optimistically drops
    // atlasRemaining before the request runs, so sending the LAST free chat flips
    // quotaLocked true while the reply is still pending. The control below is
    // rendered in BOTH composer branches (lib/atlasComposerState.ts).
    const { quotaLocked, showStopWaiting, showStoppedNotice } = atlasComposerState({
        isPro,
        atlasRemaining,
        hasActiveCheckin: !!activeCheckin,
        sending,
        hasCancellableRequest: !!cancellableRequest,
        cancelledRequestConversationId,
        currentConversationId,
    });
    const stoppedNotice = showStoppedNotice ? (
        <Text style={styles.stopWaitingNotice} accessibilityLiveRegion="polite" testID="atlas-stop-waiting-notice">
            {translateUiString('Stopped. You can ask again.')}
        </Text>
    ) : null;
    // The quota panel's version. In the composer, stopping is the send button's job
    // (below): a row that came and went above the field moved the thread twice a send.
    const stopWaitingControls = (
        <>
            {stoppedNotice}
            {showStopWaiting && cancellableRequest && (
                <Pressable
                    style={styles.stopWaitingButton}
                    onPress={() => cancellableRequest.abort()}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Stop waiting')}
                    accessibilityHint={translateUiString('Stop waiting for this reply')}
                    testID="atlas-stop-waiting"
                >
                    <Text style={styles.stopWaitingText}>{translateUiString('Stop waiting')}</Text>
                </Pressable>
            )}
        </>
    );

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            // This KAV is the root of the screen (no native header — the custom
            // header renders inside it), so the offset MUST be 0. A non-zero
            // value pads the bottom by keyboardHeight + offset, floating the
            // composer that many px above the keyboard/Done bar — the dead space.
            // Matches the sibling goal-chat composer.
            keyboardVerticalOffset={0}
        >
            {/* Fixed Header */}
            <View style={[styles.header, { paddingTop: topInset + 8 }]}>
                <View style={styles.headerSide}>
                    {!pane.embedded && <Pressable
                        ph-label="atlas.back"
                        onPress={() => safeGoBack('/(tabs)/chat')}
                        hitSlop={8}
                        style={styles.headerButton}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Back to chats')}
                    >
                        <ChevronLeft size={22} color={textTok.primary} />
                    </Pressable>}
                    <Pressable
                        ph-label="atlas.conversations"
                        ref={menuButtonRef}
                        onPress={() => setDrawerVisible(true)}
                        hitSlop={8}
                        style={styles.headerButton}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Open conversations menu')}
                    >
                        <Menu size={22} color={textTok.primary} />
                    </Pressable>
                </View>
                <View style={styles.headerCenter} pointerEvents="box-none">
                    <Pressable
                        ph-label="atlas.persona"
                        ref={personaPillRef}
                        style={styles.headerTitlePill}
                        onPress={() => setPersonaMenuVisible((v) => !v)}
                        hitSlop={6}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: personaMenuVisible }}
                        accessibilityLabel={translateUiString('Switch assistant')}
                        testID="assistant-persona-pill"
                    >
                        {/* The persona's colour lives in one 6pt dot; the title is
                            plain type on the surface, not a pill. */}
                        {persona === 'solon' ? <View style={styles.personaDot} /> : null}
                        <Text style={styles.headerTitle}>{personaMeta.name}</Text>
                        <ChevronDown size={16} color={textTok.muted} strokeWidth={2} />
                    </Pressable>
                    {/* Who Solon is speaking as. On the default character the
                        title already says "Solon", so the chip is just the 🪐
                        glyph — an invitation, not a second name. */}
                    {persona === 'solon' ? (
                        <Pressable
                            onPress={() => setCharacterSheetVisible(true)}
                            hitSlop={6}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString(SOLON_CHARACTER_CHIP_A11Y)}
                            testID="solon-character-chip"
                            style={styles.characterChip}
                        >
                            {hasCharacterArt(solonCharacter) ? (
                                <SolonCharacterAvatar character={solonCharacter} pose="idle" size={CHARACTER_CHIP_AVATAR} still />
                            ) : (
                                <Text style={styles.characterChipEmoji} translate={false}>
                                    {SOLON_CHARACTER_META[solonCharacter].emoji}
                                </Text>
                            )}
                            {solonCharacter === 'solon' ? null : (
                                <Text style={styles.characterChipText} numberOfLines={1}>
                                    {SOLON_CHARACTER_META[solonCharacter].name}
                                </Text>
                            )}
                            {coachLevel === 'roast' ? (
                                <Text style={styles.characterChipEmoji} translate={false}>
                                    {COACH_INTENSITY_META.roast.emoji}
                                </Text>
                            ) : null}
                        </Pressable>
                    ) : null}
                </View>
                <View style={[styles.headerSide, styles.headerSideRight]}>
                    {persona === 'atlas' && <Pressable ph-label="atlas.shopping-lists" onPress={() => router.push('/shopping-lists' as never)} style={styles.headerButton}
                        accessibilityRole="button" accessibilityLabel="Open shopping lists"><ShoppingBasket size={20} color={textTok.primary} /></Pressable>}
                    {persona === 'solon' && (
                        <Pressable
                            ph-label="atlas.solon-call"
                            onPress={startSolonCall}
                            hitSlop={8}
                            style={styles.headerButton}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Start voice call with Solon')}
                        >
                            <Phone size={20} color={textTok.primary} />
                        </Pressable>
                    )}
                    <Pressable
                        ph-label="atlas.new-chat"
                        onPress={startNewChat}
                        hitSlop={8}
                        style={styles.headerButton}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Start new chat')}
                    >
                        <Plus size={22} color={textTok.primary} />
                    </Pressable>
                </View>
            </View>

            {/* Persona dropdown — anchored under the header pill. Not a native
                Modal on purpose: sheets (paywall, goal) may present over this
                screen, and a second native modal would fight them on iOS. */}
            {personaMenuVisible && (
                <View
                    style={[StyleSheet.absoluteFill, styles.personaMenuLayer]}
                    pointerEvents="box-none"
                    accessibilityViewIsModal={true}
                >
                    <Pressable
                        style={styles.personaMenuBackdrop}
                        onPress={() => setPersonaMenuVisible(false)}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close')}
                    />
                    <View style={[styles.personaMenu, { top: topInset + 58 }]}>
                        {(['atlas', 'solon'] as const).map((p) => (
                            <Pressable
                                key={p}
                                style={styles.personaMenuRow}
                                onPress={() => {
                                    setPersonaMenuVisible(false);
                                    if (p === persona) return;
                                    if (pane.onSwitchPersona) pane.onSwitchPersona(p);
                                    else router.replace(`/assistant/${p}` as never);
                                }}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityState={{ selected: p === persona }}
                                accessibilityLabel={PERSONA_META[p].name}
                                testID={`assistant-persona-${p}`}
                            >
                                <Text style={styles.personaMenuEmoji}>{PERSONA_META[p].introEmoji}</Text>
                                <View style={styles.personaMenuTextWrap}>
                                    <Text style={styles.personaMenuName}>{PERSONA_META[p].name}</Text>
                                    <Text style={styles.personaMenuRole}>
                                        {p === 'atlas' ? 'Money coach' : 'Impulse-buy checks'}
                                    </Text>
                                </View>
                                {p === persona && <Check size={16} color="#10B981" strokeWidth={2.5} />}
                            </Pressable>
                        ))}
                    </View>
                </View>
            )}

            {/* Growth plan #7 — celebratory banner: a free user's one Solon call.
                Tapping it starts the call (same gate as the Phone button). */}
            {persona === 'solon' && solonFreeCallAvailable && (
                <Pressable ph-label="atlas.solon-call-empty" style={styles.solonFreeCallBanner} onPress={startSolonCall}>
                    <Phone size={15} color="#10B981" strokeWidth={2.5} />
                    <Text style={styles.solonFreeCallText}>{translateUiString('1 free Solon call — try it')}</Text>
                </Pressable>
            )}

            {/* Messages with inverted FlatList */}
            <FlatList
                data={listData}
                // Stable key by id only — message ids are unique (DB UUIDs +
                // unique opener-/err- prefixes, deduped on insert). The previous
                // `${id}-${index}` re-keyed every row when a new message prepended
                // to this inverted list, remounting all visible bubbles.
                keyExtractor={(item) => item.id}
                renderItem={renderMessage}
                style={styles.messageListFlex}
                // flexGrow/justifyContent on contentContainerStyle break scrolling
                // once messages exceed the viewport (known RN inverted-list pitfall).
                // Only grow the container when empty so the intro can center —
                // same pattern as goal-chat.
                contentContainerStyle={
                    messages.length === 0 ? styles.messageListEmpty : styles.messageList
                }
                showsVerticalScrollIndicator={false}
                inverted
                keyboardShouldPersistTaps="handled"
                // A send keeps the keyboard up, so a swipe down the thread puts it away.
                keyboardDismissMode="on-drag"
                removeClippedSubviews
                initialNumToRender={12}
                maxToRenderPerBatch={8}
                windowSize={11}
                onEndReached={loadOlderMessages}
                onEndReachedThreshold={0.2}
                ListFooterComponent={
                    queuedAsk ? (
                        askStatus === 'sending' || askStatus === 'idle' ? null : (
                            <QueuedAskFooter
                                status={askStatus}
                                contextError={contextError}
                                onRetry={handleAskRetry}
                                onKeepDraft={handleAskKeepDraft}
                            />
                        )
                    ) : loadingOlder ? (
                        <View style={styles.olderLoadingRow}>
                            <ActivityIndicator size="small" color="#10B981" />
                        </View>
                    ) : null
                }
                ListEmptyComponent={
                    // A4 — hold off on the persona-intro card until we know a
                    // fresh conversation's opener message isn't about to land;
                    // otherwise the intro flashes for one frame first.
                    !sending && openerResolved && !threadPending ? (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyTitle}>{personaMeta.name}</Text>
                            <Text style={styles.emptySubtitle}>
                                {translateUiString(personaMeta.introSubtitle)}
                            </Text>
                        </View>
                    ) : threadPending && !sending ? (
                        // History is still loading: a quiet spinner in the same empty
                        // list (composer and header stay put), instead of a blank thread.
                        <View style={styles.olderLoadingRow} testID="assistant-thread-loading">
                            <ActivityIndicator size="small" color={textTok.muted} />
                        </View>
                    ) : null
                }
                ListHeaderComponent={
                    <>
                    {sending && !replyLanded ? (
                        <View style={styles.typingIndicator} testID="assistant-typing-indicator">
                            {/* The waiting state is the reply bubble at its smallest: same
                                surface, same hairline, same bottom-left tail. It used to be a
                                pill with a top-left tail sitting beside loose text — two
                                objects, pointing the wrong way, where the answer will be one. */}
                            <View style={styles.thinkingBubble}>
                                <AiThinkingDots persona={persona} tint={SOLO_THINKING_TINT} bare />
                                <ThinkingLabel labels={personaMeta.thinkingLabels} />
                            </View>
                        </View>
                    ) : null}
                    {showStarters ? (
                        <View {...suggestionsSlotHidden}>
                            <View style={styles.starterList} testID={persona === 'solon' ? 'solon-prompt-strip' : 'atlas-prompt-strip'}>
                                {starterRows.map((row, i) => renderStarterRow(row, i))}
                            </View>
                        </View>
                    ) : showSuggestionsToggle ? (
                        <View {...suggestionsSlotHidden}>
                        <View style={styles.suggestionsWrap}>
                            <Pressable
                                ph-label="atlas.suggested-questions-toggle"
                                style={styles.suggestionsToggle}
                                onPress={() => setSuggestionsOpen((open) => !open)}
                                accessibilityRole="button"
                                accessibilityState={{ expanded: suggestionsExpanded }}
                                accessibilityLabel={translateUiString(suggestionsExpanded ? 'Hide suggested questions' : 'Suggested questions')}
                                accessibilityHint={translateUiString('Shows questions you can ask Atlas')}
                                testID="suggested-questions-toggle"
                            >
                                <Text style={styles.suggestionsToggleText}>
                                    {suggestionsExpanded ? 'Hide suggested questions' : 'Suggested questions'}
                                </Text>
                                {suggestionsExpanded
                                    ? <ChevronUp size={16} color={accentTok.light} />
                                    : <ChevronDown size={16} color={accentTok.light} />}
                            </Pressable>
                            {suggestionsExpanded ? (
                                <View style={styles.suggestionsList} testID="suggested-questions-list">
                                    {starterRows.map((row, i) => renderStarterRow(row, i))}
                                </View>
                            ) : null}
                        </View>
                        </View>
                    ) : null}
                    </>
                }
            />

            {/* Check-in interview — the "or snap a photo of your receipt" half
                of the opener, as a real affordance. Mounted only while Atlas is
                waiting on the answer to its own question, so it can never be
                mistaken for a general chat action. */}
            {activeCheckin && (
                <View style={styles.promptStrip} testID="atlas-checkin-strip">
                    <View style={styles.checkinChipRow}>
                        <Pressable
                            ph-label="atlas.checkin-scan"
                            style={[styles.promptChip, styles.checkinChip]}
                            onPress={handleCheckinScan}
                            disabled={sending}
                            accessibilityRole="button"
                            accessibilityLabel={t('checkin_scan_chip_a11y')}
                            testID="atlas-checkin-scan-chip"
                        >
                            <Text style={[styles.promptChipText, styles.checkinChipText]} numberOfLines={1}>
                                {t('checkin_scan_chip')}
                            </Text>
                        </Pressable>
                        {/* The way out. Answering was never the only thing a
                            user might want to do with a question they didn't
                            ask for — and without this the composer stays armed
                            until they engage. Writes the terminal 'dismissed'
                            status, so this check-in stops coming back. */}
                        <Pressable
                            ph-label="atlas.checkin-dismiss"
                            style={[styles.promptChip, styles.checkinDismissChip]}
                            onPress={handleCheckinDismiss}
                            disabled={sending}
                            accessibilityRole="button"
                            accessibilityLabel={t('checkin_not_now_a11y')}
                            testID="atlas-checkin-dismiss-chip"
                        >
                            <Text style={[styles.promptChipText, styles.checkinDismissChipText]} numberOfLines={1}>
                                {t('checkin_not_now')}
                            </Text>
                        </Pressable>
                    </View>
                </View>
            )}

            {/* Map mode banner — the lit pin alone was too quiet for a state
                that changes what Atlas does with the next message. Mirrors the
                solonFreeCallBanner strip above the composer. Pro, or a free
                user on their one free try (with a pill saying so); other free
                users see the locked pin, never this. */}
            {persona === 'atlas' && nearbyActive && (
                <View style={styles.mapModeBanner} testID="map-mode-banner">
                    <MapPin size={14} color={accentTok.light} strokeWidth={2} />
                    <Text style={styles.mapModeBannerText} numberOfLines={2}>
                        {translateUiString('Suggesting places near you')}
                    </Text>
                    {showNearbyTryPill && (
                        <View style={styles.mapModeTryPill} testID="map-mode-free-try">
                            <Text style={styles.mapModeTryPillText} translate={false}>{translateUiString('1 free try')}</Text>
                        </View>
                    )}
                    <Pressable
                        onPress={handleNearbyTogglePress}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Turn off nearby recommendations')}
                        hitSlop={8}
                        testID="map-mode-turn-off"
                    >
                        <Text style={styles.mapModeBannerAction}>{translateUiString('Turn off')}</Text>
                    </Pressable>
                </View>
            )}

            {/* Input */}
            {/* Out of free chats: the composer gives way to one docked panel
                (and the question they tried to send, held until they go Pro or
                the window resets). quotaLocked is never true while a check-in
                interview is armed: answering one costs no Atlas quota, so the
                user can always reply to Atlas's own question. */}
            {quotaLocked ? (
                <>
                    {/* The last free chat was just sent: the reply is still pending
                        while the upsell panel is already up, so the wait can still
                        be stopped from here. */}
                    {(showStopWaiting || showStoppedNotice) && (
                        <View style={styles.stopWaitingDock}>{stopWaitingControls}</View>
                    )}
                    {heldQuestion ? (
                        <View style={styles.heldQuestionWrap} testID="atlas-held-question">
                            <View style={styles.heldQuestionBubble}>
                                <Text style={styles.heldQuestionText} translate={false}>{heldQuestion}</Text>
                            </View>
                            <Text style={styles.heldQuestionCaption}>{translateUiString('Sends when you go Pro')}</Text>
                        </View>
                    ) : null}
                    <View style={[styles.quotaPanel, { paddingBottom: Math.max(insets.bottom, 10) + 8 }]}>
                        <ProUpsellPanel
                            title={translateUiString("That's your 5 free chats for today")}
                            body={['soon', 'any moment'].includes(getResetCountdown(atlasResetAt))
                                ? translateUiString('Go Pro to keep chatting now, or come back later.')
                                : fillTemplate('Go Pro to keep chatting now, or come back in {time}.', { '{time}': getResetCountdown(atlasResetAt) })}
                            onUpgrade={() => {
                                setPaywallTrigger('atlas_limit');
                                setPaywallVisible(true);
                            }}
                            testID="atlas-quota-panel"
                        />
                    </View>
                </>
            ) : (
            <>
            {/* The last free chat of the window: said once, plainly, nothing to tap. */}
            {isPro === false && atlasRemaining === 1 && (
                <Text style={styles.lastFreeChatText} testID="atlas-last-free-chat">
                    {translateUiString('1 free chat left today')}
                </Text>
            )}
            {persona === 'atlas' && focusMemory ? (
                <MemoryFocusChip fact={focusMemory.fact} onClear={clearFocusMemory} />
            ) : null}
            <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 10) + 8 }]}>
            {stoppedNotice}
            <View style={[styles.composerField, persona !== 'atlas' && styles.composerFieldNoPin]}>
                {/* Atlas Nearby toggle — atlas persona only. Pro users toggle
                    live-location on/off; free users see a locked pin that opens
                    the Pro sheet. Never shown for solon/voice. */}
                {persona === 'atlas' && (
                    <Pressable
                        style={styles.nearbyToggle}
                        onPress={handleNearbyTogglePress}
                        disabled={nearbyRequesting}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString(
                            isPro === false && !nearbyFreeTry
                                ? 'Nearby recommendations — Pro feature'
                                : nearbyActive
                                    ? 'Turn off nearby recommendations'
                                    : (showNearbyTryPill ? 'Nearby recommendations, 1 free try' : 'Turn on nearby recommendations'),
                        )}
                    >
                        {nearbyRequesting ? (
                            <ActivityIndicator size="small" color={textTok.muted} />
                        ) : (
                            <MapPin
                                size={20}
                                color={nearbyActive ? accentTok.base : textTok.muted}
                                strokeWidth={2}
                            />
                        )}
                        {/* Lock only once entitlement has RESOLVED to not-Pro.
                            isPro === null is the loading window — showing the
                            lock there flashes it at every Pro (and promo-granted)
                            user on open. Taps during null are ignored by
                            handleNearbyTogglePress, so an unlocked-looking pin
                            can't leak the feature. A free user with their one
                            free try left gets an unlocked pin. */}
                        {isPro === false && !nearbyFreeTry && !freeTriesLoading && !nearbyRequesting && (
                            <View style={styles.nearbyLockBadge}>
                                <Lock size={9} color="#0B0F14" strokeWidth={3} />
                            </View>
                        )}
                    </Pressable>
                )}
                <TextInput
                    ref={composerRef}
                    style={styles.input}
                    placeholder={translateUiString(persona === 'solon' ? "Ask Solon..." : "Ask Atlas...")}
                    placeholderTextColor={textTok.muted}
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                    maxLength={500}
                    textAlignVertical="center"
                    // Not off while sending: a field that stops being editable loses focus, and
                    // the keyboard dropping on every send moved the whole screen. The send
                    // button is what's blocked, so the next message can be typed meanwhile.
                    editable={!!context}
                    accessible={true}
                    accessibilityLabel={translateUiString(persona === 'solon' ? 'Type a message to Solon' : 'Type a message to Atlas')}
                    onFocus={async () => {
                        // Live Pro check on input focus
                        const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });
                        setIsPro(liveIsPro);
                        // Never pop the cap paywall while a check-in interview
                        // is armed — tapping the composer to answer Atlas's own
                        // question is not an attempt to spend a free message.
                        if (!liveIsPro && !activeCheckinRef.current) {
                            const check = await canUseAtlas();
                            setAtlasResetAt(check.resetAt);
                            if (!check.allowed) {
                                setAtlasRemaining(0);
                                Keyboard.dismiss();
                                setPaywallVisible(true);
                            }
                        }
                    }}
                />
                <View style={styles.composerAction}>
                    {showStopWaiting && cancellableRequest ? (
                        <Pressable
                            style={styles.sendButton}
                            hitSlop={8}
                            onPress={() => cancellableRequest.abort()}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Stop waiting')}
                            accessibilityHint={translateUiString('Stop waiting for this reply')}
                            testID="atlas-stop-waiting-send"
                        >
                            <Square size={13} color={accentTok.onAccent} fill={accentTok.onAccent} strokeWidth={2.5} />
                        </Pressable>
                    ) : !inputText.trim() && !sending ? (
                        <VoiceInputButton
                            ph-label="atlas.voice-input"
                            onTranscriptReady={(text) => setInputText((prev) => prev ? `${prev} ${text}` : text)}
                            onProRequired={() => proSheet.open('voice', { onFallback: () => composerRef.current?.focus() })}
                            onError={(msg) => Alert.alert('Voice Input Failed', msg)}
                        />
                    ) : (
                        <Pressable
                            ph-label="atlas.send"
                            style={[styles.sendButton, (!inputText.trim() || sending || nearbyRequesting || !context) && styles.sendButtonDisabled]}
                            onPress={sendMessage}
                            disabled={!inputText.trim() || sending || nearbyRequesting || !context}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Send message')}
                        >
                            {sending ? (
                                <ActivityIndicator size="small" color={accentTok.onAccent} />
                            ) : (
                                <ArrowUp size={18} color={isWhiteTheme() && (!inputText.trim() || sending || nearbyRequesting || !context) ? WHITE_FAINT : accentTok.onAccent} strokeWidth={2.5} />
                            )}
                        </Pressable>
                    )}
                </View>
            </View>
            </View>
            </>
            )}


            {/* Conversation Drawer */}
            {/* One-time chat-history coach-mark — points at the Menu icon so
                users stop assuming a new chat wiped the old ones. Only mounted
                once there is actually history to point at. */}
            {user && (
                <CoachMarks
                    userId={user.id}
                    steps={historyCoachSteps}
                    active={historyCoachActive}
                    seenKey="atlas_history_coachmark_v1"
                    analyticsEvent="atlas_history_coachmark"
                    onClose={() => setHistoryCoachActive(false)}
                />
            )}

            {/* One-time persona-switcher coach-mark — spotlights the ATLAS/SOLON
                header pill so the second coach is discoverable at all. Own
                seen-key; suppressed whenever a roast entry owns the screen. */}
            {user && (
                <CoachMarks
                    userId={user.id}
                    steps={personaCoachSteps}
                    active={personaCoachActive}
                    seenKey={PERSONA_COACH_SEEN_KEY}
                    analyticsEvent="atlas_persona_coachmark"
                    onClose={() => setPersonaCoachActive(false)}
                />
            )}

            {/* "How hard?" heat slider — every gate that could refuse the roast
                has already passed by the time this is visible. Conditionally
                mounted so each open gets a fresh instance (level, drag and
                flame-loop state must not leak across opens). */}
            {heatSheetVisible && (
                <RoastHeatSheet
                    visible
                    initialLevel={heatSheetInitialLevel}
                    character={pendingCharacter}
                    onCharacterChange={setPendingCharacter}
                    onConfirm={handleHeatConfirm}
                    onDismiss={handleHeatDismiss}
                />
            )}

            {/* Header-chip picker. Writes straight through (there is no confirm
                step here), so Done just closes. */}
            <SolonCharacterPickerSheet
                visible={characterSheetVisible}
                value={solonCharacter}
                source="chat"
                onSelect={(next) => { void setSolonCharacter(next, 'chat'); }}
                style={coachLevel}
                onStyleChange={(level) => { void setCoachLevel(level, 'chat'); }}
                swearing={solonSwearing}
                swearingSaving={solonSwearingSaving}
                onSwearingChange={(on) => { void setSolonSwearing(on); }}
                onDismiss={() => setCharacterSheetVisible(false)}
            />

            {/* Share card for a Solon verdict / roast reply. */}
            {sharePayload ? (
                <ShareSolonSheet
                    visible
                    text={sharePayload.text}
                    character={sharePayload.character}
                    verdict={sharePayload.verdict}
                    kind={sharePayload.kind}
                    onShared={(target: SolonShareTarget) => {
                        try {
                            Analytics.solonReplyShared({
                                character: sharePayload.character,
                                target,
                                kind: sharePayload.kind,
                            });
                        } catch { /* best-effort */ }
                    }}
                    onClose={() => setSharePayload(null)}
                />
            ) : null}

            <ConversationDrawer
                visible={drawerVisible}
                onClose={() => setDrawerVisible(false)}
                conversations={conversations}
                currentConversationId={currentConversationId}
                onSelectConversation={selectConversation}
                onNewChat={startNewChat}
                onOpenCallHistory={persona === 'solon'
                    ? () => router.push('/solon-transcripts' as never)
                    : undefined}
            />

            <GoalBottomSheet
                ref={bottomSheetRef}
                onGoalAdded={() => {
                    // Refresh context so Atlas knows about the new goal
                    fetchContext();
                }}
                currencySymbol={context?.currencySymbol}
                initialName={goalData.name}
                initialTargetAmount={goalData.targetAmount}
                initialTargetDate={goalData.targetDate}
            />

            {/* Pro Paywall — shared by the limit gates + the warm value-moment
                upsell. The trigger drives both analytics attribution and the
                warm "Want this every day?" copy variant. */}
            <ProPaywallModal
                visible={paywallVisible}
                trigger={paywallTrigger ?? 'atlas_chat'}
                variant={paywallTrigger === 'value_moment' ? 'warm' : 'default'}
                onClose={() => {
                    setPaywallVisible(false);
                    // Dismissed without converting → drop the stashed check-in
                    // answer, so an unrelated subscribe later can't replay it.
                    // (onSubscribe runs BEFORE this and clears the ref itself,
                    // so a real conversion is unaffected.)
                    if (paywallTrigger === 'atlas_checkin') pendingCheckinGateRef.current = null;
                }}
                onSubscribe={async () => {
                    // User just subscribed — immediately unlock Atlas + Solon
                    await ensureStashProSync();
                    setIsPro(true);
                    setAtlasRemaining(Infinity);
                    setSolonFreeCallAvailable(false);
                    fetchContext();
                    // They hit the check-in gate mid-interview and converted on
                    // it. Their answer is already saved as 'answered', which is
                    // excluded from BOTH fetchPendingCheckins and the seeding
                    // effect — so without replaying it here, the thing they just
                    // paid for silently never happens. Fires on restore too,
                    // which is the same entitlement outcome.
                    const resume = pendingCheckinGateRef.current;
                    pendingCheckinGateRef.current = null;
                    if (resume && paywallTrigger === 'atlas_checkin') {
                        try {
                            track('checkin_gate_converted', {
                                checkin_id: resume.checkin.id,
                                source: resume.source,
                                item_count: resume.items.length,
                            });
                        } catch { /* best-effort */ }
                        void runCheckinAdvice(resume.checkin, resume.items, resume.source, { proConfirmed: true });
                    }
                }}
            />

            {/* Coach intro — shown once on first visit for free users */}
            {/* In-tree overlays, not native Modals — see components/ScreenOverlay.tsx (freeze class). */}
            <ScreenOverlay visible={atlasIntroVisible} animationType="fade" onRequestClose={() => { void dismissIntro(); }}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalEmoji}>{personaMeta.introEmoji}</Text>
                        <Text style={styles.modalTitle}>{translateUiString(personaMeta.introTitle)}</Text>
                        <Text style={styles.modalBody}>
                            {fillTemplate(
                                "Every user gets {n} messages from your coach every 24 hours — free.",
                                { '{n}': String(FREE_ATLAS_LIMIT) },
                            )}
                            {'\n\n'}
                            {translateUiString('Your count resets 24 hours after your first message. Make them count — your coach can help you budget, plan, and understand your finances.')}
                        </Text>
                        <Text style={styles.modalSubtext}>
                            {atlasRemaining < FREE_ATLAS_LIMIT
                                ? fillTemplate(
                                    atlasRemaining === 1
                                        ? 'You have {n} message left. Resets in {time}.'
                                        : 'You have {n} messages left. Resets in {time}.',
                                    { '{n}': String(atlasRemaining), '{time}': getResetCountdown(atlasResetAt) },
                                )
                                : fillTemplate(
                                    'You have all {n} messages ready. The 24-hour window starts on your next message.',
                                    { '{n}': String(FREE_ATLAS_LIMIT) },
                                )}
                        </Text>
                        <Pressable style={styles.modalPrimaryBtn} onPress={dismissIntro}>
                            <Text style={styles.modalPrimaryBtnText}>{translateUiString('Got it')}</Text>
                        </Pressable>
                        <Pressable style={styles.modalSecondaryBtn} onPress={() => {
                            dismissIntro();
                            setPaywallVisible(true);
                        }}>
                            <Text style={styles.modalSecondaryBtnText}>{translateUiString('Upgrade to Pro for unlimited')}</Text>
                        </Pressable>
                    </View>
                </View>
            </ScreenOverlay>

            {/* One-time "Want Atlas to remember?" — private Atlas chat only (hooks/useAtlasMemoryPrompt). */}
            {persona === 'atlas' ? (
                <AtlasMemoryPrompt
                    visible={memoryPrompt.visible}
                    status={memoryPrompt.status}
                    onTurnOn={memoryPrompt.turnOn}
                    onNotNow={memoryPrompt.notNow}
                    onClose={memoryPrompt.close}
                />
            ) : null}

            {cameraElement}

            {/* Pro sheet for voice + Atlas Nearby (in-tree ScreenOverlay). */}
            {proSheet.element}
        </KeyboardAvoidingView>
    );
}



/**
 * The bubble's line height. Shared with RevealText, which uses it for both the
 * clip height and how far a word travels — they must not drift apart or words
 * peek over the top of their box before they move.
 */
const ATLAS_LINE_HEIGHT = 23;

/**
 * The thinking dots on THIS screen. Group chat keeps the per-persona colours,
 * where they do real work telling Atlas, Solon and Simulator apart; here there
 * is only ever one persona on screen, so the tint follows the app instead.
 */
const SOLO_THINKING_TINT = { accent: C.mintDim, glow: 'rgba(52,211,153,0.55)' };

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    // Growth plan #7 — celebratory free Solon call banner (green accent).
    solonFreeCallBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(16, 185, 129, 0.25)',
        paddingHorizontal: 16,
        paddingVertical: 9,
    },
    solonFreeCallText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    // Map mode strip — same green-accent treatment as solonFreeCallBanner, but
    // it sits directly on top of the composer (borderTop, not borderBottom).
    // One-surface vocabulary: no tinted strip, just a hairline where the
    // thread meets the composer, accent text for the state, muted action.
    mapModeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: surface.screen,
        borderTopWidth: 1,
        borderTopColor: borderTok.hairline,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 0,
    },
    mapModeBannerText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 18,
        color: accentTok.light,
        fontFamily: 'Inter_500Medium',
    },
    mapModeBannerAction: {
        fontSize: 13,
        lineHeight: 18,
        color: textTok.muted,
        fontFamily: 'Inter_500Medium',
        paddingVertical: 4,
    },
    // "1 free try" — a status pill like the calendar's today pill: a tinted
    // wash, no border, so it reads as a label and not a button.
    mapModeTryPill: {
        borderRadius: 999,
        backgroundColor: accentTok.washStrong,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    mapModeTryPillText: {
        fontSize: 11,
        lineHeight: 15,
        color: accentTok.light,
        fontFamily: 'Inter_600SemiBold',
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    // No bar: the header sits on the same surface as the thread. Nothing
    // separates it from the messages except the space it takes.
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingBottom: 12,
        backgroundColor: surface.screen,
        zIndex: 10,
        minHeight: 52,
    },
    headerSide: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        minWidth: 0,
    },
    headerSideRight: {
        justifyContent: 'flex-end',
    },
    headerCenter: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    headerButton: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Plain type, not a pill — the persona switch is the small chevron.
    headerTitlePill: {
        minHeight: 36,
        paddingHorizontal: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    personaDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: C.solonAccent,
    },
    // Sits UNDER the title (headerCenter is a column), so it never competes
    // with the persona switch for the tap target beside the name.
    characterChip: {
        marginTop: -2,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    characterChipEmoji: {
        fontSize: 11,
        lineHeight: 15,
    },
    characterChipText: {
        maxWidth: 120,
        fontSize: 11,
        lineHeight: 15,
        color: textTok.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    // The share affordance beside read-aloud on a Solon / roast reply.
    replyShareBtn: {
        width: 32,
        height: 28,
        alignItems: 'flex-start',
        justifyContent: 'center',
    },
    personaMenuLayer: {
        zIndex: 100,
        elevation: 100,
    },
    personaMenuBackdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.35)',
    },
    personaMenu: {
        position: 'absolute',
        alignSelf: 'center',
        minWidth: 230,
        backgroundColor: '#111827',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        paddingVertical: 6,
        shadowColor: '#000',
        shadowOpacity: 0.4,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 12,
    },
    personaMenuRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 11,
    },
    personaMenuEmoji: {
        fontSize: 18,
    },
    personaMenuTextWrap: {
        flex: 1,
    },
    personaMenuName: {
        fontSize: 13,
        fontWeight: '700',
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.2,
    },
    personaMenuRole: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 1,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: textTok.primary,
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
        lineHeight: 22,
    },
    messageListFlex: {
        flex: 1,
    },
    messageList: {
        paddingHorizontal: 16,
        paddingBottom: 20,
    },
    messageListEmpty: {
        flexGrow: 1,
        paddingHorizontal: 16,
        paddingBottom: 20,
    },
    olderLoadingRow: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    bubbleWrapper: {
        width: '100%',
    },
    /** Speaker changed — the conversation breathes. */
    turnWrapper: {
        marginTop: 14,
    },
    /** Same speaker continuing — the bubbles close up into one utterance. */
    runWrapper: {
        marginTop: 3,
    },
    userWrapper: {
        alignItems: 'flex-end'
    },
    atlasWrapper: {
        alignItems: 'flex-start'
    },
    bubble: {
        // Asymmetric: 12 all round made the text sit in a tight square box.
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: RADIUS.bubble,
        maxWidth: '86%'
    },
    userBubble: {
        backgroundColor: accentTok.base,
        maxWidth: '82%',
    },
    // Only the user gets a bubble. Atlas speaks in plain text on the surface —
    // one loud thing on screen (your message), everything else is quiet.
    atlasBubble: {
        backgroundColor: 'transparent',
        paddingHorizontal: 0,
        paddingVertical: 4,
    },
    /** Only the last bubble of a run grows a tail. */
    tailUser: {
        borderBottomRightRadius: RADIUS.tail,
    },
    tailAtlas: {
        borderBottomLeftRadius: RADIUS.tail,
    },
    userText: {
        color: accentTok.onAccent,
        fontSize: 16,
        lineHeight: 24,
        fontFamily: 'Inter_400Regular',
    },
    atlasText: {
        color: textTok.primary,
        fontSize: 16,
        lineHeight: ATLAS_LINE_HEIGHT,
        fontFamily: 'Inter_400Regular',
    },
    // Keep read-aloud beside the reply instead of stacking a 36pt control
    // inside it. A one-line Atlas answer now occupies the same visual height as
    // a one-line user message while the voice action stays discoverable.
    // Read-aloud sits under the reply as a bare glyph, not beside it in a ring.
    atlasReplyRow: {
        flexDirection: 'column',
        alignItems: 'flex-start',
        width: '100%',
        gap: 2,
    },
    // Sits directly above the starter list (the list is the inverted list's
    // header, so it renders at the visual bottom of the thread).
    emptyState: {
        flex: 1,
        alignItems: 'flex-start',
        justifyContent: 'flex-end',
        paddingHorizontal: spacing.screenH - 16,
        paddingTop: 40,
        paddingBottom: spacing.subtitleToForm - 20,
        gap: spacing.titleToSubtitle,
        transform: [{ scaleY: -1 }], // Counteract inverted FlatList
    },
    emptyTitle: {
        ...typeTok.display,
        color: textTok.primary,
        fontFamily: 'Inter_700Bold',
    },
    emptySubtitle: {
        ...typeTok.body,
        color: textTok.secondary,
        fontFamily: 'Inter_400Regular',
    },
    // Starter prompts: a vertical list of quiet rows in the body. Every prompt
    // is readable, nothing crowds the keyboard.
    starterList: {
        paddingHorizontal: spacing.screenH - 16,
        paddingTop: 20,
        paddingBottom: 8,
        gap: 10,
    },
    starterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: control.height,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: radiusTok.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: borderTok.hairline,
    },
    starterText: {
        ...typeTok.body,
        flex: 1,
        color: textTok.primary,
        fontFamily: 'Inter_400Regular',
    },
    suggestionsWrap: {
        paddingHorizontal: spacing.screenH - 16,
        paddingTop: 8,
        paddingBottom: 4,
    },
    suggestionsToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 6,
        minHeight: control.height,
        paddingHorizontal: 16,
    },
    suggestionsToggleText: {
        ...typeTok.body,
        color: accentTok.light,
        fontFamily: 'Inter_600SemiBold',
    },
    suggestionsList: {
        gap: 10,
        paddingTop: 4,
        paddingBottom: 8,
    },
    promptStrip: {
        paddingTop: 10,
        paddingBottom: 8,
        gap: 10,
    },
    promptChip: {
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.4)',
        borderRadius: 18,
        paddingVertical: 10,
        paddingHorizontal: 14,
        backgroundColor: 'rgba(16,185,129,0.06)',
    },
    promptChipText: {
        color: '#10B981',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 16,
    },
    // A failed AI turn: the same bubble with a thin error border and a retry
    // row — the whole bubble is the tap target.
    retryBubble: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderColor: ERROR_BORDER,
        borderWidth: 1,
    },
    retryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 6,
    },
    retryText: {
        color: ERROR_TEXT,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
    },
    // Solon's starter chips — amber, the persona's colour, so they read as
    // "Solon's" against the green question chips they sit beside.
    // ── Atlas check-ins ───────────────────────────────────────────────────────
    checkinChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
    },
    checkinChip: {
        backgroundColor: 'rgba(59,130,246,0.14)',
        borderColor: 'rgba(59,130,246,0.45)',
    },
    checkinChipText: {
        color: '#60A5FA',
        fontFamily: 'Inter_700Bold',
    },
    checkinDismissChip: {
        backgroundColor: 'rgba(107,114,128,0.12)',
        borderColor: 'rgba(107,114,128,0.40)',
    },
    checkinDismissChipText: {
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    checkinAdviceCard: {
        marginTop: 10,
        maxWidth: 320,
        backgroundColor: 'rgba(16,185,129,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.28)',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 14,
        gap: 12,
    },
    checkinAltRow: {
        gap: 3,
    },
    checkinAltTitle: {
        color: '#E5E7EB',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
        lineHeight: 19,
    },
    checkinAltMeta: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 16,
    },
    checkinAltWhy: {
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    checkinAltLink: {
        alignSelf: 'flex-start',
        marginTop: 6,
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
        borderRadius: 10,
        paddingVertical: 7,
        paddingHorizontal: 12,
    },
    checkinAltLinkText: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
        lineHeight: 16,
    },
    checkinDisclosure: {
        color: '#6B7280',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        lineHeight: 15,
    },
    typingIndicator: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        alignItems: 'flex-start',
    },
    // Bare, like the reply it becomes: dots and a label on the surface.
    thinkingBubble: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        paddingVertical: 4,
        maxWidth: '86%',
    },
    typingText: {
        fontSize: 13,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
        flexShrink: 1,
    },
    // "Stop waiting": an outlined secondary action, at least 44pt tall, shown
    // only while a reply is pending. The composer stays the primary surface.
    stopWaitingButton: {
        alignSelf: 'flex-start',
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginBottom: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: textTok.muted,
    },
    stopWaitingText: { color: textTok.primary, fontSize: 14, fontWeight: '600' },
    stopWaitingNotice: { color: textTok.secondary, fontSize: 14, paddingVertical: 8 },
    // Where the same controls sit when the Pro panel has taken over the composer.
    stopWaitingDock: {
        paddingHorizontal: 16,
        paddingTop: 8,
        backgroundColor: surface.screen,
    },
    // One field. No strip behind it: the composer is part of the surface.
    inputContainer: {
        paddingHorizontal: 16,
        paddingTop: 8,
        backgroundColor: surface.screen,
        overflow: 'visible',
    },
    // Location and mic live INSIDE the field; send replaces mic when there is
    // text. 52pt tall like every other control in the app.
    composerField: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        minHeight: control.height,
        borderRadius: control.height / 2,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: borderTok.hairline,
        paddingLeft: 4,
        paddingRight: 4,
        overflow: 'visible',
    },
    // Solon has no location pin, so the text takes the pin's inset instead.
    composerFieldNoPin: {
        paddingLeft: 12,
    },
    input: {
        flex: 1,
        minHeight: control.height - 2,
        backgroundColor: 'transparent',
        paddingHorizontal: 8,
        paddingVertical: Platform.OS === 'ios' ? 14 : 12,
        maxHeight: 100,
        color: textTok.primary,
        fontSize: 16,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    composerAction: {
        width: 44,
        height: control.height - 2,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'visible',
    },
    nearbyToggle: {
        width: 44,
        height: control.height - 2,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    nearbyLockBadge: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#F59E0B',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: accentTok.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendButtonDisabled: {
        backgroundColor: surface.track,
        opacity: 0.5,
    },
    suggestionsAway: {
        opacity: 0,
    },

    // Out of free chats — the composer's place, docked to the bottom.
    quotaPanel: {
        backgroundColor: surface.card,
        borderTopWidth: 1,
        borderTopColor: borderTok.hairline,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingTop: 24,
        paddingHorizontal: 20,
    },
    // The question the user tried to send once the free chats ran out.
    heldQuestionWrap: {
        alignItems: 'flex-end',
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 6,
    },
    heldQuestionBubble: {
        maxWidth: '78%',
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 18,
        borderBottomRightRadius: 4,
        backgroundColor: accentTok.washStrong,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(52,211,153,0.45)',
    },
    heldQuestionText: {
        color: '#d1fae5',
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
    },
    heldQuestionCaption: {
        fontSize: 12,
        color: textTok.secondary,
        fontFamily: 'Inter_400Regular',
        textAlign: 'right',
    },
    lastFreeChatText: {
        fontSize: 13,
        color: textTok.secondary,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        paddingBottom: 8,
    },
    // Roast tail CTAs — wrap so long translations (de/nl/tr run ~30% longer
    // than English) drop to a second row instead of squashing.
    roastCtaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 10,
        maxWidth: 300,
    },
    roastCtaPrimary: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    roastCtaPrimaryText: {
        color: '#0B1220',
        fontSize: 13,
        fontFamily: 'Inter_700Bold',
    },
    roastCtaSecondary: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(16,185,129,0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    roastCtaSecondaryText: {
        color: '#10B981',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    // Atlas intro / last-message modals
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.75)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    modalCard: {
        backgroundColor: '#1F2937',
        borderRadius: 20,
        padding: 28,
        width: '100%',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    modalEmoji: {
        fontSize: 44,
        marginBottom: 12,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 12,
        textAlign: 'center',
    },
    modalBody: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 8,
    },
    modalSubtext: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginBottom: 24,
    },
    modalPrimaryBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        width: '100%',
        alignItems: 'center',
        marginBottom: 10,
    },
    modalPrimaryBtnText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    modalSecondaryBtn: {
        paddingVertical: 10,
        width: '100%',
        alignItems: 'center',
    },
    modalSecondaryBtnText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
});
