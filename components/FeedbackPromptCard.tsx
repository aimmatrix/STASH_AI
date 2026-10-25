// components/FeedbackPromptCard.tsx
//
// The optional one-question feedback card after an online Quick Expense save
// (final_design.md §E). SHIPPED DARK: nothing renders, nothing is read beyond the
// cached config row and nothing is sent unless the OWNER has created the
// `app_config` row `feedback_prompt_v1` with `enabled: true` (lib/feedbackPrompt.ts).
// Without it the pending check (and its route watch) is dropped as soon as the
// config read says off, so the host goes idle again.
//
// Mounted once in app/_layout.tsx next to ExpenseLoggedToast. How it behaves:
//  - Trigger: EXPENSE_LOGGED_EVENT. The check runs 8 s later, after the 6 s logged
//    toast and the 6.5 s review-ask slot. Undo, a new expense journey, a route
//    change, a root sheet opening (comeback, "Plan a bigger day") or the app leaving
//    the foreground before then cancel it. Reads that are still out after
//    FEEDBACK_CHECK_BUDGET_MS give up: a late card would land mid-way through
//    whatever the user does next.
//  - The decision is lib/feedbackPrompt.decideFeedbackPrompt (pure); this file only
//    gathers its inputs and renders on `show: true`.
//    The discovery question counts as already asked when the first-use card's
//    "How did you hear about Stash?" row was answered or skipped (discoveryAlreadyAsked).
//  - Where: the toast's top slot, under the status bar, in a `box-none` container.
//    Never a Modal or ScreenOverlay, so it can never hold taps it does not draw
//    (the transparent-modal freeze class). `ph-no-capture`: the explicit events
//    below carry the answer, autocapture would only duplicate it.
//  - What: a title (and the question), equal-weight outlined chips and a quiet
//    "Not now". No filled button: the screen's own primary action stays the only
//    one. Chips stack full width at large text; RTL through Start/End and 'auto'.
//  - Screen reader: one polite announcement, focus is not moved, and the card stays
//    until it is answered or the user moves on. Sighted: gone after 20 s.
//  - Analytics: feedback_prompt_shown / _answered / _dismissed with exactly the
//    §A.3 props, each fire-and-forget after the user's own step; nothing here can
//    throw into, block or reorder anything else in the app.

import React, { useEffect, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    AppState,
    DeviceEventEmitter,
    Keyboard,
    PixelRatio,
    StyleSheet,
    View,
    type AppStateStatus,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useVaultUnlocked } from './BiometricVault';
import { accent, border, surface, text } from '../constants/designTokens';
import { track } from '../lib/analytics';
import {
    ASK_EXPOSURE_EVENTS,
    isAnyBusySurfaceVisible,
    lastAskAt,
    lastErrorAt,
    subscribeAnalyticsEvents,
} from '../lib/analyticsBus';
import { isUuid, safeEmit } from '../lib/analyticsPolicy';
import { subscribeToComebackSheetRequests } from '../lib/comebackSheetEvents';
import { getCurrentRoute } from '../lib/currentRoute';
import { EXPENSE_LOGGED_EVENT, type ExpenseLoggedEvent } from '../lib/expenseLoggedEvents';
import {
    FEEDBACK_DISCOVERY_DONE_KEY,
    FEEDBACK_PROMPT_STOP_KEY,
    hasSeenNudge,
    markNudgeSeen,
} from '../lib/featureNudges';
import { readAcquisitionAsked } from '../lib/plan/firstUseSource';
import {
    FEEDBACK_AUTO_HIDE_MS,
    FEEDBACK_CHECK_BUDGET_MS,
    FEEDBACK_PROMPTS,
    FEEDBACK_SHOW_DELAY_MS,
    FEEDBACK_STACK_FONT_SCALE,
    FEEDBACK_STOP_AFTER_NOT_NOW,
    FEEDBACK_THANKS_MS,
    applyOutcome,
    applyShown,
    decideFeedbackPrompt,
    isFeedbackAnswer,
    isInternalUser,
    isTabRootRoute,
    readFeedbackConfig,
    readFeedbackState,
    updateFeedbackState,
    type FeedbackOutcome,
    type FeedbackPromptKey,
} from '../lib/feedbackPrompt';
import { translateUiString } from '../lib/i18n/translationStore';
import { subscribeToPlanDaySheetRequests } from '../lib/planDaySheetEvents';
import { supabase } from '../lib/supabase';

