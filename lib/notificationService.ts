import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { translateUiString } from './i18n/translationStore';
import { shouldScheduleRatingPush } from './reviewPrompt';

// Expo project ID (from app.json extra.eas.projectId)
const EXPO_PROJECT_ID = '5c01fc7b-8dd4-4ca5-8a23-75d5762ec940';

/** Local notification APIs are native-only — expo-notifications throws on web. */
export function supportsLocalNotifications(): boolean {
    return Platform.OS !== 'web';
}

// ─── Notification Identifiers ──────────────────────────────────────────────
const ID = {
    DAILY_CHECKIN: 'daily_checkin',
    REVIEW_QUEUE: 'review_queue',
    WEEKLY_SUMMARY: 'weekly_summary',
    PAYDAY: 'payday_notification',
    TRIAL_ENDING: 'trial_ending',
    RATING_PROMPT: 'rating_prompt',
    goal: (id: string) => `goal_reached_${id}`,
    budgetWarning: (cat: string) => `budget_warning_${cat.toLowerCase().replace(/\s+/g, '_')}`,
    bankTx: (txId: string) => `bank_tx_${txId}`,
    solonFlag: (txId: string) => `solon_flag_${txId}`,
};

// Latest 0–100 financial-health score, persisted by the Strategic Audit screen
// (app/(tabs)/audit.tsx) so the loss-framed trial-ending push can reference it.
// Kept here as the single source of truth for the key — import it where written.
export const LAST_HEALTH_SCORE_KEY = '@stashai:last_health_score';

// AsyncStorage key for budget warning cooldowns (prevents re-alerting within 24h)
const BUDGET_COOLDOWN_KEY = 'budget_warning_cooldowns';

// ─── Permissions ────────────────────────────────────────────────────────────

/**
 * Request notification permissions. Must only be called AFTER the user has
 * seen an in-app explanation of what the permission is for — firing the OS
 * prompt on cold start is poor UX and commonly gets denied, permanently
 * closing the channel.
 *
 * Prefer `maybeRequestNotificationsWithPrePrompt()` from the UI layer, which
 * handles the contextual pre-prompt and then calls this function.
 */
export async function requestPermissionsInteractively(): Promise<'granted' | 'denied' | 'undetermined'> {
    if (!supportsLocalNotifications()) return 'undetermined';
    try {
        const { status: existing } = await Notifications.getPermissionsAsync();
        if (existing === 'granted') return 'granted';

        const { status } = await Notifications.requestPermissionsAsync();
        if (__DEV__) console.log(`[Notifications] Permissions request result: ${status}`);
        return status as 'granted' | 'denied' | 'undetermined';
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Permission request failed:', err);
        return 'undetermined';
    }
}

/**
 * Returns the current permission status without prompting the user.
 */
export async function getNotificationStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
    try {
        const { status } = await Notifications.getPermissionsAsync();
        return status as 'granted' | 'denied' | 'undetermined';
    } catch {
        return 'undetermined';
    }
}

/**
 * @deprecated Prefer `requestPermissionsInteractively()` + an in-app
 * pre-prompt. Kept so existing callers don't break during the migration.
 */
export async function requestPermissionsOnStartup(): Promise<void> {
    // Intentionally a no-op: showing the OS prompt on cold start (before the
    // user has any context for what the notifications are for) trains users
    // to deny and wrecks the notification channel. Permissions are now asked
    // contextually via the in-app pre-prompt.
}

/**
 * Get the device's Expo push token and upsert it into the push_tokens table.
 * Call this once after the user is authenticated.
 */
export async function registerPushToken(userId: string): Promise<void> {
    try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') return;

        const tokenData = await Notifications.getExpoPushTokenAsync({
            projectId: EXPO_PROJECT_ID,
        });
        const token = tokenData.data;

        await supabase.from('push_tokens').upsert(
            {
                user_id: userId,
                token,
                platform: Platform.OS,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,token' }
        );

        if (__DEV__) console.log('[Notifications] Push token registered:', token);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Push token registration failed:', err);
    }
}

async function hasPermission(): Promise<boolean> {
    if (!supportsLocalNotifications()) return false;
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
}

// ─── Payday ─────────────────────────────────────────────────────────────────

