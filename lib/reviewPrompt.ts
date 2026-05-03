import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { track } from './analytics';

export type ReviewTrigger =
    | 'goal_completed'
    | 'first_payday'
    | 'first_bank_import'
    | 'streak_7d';

const LAST_PROMPT_KEY = '@stashai:review_last_prompt_at';
const ACTED_KEY = '@stashai:review_acted';
const SEEN_TRIGGERS_KEY = '@stashai:review_seen_triggers';
const RECENT_ERROR_KEY = '@stashai:review_recent_error_at';

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const RECENT_ERROR_WINDOW_MS = 5 * 60 * 1000;

type SkipReason =
    | 'os_unavailable'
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