/** How often a pending check or a visible card looks for a route change. */
const ROUTE_POLL_MS = 500;

const NOT_NOW = 'Not now';
const THANKS = 'Thanks.';
const ANSWER_HINT = 'Sends this answer';
const OPTIONS_FOLLOW = 'Answer options follow.';

/** One logged expense waiting for its T+8 s check. */
interface Trigger {
    userId: string;
    /** The expense journey (local uuid) when the payload carries one. */
    journeyId?: string;
    /** The route the expense was logged on; the card only shows on that route. */
    route: string | null;
    /** When the expense was logged (ms epoch): the card is for the moment right after it. */
    triggeredAt: number;
    undone: boolean;
    newJourney: boolean;
}

/** One showing of the card. */
interface Showing {
    key: FeedbackPromptKey;
    promptId: string;
    userId: string;
    journeyId?: string;
    route: string | null;
    phase: 'asking' | 'thanks';
    /** `feedback_prompt_shown` went out (the card reached a visible frame). */
    seen: boolean;
    reduceMotion: boolean;
}

/** What the card renders. */
interface CardView {
    key: FeedbackPromptKey;
    promptId: string;
    phase: 'asking' | 'thanks';
    reduceMotion: boolean;
}

interface Controller {
    /** The card's first visible frame. Returns true the first time per showing. */
    visible(promptId: string): boolean;
    answer(code: string): void;
    notNow(): void;
    dispose(): void;
}

/** A client uuid for `prompt_id`; null when no source is available (then nothing shows). */
function newPromptId(): string | null {
    try {
        const id = Crypto.randomUUID();
        if (isUuid(id)) return id;
    } catch {
        // fall through
    }
    try {
        const g = globalThis as { crypto?: { randomUUID?: () => string } };
        const id = g.crypto?.randomUUID?.();
        if (isUuid(id)) return id;
    } catch {
        // fall through
    }
    return null;
}

function isAppActive(): boolean {
    try {
        return AppState.currentState === 'active';
    } catch {
        return false;
    }
}

function keyboardVisible(): boolean {
    try {
        return Keyboard.isVisible();
    } catch {
        // Unknown: treat as typing, the floor is "never while typing".
        return true;
    }
}

async function readA11yFlag(read: () => Promise<boolean>): Promise<boolean> {
    try {
        return (await read()) === true;
    } catch {
        return false;
    }
}

/**
 * The once-per-account discovery question ("How did you first hear about Stash?") is already done when its own nudge
 * row exists, OR when the first-use card's near-identical row ("How did you hear about Stash?", lib/plan/firstUseSource.ts)
 * was answered or skipped for this account on this device: nobody is asked the same thing twice. The local record is
 * read first, so an account that answered there costs no network read. The nudge read keeps its own failure rule
 * (hasSeenNudge fails closed: an error counts as done); an unreadable local record reads as "not asked" there.
 */
async function discoveryAlreadyAsked(userId: string): Promise<boolean> {
    if ((await readAcquisitionAsked(userId)) !== null) return true;
    return hasSeenNudge(userId, FEEDBACK_DISCOVERY_DONE_KEY);
}

function announce(message: string): void {
    try {
        const withOptions = (AccessibilityInfo as {
            announceForAccessibilityWithOptions?: (m: string, o: { queue?: boolean }) => void;
        }).announceForAccessibilityWithOptions;
        // Queued, so it waits for whatever is being read instead of cutting it off.
        if (typeof withOptions === 'function') withOptions(message, { queue: true });
        else AccessibilityInfo.announceForAccessibility(message);
    } catch {
        // best-effort
    }
}