/**
 * Schedule a LOCAL OS notification to fire at 00:00:05 on the given payday.
 *
 * Unlike a "fire now" toast, this is handed off to the OS (iOS UNUserNotification
 * centre / Android AlarmManager) so the user gets the alert on payday morning
 * even if the app has never been opened that day. The atomic balance update
 * still happens when they next open the app via checkAndProcessPayday().
 *
 * Idempotent: uses the fixed ID.PAYDAY identifier, so calling this again
 * cancels and replaces any previously scheduled payday notification. Call it
 * whenever next_payday changes (onboarding save, settings update, after a
 * successful payday processing run).
 *
 * No-ops silently if:
 *   - Notification permission is not granted
 *   - The payday date is in the past
 */
export async function schedulePaydayMidnightNotification(
    paydayDate: Date,
    amount: number,
    currencySymbol: string,
): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        // Cancel any existing payday notification so we always have exactly one
        await Notifications.cancelScheduledNotificationAsync(ID.PAYDAY).catch(() => {});

        // Build the exact trigger instant: 00:00:05 local time on paydayDate
        const trigger = new Date(
            paydayDate.getFullYear(),
            paydayDate.getMonth(),
            paydayDate.getDate(),
            0, 0, 5, 0,
        );

        // If the midnight moment has already passed, don't schedule anything —
        // the in-app checkAndProcessPayday run will handle same-day processing.
        if (trigger.getTime() <= Date.now()) {
            if (__DEV__) console.log('[Notifications] Payday midnight already passed, skipping schedule.');
            return;
        }

        await Notifications.scheduleNotificationAsync({
            identifier: ID.PAYDAY,
            content: {
                title: 'Stash AI',
                body: `💰 Payday! Your ${currencySymbol}${amount.toLocaleString()} has landed. Time to stash it smart.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

        if (__DEV__) console.log(`[Notifications] Payday notification scheduled for ${trigger.toString()}.`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Payday notification schedule error:', err);
    }
}

/**
 * @deprecated Use schedulePaydayMidnightNotification. Kept for backward
 * compatibility — fires an immediate notification.
 */
export async function schedulePaydayNotification(
    amount: number,
    currencySymbol: string,
): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        await Notifications.scheduleNotificationAsync({
            identifier: ID.PAYDAY,
            content: {
                title: 'Stash AI',
                body: `💰 Your ${currencySymbol}${amount.toLocaleString()} has landed. Time to stash it smart.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: null, // immediate
        });

        if (__DEV__) console.log('[Notifications] Payday notification fired.');
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Payday notification error:', err);
    }
}

/**
 * Cancel any pending payday notification. Use when the user clears their
 * payday settings.
 */
export async function cancelPaydayNotification(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.PAYDAY);
    } catch {
        // already cancelled
    }
}

/**
 * Alias for cancelPaydayNotification, semantically named for the
 * irregular-income flow: when a user switches to irregular pay frequency,
 * any previously-scheduled midnight payday push must be cleared.
 */
export const cancelPaydayMidnightNotification = cancelPaydayNotification;

// ─── Goal Reached ────────────────────────────────────────────────────────────

/**
 * Fire an immediate notification when a savings goal is completed.
 */
