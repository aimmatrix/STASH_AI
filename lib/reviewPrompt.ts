import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { Linking, Platform } from 'react-native';
import { track } from './analytics';
import { getActiveAccountId, hasEnoughActiveDays } from './firstDaysGate';

export type ReviewTrigger =
    | 'goal_completed'
    | 'first_payday'
    | 'first_bank_import'
    | 'streak_7d'
    // The organiser's money came back: they marked a participant paid, or
    // confirmed a payer's proof, on a bill they are owed.
    | 'first_split_paid_back'
    // The 10th expense logged (lib/reviewMoments counts them).
    | 'expenses_logged_10'
    // Fired when the user taps the one-time "leave a rating" push notification
    // (scheduled by notificationService.scheduleAppRatingNotification). Unlike
    // the others, this is an explicit user action, so openReviewFlow() opens the
    // rating flow unconditionally rather than going through the maybeRequestReview
    // gates.
    | 'rating_push';

// Apple App Store ID (matches eas.json `ascAppId`) + Android package, used to
// build the write-a-review deep links that the rating push falls back to when
// Apple's native in-app review sheet is unavailable (older OS, sideloaded build,
// or iOS having already shown it the max number of times this year).
const APP_STORE_ID = '6760971684';
const ANDROID_PACKAGE = 'com.ammadd04.stashai';
const IOS_REVIEW_URL = `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`;
const ANDROID_REVIEW_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

const LAST_PROMPT_KEY = '@stashai:review_last_prompt_at';
const ACTED_KEY = '@stashai:review_acted';
const SEEN_TRIGGERS_KEY = '@stashai:review_seen_triggers';
const RECENT_ERROR_KEY = '@stashai:review_recent_error_at';

// A WIN trigger that was skipped only because the user was too new, as JSON
// {trigger, userId, at}: it is replayed for that account only, and only after the NEXT
// qualifying success event (a logged expense or a split paid back: lib/reviewMoments asks
// for it with the same post-toast delay). It is never replayed from an app launch: a sheet
// that appears while the user is just opening the app has no win behind it. It expires
// PENDING_MAX_AGE_MS after the win (one slot, so one ask per pending win); every other
// skip is an intentional no.
const PENDING_KEY = '@stashai:review_pending_trigger';
export const PENDING_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

// Win moments only need 2 distinct active days: the user just got something
// good out of the app. streak_7d is a passive ask, so it keeps the default.
const WIN_MIN_ACTIVE_DAYS = 2;
const WIN_TRIGGERS: ReadonlySet<ReviewTrigger> = new Set<ReviewTrigger>([
    'goal_completed',
    'first_payday',
    'first_bank_import',
    'first_split_paid_back',
    'expenses_logged_10',
]);

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const RECENT_ERROR_WINDOW_MS = 5 * 60 * 1000;

export type SkipReason =
    | 'os_unavailable'
    // Fewer than MIN_ACTIVE_DAYS_FOR_ASKS distinct days opened (lib/firstDaysGate):
    // a rating ask in someone's first days reads as a nag, not a reward.
    | 'too_new'
    | 'already_acted'
    | 'within_90d'
    | 'recent_error'
    | 'trigger_already_used'
    // Another maybeRequestReview call is mid-flight; never two sheets at once.
    | 'in_flight'
    // The caller's last check, made IMMEDIATELY before the native sheet (after every await of the
    // gates), said the moment has gone: the user navigated, backgrounded the app, signed out, or the
    // win was cancelled. Not asked; the win is kept pending.
    | 'moved_on'
    | 'storage_error';

async function getSeenTriggers(): Promise<Set<ReviewTrigger>> {
    try {
        const raw = await AsyncStorage.getItem(SEEN_TRIGGERS_KEY);
        if (!raw) return new Set();
        const arr = JSON.parse(raw) as ReviewTrigger[];
        return new Set(Array.isArray(arr) ? arr : []);
    } catch {
        return new Set();
    }
}

async function addSeenTrigger(trigger: ReviewTrigger): Promise<void> {
    try {
        const seen = await getSeenTriggers();
        seen.add(trigger);
        await AsyncStorage.setItem(SEEN_TRIGGERS_KEY, JSON.stringify(Array.from(seen)));
    } catch {
        // best effort
    }
}

function fireSkipped(trigger: ReviewTrigger, reason: SkipReason): void {
    try {
        track('review_prompt_skipped', { trigger, reason });
    } catch {
        // analytics never crashes
    }
}

/**
 * Note this externally if a Sentry/Crashlytics error fires; reviewPrompt
 * will then suppress for 5 minutes so we don't ask the user to rate the
 * app right after they hit a bug.
 */
export async function noteRecentError(): Promise<void> {
    try {
        await AsyncStorage.setItem(RECENT_ERROR_KEY, String(Date.now()));
    } catch {
        // ignore
    }
}

/**
 * The win trigger waiting for THIS account to be settled, if any and still fresh (at most
 * PENDING_MAX_AGE_MS old). A pending trigger stored for another account, an expired one, one
 * with no timestamp, or a malformed value is cleared. Never throws.
 */