/** The five props every feedback event carries (§A.3). */
function baseProps(s: Showing): Record<string, unknown> {
    const spec = FEEDBACK_PROMPTS[s.key];
    return {
        journey: spec.journey,
        question: spec.question,
        question_v: spec.v,
        placement: 'post_expense_save',
        prompt_id: s.promptId,
    };
}

/**
 * All of the card's timing and bookkeeping, outside React so listeners and
 * timers read one current state. Every entry point is wrapped: a failure here
 * hides the card, it never reaches the caller.
 */
function createController(deps: {
    setView: (view: CardView | null) => void;
    isVaultUnlocked: () => boolean;
}): Controller {
    let disposed = false;
    let trigger: Trigger | null = null;
    let showing: Showing | null = null;
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    /** Ends a T+8 s check whose reads are still out after FEEDBACK_CHECK_BUDGET_MS. */
    let checkTimer: ReturnType<typeof setTimeout> | null = null;
    let autoHideTimer: ReturnType<typeof setTimeout> | null = null;
    let thanksTimer: ReturnType<typeof setTimeout> | null = null;
    let routeTimer: ReturnType<typeof setInterval> | null = null;
    let screenReaderOn = false;

    // The foreground session: starts at mount or when the app comes back from the
    // background (an `inactive` blip, e.g. a permission sheet, does not start one).
    let sessionStartedAt = Date.now();
    let activeSince: number | null = isAppActive() ? Date.now() : null;
    let backgrounded = false;
    let shownThisSession = false;

    const clear = (t: ReturnType<typeof setTimeout> | null) => {
        if (t) clearTimeout(t);
    };

    /** Out of the caller's own work (an emit, a tap): its events go first, ours after. */
    const defer = (fn: () => void) => {
        setTimeout(() => {
            try {
                fn();
            } catch {
                // ignore
            }
        }, 0);
    };

    const syncRouteWatch = () => {
        const needed = !disposed && (trigger !== null || (showing !== null && showing.phase === 'asking'));
        if (needed && !routeTimer) {
            routeTimer = setInterval(onRouteTick, ROUTE_POLL_MS);
        } else if (!needed && routeTimer) {
            clearInterval(routeTimer);
            routeTimer = null;
        }
    };

    const cancelTrigger = () => {
        clear(showTimer);
        clear(checkTimer);
        showTimer = null;
        checkTimer = null;
        trigger = null;
        syncRouteWatch();
    };

    const hide = () => {
        clear(autoHideTimer);
        clear(thanksTimer);
        autoHideTimer = null;
        thanksTimer = null;
        showing = null;
        syncRouteWatch();
        if (!disposed) deps.setView(null);
    };

    /** Local dismissal memory and the two nudge rows. Fire-and-forget. */
    const remember = (s: Showing, outcome: FeedbackOutcome) => {
        const now = Date.now();
        void updateFeedbackState(s.userId, (state) => applyOutcome(state, outcome, now)).then((next) => {
            if (outcome === 'not_now' && next && next.lifetimeNotNow >= FEEDBACK_STOP_AFTER_NOT_NOW) {
                void markNudgeSeen(s.userId, FEEDBACK_PROMPT_STOP_KEY, 'dismissed').catch(() => {});
            }
        });
        if (s.key === 'account.discovery' && (outcome === 'answered' || outcome === 'not_now')) {
            void markNudgeSeen(s.userId, FEEDBACK_DISCOVERY_DONE_KEY, outcome === 'answered' ? 'acted' : 'dismissed')
                .catch(() => {});
        }
    };

    /** The card goes away without an answer. */
    const dismiss = (how: Exclude<FeedbackOutcome, 'answered'>) => {
        const s = showing;
        if (!s) return;
        hide();
        // After an answer ("Thanks.") or before a visible frame there is nothing to report.
        if (s.phase !== 'asking' || !s.seen) return;
        safeEmit(() => track('feedback_prompt_dismissed', { ...baseProps(s), how }));
        remember(s, how);
    };

    /** Sighted only: an unanswered card goes after 20 s. */
    const startAutoHide = () => {
        if (autoHideTimer || screenReaderOn) return;
        autoHideTimer = setTimeout(() => {
            autoHideTimer = null;
            if (!screenReaderOn) dismiss('ignored_timeout');
        }, FEEDBACK_AUTO_HIDE_MS);
    };

    function onRouteTick() {
        try {
            const route = getCurrentRoute();
            if (trigger && route !== trigger.route) cancelTrigger();
            if (showing && showing.phase === 'asking' && route !== showing.route) dismiss('navigated_away');
            // An overlay, sheet or the Pro promo banner came up over the screen after
            // the card was shown (no route change): the card never stays over one.
            if (showing && showing.phase === 'asking' && isAnyBusySurfaceVisible()) dismiss('navigated_away');
            syncRouteWatch();
        } catch {
            // ignore
        }
    }

    const present = (s: Showing, screenReader: boolean) => {
        showing = s;
        shownThisSession = true;
        screenReaderOn = screenReader;
        syncRouteWatch();
        deps.setView({ key: s.key, promptId: s.promptId, phase: 'asking', reduceMotion: s.reduceMotion });
    };

    /** The T+8 s check: gather every input, decide, show on `show: true`. */
    const check = async (t: Trigger) => {
        try {
            // Bounded: reads still out at the deadline find the trigger gone when they
            // settle and stop there, and the route watch stops with it.
            clear(checkTimer);
            checkTimer = setTimeout(() => {
                checkTimer = null;
                if (trigger === t) cancelTrigger();
            }, FEEDBACK_CHECK_BUDGET_MS);

            // Dark by default: without an enabled config nothing else is read, and the
            // pending trigger is dropped so the host goes idle.
            const config = await readFeedbackConfig();
            if (trigger !== t || disposed) return;
            if (!config) {
                cancelTrigger();
                return;
            }

            const { data } = await supabase.auth.getSession();
            if (trigger !== t || disposed) return;
            const user = data?.session?.user ?? null;
            const userId = user?.id ?? null;
            const signedIn = !!userId && userId === t.userId;
            const createdAt = user?.created_at ? Date.parse(user.created_at) : NaN;

            const [state, stopped, discoveryDone, isInternal, screenReader, reduceMotion] = await Promise.all([
                signedIn ? readFeedbackState(t.userId) : Promise.resolve(null),
                signedIn ? hasSeenNudge(t.userId, FEEDBACK_PROMPT_STOP_KEY) : Promise.resolve(true),
                signedIn && config.questions['account.discovery']
                    ? discoveryAlreadyAsked(t.userId)
                    : Promise.resolve(true),
                signedIn && config.audience === 'internal' ? isInternalUser(t.userId) : Promise.resolve(false),
                readA11yFlag(() => AccessibilityInfo.isScreenReaderEnabled()),
                readA11yFlag(() => AccessibilityInfo.isReduceMotionEnabled()),
            ]);
            if (trigger !== t || disposed) return;

            // Display-time inputs are read last, after every await.
            const now = Date.now();
            // Late (slow reads, a stalled JS thread): the moment after the save has passed.
            if (now - t.triggeredAt > FEEDBACK_SHOW_DELAY_MS + FEEDBACK_CHECK_BUDGET_MS) {
                cancelTrigger();
                return;
            }
            const route = getCurrentRoute();
            const decision = decideFeedbackPrompt({
                config,
                now,
                signedIn,
                isAnonymous: user?.is_anonymous === true,
                accountCreatedAt: Number.isFinite(createdAt) ? createdAt : null,
                isInternal,
                stopped,
                discoveryDone,
                state,
                sessionStartedAt,
                shownThisSession,
                lastAskAt: lastAskAt(),
                lastErrorAt: lastErrorAt(),
                appActiveSinceMs: isAppActive() && activeSince !== null ? now - activeSince : null,
                keyboardVisible: keyboardVisible(),
                vaultUnlocked: deps.isVaultUnlocked(),
                routeIsTabRoot: isTabRootRoute(route) && route === t.route,
                busySurface: isAnyBusySurfaceVisible(),
                undone: t.undone,
                newJourneySinceTrigger: t.newJourney,
            });
            cancelTrigger();
            if (!decision.show || showing) return;
            const promptId = newPromptId();
            if (!promptId) return;
            present(
                {
                    key: decision.key,
                    promptId,
                    userId: t.userId,
                    journeyId: t.journeyId,
                    route,
                    phase: 'asking',
                    seen: false,
                    reduceMotion,
                },
                screenReader,
            );
        } catch {
            if (trigger === t) cancelTrigger();
        }
    };

    const onLogged = (event: ExpenseLoggedEvent) => {
        try {
            // Another save while the card is up: the user has moved on to a new task.
            // Reported out of the save that is emitting this, so its own events go first.
            const prev = showing;
            if (prev) defer(() => { if (showing === prev) dismiss('navigated_away'); });
            cancelTrigger();
            const userId = typeof event?.userId === 'string' ? event.userId : '';
            if (!userId) return;
            const rawJourneyId = (event as { journeyId?: unknown }).journeyId;
            const t: Trigger = {
                userId,
                journeyId: isUuid(rawJourneyId) ? rawJourneyId : undefined,
                route: getCurrentRoute(),
                triggeredAt: Date.now(),
                undone: false,
                newJourney: false,
            };
            trigger = t;
            showTimer = setTimeout(() => {
                showTimer = null;
                void check(t);
            }, FEEDBACK_SHOW_DELAY_MS);
            syncRouteWatch();
        } catch {
            cancelTrigger();
        }
    };

    const onAppState = (status: AppStateStatus) => {
        try {
            if (status === 'active') {
                const now = Date.now();
                if (backgrounded) {
                    sessionStartedAt = now;
                    shownThisSession = false;
                    backgrounded = false;
                }
                if (activeSince === null) activeSince = now;
                return;
            }
            activeSince = null;
            if (status === 'background') backgrounded = true;
            cancelTrigger();
            // Hides a "Thanks." card too, silently (it was already answered).
            dismiss('backgrounded');
        } catch {
            // ignore
        }
    };

    const onAnalytics = (event: string, props: Readonly<Record<string, unknown>>) => {
        try {
            const undo =
                event === 'transaction_log_undone' ||
                (event === 'expense_record_changed' && props?.surface === 'toast_undo');
            const newJourney = event === 'expense_journey_started';
            // Another ask (prompt, sheet, offer) or the Pro promo banner coming up while
            // the card is up: one ask at a time, so the card makes way. A pending check
            // needs nothing here: the decision already reads lastAskAt / busy surfaces.
            const otherAsk = ASK_EXPOSURE_EVENTS.includes(event) || event === 'promo_expiry_banner_shown';
            if (!undo && !newJourney && !otherAsk) return;
            if (trigger && (undo || newJourney)) {
                if (undo) trigger.undone = true;
                if (newJourney) trigger.newJourney = true;
                cancelTrigger();
            }
            const s = showing;
            if (s && s.phase === 'asking') {
                // Out of the event that is being sent right now: our own event goes after it.
                defer(() => { if (showing === s) dismiss(undo ? 'undo' : 'navigated_away'); });
            }
        } catch {
            // ignore
        }
    };

    /**
     * A root sheet (the comeback, "Plan a bigger day") is opening. It covers the
     * screen without a route change, so it is moving on: a pending check is dropped
     * and a card that is up goes as navigated_away. Only observes the request; the
     * sheet itself takes it.
     */
    const onRootSheet = () => {
        try {
            if (trigger) cancelTrigger();
            const s = showing;
            if (s && s.phase === 'asking') {
                defer(() => { if (showing === s) dismiss('navigated_away'); });
            }
        } catch {
            // ignore
        }
    };

    const onScreenReader = (enabled: boolean) => {
        try {
            screenReaderOn = enabled === true;
            if (screenReaderOn) {
                clear(autoHideTimer);
                autoHideTimer = null;
            } else if (showing && showing.phase === 'asking' && showing.seen) {
                // Switched off while the card is up: from now on it goes like any sighted showing.
                startAutoHide();
            }
        } catch {
            // ignore
        }
    };

    const logged = DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, onLogged);
    const appState = AppState.addEventListener('change', onAppState);
    const unsubscribe = subscribeAnalyticsEvents(onAnalytics);
    const unsubscribeComeback = subscribeToComebackSheetRequests(onRootSheet);
    const unsubscribePlanDay = subscribeToPlanDaySheetRequests(onRootSheet);
    let screenReaderSub: { remove: () => void } | null = null;
    try {
        screenReaderSub = AccessibilityInfo.addEventListener('screenReaderChanged', onScreenReader);
    } catch {
        screenReaderSub = null;
    }

    return {
        visible(promptId) {
            const s = showing;
            if (!s || s.promptId !== promptId || s.seen || s.phase !== 'asking') return false;
            s.seen = true;
            const journey = FEEDBACK_PROMPTS[s.key].journey;
            const now = Date.now();
            safeEmit(() => track('feedback_prompt_shown', {
                ...baseProps(s),
                ...(s.journeyId ? { journey_id: s.journeyId } : {}),
            }));
            void updateFeedbackState(s.userId, (state) => applyShown(state, journey, now));
            if (screenReaderOn) {
                const spec = FEEDBACK_PROMPTS[s.key];
                announce(
                    [spec.title, spec.prompt, OPTIONS_FOLLOW]
                        .filter((line): line is string => !!line)
                        .map((line) => translateUiString(line))
                        .join(' '),
                );
            } else {
                startAutoHide();
            }
            return true;
        },
        answer(code) {
            const s = showing;
            if (!s || s.phase !== 'asking' || !isFeedbackAnswer(s.key, code)) return;
            s.phase = 'thanks';
            clear(autoHideTimer);
            autoHideTimer = null;
            syncRouteWatch();
            deps.setView({ key: s.key, promptId: s.promptId, phase: 'thanks', reduceMotion: s.reduceMotion });
            if (s.seen) {
                safeEmit(() => track('feedback_prompt_answered', {
                    ...baseProps(s),
                    answer: code,
                    ...(s.journeyId ? { journey_id: s.journeyId } : {}),
                }));
                remember(s, 'answered');
            }
            if (screenReaderOn) announce(translateUiString(THANKS));
            thanksTimer = setTimeout(() => {
                thanksTimer = null;
                if (showing === s) hide();
            }, FEEDBACK_THANKS_MS);
        },
        notNow() {
            dismiss('not_now');
        },
        dispose() {
            disposed = true;
            cancelTrigger();
            clear(autoHideTimer);
            clear(thanksTimer);
            if (routeTimer) clearInterval(routeTimer);
            routeTimer = null;
            showing = null;
            try { logged.remove(); } catch { /* ignore */ }
            try { appState.remove(); } catch { /* ignore */ }
            try { unsubscribe(); } catch { /* ignore */ }
            try { unsubscribeComeback(); } catch { /* ignore */ }
            try { unsubscribePlanDay(); } catch { /* ignore */ }
            try { screenReaderSub?.remove(); } catch { /* ignore */ }
        },
    };
}

