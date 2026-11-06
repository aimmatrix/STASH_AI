/**
 * New goal — ONE create flow.
 *
 * There used to be two doors here: this form, and new-event.tsx. They wrote the
 * same table (`goals`) with the same money rails and differed only in framing,
 * which left users deciding between "a goal" and "an event" before they had
 * typed anything — a choice the product never actually needed them to make.
 *
 * So: one form. Name, amount, and a single "this has a date" toggle. Priority is
 * not asked for here: it is set quietly from the date (defaultGoalPriority) and
 * can be changed on the goal itself.
 * Toggle on and the row becomes what an event was (kind='event', target_date
 * set, countdown, per-week gap, recap card once the day passes) plus the
 * optional quick-pick templates; toggle off and it is a plain open-ended goal.
 * new-event.tsx is now a redirect into this screen.
 */
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, ChevronLeft, Share2, Users } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { TextInput } from '../../../components/TextInput';
import { Disclosure } from '../../../components/ui/Disclosure';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { useTranslation } from '../../../context/LanguageContext';
import { canCreateGoal, getSubscriptionStatus } from '../../../lib/subscription';
import { supabase } from '../../../lib/supabase';
import { Analytics, markActivatedOnce } from '../../../lib/analytics';
import { claimReferrerRewardOnce } from '../../../lib/referral';
import { emitGoalsChanged, generateInviteCodeFallback, isMissingPriorityColumn, setGoalPriority } from '../../../lib/goals';
import { buildInviteUrl } from '../../../lib/inviteLinks';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { computeEventPace } from '../../../lib/goalDeadlines';
import {
    defaultGoalPriority,
    eventCountdownParts,
    EVENT_TEMPLATES,
    getEventTemplate,
    isMissingEventColumn,
    nextChristmas,
    weeksOutBand,
    type EventTemplateId,
} from '../../../lib/goalEvents';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { formatMoney, type CurrencyCode } from '../../../constants/Currencies';
import { loadDayPulseInputs, previewDailyAllowanceWithGoal } from '../../../lib/moneyFormPulseLoader';
import type { ReservableGoal } from '../../../lib/goalReserve';
import { buildTargetReserveNotice, type TargetReserveNotice } from '../../../lib/targetReserveNotice';
import { emitDashboardInvalidate } from '../../../lib/offlineEvents';
import { TargetReserveNoticeModal } from '../../../components/TargetReserveNoticeModal';
import { GoalPlanSheet, type GoalPlanSheetRef } from '../../../components/goalCoach/GoalPlanSheet';
import { useGoalCoach } from '../../../hooks/useGoalCoach';
import type { CoachGoal } from '../../../lib/goalCoach/coach';
import { localDayKey, requiredPace, storedDateToKey, toMajor, toMinor } from '../../../lib/goalCoach/schedule';
import { getPayCycle } from '../../../utils/payCycle';
import { fillTemplate } from '../../../lib/runway';
import {
    GOAL_TEMPLATE_CATEGORIES,
    GOAL_TEMPLATES,
    applyTemplate,
    templatesForCategory,
    type GoalTemplateCategory,
} from '../../../lib/goalTemplates';

/**
 * Quick-pick templates. `custom` is dropped: it exists in EVENT_TEMPLATES as the
 * "start from nothing" escape hatch, and on this form the blank fields above
 * already ARE that — offering it as a chip would be a button that does nothing.
 */
const QUICK_PICKS = EVENT_TEMPLATES.filter((t) => t.id !== 'custom');

// Popular emoji options for goals
const EMOJI_OPTIONS = ['🎯', '✈️', '🏠', '🚗', '💰', '🎓', '💍', '🏖️', '🛍️', '📱', '💪', '🎸'];

// Minimum selectable date: tomorrow
function getMinDate(): Date {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d;
}

/** How long a just-created goal waits for the plan proposal to load before the old flow takes over. */
const PROPOSAL_LOAD_TIMEOUT_MS = 6000;

/** What the plan sheet needs to know about the goal that was just saved. */
interface ProposalGoal {
    id: string;
    name: string;
    emoji: string;
    target_amount: number;
    target_date: string | null;
    currency: string;
}

/** Idle stand-in so the sheet can stay mounted (a freshly mounted sheet drops an immediate expand()). */
const NO_PROPOSAL_GOAL: ProposalGoal = { id: '', name: '', emoji: '', target_amount: 0, target_date: null, currency: 'GBP' };

/** What to do once the plan proposal is over: the reserve notice (if any), then leave. */
interface AfterProposal {
    notice: TargetReserveNotice | null;
    finish: () => void;
}

/** The next payday from the engine inputs, as a calendar key (the plan's start choice). */
function nextPaydayKeyFrom(inputs: ReturnType<typeof useGoalCoach>['moneyInputs']): string | null {
    if (!inputs?.profile) return null;
    try {
        return localDayKey(getPayCycle(inputs.profile, new Date()).nextPayday);
    } catch {
        return null;
    }
}