export async function getPendingReviewTrigger(userId: string | null | undefined): Promise<ReviewTrigger | null> {
    try {
        const raw = await AsyncStorage.getItem(PENDING_KEY);
        if (!raw) return null;
        let parsed: { trigger?: unknown; userId?: unknown; at?: unknown } | null = null;
        try { parsed = JSON.parse(raw); } catch { parsed = null; }
        const trigger = parsed?.trigger as ReviewTrigger | undefined;
        const at = Number(parsed?.at);
        const now = Date.now();
        const fresh = Number.isFinite(at) && at > 0 && at <= now + 60_000 && now - at <= PENDING_MAX_AGE_MS;
        if (trigger && WIN_TRIGGERS.has(trigger) && !!userId && parsed?.userId === userId && fresh) return trigger;
        await AsyncStorage.removeItem(PENDING_KEY);
        return null;
    } catch {
        return null;
    }
}

/**
 * Keep a WIN as the pending one for `userId`: asked after the next qualifying success event
 * (lib/reviewMoments), dropped after PENDING_MAX_AGE_MS. One slot. The same win held again
 * keeps its ORIGINAL timestamp, so holding it repeatedly never extends its life; a different
 * trigger replaces it (the newest win is the one worth asking for). Used when a win is skipped
 * as too_new and when its delayed ask finds the user has moved on to another screen. Never throws.
 */
export async function holdPendingReviewTrigger(trigger: ReviewTrigger, userId: string | null | undefined): Promise<void> {
    if (!userId || !WIN_TRIGGERS.has(trigger)) return;
    try {
        let at = Date.now();
        try {
            const prevRaw = await AsyncStorage.getItem(PENDING_KEY);
            const prev = prevRaw ? JSON.parse(prevRaw) : null;
            if (prev?.trigger === trigger && prev?.userId === userId && Number.isFinite(Number(prev?.at)) && Number(prev.at) > 0) at = Number(prev.at);
        } catch { /* a malformed previous value is simply replaced */ }
        await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ trigger, userId, at }));
    } catch {
        // best effort
    }
}

// Single-flight: two concurrent asks (any triggers) must not both reach
// StoreReview.requestReview().
let inFlight = false;

/**
 * A caller's final say, for an ask that was scheduled for a moment (lib/reviewMoments).
 * `stillValid` runs IMMEDIATELY before StoreReview.requestReview(), after the last await of the
 * gates (availability, active days, storage), so a user who navigated, backgrounded the app or
 * signed out while those awaited is never shown the sheet. It should do its own async reads first
 * and its synchronous state checks last. false (or a throw) means: do not ask, keep the win
 * pending for `userId` (holdPendingReviewTrigger). Callers with no moment to protect (streak_7d,
 * goal, payday, bank import) pass none and behave exactly as before.
 */
export interface ReviewAskGuard {
    userId: string;
    stillValid: () => Promise<boolean>;
}

/** Resolves with what happened, so a caller can tell a spent moment from a transient skip. */
export async function maybeRequestReview(trigger: ReviewTrigger, guard?: ReviewAskGuard): Promise<'asked' | SkipReason> {
    if (inFlight) {
        fireSkipped(trigger, 'in_flight');
        return 'in_flight';
    }
    inFlight = true;
    let outcome: 'asked' | SkipReason = 'storage_error';
    try {
        outcome = await attemptReview(trigger, guard);
        // too_new on a win is the only skip worth retrying; any other outcome
        // (asked or an intentional no) settles the pending slot for this trigger.
        try {
            if (outcome === 'too_new' && WIN_TRIGGERS.has(trigger)) {
                await holdPendingReviewTrigger(trigger, await getActiveAccountId());
            } else if (outcome === 'moved_on') {
                await holdPendingReviewTrigger(trigger, guard?.userId);
            } else {
                const raw = await AsyncStorage.getItem(PENDING_KEY);
                let pendingTrigger: unknown = null;
                try { pendingTrigger = raw ? JSON.parse(raw)?.trigger : null; } catch { /* malformed */ }
                if (raw && pendingTrigger === trigger) await AsyncStorage.removeItem(PENDING_KEY);
            }
        } catch {
            // best effort
        }
    } finally {
        inFlight = false;
    }
    return outcome;
}