export async function scheduleGoalReachedNotification(
    goalName: string,
    emoji: string,
    goalId: string,
): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        await Notifications.scheduleNotificationAsync({
            identifier: ID.goal(goalId),
            content: {
                title: 'Stash AI',
                body: `${emoji} Goal Reached! You crushed your "${goalName}" target! Keep the momentum going.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: null, // immediate
        });

        if (__DEV__) console.log(`[Notifications] Goal reached notification fired for "${goalName}".`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Goal reached notification error:', err);
    }
}

/**
 * Fire an immediate notification when Solon (the impulse-guard) flags a
 * transaction. Routes the user back to the chat / detail flow on tap via
 * the data payload.
 */
export async function scheduleSolonFlagNotification(params: {
    transactionId: string;
    merchant: string;
    amount: number;
    reason: string;
}): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        const formatted = new Intl.NumberFormat('en-GB', {
            style: 'currency',
            currency: 'GBP',
            maximumFractionDigits: 2,
        }).format(params.amount);

        await Notifications.scheduleNotificationAsync({
            identifier: ID.solonFlag(params.transactionId),
            content: {
                title: 'Heads up',
                body: `${params.merchant} ${formatted} — ${params.reason}`,
                sound: 'default',
                data: { type: 'solon_flag', transactionId: params.transactionId },
                ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
            },
            trigger: null,
        });

        if (__DEV__) console.log(`[Notifications] Solon flag fired for tx ${params.transactionId}`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Solon flag notification error:', err);
    }
}

// ─── Daily Check-in Reminder ─────────────────────────────────────────────────

/**
 * Schedule a reminder for 8:30 PM today if the user hasn't logged any expenses.
 * Idempotent — cancels any existing reminder first.
 */
export async function scheduleDailyCheckInReminder(): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        // Cancel any existing reminder before rescheduling
        await Notifications.cancelScheduledNotificationAsync(ID.DAILY_CHECKIN).catch(() => {});

        const now = new Date();
        const trigger = new Date(now);
        trigger.setHours(20, 30, 0, 0); // 8:30 PM

        // If 8:30 PM has already passed today, skip — don't roll to tomorrow
        if (trigger <= now) {
            if (__DEV__) console.log('[Notifications] Daily check-in time already passed, skipping.');
            return;
        }

        await Notifications.scheduleNotificationAsync({
            identifier: ID.DAILY_CHECKIN,
            content: {
                title: 'Stash AI',
                body: translateUiString("🧠 Want today's money insight? Snap your bank app — Stash reads it in 30 seconds."),
                sound: 'default',
                // Tapping lands the user straight in the screenshot scanner —
                // the fastest way to catch up on a whole day at once.
                data: { action: 'scan_expenses' },
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

        if (__DEV__) console.log(`[Notifications] Daily check-in scheduled for ${trigger.toLocaleTimeString()}.`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Daily check-in schedule error:', err);
    }
}

/**
 * Cancel the daily check-in reminder (call when user logs a transaction).
 */
export async function cancelDailyCheckInReminder(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.DAILY_CHECKIN);
        if (__DEV__) console.log('[Notifications] Daily check-in reminder cancelled.');
    } catch {
        // Already cancelled or never scheduled — silently ignore
    }
}

// ─── Review Queue Reminder ───────────────────────────────────────────────────

/**
 * Schedule a reminder for 9:00 PM tonight if there are unreviewed transactions.
 */
export async function scheduleReviewQueueReminder(count: number): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        await Notifications.cancelScheduledNotificationAsync(ID.REVIEW_QUEUE).catch(() => {});

        if (count <= 0) return;

        const now = new Date();
        const trigger = new Date(now);
        trigger.setHours(21, 0, 0, 0); // 9:00 PM

        if (trigger <= now) return; // Already past 9pm

        await Notifications.scheduleNotificationAsync({
            identifier: ID.REVIEW_QUEUE,
            content: {
                title: 'Stash AI',
                body: `📋 You have ${count} transaction${count > 1 ? 's' : ''} waiting for your review. Categorise them before the day ends.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

        if (__DEV__) console.log(`[Notifications] Review queue reminder scheduled for ${count} item(s).`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Review queue reminder error:', err);
    }
}

/**
 * Cancel the review queue reminder (call when queue is cleared).
 */
export async function cancelReviewQueueReminder(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.REVIEW_QUEUE);
        if (__DEV__) console.log('[Notifications] Review queue reminder cancelled.');
    } catch {
        // Silently ignore
    }
}

// ─── Weekly Summary ──────────────────────────────────────────────────────────

const WEEKLY_SUMMARY_SCHEDULED_KEY = 'weekly_summary_scheduled_week';

/**
 * Schedule a weekly Sunday 6 PM summary notification.
 * Idempotent — only schedules once per week.
 */