function fontScale(): number {
    try {
        const scale = PixelRatio.getFontScale();
        return typeof scale === 'number' && Number.isFinite(scale) ? scale : 1;
    } catch {
        return 1;
    }
}

export function FeedbackPromptHost(): React.ReactElement | null {
    const insets = useSafeAreaInsets();
    const unlocked = useVaultUnlocked();
    const unlockedRef = useRef(unlocked);
    unlockedRef.current = unlocked;
    const [view, setView] = useState<CardView | null>(null);
    const opacity = useRef(new Animated.Value(0)).current;
    const controller = useRef<Controller | null>(null);

    useEffect(() => {
        let ctl: Controller | null = null;
        try {
            ctl = createController({ setView, isVaultUnlocked: () => unlockedRef.current });
        } catch {
            ctl = null;
        }
        controller.current = ctl;
        return () => {
            controller.current = null;
            try { ctl?.dispose(); } catch { /* ignore */ }
        };
    }, []);

    // Gone: start the next showing from transparent, not from the last one's full opacity.
    const hidden = view === null;
    useEffect(() => {
        if (hidden) opacity.setValue(0);
    }, [hidden, opacity]);

    // The first frame the card is actually on screen (the vault can hide it).
    const promptId = view?.promptId ?? null;
    const asking = view?.phase === 'asking';
    const reduceMotion = view?.reduceMotion === true;
    useEffect(() => {
        if (!promptId || !asking || !unlocked) return;
        const first = controller.current?.visible(promptId) === true;
        if (!first) return;
        if (reduceMotion) {
            opacity.setValue(1);
        } else {
            opacity.setValue(0);
            Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
        }
    }, [promptId, asking, unlocked, reduceMotion, opacity]);

    if (!view || !unlocked) return null;

    const spec = FEEDBACK_PROMPTS[view.key];
    const stacked = fontScale() >= FEEDBACK_STACK_FONT_SCALE;
    const hint = translateUiString(ANSWER_HINT);

    return (
        <View
            style={[styles.wrap, { top: insets.top + 8 }]}
            pointerEvents="box-none"
            ph-no-capture
            testID="feedback-prompt"
        >
            <Animated.View style={[styles.card, { opacity }]}>
                {view.phase === 'thanks' ? (
                    <Text
                        style={styles.thanks}
                        translate={false}
                        accessibilityLiveRegion="polite"
                        testID="feedback-prompt-thanks"
                    >
                        {translateUiString(THANKS)}
                    </Text>
                ) : (
                    <>
                        <Text style={styles.title} translate={false} accessibilityRole="header">
                            {translateUiString(spec.title)}
                        </Text>
                        {spec.prompt ? (
                            <Text style={styles.prompt} translate={false}>
                                {translateUiString(spec.prompt)}
                            </Text>
                        ) : null}
                        <View style={[styles.chips, stacked && styles.chipsStacked]} testID="feedback-prompt-chips">
                            {spec.answers.map((code) => {
                                const label = translateUiString(spec.labels[code] ?? code);
                                return (
                                    <Pressable
                                        key={code}
                                        onPress={() => controller.current?.answer(code)}
                                        style={[styles.chip, stacked && styles.chipStacked]}
                                        accessibilityRole="button"
                                        accessibilityLabel={label}
                                        accessibilityHint={hint}
                                        testID={`feedback-prompt-answer-${code}`}
                                    >
                                        <Text style={styles.chipText} translate={false}>{label}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                        <Pressable
                            onPress={() => controller.current?.notNow()}
                            style={styles.notNow}
                            hitSlop={4}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString(NOT_NOW)}
                            testID="feedback-prompt-not-now"
                        >
                            <Text style={styles.notNowText} translate={false}>{translateUiString(NOT_NOW)}</Text>
                        </Pressable>
                    </>
                )}
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    // Symmetric insets: the same in both reading directions.
    wrap: {
        position: 'absolute',
        left: 16,
        right: 16,
        zIndex: 9999,
        elevation: 12,
    },
    card: {
        paddingStart: 14,
        paddingEnd: 14,
        paddingTop: 14,
        paddingBottom: 4,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.card,
        shadowColor: '#000000',
        shadowOpacity: 0.35,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
    },
    title: { color: text.primary, fontSize: 15, lineHeight: 20, fontWeight: '600', textAlign: 'auto' },
    prompt: { color: text.secondary, fontSize: 14, lineHeight: 20, marginTop: 2, textAlign: 'auto' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    chipsStacked: { flexDirection: 'column', flexWrap: 'nowrap' },
    chip: {
        minHeight: 44,
        paddingStart: 14,
        paddingEnd: 14,
        paddingVertical: 10,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: border.accentStrong,
        justifyContent: 'center',
    },
    chipStacked: { alignSelf: 'stretch' },
    chipText: { color: text.primary, fontSize: 14, lineHeight: 20, textAlign: 'auto' },
    notNow: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 4, paddingEnd: 12 },
    notNowText: { color: text.secondary, fontSize: 14, lineHeight: 20, textAlign: 'auto' },
    thanks: { color: accent.light, fontSize: 15, lineHeight: 20, fontWeight: '600', paddingBottom: 10, textAlign: 'auto' },
});