async function attemptReview(trigger: ReviewTrigger, guard?: ReviewAskGuard): Promise<'asked' | SkipReason> {
    let available = false;
    try {
        available = await StoreReview.isAvailableAsync();
    } catch {
        available = false;
    }
    if (!available) {
        fireSkipped(trigger, 'os_unavailable');
        return 'os_unavailable';
    }

    if (!(await hasEnoughActiveDays(WIN_TRIGGERS.has(trigger) ? WIN_MIN_ACTIVE_DAYS : undefined))) {
        fireSkipped(trigger, 'too_new');
        return 'too_new';
    }

    let acted: string | null = null;
    let lastPrompt: string | null = null;
    let recentError: string | null = null;
    try {
        [acted, lastPrompt, recentError] = await Promise.all([
            AsyncStorage.getItem(ACTED_KEY),
            AsyncStorage.getItem(LAST_PROMPT_KEY),
            AsyncStorage.getItem(RECENT_ERROR_KEY),
        ]);
    } catch {
        fireSkipped(trigger, 'storage_error');
        return 'storage_error';
    }

    if (acted === '1') {
        fireSkipped(trigger, 'already_acted');
        return 'already_acted';
    }

    if (lastPrompt) {
        const last = Number(lastPrompt);
        if (!Number.isNaN(last) && Date.now() - last < NINETY_DAYS_MS) {
            fireSkipped(trigger, 'within_90d');
            return 'within_90d';
        }
    }

    if (recentError) {
        const ts = Number(recentError);
        if (!Number.isNaN(ts) && Date.now() - ts < RECENT_ERROR_WINDOW_MS) {
            fireSkipped(trigger, 'recent_error');
            return 'recent_error';
        }
    }

    const seen = await getSeenTriggers();
    if (seen.has(trigger)) {
        fireSkipped(trigger, 'trigger_already_used');
        return 'trigger_already_used';
    }
    // streak_7d only fires if no other trigger has already fired (one ask per
    // 90-day window — let positive moments do the asking when possible).
    if (trigger === 'streak_7d' && seen.size > 0) {
        fireSkipped(trigger, 'trigger_already_used');
        return 'trigger_already_used';
    }

    // The last await of the gates is behind us. The caller gets the final say, right here: nothing
    // below awaits before the native sheet is requested.
    if (guard) {
        let valid = false;
        try { valid = await guard.stillValid(); } catch { valid = false; }
        if (!valid) {
            fireSkipped(trigger, 'moved_on');
            return 'moved_on';
        }
    }

    try {
        await StoreReview.requestReview();
    } catch {
        fireSkipped(trigger, 'os_unavailable');
        return 'os_unavailable';
    }

    try {
        await Promise.all([
            AsyncStorage.setItem(LAST_PROMPT_KEY, String(Date.now())),
            addSeenTrigger(trigger),
        ]);
    } catch {
        // best effort — don't undo the prompt
    }

    try {
        track('review_prompt_requested', { trigger });
    } catch {
        // analytics never crashes
    }
    return 'asked';
}

function storeReviewUrl(): string {
    return Platform.OS === 'android' ? ANDROID_REVIEW_URL : IOS_REVIEW_URL;
}

/**
 * Open the rating flow in response to an EXPLICIT user action — tapping the
 * one-time "leave a rating" push notification. Do not use the native review
 * sheet here: iOS quota can silently no-op, and the user explicitly tapped a
 * push expecting to write a review.
 *
 * Records the prompt timestamp + marks the `rating_push` trigger as seen so the
 * in-app positive-moment dialog (maybeRequestReview) won't ALSO ask inside the
 * same 90-day window. Because the user opted in by tapping, this intentionally
 * does NOT run the maybeRequestReview gates — it always opens something.
 */
export async function openReviewFlow(): Promise<void> {
    let opened = false;
    try {
        await Linking.openURL(storeReviewUrl());
        opened = true;
    } catch {
        // Could not open the store page — nothing else to try.
    }

    try {
        await Promise.all([
            AsyncStorage.setItem(LAST_PROMPT_KEY, String(Date.now())),
            addSeenTrigger('rating_push'),
        ]);
    } catch {
        // best effort — don't undo the prompt
    }

    try {
        track('review_prompt_requested', { trigger: 'rating_push', via: opened ? 'native_or_store' : 'failed' });
    } catch {
        // analytics never crashes
    }
}

/**
 * Whether the one-time App Store rating push should be SCHEDULED. Returns false
 * if the user already acted, we already asked within the last 90 days, or any
 * review prompt (in-app dialog or push) has already been shown — so the push and
 * the positive-moment dialog never double-ask the same user. Also false until
 * the user has opened the app on MIN_ACTIVE_DAYS_FOR_ASKS distinct days; the
 * caller re-checks on later launches, so the push is scheduled once they have.
 *
 * On any storage error we return false: under-asking is safer than spamming.
 */
export async function shouldScheduleRatingPush(): Promise<boolean> {
    try {
        const [acted, lastPrompt] = await Promise.all([
            AsyncStorage.getItem(ACTED_KEY),
            AsyncStorage.getItem(LAST_PROMPT_KEY),
        ]);
        if (acted === '1') return false;
        if (lastPrompt) {
            const last = Number(lastPrompt);
            if (!Number.isNaN(last) && Date.now() - last < NINETY_DAYS_MS) return false;
        }
        const seen = await getSeenTriggers();
        if (seen.size > 0) return false;
        return await hasEnoughActiveDays();
    } catch {
        return false;
    }
}

export async function resetReviewState(): Promise<void> {
    try {
        await Promise.all([
            AsyncStorage.removeItem(LAST_PROMPT_KEY),
            AsyncStorage.removeItem(ACTED_KEY),
            AsyncStorage.removeItem(SEEN_TRIGGERS_KEY),
            AsyncStorage.removeItem(RECENT_ERROR_KEY),
            AsyncStorage.removeItem(PENDING_KEY),
        ]);
    } catch {
        // best effort
    }
}