export async function scheduleWeeklySummaryNotification(): Promise<void> {
    try {
        // Ungated for free users (growth plan #4): the weekly "money check-in"
        // is the strongest Day-7 habit hook, and the 95% on the free tier are
        // exactly who we need to bring back in week 1. Was previously Pro-only.
        if (!(await hasPermission())) return;

        // Only schedule once per calendar week
        const thisWeek = getWeekKey();
        const lastScheduled = await AsyncStorage.getItem(WEEKLY_SUMMARY_SCHEDULED_KEY);
        if (lastScheduled === thisWeek) return;

        await Notifications.cancelScheduledNotificationAsync(ID.WEEKLY_SUMMARY).catch(() => {});

        // Find next Sunday at 6 PM
        const now = new Date();
        const trigger = new Date(now);
        const daysUntilSunday = (7 - now.getDay()) % 7 || 7; // Always next Sunday
        trigger.setDate(now.getDate() + daysUntilSunday);
        trigger.setHours(18, 0, 0, 0);

        await Notifications.scheduleNotificationAsync({
            identifier: ID.WEEKLY_SUMMARY,
            content: {
                title: 'Stash AI',
                body: translateUiString("📊 Your weekly money check-in is ready — see how this week went and plan the next."),
                sound: 'default',
                data: { action: 'weekly_summary' },
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

        await AsyncStorage.setItem(WEEKLY_SUMMARY_SCHEDULED_KEY, thisWeek);
        if (__DEV__) console.log(`[Notifications] Weekly summary scheduled for ${trigger.toDateString()} at 6PM.`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Weekly summary error:', err);
    }
}

// ─── Trial-ending (Day-2 loss-framed) ────────────────────────────────────────

/**
 * Schedule a single loss-framed push that lands ~2 days before a free trial
 * converts — "2 days left, here's what you'd lose" (growth plan #9). The aim is
 * to re-engage the user at the moment of maximum loss aversion, framed around
 * what they'd give up rather than a cold "your card will be charged".
 *
 * Call this when a trial actually STARTS (purchase with an intro/trial price).
 * Idempotent via ID.TRIAL_ENDING, so a re-trigger replaces the prior schedule.
 *
 * The fire time is computed from the trial length so "2 days left" stays
 * accurate for any trial (3-day → +1 day, 7-day → +5 days); unknown/short
 * trials fall back to +1 day. The body is personalised with the user's latest
 * financial-health score when one has been persisted by the audit.
 *
 * No-ops silently if notifications aren't granted or the fire time is in the
 * past.
 */
export async function scheduleTrialEndingReminder(opts?: { trialDays?: number | null }): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        await Notifications.cancelScheduledNotificationAsync(ID.TRIAL_ENDING).catch(() => {});

        const trialDays = opts?.trialDays ?? null;
        const offsetDays = trialDays && trialDays > 2 ? trialDays - 2 : 1;
        const trigger = new Date();
        trigger.setDate(trigger.getDate() + offsetDays);
        // Snap odd hours into a daytime window so we never ping at 3am.
        const hour = trigger.getHours();
        if (hour < 9 || hour >= 21) trigger.setHours(11, 0, 0, 0);

        if (trigger.getTime() <= Date.now()) {
            if (__DEV__) console.log('[Notifications] Trial-ending reminder time already passed, skipping.');
            return;
        }

        // Loss-framed body, personalised with the latest financial-health score
        // when available. translateUiString resolves the template to the user's
        // language; the {score} placeholder is substituted after translation
        // (mirrors how interpolated supplemental strings are handled).
        const raw = await AsyncStorage.getItem(LAST_HEALTH_SCORE_KEY);
        const scoreNum = raw != null && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null;
        const body = scoreNum != null
            ? translateUiString("⏰ 2 days left on your free trial. Your money health score of {score} is just the start — keep your AI money team with Stash Pro.").replace('{score}', String(scoreNum))
            : translateUiString("⏰ 2 days left on your free trial. Don't lose your AI money team, unlimited Atlas, and Solon calls — keep them with Stash Pro.");

        await Notifications.scheduleNotificationAsync({
            identifier: ID.TRIAL_ENDING,
            content: {
                title: 'Stash AI',
                body,
                sound: 'default',
                data: { action: 'upgrade' },
                ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

        if (__DEV__) console.log(`[Notifications] Trial-ending reminder scheduled for ${trigger.toString()} (offset ${offsetDays}d).`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Trial-ending reminder error:', err);
    }
}

/** Cancel the trial-ending reminder (e.g. on cancellation or sign-out). */
export async function cancelTrialEndingReminder(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.TRIAL_ENDING);
    } catch {
        // already cancelled or never scheduled
    }
}

// ─── App Store Rating Push (one-time) ────────────────────────────────────────

const RATING_PUSH_SCHEDULED_KEY = '@stashai:rating_push_scheduled';
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Schedule the one-time "help us with an App Store rating" push.
 *
 * Fires ~3 days after signup, in daytime hours. The CALLER decides engagement
 * (e.g. the user has logged a few transactions) before calling this. Tapping it
 * opens the rating flow — Apple's native review sheet first, falling back to the
 * store page — via the `action: 'rate_app'` tap router in app/_layout.tsx.
 *
 * Strictly once per install: an AsyncStorage flag guards against re-scheduling
 * across launches, and shouldScheduleRatingPush() suppresses it entirely if any
 * review prompt (push OR in-app dialog) was already shown — or the user already
 * rated — so the push and the positive-moment dialog never double-ask.
 *
 * No-ops silently without notification permission.
 *
 * @param installedAtMs epoch ms of account creation (user.created_at).
 */
export async function scheduleAppRatingNotification(installedAtMs: number): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        // Once-per-install guard.
        const already = await AsyncStorage.getItem(RATING_PUSH_SCHEDULED_KEY);
        if (already === '1') return;

        // Suppress if a review prompt was already shown / the user already rated,
        // so the push and the in-app positive-moment dialog never double-ask.
        if (!(await shouldScheduleRatingPush())) return;

        // Fire ~3 days after signup, but never in the past and never sooner than
        // a short delay from now (so it lands as a re-engagement ping, not mid-
        // session). Snap odd hours into a daytime window so we never ping at 3am.
        const earliest = installedAtMs + THREE_DAYS_MS;
        const fire = new Date(Math.max(Date.now() + 30 * 60 * 1000, earliest));
        const hour = fire.getHours();
        if (hour < 9 || hour >= 21) {
            fire.setHours(11, 0, 0, 0);
            if (fire.getTime() <= Date.now()) {
                fire.setDate(fire.getDate() + 1);
                fire.setHours(11, 0, 0, 0);
            }
        }

        await Notifications.scheduleNotificationAsync({
            identifier: ID.RATING_PROMPT,
            content: {
                title: 'Stash AI',
                body: translateUiString('⭐ Enjoying Stash AI? Help us grow with a quick App Store rating — it takes 10 seconds.'),
                sound: 'default',
                // Tap routes to openReviewFlow via the `rate_app` handler in app/_layout.tsx.
                data: { action: 'rate_app' },
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: fire,
            },
        });

        await AsyncStorage.setItem(RATING_PUSH_SCHEDULED_KEY, '1');
        if (__DEV__) console.log(`[Notifications] App rating push scheduled for ${fire.toString()}.`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] App rating push schedule error:', err);
    }
}

/** Cancel the pending App Store rating push (e.g. after the user rates). */
export async function cancelAppRatingNotification(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.RATING_PROMPT);
    } catch {
        // already cancelled or never scheduled
    }
}

