import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { Linking, Platform } from 'react-native';
import { track } from './analytics';
import { hasEnoughActiveDays } from './firstDaysGate';

export type ReviewTrigger =
    | 'goal_completed'
    | 'first_payday'
    | 'first_bank_import'
    | 'streak_7d'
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

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const RECENT_ERROR_WINDOW_MS = 5 * 60 * 1000;

type SkipReason =
    | 'os_unavailable'
    // Fewer than MIN_ACTIVE_DAYS_FOR_ASKS distinct days opened (lib/firstDaysGate):
    // a rating ask in someone's first days reads as a nag, not a reward.
    | 'too_new'
    | 'already_acted'
    | 'within_90d'
    | 'recent_error'
    | 'trigger_already_used'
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

export async function maybeRequestReview(trigger: ReviewTrigger): Promise<void> {
    let available = false;
    try {
        available = await StoreReview.isAvailableAsync();
    } catch {
        available = false;
    }
    if (!available) {
        fireSkipped(trigger, 'os_unavailable');
        return;
    }

    if (!(await hasEnoughActiveDays())) {
        fireSkipped(trigger, 'too_new');
        return;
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
        return;
    }

    if (acted === '1') {
        fireSkipped(trigger, 'already_acted');
        return;
    }

    if (lastPrompt) {
        const last = Number(lastPrompt);
        if (!Number.isNaN(last) && Date.now() - last < NINETY_DAYS_MS) {
            fireSkipped(trigger, 'within_90d');
            return;
        }
    }

    if (recentError) {
        const ts = Number(recentError);
        if (!Number.isNaN(ts) && Date.now() - ts < RECENT_ERROR_WINDOW_MS) {
            fireSkipped(trigger, 'recent_error');
            return;
        }
    }

    const seen = await getSeenTriggers();
    if (seen.has(trigger)) {
        fireSkipped(trigger, 'trigger_already_used');
        return;
    }
    // streak_7d only fires if no other trigger has already fired (one ask per
    // 90-day window — let positive moments do the asking when possible).
    if (trigger === 'streak_7d' && seen.size > 0) {
        fireSkipped(trigger, 'trigger_already_used');
        return;
    }

    try {
        await StoreReview.requestReview();
    } catch {
        fireSkipped(trigger, 'os_unavailable');
        return;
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
        ]);
    } catch {
        // best effort
    }
}