export default function NewGoalScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ prefill?: string }>();
    // When the route is opened with ?prefill=1 (or any truthy param added by
    // callers that already know what they want), skip straight to the form.
    const hasPrefill = !!params.prefill;
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const { t } = useTranslation();
    const [goalName, setGoalName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    const [selectedEmoji, setSelectedEmoji] = useState('🎯');
    // Validation the user can fix stays next to the field that's wrong. A native
    // Alert covers the form and never passes through translateUiString, so these
    // three always spoke English. Real failures (auth, DB) stay alerts.
    const [nameError, setNameError] = useState<string | null>(null);
    const [amountError, setAmountError] = useState<string | null>(null);
    const [dateError, setDateError] = useState(false);
    const [loading, setLoading] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);
    // What opened the paywall (shared goals are Pro; free users are capped on goals), for the paywall funnel.
    const [paywallTrigger, setPaywallTrigger] = useState('goal_limit');
    const [targetDate, setTargetDate] = useState<string>('');
    const [showDatePicker, setShowDatePicker] = useState(false);
    /** The single fork in this form: does this goal happen on a day? */
    const [hasDate, setHasDate] = useState(false);
    /** Quick-pick applied, if any. Drives the emoji, the name and the cost hint. */
    const [templateId, setTemplateId] = useState<EventTemplateId | null>(null);
    const [isShared, setIsShared] = useState(false);
    const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
    const [createdGoalId, setCreatedGoalId] = useState<string | null>(null);

    // ── Template picker step ─────────────────────────────────────────────────
    /** Whether we are still on the picker step (vs the create form). Skipped
     *  when the caller passes ?prefill so power users don't see the extra step. */
    const [showPicker, setShowPicker] = useState(!hasPrefill);
    const [pickerCategory, setPickerCategory] = useState<GoalTemplateCategory>(
        GOAL_TEMPLATE_CATEGORIES[0].key,
    );
    /** True when the user arrived at the form via a template tap (shows ← Templates). */
    const [cameFromPicker, setCameFromPicker] = useState(false);

    const handlePickGoalTemplate = (template: typeof GOAL_TEMPLATES[0]) => {
        const applied = applyTemplate(template, currencyCode);
        setSelectedEmoji(applied.emoji);
        setGoalName(applied.name);
        setTargetAmount(String(applied.targetAmount));
        // Templates always have a target date — enable the date toggle and set it.
        setHasDate(true);
        // applyTemplate returns 'YYYY-MM-DD'; the form stores ISO or YYYY-MM-DD
        // strings interchangeably (new Date(targetDate) handles both).
        setTargetDate(applied.targetDate);
        void Haptics.selectionAsync().catch(() => {});
        setCameFromPicker(true);
        setShowPicker(false);
    };

    const handleStartFromScratch = () => {
        setCameFromPicker(false);
        setShowPicker(false);
    };

    const handleBackToPicker = () => {
        setShowPicker(true);
    };
    // Creating a dated target silently moves the biggest number on the
    // dashboard (lib/goalReserve.ts reserves a slice of every day for it), so
    // we say so before leaving the screen. Null = nothing to announce.
    const [reserveNotice, setReserveNotice] = useState<TargetReserveNotice | null>(null);
    // What to do once the notice is dismissed: shared goals still owe the user
    // their invite screen, everyone else goes back to the list.
    const pendingAfterNotice = useRef<(() => void) | null>(null);
    const scrollViewRef = useRef<ScrollView>(null);

    // Plan proposal for a freshly saved PERSONAL goal. The goal is already saved
    // before any of this starts, so declining, closing or a failed plan save can
    // never lose it. The plan sheet shows the same spending effect the reserve
    // notice does, so the two are never shown together: "Use this plan" skips the
    // notice, "Set up later" (or swiping the sheet away) shows it so that person
    // still hears what a dated target holds back.
    const [proposalGoal, setProposalGoal] = useState<ProposalGoal | null>(null);
    const planSheetRef = useRef<GoalPlanSheetRef>(null);
    const afterProposal = useRef<AfterProposal | null>(null);
    const proposalSettled = useRef(false);
    const sheetShown = useRef(false);
    const planAccepted = useRef(false);
    const coachGoal = useMemo<CoachGoal | null>(() => (proposalGoal ? {
        id: proposalGoal.id,
        target_amount: proposalGoal.target_amount,
        current_amount: 0,
        target_date: proposalGoal.target_date,
        currency: proposalGoal.currency,
        is_shared: false,
    } : null), [proposalGoal]);
    const coach = useGoalCoach(user?.id, coachGoal, null);

    // Priority is never asked for on this form. It follows the date: HIGH inside
    // eight weeks, MEDIUM beyond, MEDIUM for an undated goal
    // (defaultGoalPriority — the same rule the quick-add sheet and Atlas use).
    // The user can change it on the goal's own screen.
    const priority = defaultGoalPriority(hasDate ? targetDate : null);

    const handlePickTemplate = (id: EventTemplateId) => {
        const picked = getEventTemplate(id);
        setTemplateId(id);
        setSelectedEmoji(picked.emoji);
        // Only overwrite a name the user hasn't personalised — tapping a chip
        // shouldn't silently bin what they typed.
        setGoalName((current) => {
            const wasTemplateName = EVENT_TEMPLATES.some((tpl) => tpl.defaultName === current);
            return current.trim() === '' || wasTemplateName ? picked.defaultName : current;
        });
        // Christmas has exactly one date a year — filling it in removes the only
        // remaining question for the most predictable date of the lot.
        if (id === 'christmas' && !targetDate) setTargetDate(nextChristmas().toISOString());
        void Haptics.selectionAsync().catch(() => {});
    };

    // Turning the date off must also clear the date itself: leaving a stale
    // target_date behind would create an undated-looking goal that still writes
    // a deadline, which is exactly the goal/event confusion this screen removes.
    const handleDateToggle = (value: boolean) => {
        setHasDate(value);
        if (!value) {
            setTargetDate('');
            setShowDatePicker(false);
            setTemplateId(null);
        }
    };

    const handleSharedToggle = async (value: boolean) => {
        if (value) {
            const { isPro } = await getSubscriptionStatus();
            if (!isPro) {
                setPaywallTrigger('shared_goal');
                setPaywallVisible(true);
                return;
            }
        }
        setIsShared(value);
    };

    const scrollToInput = (ref: React.RefObject<any>) => {
        if (!ref?.current || !scrollViewRef.current) return;
        ref.current.measureLayout(
            scrollViewRef.current as any,
            (_x: number, y: number) => { scrollViewRef.current?.scrollTo({ y: y - 20, animated: true }); },
            () => {}
        );
    };
    const goalNameRef = useRef<any>(null);
    const targetAmountRef = useRef<any>(null);

    /** Accept the adjusted daily number and continue the create flow. */
    const dismissReserveNotice = () => {
        setReserveNotice(null);
        const next = pendingAfterNotice.current;
        pendingAfterNotice.current = null;
        next?.();
    };

    /**
     * Hand off to Atlas with the numbers already in the question.
     *
     * The seed carries the target, the date, what it needs per day, what the
     * user can actually spare and the gap between them — everything Atlas needs
     * to give a real answer instead of asking the user to repeat themselves.
     * The create screen is dismissed first: pushing Atlas on top of a modal
     * presentation leaves the user with no way back to the tab bar.
     */
    const handleTalkToAtlas = () => {
        const notice = reserveNotice;
        setReserveNotice(null);
        pendingAfterNotice.current = null;
        if (!notice) return;

        const seed = fillTemplate(t(notice.atlasSeedKey), notice.vars);
        Analytics.goalReserveAtlasHandoff({ outcome: notice.outcome, priority });
        router.back();
        // Next tick: expo-router drops a push issued in the same frame as the
        // dismiss it follows.
        setTimeout(() => {
            router.push(`/assistant/atlas?ask=${encodeURIComponent(seed)}` as never);
        }, 0);
    };

    /** Show the reserve notice for a dated goal, then leave; no notice means just leave. */
    const presentNoticeThenFinish = useCallback((notice: TargetReserveNotice | null, finish: () => void) => {
        if (!notice) {
            finish();
            return;
        }
        Analytics.goalReserveNotice({
            outcome: notice.outcome,
            priority,
            reserved_per_day: notice.appliedPerDay,
            required_per_day: notice.line.requiredPerDay,
            days_left: notice.line.daysLeft,
            // Banded inside the builder; this only names the currency.
            currency: currencyCode,
        });
        pendingAfterNotice.current = finish;
        setReserveNotice(notice);
        setLoading(false);
    }, [priority, currencyCode]);

    /** The plan proposal could not be shown or was declined: carry on exactly as before it existed. */
    const continueWithoutPlan = useCallback(() => {
        proposalSettled.current = true;
        const after = afterProposal.current;
        afterProposal.current = null;
        if (after) presentNoticeThenFinish(after.notice, after.finish);
    }, [presentNoticeThenFinish]);

    // Open the proposal once the plan and money inputs have loaded; if plans are
    // unavailable (or loading is slow) fall back to the old flow rather than wait.
    useEffect(() => {
        if (!proposalGoal || proposalSettled.current) return;
        if (coach.availability === 'unavailable' || coach.availability === 'error') {
            continueWithoutPlan();
            return;
        }
        if (coach.availability === 'ready' && coach.view) {
            proposalSettled.current = true;
            sheetShown.current = true;
            setLoading(false);
            planSheetRef.current?.open('proposal');
        }
    }, [proposalGoal, coach.availability, coach.view, continueWithoutPlan]);

    useEffect(() => {
        if (!proposalGoal) return undefined;
        const timer = setTimeout(() => {
            if (!proposalSettled.current) continueWithoutPlan();
        }, PROPOSAL_LOAD_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [proposalGoal, continueWithoutPlan]);

    /** The sheet finished closing. A saved plan leaves; anything else is "later". */
    const handleProposalClosed = () => {
        if (!sheetShown.current) return;
        sheetShown.current = false;
        const after = afterProposal.current;
        afterProposal.current = null;
        if (!after) return;
        if (planAccepted.current) {
            after.finish();
            return;
        }
        presentNoticeThenFinish(after.notice, after.finish);
    };

    const handleCreate = async () => {
        // The goal is already saved and its proposal is still open or failed to show.
        // Offer it again; a second insert would duplicate the goal.
        if (proposalGoal && afterProposal.current) {
            sheetShown.current = true;
            planSheetRef.current?.open('proposal');
            return;
        }

        // Validation
        setNameError(null);
        setAmountError(null);
        setDateError(false);

        if (!goalName.trim()) {
            setNameError('Please enter a goal name');
            return;
        }

        const amount = parseMoneyInput(targetAmount, currencyCode);
        if (isNaN(amount) || amount <= 0) {
            setAmountError('Please enter a valid target amount');
            return;
        }

        if (!user) {
            Alert.alert('Error', 'You must be logged in to create a goal');
            return;
        }

        // The toggle is on but no day was picked — the countdown, the per-week
        // figure and the recap all hang off this, so it can't be skipped.
        if (hasDate && !targetDate) {
            setDateError(true);
            return;
        }

        setLoading(true);

        try {
            const fallbackInviteCode = isShared ? generateInviteCodeFallback() : undefined;

            // Check free-tier goal limit
            const allowed = await canCreateGoal(user.id);
            if (!allowed) {
                setLoading(false);
                setPaywallTrigger('goal_limit');
                setPaywallVisible(true);
                return;
            }

            // Snapshot the daily allowance BEFORE this target exists — the
            // notice has to quote what the number WAS in order to say what it
            // becomes. Read after the insert it would already include this
            // target's own reservation. The engine's pre-hold allowance is used so
            // we judge against the allowance with NO goal held back, and the other
            // targets' claims are passed on as `existingReservePerDay`.
            // Best-effort: a failed read downgrades the flag path to "we can't
            // tell", never a false "this is unreachable".
            const pulse = (hasDate && targetDate)
                ? await loadDayPulseInputs(user.id).catch(() => null)
                : null;

            const insertPayload: Record<string, any> = {
                user_id: user.id,
                name: goalName.trim(),
                emoji: selectedEmoji,
                target_amount: amount,
                current_amount: 0,
                is_top_goal: false,
                is_shared: isShared,
                // Stamp the creator's currency at create time. The column is
                // NOT NULL DEFAULT 'GBP' with no backfill trigger, so omitting it
                // silently stored every non-GBP user's goal as GBP — mislabelling
                // the amount and poisoning shared-goal FX conversions.
                currency_code: currencyCode,
                created_at: new Date().toISOString(),
                // Owned, non-shared goals store priority on the row. A SHARED
                // goal's priority is per-viewer, so it is written to
                // goal_member_prefs after the insert (below) instead.
                priority,
                // A dated goal is what used to be created as an "event". The
                // column still exists and is still written, because the recap
                // flow needs to know the user chose a day rather than merely
                // attached a deadline to an open-ended goal.
                kind: hasDate ? 'event' : 'goal',
            };

            // Only include shared goal fields when toggled on
            if (isShared) {
                insertPayload.invite_code = fallbackInviteCode;
                insertPayload.share_history_start_at = new Date().toISOString();
            }

            if (hasDate && targetDate) {
                insertPayload.target_date = targetDate;
            }

            const insertGoal = async () => {
                const inserted = await supabase
                    .from('goals')
                    .insert(insertPayload)
                    .select('id, invite_code')
                    .single();
                // A new dated target moves the goal hold, hence today's figure
                // (audit B8b).
                if (!inserted.error) emitDashboardInvalidate('goal-created');
                return inserted;
            };

            let { data: insertedGoal, error } = await insertGoal();

            // Pre-migration DBs have neither `kind` nor `priority`. Drop
            // whichever is missing and create the goal anyway — losing the
            // framing is far better than refusing to create the goal at all.
            // The date still lands in target_date either way.
            if (isMissingEventColumn(error)) {
                delete insertPayload.kind;
                ({ data: insertedGoal, error } = await insertGoal());
            }
            if (isMissingPriorityColumn(error)) {
                delete insertPayload.priority;
                ({ data: insertedGoal, error } = await insertGoal());
            }

            if (error || !insertedGoal) {
                console.error('Error creating goal:', error);
                Alert.alert('Something went wrong', error?.message || 'We couldn\'t create your goal. Please try again.');
                setLoading(false);
                return;
            }

            // Shared goals resolve priority from the viewer's own prefs row, so
            // mirror the creator's choice there too — otherwise their pick would
            // only apply until the first time they changed it. Best-effort: the
            // row's `priority` column is the fallback if this write fails.
            if (isShared) {
                await setGoalPriority(
                    { id: insertedGoal.id, is_shared: true },
                    priority,
                    user.id,
                );
            }

            // Signal goals list to refetch. Modal presentation keeps the parent
            // mounted, so useFocusEffect doesn't always re-fire on dismiss.
            emitGoalsChanged({ reason: 'created', goalId: insertedGoal.id });

            // Success haptic
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            Analytics.goalCreated({
                is_shared: isShared,
                has_target_date: hasDate && !!targetDate,
                target_amount: amount,
                priority,
            });
            // Dated goals keep emitting `event_created` too. The funnel that
            // question answers — "do people plan against a date, and how far
            // out?" — is unchanged by the two forms becoming one, and breaking
            // the series would lose the before/after read on this very change.
            if (hasDate && targetDate) {
                Analytics.eventCreated({
                    template: templateId ?? 'custom',
                    weeks_out: weeksOutBand(targetDate),
                    amount,
                    priority,
                });
            }
            // Creating a goal is a core activation action — mark it so goal-only
            // users count as activated (the PMF activation definition). No-ops if
            // already activated.
            void markActivatedOnce('goal_created');
            void claimReferrerRewardOnce();

            const finish = () => {
                if (isShared) {
                    // Show the invite code screen before navigating away
                    setCreatedGoalId(insertedGoal!.id);
                    setCreatedInviteCode(insertedGoal!.invite_code ?? fallbackInviteCode ?? null);
                    setLoading(false);
                    return;
                }
                // Navigate back to goals list
                router.back();
            };

            // (B) + (C): tell the user what just happened to their daily number,
            // or flag the target as unreachable with the real figures. Undated
            // targets reserve nothing, so they get no interruption.
            const noticeGoal: ReservableGoal = {
                id: insertedGoal.id,
                name: goalName.trim(),
                target_amount: amount,
                current_amount: 0,
                target_date: targetDate,
                is_shared: isShared,
                currency_code: currencyCode,
                // Holds from today: the cycle hold counts a goal created
                // mid-cycle only from its creation day.
                created_at: new Date().toISOString(),
            };
            // A Runway user's hero is the Runway's figure, which goals never touch,
            // so there is no daily number to promise them (nor a budget figure to
            // judge the target against): quote the target only.
            const budgetPulse = pulse && pulse.source === 'budget' ? pulse : null;
            const notice = (hasDate && targetDate)
                ? buildTargetReserveNotice({
                    goal: noticeGoal,
                    priority,
                    // Pre-hold allowance straight from the engine
                    // (allowanceBeforeGoalHold): `dailyAllowance + goalReservePerDay`
                    // stopped reconstructing it when the hold became a per-CYCLE
                    // amount (audit A2, 2026-09-29).
                    allowancePerDay: budgetPulse ? budgetPulse.allowanceBeforeGoalHold : null,
                    existingReservePerDay: budgetPulse?.existingHoldPerDay ?? 0,
                    cycle: budgetPulse?.cycle ?? null,
                    // The promised numbers come from the REAL engine re-run with
                    // this goal added, so "your new daily" equals the headline the
                    // ring shows next (the closed form disagreed under the pool cap
                    // and the cash limit).
                    engine: budgetPulse
                        ? {
                            dailyAllowanceBefore: budgetPulse.engineDailyAllowance,
                            dailyAllowanceAfter: previewDailyAllowanceWithGoal(budgetPulse, noticeGoal, priority),
                        }
                        : null,
                    // Opted out of reserving: nothing is held back, so no notice.
                    reserveForTargets: pulse?.reserveForTargets,
                    homeCurrency: currencyCode,
                    formatMoney: (v) => formatMoney(v, currencyCode as CurrencyCode),
                    formatDate: (iso) => {
                        const d = new Date(iso);
                        return Number.isNaN(d.getTime())
                            ? iso
                            : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
                    },
                })
                : null;

            // A personal goal gets the plan proposal first (it shows the same
            // spending effect, so the notice only follows if the person sets the
            // plan up later). Shared goals keep their flow: notice, then invite.
            if (!isShared) {
                afterProposal.current = { notice, finish };
                proposalSettled.current = false;
                sheetShown.current = false;
                planAccepted.current = false;
                setProposalGoal({
                    id: insertedGoal.id,
                    name: goalName.trim(),
                    emoji: selectedEmoji,
                    target_amount: amount,
                    target_date: targetDate || null,
                    currency: currencyCode,
                });
                // `loading` stays on until the sheet opens or the old flow takes over.
                return;
            }

            presentNoticeThenFinish(notice, finish);
        } catch (err) {
            console.error('Error creating goal:', err);
            Alert.alert('Error', 'An unexpected error occurred');
            setLoading(false);
        }
    };

    // Live preview of the number a dated goal will lead with, so the amount/date
    // pair is answerable ("£15/week — yeah, that's fine") before anything saves.
    const template = templateId ? getEventTemplate(templateId) : null;
    const previewAmount = parseMoneyInput(targetAmount, currencyCode);
    const datePace = hasDate && targetDate && Number.isFinite(previewAmount) && previewAmount > 0
        ? computeEventPace({
            target_amount: previewAmount,
            current_amount: 0,
            target_date: targetDate,
            currency_code: currencyCode,
        })
        : null;

    // The same sum the plan sheet shows next ("Needed to reach..."), so the two never disagree.
    const previewDeadlineKey = datePace?.showWeekly ? storedDateToKey(targetDate) : null;
    const previewPace = previewDeadlineKey
        ? requiredPace({
            remainingMinor: toMinor(previewAmount, currencyCode as CurrencyCode),
            firstDueKey: localDayKey(new Date()),
            cadence: 'weekly',
            deadlineKey: previewDeadlineKey,
        })
        : null;
    const previewPerWeek = previewPace && !previewPace.deadlinePassed
        ? toMajor(previewPace.perContributionMinor, currencyCode as CurrencyCode)
        : datePace?.perWeek ?? 0;

    // Same countdown wording as the goal card itself — "Tomorrow", never "1 days".
    const previewCountdown = datePace
        ? (() => {
            const { text, count } = eventCountdownParts(datePace.daysLeft);
            return count === null ? translateUiString(text) : `${count} ${translateUiString(text)}`;
        })()
        : '';

    // ── Invite code success screen ──────────────────────────────────────────
    if (createdInviteCode) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        onPress={() => {
                            emitGoalsChanged({ reason: 'created', goalId: createdGoalId ?? undefined });
                            router.back();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Goal Created</Text>
                    <View style={styles.headerSpacer} />
                </View>
                <View style={styles.successContainer}>
                    <Text style={styles.successEmoji}>{selectedEmoji}</Text>
                    <Text style={styles.successTitle}>{goalName}</Text>
                    <Text style={styles.successSubtitle}>
                        Share this code with friends so they can join your goal
                    </Text>

                    <View style={styles.codeBox}>
                        {createdInviteCode.split('').map((char, i) => (
                            <View key={i} style={styles.codeCharBox}>
                                <Text style={styles.codeChar}>{char}</Text>
                            </View>
                        ))}
                    </View>

                    <Text style={styles.codeHint}>
                        Friends can enter this code under Goals → Join a Goal
                    </Text>

                    <Pressable
                        style={styles.shareCodeButton}
                        onPress={() => {
                            const shareUrl = buildInviteUrl('goal', createdInviteCode);
                            Analytics.goalInviteShared();
                            Share.share({
                                message: `Join my "${goalName}" savings goal on Stash! 🎯\n\nUse invite code: ${createdInviteCode}\n\nOr tap to join directly: ${shareUrl}`,
                                url: shareUrl,
                            });
                        }}
                    >
                        <Share2 color="#000000" size={18} />
                        <Text style={styles.shareCodeButtonText}>Share Invite</Text>
                    </Pressable>

                    <Pressable
                        style={styles.doneButton}
                        onPress={() => {
                            emitGoalsChanged({ reason: 'created', goalId: createdGoalId ?? undefined });
                            router.back();
                        }}
                    >
                        <Text style={styles.doneButtonText}>Done</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    // ── Template picker step ────────────────────────────────────────────────
    if (showPicker) {
        const visibleTemplates = templatesForCategory(pickerCategory);
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        onPress={() => router.back()}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>New Goal</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <Text style={styles.pickerHeading}>
                        {translateUiString('What are you saving for?')}
                    </Text>

                    {/* Category chips — horizontal scroll */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.categoryRow}
                        style={styles.categoryScroll}
                    >
                        {GOAL_TEMPLATE_CATEGORIES.map((cat) => {
                            const active = cat.key === pickerCategory;
                            return (
                                <Pressable
                                    key={cat.key}
                                    style={[styles.categoryChip, active && styles.categoryChipActive]}
                                    onPress={() => setPickerCategory(cat.key)}
                                    accessibilityRole="tab"
                                    accessibilityState={{ selected: active }}
                                >
                                    <Text style={[styles.categoryChipLabel, active && styles.categoryChipLabelActive]}>
                                        {translateUiString(cat.label)}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </ScrollView>

                    {/* 3-per-row template grid */}
                    <View style={styles.templatePickerGrid}>
                        {visibleTemplates.map((tpl) => (
                            <Pressable
                                ph-label="goals.template"
                                key={tpl.id}
                                style={styles.templatePickerChip}
                                onPress={() => handlePickGoalTemplate(tpl)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString(tpl.name)}
                            >
                                <Text style={styles.templatePickerEmoji} translate={false}>{tpl.emoji}</Text>
                                <Text style={styles.templatePickerName}>
                                    {translateUiString(tpl.name)}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    {/* Escape hatch */}
                    <Pressable
                        ph-label="goals.scratch"
                        style={styles.scratchLink}
                        onPress={handleStartFromScratch}
                        accessibilityRole="button"
                    >
                        <Text style={styles.scratchLinkText}>
                            {translateUiString('Start from scratch')}
                        </Text>
                    </Pressable>
                </ScrollView>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>New Goal</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <ScrollView
                    ref={scrollViewRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Back-to-picker affordance — only when user arrived via a template */}
                    {cameFromPicker && (
                        <Pressable
                            style={styles.backToPickerRow}
                            onPress={handleBackToPicker}
                            accessibilityRole="button"
                        >
                            <Text style={styles.backToPickerText}>
                                {translateUiString('← Templates')}
                            </Text>
                        </Pressable>
                    )}

                    {/* Goal Name Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Goal Name</Text>
                        <TextInput
                            ref={goalNameRef}
                            style={[styles.input, nameError ? styles.inputError : null]}
                            placeholder="e.g., Emergency Fund, Spain Trip"
                            placeholderTextColor="#666666"
                            value={goalName}
                            onChangeText={(text) => { setGoalName(text); if (nameError) setNameError(null); }}
                            onFocus={() => scrollToInput(goalNameRef)}
                            maxLength={50}
                        />
                        {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
                    </View>

                    {/* Target Amount Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Target Amount</Text>
                        <View style={[styles.inputWithPrefix, amountError ? styles.inputError : null]}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                ref={targetAmountRef}
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder={template?.costHint ?? '0.00'}
                                placeholderTextColor="#666666"
                                value={targetAmount}
                                onChangeText={(text) => { setTargetAmount(text); if (amountError) setAmountError(null); }}
                                onFocus={() => scrollToInput(targetAmountRef)}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                            />
                        </View>
                        {amountError ? <Text style={styles.errorText}>{amountError}</Text> : null}
                    </View>

                    {/* ---- The one fork: does this happen on a day? ----
                        Everything an "event" used to be lives behind this
                        toggle — countdown, per-week gap, recap once the day
                        passes. Off, it is an open-ended goal. */}
                    <View style={styles.section}>
                        <View style={styles.toggleRow}>
                            <View style={styles.toggleLabelGroup}>
                                <View style={styles.toggleTitleRow}>
                                    <CalendarDays color="#A78BFA" size={16} />
                                    <Text style={styles.label}>{t('goal_has_date_label')}</Text>
                                </View>
                                <Text style={styles.toggleHint}>{t('goal_has_date_hint')}</Text>
                            </View>
                            <Switch
                                value={hasDate}
                                onValueChange={handleDateToggle}
                                trackColor={{ false: '#374151', true: '#8B5CF6' }}
                                thumbColor={hasDate ? '#FFFFFF' : '#9CA3AF'}
                                ios_backgroundColor="#374151"
                            />
                        </View>

                        {hasDate && (
                            <>
                                {/* Optional shortcuts. The fields above already
                                    work on their own — these just fill the
                                    common ones in. */}
                                <Text style={[styles.label, styles.quickPickLabel]}>
                                    {t('goal_quick_pick_label')}
                                </Text>
                                <View style={styles.templateGrid}>
                                    {QUICK_PICKS.map((tpl) => {
                                        const selected = tpl.id === templateId;
                                        return (
                                            <Pressable
                                                key={tpl.id}
                                                style={[styles.templateChip, selected && styles.templateChipSelected]}
                                                onPress={() => handlePickTemplate(tpl.id)}
                                                accessibilityRole="radio"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={tpl.label}
                                            >
                                                <Text style={styles.templateEmoji} translate={false}>{tpl.emoji}</Text>
                                                <Text style={[styles.templateLabel, selected && styles.templateLabelSelected]}>
                                                    {tpl.label}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>

                                <Text style={[styles.label, styles.dateFieldLabel]}>{t('goal_date_label')}</Text>
                                <Pressable
                                    style={[styles.dateButton, dateError ? styles.inputError : null]}
                                    onPress={() => {
                                        // Commit the date the spinner is already
                                        // showing. DateTimePicker only fires
                                        // onChange when the wheel MOVES, so
                                        // opening it and tapping Done would
                                        // otherwise leave the field empty while
                                        // the user has plainly just seen a date
                                        // and agreed with it.
                                        if (!targetDate) setTargetDate(getMinDate().toISOString());
                                        setDateError(false);
                                        setShowDatePicker((v) => !v);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('goal_date_label')}
                                >
                                    <Text style={targetDate ? styles.dateText : styles.datePlaceholder} translate={false}>
                                        {targetDate
                                            ? new Date(targetDate).toLocaleDateString(undefined, {
                                                weekday: 'short',
                                                day: 'numeric',
                                                month: 'long',
                                                year: 'numeric',
                                            })
                                            : t('goal_date_placeholder')}
                                    </Text>
                                </Pressable>
                                {/* t() already returns the localised string, so this
                                    one opts out of the source-keyed auto-translate. */}
                                {dateError ? (
                                    <Text style={styles.errorText} translate={false}>{t('goal_needs_date')}</Text>
                                ) : null}
                                {showDatePicker && (
                                    <View style={styles.datePickerContainer}>
                                        <DateTimePicker
                                            value={targetDate ? new Date(targetDate) : getMinDate()}
                                            mode="date"
                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                            minimumDate={getMinDate()}
                                            themeVariant="dark"
                                            onChange={(_event: any, date?: Date) => {
                                                if (Platform.OS === 'android') setShowDatePicker(false);
                                                if (date) setTargetDate(date.toISOString());
                                            }}
                                            style={styles.datePicker}
                                        />
                                        {Platform.OS === 'ios' && (
                                            <Pressable
                                                style={styles.datePickerDone}
                                                onPress={() => setShowDatePicker(false)}
                                            >
                                                <Text style={styles.datePickerDoneText}>Done</Text>
                                            </Pressable>
                                        )}
                                    </View>
                                )}

                                {/* The number, before they commit to it. */}
                                {datePace && (
                                    <View style={styles.pacePreviewCard}>
                                        <Text style={styles.pacePreviewCountdown} translate={false}>
                                            {selectedEmoji} {goalName.trim() || translateUiString('Your Goal')} · {previewCountdown}
                                        </Text>
                                        <Text style={styles.pacePreviewPace} translate={false}>
                                            {datePace.showWeekly
                                                ? `${formatMoney(previewPerWeek, currencyCode as CurrencyCode)}/${translateUiString('week to make it')}`
                                                : `${formatMoney(datePace.remaining, currencyCode as CurrencyCode)} ${translateUiString('to go before the day')}`}
                                        </Text>
                                    </View>
                                )}
                            </>
                        )}
                    </View>

                    {/* Optional choices stay behind one quiet row: the name, amount
                        and date above are all a goal needs. Field state lives in
                        this screen, so collapsing never discards a pick. Priority
                        is not asked for here (see the header comment). */}
                    <Disclosure
                        title={translateUiString('More goal options')}
                        summary={`${selectedEmoji} · ${translateUiString(isShared ? 'Shared Goal' : 'Personal Goal')}`}
                    >
                        {/* Emoji Picker */}
                        <View style={styles.section}>
                            <Text style={styles.label}>Choose an Emoji</Text>
                            <View style={styles.emojiGrid}>
                                {EMOJI_OPTIONS.map((emoji) => (
                                    <Pressable
                                        key={emoji}
                                        style={[
                                            styles.emojiButton,
                                            selectedEmoji === emoji && styles.emojiButtonSelected,
                                        ]}
                                        onPress={() => setSelectedEmoji(emoji)}
                                    >
                                        <Text style={styles.emoji}>{emoji}</Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>

                        {/* Shared Goal Toggle */}
                        <View style={styles.section}>
                            <View style={styles.toggleRow}>
                                <View style={styles.toggleLabelGroup}>
                                    <View style={styles.toggleTitleRow}>
                                        <Users color="#10B981" size={16} />
                                        <Text style={styles.label}>Shared Goal</Text>
                                        <View style={styles.proBadge}>
                                            <Text style={styles.proBadgeText}>PRO</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.toggleHint}>
                                        Invite friends to contribute together
                                    </Text>
                                </View>
                                <Switch
                                    value={isShared}
                                    onValueChange={handleSharedToggle}
                                    trackColor={{ false: '#374151', true: '#10B981' }}
                                    thumbColor={isShared ? '#FFFFFF' : '#9CA3AF'}
                                    ios_backgroundColor="#374151"
                                />
                            </View>
                        </View>
                    </Disclosure>
                    {/* Outside the disclosure: when a goal is shared this must be
                        seen even with the options collapsed. */}
                    {isShared && (
                        <View style={styles.trackingBanner}>
                            <Text style={styles.trackingBannerText}>
                                📊 For tracking purposes only — contributions won't move real money. Virtual wallet coming soon.
                            </Text>
                        </View>
                    )}

                    {/* Preview */}
                    <View style={styles.preview}>
                        <Text style={styles.previewLabel}>Preview</Text>
                        <View style={styles.previewCard}>
                            <Text style={styles.previewEmoji}>{selectedEmoji}</Text>
                            <Text style={styles.previewName}>
                                {goalName || 'Your Goal'}
                            </Text>
                            <Text style={styles.previewAmount}>
                                {currencySymbol}0 / {currencySymbol}{targetAmount || '0'}
                            </Text>
                            {targetDate ? (
                                <Text style={styles.previewDate}>
                                    🗓️ Target: {new Date(targetDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                                </Text>
                            ) : null}
                        </View>
                    </View>
                </ScrollView>

                {/* Create Button */}
                <View style={styles.footer}>
                    <Pressable
                        ph-label="goals.create-confirm"
                        style={[styles.createButton, loading && styles.buttonDisabled]}
                        onPress={handleCreate}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.createButtonText}>Create Goal</Text>
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
                trigger={paywallTrigger}
            />
            <TargetReserveNoticeModal
                visible={reserveNotice !== null}
                notice={reserveNotice}
                onAccept={dismissReserveNotice}
                onTalkToAtlas={handleTalkToAtlas}
            />
            {/* Plan proposal for the goal that was just saved (personal goals). */}
            <GoalPlanSheet
                ref={planSheetRef}
                goal={{
                    id: (proposalGoal ?? NO_PROPOSAL_GOAL).id,
                    name: (proposalGoal ?? NO_PROPOSAL_GOAL).name,
                    emoji: (proposalGoal ?? NO_PROPOSAL_GOAL).emoji,
                    target_amount: (proposalGoal ?? NO_PROPOSAL_GOAL).target_amount,
                    current_amount: 0,
                    target_date: (proposalGoal ?? NO_PROPOSAL_GOAL).target_date,
                    currency: (proposalGoal ?? NO_PROPOSAL_GOAL).currency,
                    is_shared: false,
                }}
                plan={coach.plan}
                view={coach.view}
                capacity={coach.capacity}
                nextPaydayKey={nextPaydayKeyFrom(coach.moneyInputs)}
                impactFor={coach.impactFor}
                savePlan={coach.savePlan}
                clearPlan={coach.clearPlan}
                snooze={coach.snooze}
                newRequestId={coach.newRequestId}
                onPlanSaved={() => { planAccepted.current = true; }}
                onDismissLater={() => { planAccepted.current = false; }}
                onClose={handleProposalClosed}
            />
        </SafeAreaView >
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    keyboardView: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    backButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    headerSpacer: {
        width: 44,
    },
    scrollContent: {
        padding: 20,
    },
    section: {
        marginBottom: 24,
    },
    label: {
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
        color: '#9CA3AF',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    prefix: {
        fontSize: 16,
        fontFamily: 'Inter_500Medium',
        color: '#10B981',
        paddingLeft: 16,
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    inputError: {
        borderColor: '#EF4444',
    },
    errorText: {
        fontSize: 13,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
        marginTop: 6,
    },
    emojiSection: {
        marginBottom: 24,
    },
    emojiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    emojiButton: {
        width: 52,
        height: 52,
        borderRadius: 12,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    emojiButtonSelected: {
        borderColor: '#10B981',
        backgroundColor: '#10B98120',
    },
    emoji: {
        fontSize: 24,
    },
    preview: {
        marginBottom: 24,
    },
    previewLabel: {
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
        color: '#9CA3AF',
        marginBottom: 12,
    },
    previewCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    previewEmoji: {
        fontSize: 48,
        marginBottom: 12,
    },
    previewName: {
        fontSize: 18,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
        marginBottom: 8,
    },
    previewAmount: {
        fontSize: 14,
        fontFamily: 'JetBrainsMono_700Bold',
        color: '#9CA3AF',
    },
    footer: {
        padding: 20,
        paddingBottom: 32,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
    },
    createButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    createButtonText: {
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        color: '#000000',
    },
    labelHint: {
        fontSize: 12,
        color: '#6B7280',
        marginBottom: 8,
        fontFamily: 'Inter_400Regular',
    },
    dateButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    dateText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    datePlaceholder: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    clearDate: {
        fontSize: 16,
        color: '#EF4444',
        paddingLeft: 12,
    },
    datePickerContainer: {
        marginTop: 12,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    datePicker: {
        height: 200,
    },
    datePickerDone: {
        padding: 14,
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#2D3748',
    },
    datePickerDoneText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    previewDate: {
        fontSize: 13,
        color: '#10B981',
        marginTop: 6,
        fontFamily: 'Inter_400Regular',
    },
    // ── Dated goal: quick picks, date field, pace preview ────────────────────
    quickPickLabel: {
        marginTop: 18,
    },
    dateFieldLabel: {
        marginTop: 18,
    },
    templateGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    templateChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 11,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#243244',
    },
    templateChipSelected: {
        backgroundColor: 'rgba(139,92,246,0.16)',
        borderColor: 'rgba(139,92,246,0.55)',
    },
    templateEmoji: {
        fontSize: 17,
        lineHeight: 21,
    },
    templateLabel: {
        fontSize: 14,
        color: '#C6D2DC',
        fontFamily: 'Inter_600SemiBold',
    },
    templateLabelSelected: {
        color: '#DDD3FE',
    },
    pacePreviewCard: {
        backgroundColor: 'rgba(139,92,246,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.3)',
        borderRadius: 16,
        padding: 16,
        marginTop: 16,
    },
    pacePreviewCountdown: {
        fontSize: 15,
        color: '#EDE9FE',
        fontFamily: 'Inter_700Bold',
    },
    pacePreviewPace: {
        fontSize: 20,
        color: '#C4B5FD',
        fontFamily: 'Inter_800ExtraBold',
        marginTop: 6,
    },
    // ── Shared goal toggle ───────────────────────────────────────────────────
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    toggleLabelGroup: {
        flex: 1,
        marginRight: 12,
        gap: 4,
    },
    toggleTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    toggleHint: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    proBadge: {
        backgroundColor: '#10B98120',
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderWidth: 1,
        borderColor: '#10B981',
    },
    proBadgeText: {
        fontSize: 10,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.5,
    },
    trackingBanner: {
        // Sits after the "More goal options" disclosure, which brings its own
        // bottom gap; this one separates it from the preview below.
        marginBottom: 24,
        backgroundColor: '#1E3A2F',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    trackingBannerText: {
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
    // ── Invite code success screen ───────────────────────────────────────────
    successContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        paddingBottom: 40,
    },
    successEmoji: {
        fontSize: 72,
        marginBottom: 16,
    },
    successTitle: {
        fontSize: 22,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
        textAlign: 'center',
        marginBottom: 8,
    },
    successSubtitle: {
        fontSize: 15,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
        marginBottom: 32,
    },
    codeBox: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    codeCharBox: {
        width: 44,
        height: 52,
        borderRadius: 10,
        backgroundColor: '#1F2937',
        borderWidth: 1.5,
        borderColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeChar: {
        fontSize: 22,
        fontFamily: 'Inter_600SemiBold',
        color: '#10B981',
        letterSpacing: 0,
    },
    codeHint: {
        fontSize: 13,
        color: '#6B7280',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 32,
    },
    shareCodeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 32,
        marginBottom: 12,
        width: '100%',
        justifyContent: 'center',
    },
    shareCodeButtonText: {
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        color: '#000000',
    },
    doneButton: {
        paddingVertical: 14,
        paddingHorizontal: 32,
        width: '100%',
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    doneButtonText: {
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
    },
    // ── Template picker step ─────────────────────────────────────────────────
    pickerHeading: {
        fontSize: 22,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
        marginBottom: 20,
    },
    categoryScroll: {
        marginBottom: 20,
        marginHorizontal: -20, // bleed to screen edge so first chip starts flush
    },
    categoryRow: {
        paddingHorizontal: 20,
        gap: 8,
        flexDirection: 'row',
    },
    categoryChip: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#243244',
    },
    categoryChipActive: {
        backgroundColor: 'rgba(139,92,246,0.18)',
        borderColor: 'rgba(139,92,246,0.6)',
    },
    categoryChipLabel: {
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
        color: '#9CA3AF',
    },
    categoryChipLabelActive: {
        color: '#DDD3FE',
    },
    templatePickerGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    templatePickerChip: {
        width: '30%',
        flexGrow: 1,
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 8,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#243244',
        gap: 6,
    },
    templatePickerEmoji: {
        fontSize: 28,
        lineHeight: 34,
    },
    templatePickerName: {
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        color: '#C6D2DC',
        textAlign: 'center',
    },
    scratchLink: {
        marginTop: 28,
        alignItems: 'center',
        paddingVertical: 12,
    },
    scratchLinkText: {
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
        color: '#6B7280',
        textDecorationLine: 'underline',
    },
    // ── Back-to-picker affordance ────────────────────────────────────────────
    backToPickerRow: {
        marginBottom: 16,
    },
    backToPickerText: {
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
        color: '#8B5CF6',
    },
});