// ─── Budget Warning ──────────────────────────────────────────────────────────

/**
 * Fire an immediate notification when a category exceeds 80% of its budget.
 * Has a 24-hour cooldown per category to prevent spam.
 */
export async function scheduleBudgetWarning(
    category: string,
    percentage: number,
): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        // Check 24h cooldown
        const cooldowns = await getCooldowns();
        const catKey = category.toLowerCase();
        const lastFired = cooldowns[catKey] ?? 0;
        const hoursSinceLast = (Date.now() - lastFired) / (1000 * 60 * 60);

        if (hoursSinceLast < 24) return;

        await Notifications.scheduleNotificationAsync({
            identifier: ID.budgetWarning(category),
            content: {
                title: 'Stash AI',
                body: `⚠️ You've used ${percentage.toFixed(0)}% of your ${category} budget. Consider slowing down to stay on track.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
            },
            trigger: null, // immediate
        });

        // Update cooldown timestamp
        cooldowns[catKey] = Date.now();
        await AsyncStorage.setItem(BUDGET_COOLDOWN_KEY, JSON.stringify(cooldowns));

        if (__DEV__) console.log(`[Notifications] Budget warning fired for ${category} at ${percentage.toFixed(0)}%.`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Budget warning error:', err);
    }
}

// ─── Bank Transaction ─────────────────────────────────────────────────────────

/**
 * Fire an immediate notification when a new bank-imported transaction arrives.
 */
export async function scheduleBankTransactionNotification(
    txId: string,
    description: string,
    amount: number,
    currencySymbol: string,
): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        const sign = amount < 0 ? '-' : '+';
        const absAmount = Math.abs(amount);
        const formattedAmount = `${sign}${currencySymbol}${absAmount.toFixed(2)}`;

        await Notifications.scheduleNotificationAsync({
            identifier: ID.bankTx(txId),
            content: {
                title: 'Stash AI',
                body: `🏦 ${description}: ${formattedAmount}. Tap to review and categorise it.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: null, // immediate
        });

        if (__DEV__) console.log(`[Notifications] Bank transaction notification fired for "${description}".`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Bank transaction notification error:', err);
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getWeekKey(): string {
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const week = Math.ceil(
        ((now.getTime() - startOfYear.getTime()) / 86400000 + startOfYear.getDay() + 1) / 7
    );
    return `${now.getFullYear()}-W${week}`;
}

async function getCooldowns(): Promise<Record<string, number>> {
    try {
        const raw = await AsyncStorage.getItem(BUDGET_COOLDOWN_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}
