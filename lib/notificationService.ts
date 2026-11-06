import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { formatMoney } from '../constants/Currencies';
import { supabase } from './supabase';
import { ACTIVATED_FLAG_KEY } from './activationFlag';
import { translateUiString } from './i18n/translationStore';
import { suppressesPaydayFeatures } from './incomeMode';
import { paydayCatchUpLine } from './paydayCatchUp';
import { shouldScheduleRatingPush } from './reviewPrompt';
import { WeeklyPushSummary, computeWeeklyPushSummary } from './weeklyRecap';
import { track } from './analytics';
import { errorCode } from './analyticsPolicy';
import { isHourlyPayType } from './hourlyPay';
import { canDeliver, getNotificationPermissionState, permissionStateOf } from './notificationPermission';
import { fetchLastCheckInAt, isToday } from './balanceCheckIn';
import { reminderSound } from './notificationSounds';
import { catchUpPilotOn } from './catchUpPilotFlag';

function parseLocalNotificationDate(value: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return new Date(value);
}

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
    HOURLY_HOURS: 'hourly_hours_prompt',
    TRIAL_ENDING: 'trial_ending',
    RATING_PROMPT: 'rating_prompt',
    STREAK_REMINDER: 'streak_reminder',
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
        return status as 'granted' | 'denied' | 'undetermined';
    } catch (err) {
        console.warn('[Notifications] Permission request failed:', err);
        return 'undetermined';
    }
}

/**
 * Returns the current permission status without prompting the user.
 *
 * 'granted' means "can deliver": full permission OR iOS provisional /
 * ephemeral ("quiet", see lib/notificationPermission.ts). iOS reports quiet
 * as status 'undetermined', which showed the Profile notifications row as
 * "Off" and the "Notifications are off" banner to users whose reminder was
 * arriving. Callers that must tell quiet from full (e.g. to offer the real OS
 * prompt) use getNotificationPermissionState() instead.
 */
export async function getNotificationStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
    try {
        const permission = await Notifications.getPermissionsAsync();
        if (canDeliver(permissionStateOf(permission))) return 'granted';
        return permission.status === 'denied' ? 'denied' : 'undetermined';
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
 * Set the app-icon badge number (iOS; a few Android launchers honour it
 * too). Family pushes arrive with `badge` = the sender-side actionable
 * count; this keeps the icon honest once the user acts in-app. Never
 * throws — a badge is decoration, not state.
 */
export async function setAppBadgeCount(count: number): Promise<void> {
    try {
        await Notifications.setBadgeCountAsync(Math.max(0, count));
    } catch {
        // Missing permission or unsupported launcher — silently skip.
    }
}

/**
 * Get the device's Expo push token and upsert it into the push_tokens table.
 * Call this once after the user is authenticated.
 *
 * Returns true when the upsert succeeded, false otherwise — callers remain
 * fire-and-forget (`.catch(() => {})`), this never rejects. Silent (no
 * analytics) when permission simply isn't granted yet, since that's an
 * expected, common state, not a failure. On an actual failure (token fetch or
 * upsert throwing) it retries once after a short delay; if both attempts fail
 * it fires a 'push_token_register_failed' analytics event so silent
 * self-heal failures are visible instead of invisibly leaving users with no
 * token (verified in prod: 10 of 19 recently-active users had none).
 */
export async function registerPushToken(userId: string): Promise<boolean> {
    if (!(await canRegisterPushToken(userId))) return false;

    const attempt = async (): Promise<void> => {
        const tokenData = await Notifications.getExpoPushTokenAsync({
            projectId: EXPO_PROJECT_ID,
        });
        const token = tokenData.data;

        const { error } = await supabase.from('push_tokens').upsert(
            {
                user_id: userId,
                token,
                platform: Platform.OS,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,token' }
        );
        if (error) throw error;
    };

    try {
        await attempt();
        return true;
    } catch (firstErr) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        try {
            await attempt();
            return true;
        } catch (secondErr) {
            console.warn('[Notifications] Push token registration failed twice:', secondErr);
            // The closed code (FCM missing, network, ...), never the error text.
            track('push_token_register_failed', { ...errorCode(secondErr) });
            return false;
        }
    }
}

// Foreground self-heal. A user can grant the OS permission through a path that
// never registers a token (the logging-reminder / obligations editors call the
// raw OS prompt), and iOS keeps apps suspended for days, so "next cold start"
// can be a week away. Re-register on foreground, throttled per user so a busy
// day costs at most one Expo round-trip. Cold start still goes through
// AuthContext → registerPushToken directly.
const PUSH_REFRESH_THROTTLE_MS = 6 * 60 * 60 * 1000;
const lastPushRefreshAt = new Map<string, number>();

/**
 * A push token is registered only when the device can deliver (full or quiet
 * permission) AND the current session is a real account that IS `userId`.
 * An anonymous session (onboarding scan, pre-sign-up) must never own a token:
 * pushes would target a throwaway id the user can never sign back into. No
 * session (signed out, refresh failed) cannot write the row (RLS), and a call
 * left over from before an account switch must not write one for another id;
 * both would only retry and report a false push_token_register_failed.
 */
async function canRegisterPushToken(userId: string): Promise<boolean> {
    if (!supportsLocalNotifications()) return false;
    if (!canDeliver(await getNotificationPermissionState())) return false;
    try {
        const { data } = await supabase.auth.getSession();
        const sessionUser = data?.session?.user;
        return !!sessionUser && sessionUser.is_anonymous !== true && sessionUser.id === userId;
    } catch {
        return false;
    }
}

export async function refreshPushTokenIfGranted(userId: string): Promise<void> {
    if (!supportsLocalNotifications()) return;
    // Checked before the throttle is stamped, so a user who allows
    // notifications an hour after launch is picked up on the next foreground.
    if (!(await canRegisterPushToken(userId))) return;
    const now = Date.now();
    const last = lastPushRefreshAt.get(userId) ?? 0;
    if (now - last < PUSH_REFRESH_THROTTLE_MS) return;
    lastPushRefreshAt.set(userId, now);
    try {
        await registerPushToken(userId);
    } catch {
        // best-effort — registerPushToken already reports its own failures
    }
}

/** Test-only: forget the per-user foreground throttle. */
export function resetPushRefreshThrottleForTests(): void {
    lastPushRefreshAt.clear();
}

/** Full or quiet permission: either can deliver a scheduled local notification. */
async function hasPermission(): Promise<boolean> {
    return supportsLocalNotifications() && canDeliver(await getNotificationPermissionState());
}

/**
 * Full permission only: the bar for a notification that shows an amount, a
 * merchant or a budget percentage. Quiet (iOS provisional) permission is asked
 * for silently at sign-up and in a new account's first days, so its
 * notifications land in Notification Centre, on the lock-screen history, for
 * someone who never saw an OS prompt. It covers the amount-free ones (the
 * logging reminder, check-ins, goal reached); money details wait until the
 * person has said yes to notifications.
 */
async function hasFullPermission(): Promise<boolean> {
    return supportsLocalNotifications() && (await getNotificationPermissionState()) === 'full';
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
        if (!(await hasFullPermission())) return;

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

    } catch (err) {
        console.warn('[Notifications] Payday notification schedule error:', err);
    }
}

/**
 * @deprecated Use schedulePaydayMidnightNotification. Kept for backward
 * compatibility — fires an immediate notification.
 *
 * This is the in-app "your pay was just credited" toast, sent by
 * checkAndProcessPayday. Pay that is due today keeps "has landed". A catch-up
 * (the app was closed on payday and opened later: `credit.catchUp`) must not
 * say that: it says which pay was added, in the same words as the payday modal
 * (lib/paydayCatchUp.ts). `credit` is the paidOn / catchUp / cycles of the
 * payday result; without it the notification reads as same-day pay.
 *
 * (schedulePaydayMidnightNotification above is never a catch-up: it is handed to
 * the OS for a FUTURE payday's 00:00:05, when the money really does land.)
 */
export async function schedulePaydayNotification(
    amount: number,
    currencySymbol: string,
    credit?: { paidOn?: string; catchUp?: boolean; cycles?: number },
): Promise<void> {
    try {
        if (!(await hasFullPermission())) return;

        const catchUpText = paydayCatchUpLine({ amount, currencySymbol, ...credit });

        await Notifications.scheduleNotificationAsync({
            identifier: ID.PAYDAY,
            content: {
                title: 'Stash AI',
                body: catchUpText
                    ? `💰 ${catchUpText}`
                    : `💰 Your ${currencySymbol}${amount.toLocaleString()} has landed. Time to stash it smart.`,
                sound: 'default',
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: null, // immediate
        });

    } catch (err) {
        console.warn('[Notifications] Payday notification error:', err);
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

/**
 * Remind an hourly worker to confirm the real hours for the upcoming pay
 * period. This intentionally replaces the "your pay has landed" notification:
 * no amount is treated as earned until the user confirms their hours.
 */
export async function scheduleHourlyHoursNotification(
    paydayDate: Date,
    leadDays = 1,
): Promise<void> {
    try {
        if (!(await hasPermission())) return;

        await Notifications.cancelScheduledNotificationAsync(ID.HOURLY_HOURS).catch(() => {});

        const safeLeadDays = Number.isFinite(leadDays) ? Math.max(0, Math.floor(leadDays)) : 1;
        const trigger = new Date(
            paydayDate.getFullYear(),
            paydayDate.getMonth(),
            paydayDate.getDate() - safeLeadDays,
            18, 0, 0, 0,
        );
        if (trigger.getTime() <= Date.now()) return;

        await Notifications.scheduleNotificationAsync({
            identifier: ID.HOURLY_HOURS,
            content: {
                title: 'How many hours did you work?',
                body: 'Confirm this pay period before payday so Stash AI records the right amount.',
                sound: 'default',
                data: { action: 'hourly_hours_prompt' },
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });
    } catch (err) {
        console.warn('[Notifications] Hourly-hours reminder schedule error:', err);
    }
}

export async function cancelHourlyHoursNotification(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.HOURLY_HOURS);
    } catch {
        // already cancelled
    }
}

/**
 * Rebuild the saved income reminder from the saved profile: after notification
 * permission is granted, and after an income-mode save that permits paydays
 * (hooks/useIncomeMode.ts). Idempotent: every scheduler below cancels and reuses
 * its fixed identifier (ID.PAYDAY / ID.HOURLY_HOURS), so calling it again
 * replaces the pending alert, never stacks a second one.
 */
export async function rescheduleSavedIncomeNotification(userId: string): Promise<void> {
    try {
        const columns = 'next_payday, income_pay_type, hours_prompt_enabled, hours_prompt_lead_days, income_amount, monthly_income, currency_symbol';
        // Typed loosely: the column list is built at run time.
        const readProfile = (cols: string): PromiseLike<{ data: any; error: any }> =>
            supabase.from('profiles').select(cols).eq('id', userId).single();
        // income_mode is optional (a database without it reads without it).
        let { data: profile, error } = await readProfile(`${columns}, income_mode`);
        if (error) ({ data: profile, error } = await readProfile(columns));
        // A read that failed says nothing about what is saved: leave the alerts as
        // they are, rather than cancelling a good one on a network blip. (Reached
        // after a permission grant and after every income-mode save.)
        if (error || !profile) return;

        // An income mode with no paydays has no payday alert to restore: a permission
        // grant after the user chose it must not bring the "Payday! ... has landed"
        // push back (hooks/useIncomeMode.ts cancelled it when they chose).
        if (suppressesPaydayFeatures(profile?.income_mode)) {
            await Promise.all([cancelPaydayNotification(), cancelHourlyHoursNotification()]);
            return;
        }

        if (!profile?.next_payday) {
            await Promise.all([cancelPaydayNotification(), cancelHourlyHoursNotification()]);
            return;
        }

        const payday = parseLocalNotificationDate(String(profile.next_payday));
        if (isHourlyPayType((profile as any).income_pay_type)) {
            await cancelPaydayNotification();
            if ((profile as any).hours_prompt_enabled !== false) {
                await scheduleHourlyHoursNotification(
                    payday,
                    Number((profile as any).hours_prompt_lead_days ?? 1),
                );
            } else {
                await cancelHourlyHoursNotification();
            }
            return;
        }

        await cancelHourlyHoursNotification();
        await schedulePaydayMidnightNotification(
            payday,
            Number(profile.income_amount || profile.monthly_income || 0),
            profile.currency_symbol || '$',
        );
    } catch (err) {
        console.warn('[Notifications] Could not restore saved income reminder:', err);
    }
}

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

    } catch (err) {
        console.warn('[Notifications] Goal reached notification error:', err);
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
    /** Profile currency code — falls back to GBP only when unknown. */
    currencyCode?: string | null;
}): Promise<void> {
    try {
        if (!(await hasFullPermission())) return;

        let formatted: string;
        try {
            formatted = new Intl.NumberFormat('en-GB', {
                style: 'currency',
                currency: params.currencyCode || 'GBP',
                maximumFractionDigits: 2,
            }).format(params.amount);
        } catch {
            // Bad/unknown ISO code from the profile must not kill the push.
            formatted = new Intl.NumberFormat('en-GB', {
                style: 'currency',
                currency: 'GBP',
                maximumFractionDigits: 2,
            }).format(params.amount);
        }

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

    } catch (err) {
        console.warn('[Notifications] Solon flag notification error:', err);
    }
}

/**
 * The expense a Solon flag was about was undone (the logged toast's Undo):
 * take its "Heads up" off the lock screen / Notification Centre. Never throws.
 */
export async function clearSolonFlagNotification(transactionId: string): Promise<void> {
    const id = ID.solonFlag(transactionId);
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    await Notifications.dismissNotificationAsync(id).catch(() => {});
}

// ─── Daily Check-in Reminder ─────────────────────────────────────────────────

/** The words and tap payload of the 20:30 one-off check-in (pilot: about spending; flag off: the balance). */
export function dailyCheckInReminderContent(): { title: string; body: string; data: { action: string; cadence?: string } } {
    // Catch-up pilot: this 20:30 one-off asks the same question as the pilot's reminder (about spending, not the
    // balance) and opens the same place. Flag off: the balance words and the balance check-in, unchanged.
    if (catchUpPilotOn()) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const words = (require('./catchUpReminder') as typeof import('./catchUpReminder')).catchUpReminderWords('daily');
        return { ...words, data: { action: 'catch_up', cadence: 'daily' } };
    }
    return {
        title: translateUiString('What’s in your account now?'),
        body: translateUiString('Update it in 5 seconds.'),
        data: { action: 'scan_expenses' },
    };
}

/**
 * Schedule a reminder for 8:30 PM today if the user hasn't logged any expenses.
 * Idempotent — cancels any existing reminder first.
 *
 * One reminder per user (D4): accounts that stored a daily reminder
 * (lib/loggingReminder.ts, set by the sign-up step for new accounts) never get
 * this one-off; existing accounts keep it, with the same copy as the daily one.
 */
export async function scheduleDailyCheckInReminder(): Promise<void> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user.id) {
            // A balance check-in today counts as logged, including an 'up' or
            // unchanged one that leaves no negative row for the caller to see.
            if (isToday(await fetchLastCheckInAt(session.user.id))) return;
            const { loadLoggingReminder } = await import('./loggingReminder');
            if (await loadLoggingReminder(session.user.id)) return;
        }
        if (!(await hasPermission())) return;

        // Cancel any existing reminder before rescheduling
        await Notifications.cancelScheduledNotificationAsync(ID.DAILY_CHECKIN).catch(() => {});

        const now = new Date();
        const trigger = new Date(now);
        trigger.setHours(20, 30, 0, 0); // 8:30 PM

        // If 8:30 PM has already passed today, skip — don't roll to tomorrow
        if (trigger <= now) {
            return;
        }

        const checkInSound = await reminderSound('logExpense');
        const words = dailyCheckInReminderContent();
        await Notifications.scheduleNotificationAsync({
            identifier: ID.DAILY_CHECKIN,
            content: {
                title: words.title,
                body: words.body,
                sound: checkInSound.sound,
                // Routed at tap time (app/_layout.tsx openLogEntry): the
                // balance check-in. Never a paywall. Pilot: the catch-up entry.
                data: words.data,
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
                ...(checkInSound.channelId ? { channelId: checkInSound.channelId } : {}),
            },
        });

    } catch (err) {
        console.warn('[Notifications] Daily check-in schedule error:', err);
    }
}

/**
 * Cancel the daily check-in reminder (call when user logs a transaction).
 */
export async function cancelDailyCheckInReminder(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.DAILY_CHECKIN);
    } catch {
        // Already cancelled or never scheduled — silently ignore
    }
}

// ─── Review Queue Reminder (removed) ─────────────────────────────────────────

/**
 * Clear the 9pm review-queue reminder. The review queue is gone, but builds
 * before its removal may already have booked tonight's reminder, so Home cancels
 * it once on mount.
 */
export async function cancelReviewQueueReminder(): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(ID.REVIEW_QUEUE);
    } catch {
        // Silently ignore
    }
}

// ─── Weekly Summary ──────────────────────────────────────────────────────────

/**
 * Build the body string for the weekly summary push from real numbers.
 *
 * Pure helper — no side effects, easily unit-tested. Returns null when there
 * is no activity this week (caller falls back to the generic body).
 *
 * The {amount} placeholder is substituted AFTER translateUiString so money
 * values (which are data, not UI copy) are never run through the translator.
 */
export function buildWeeklyPushBody(s: WeeklyPushSummary): string | null {
    if (!s.hasActivity) return null;

    const parts: string[] = [];

    // Part 1 — always: total spent
    parts.push(
        translateUiString('📊 This week you spent {amount}.').replace(
            '{amount}',
            formatMoney(s.spent, s.currencyCode),
        ),
    );

    // Part 2 — only when there is a budget: under/over delta
    if (s.budgetLimit > 0) {
        const delta = s.budgetLimit - s.budgetedSpent;
        if (delta >= 0) {
            parts.push(
                translateUiString("You're {amount} under budget. 🎯").replace(
                    '{amount}',
                    formatMoney(delta, s.currencyCode),
                ),
            );
        } else {
            parts.push(
                translateUiString("You're {amount} past what you planned.").replace(
                    '{amount}',
                    formatMoney(Math.abs(delta), s.currencyCode),
                ),
            );
        }
    }

    // Part 3 — only when the user actually stashed something
    if (s.stashed > 0) {
        parts.push(
            translateUiString('You stashed {amount} this week. 💪').replace(
                '{amount}',
                formatMoney(s.stashed, s.currencyCode),
            ),
        );
    }

    // Part 4 — always last: CTA
    parts.push(translateUiString('Tap to see your full recap.'));

    return parts.join(' ');
}

/**
 * Schedule a weekly Sunday 6 PM summary notification.
 *
 * The idempotency guard (once-per-week key) has been intentionally removed so
 * the body refreshes with fresh numbers on every app open. The cancel +
 * re-schedule at the end ensures exactly one pending notification exists at
 * all times.
 *
 * Body priority:
 *   1. Real numbers via computeWeeklyPushSummary + buildWeeklyPushBody
 *   2. Generic fallback if no activity or any error
 */
export async function scheduleWeeklySummaryNotification(): Promise<void> {
    try {
        // Ungated for free users (growth plan #4): the weekly "money check-in"
        // is the strongest Day-7 habit hook, and the 95% on the free tier are
        // exactly who we need to bring back in week 1. Was previously Pro-only.
        if (!(await hasPermission())) return;

        // Generic fallback body — shown when there is no activity yet or when
        // the numeric fetch fails for any reason.
        let body = translateUiString(
            '📊 Your weekly money check-in is ready — see how this week went and plan the next.',
        );

        // Attempt to build a numeric body; errors are swallowed so the
        // scheduling always completes with the generic fallback at worst.
        // Numbers only under full permission (see hasFullPermission).
        try {
            const summary = (await hasFullPermission()) ? await computeWeeklyPushSummary() : null;
            if (summary) {
                const numeric = buildWeeklyPushBody(summary);
                if (numeric) body = numeric;
            }
        } catch {
            // keep generic body
        }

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
                body,
                sound: 'default',
                data: { action: 'weekly_summary' },
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

    } catch (err) {
        console.warn('[Notifications] Weekly summary error:', err);
    }
}

// ─── Logging streak reminder ─────────────────────────────────────────────────

/**
 * Schedule a single "protect your streak" push for tomorrow at 19:00 local
 * time. Called after every successful transaction log (for streaks ≥ 3).
 * Cancel + reschedule is idempotent: each log pushes the reminder forward
 * one day, so it only ever fires when a full day passes without a log.
 *
 * Uses the literal `{days}` placeholder substituted AFTER translation so
 * the numeric value is never run through the translation table.
 *
 * No-ops silently if notifications aren't granted or if the user has
 * explicitly disabled streak reminders via user_notification_prefs.
 */
export async function scheduleStreakReminder(days: number, userId: string): Promise<void> {
    try {
        // Catch-up pilot: while the catch-up reminder is on it is the ONE habit
        // schedule, so no separate streak-loss nudge on top of it
        // (docs/implementation/catch-up/REMINDERS.md). One already scheduled from
        // before the pilot is removed. Someone whose reminder is off keeps their
        // own streak-reminder setting. Flag off: unchanged below.
        if (catchUpPilotOn()) {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { loadLoggingReminder } = require('./loggingReminder') as typeof import('./loggingReminder');
            if ((await loadLoggingReminder(userId))?.enabled) {
                await Notifications.cancelScheduledNotificationAsync(ID.STREAK_REMINDER).catch(() => {});
                return;
            }
        }
        if (!(await hasPermission())) return;

        // Bail if the user has explicitly opted out. No row or true → proceed;
        // only an explicit false suppresses (matches column DEFAULT true).
        const { data } = await supabase
            .from('user_notification_prefs')
            .select('notify_streak_reminder')
            .eq('user_id', userId)
            .maybeSingle();
        if (data && data.notify_streak_reminder === false) return;

        await Notifications.cancelScheduledNotificationAsync(ID.STREAK_REMINDER).catch(() => {});

        // Tomorrow at 19:00 local time
        const now = new Date();
        const trigger = new Date(now);
        trigger.setDate(now.getDate() + 1);
        trigger.setHours(19, 0, 0, 0);

        const body = translateUiString(
            "🔥 You're on a {days}-day logging streak — log something today to keep it alive.",
        ).replace('{days}', String(days));

        await Notifications.scheduleNotificationAsync({
            identifier: ID.STREAK_REMINDER,
            content: {
                title: 'Stash AI',
                body,
                sound: 'default',
                data: { action: 'streak_reminder' },
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
            },
        });

    } catch (err) {
        console.warn('[Notifications] Streak reminder error:', err);
    }
}

/**
 * Cancel any pending streak-reminder notification. Call this immediately
 * when the user turns off streak reminders so the OS-queued push is removed
 * without waiting for the next log event.
 */
export async function cancelStreakReminder(): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(ID.STREAK_REMINDER).catch(() => {});
}

// ─── Trial-ending (Day-2 loss-framed) ────────────────────────────────────────

/**
 * Schedule a single loss-framed push that lands ~2 days before a free trial
 * converts — "2 days left, here's what you'd lose" (growth plan #9). The aim is
 * to re-engage the user at the moment of maximum loss aversion, framed around
 * what they'd give up rather than a cold "your card will be charged".
 *
 * Call this only when a free trial actually STARTS (confirmed TRIAL entitlement).
 * Idempotent via ID.TRIAL_ENDING, so a re-trigger replaces the prior schedule.
 *
 * The fire time is computed from the trial length so "2 days left" stays
 * accurate for any trial (3-day → +1 day, 7-day → +5 days); unknown/short
 * trials are not scheduled. The body is personalised with the user's latest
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
        if (!trialDays || !Number.isFinite(trialDays) || trialDays <= 2) return;
        const offsetDays = trialDays - 2;
        const trigger = new Date();
        trigger.setDate(trigger.getDate() + offsetDays);
        // Snap odd hours into a daytime window so we never ping at 3am.
        const hour = trigger.getHours();
        if (hour < 9 || hour >= 21) trigger.setHours(11, 0, 0, 0);

        if (trigger.getTime() <= Date.now()) {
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

        const trialSound = await reminderSound('subscriptionDue');
        await Notifications.scheduleNotificationAsync({
            identifier: ID.TRIAL_ENDING,
            content: {
                title: 'Stash AI',
                body,
                sound: trialSound.sound,
                data: { action: 'upgrade' },
                ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: trigger,
                ...(trialSound.channelId ? { channelId: trialSound.channelId } : {}),
            },
        });

    } catch (err) {
        console.warn('[Notifications] Trial-ending reminder error:', err);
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
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Schedule the one-time "help us with an App Store rating" push.
 *
 * Gated on ACTIVATION, not a cold signup timer (growth plan: "gate the rating
 * push on an activation event instead of ~day 3"). Reads the same
 * `analytics:activated_v1` AsyncStorage flag that `markActivatedOnce()` in
 * lib/analytics.ts stamps the first time the user reaches a genuine value
 * moment (first Atlas message, first Solon call, first transaction, etc.).
 * If the user hasn't activated yet, this no-ops — the CALLER's existing entry
 * points (e.g. the app/_layout.tsx effect, invoked on every cold app open)
 * naturally re-attempt the call on later opens, so scheduling picks up the
 * moment activation lands without any polling loop of its own.
 *
 * Once activation has happened, the push fires ~1 day later (so it lands the
 * day after their first win), in daytime hours.  Tapping it opens the rating
 * flow — Apple's native review sheet first, falling back to the store page —
 * via the `action: 'rate_app'` tap router in app/_layout.tsx.
 *
 * Strictly once per install: an AsyncStorage flag guards against re-scheduling
 * across launches, and shouldScheduleRatingPush() suppresses it entirely if any
 * review prompt (push OR in-app dialog) was already shown — or the user already
 * rated — so the push and the positive-moment dialog never double-ask. The
 * existing 90-day re-show suppression (inside shouldScheduleRatingPush) is
 * unchanged.
 *
 * No-ops silently without notification permission or before activation.
 *
 * @param installedAtMs epoch ms of account creation (user.created_at). Kept as
 * a fallback floor only — no longer the primary trigger.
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

        // Activation gate: no-op until the user has had a first win. The caller
        // re-invokes this on later app opens, so scheduling naturally happens on
        // the first open after activation lands.
        const activatedAtRaw = await AsyncStorage.getItem(ACTIVATED_FLAG_KEY);
        if (!activatedAtRaw) return;
        const activatedAtMs = Date.parse(activatedAtRaw);
        const activationFloor = Number.isFinite(activatedAtMs) ? activatedAtMs : Date.now();

        // Fire ~1 day after activation, but never in the past and never sooner
        // than a short delay from now (so it lands as a re-engagement ping, not
        // mid-session). Falls back to installedAtMs only if activation timestamp
        // was somehow unparseable. Snap odd hours into a daytime window so we
        // never ping at 3am.
        const earliest = Math.max(activationFloor, installedAtMs) + ONE_DAY_MS;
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
    } catch {
        // best effort — never crash the launch path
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
        if (!(await hasFullPermission())) return;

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

    } catch (err) {
        console.warn('[Notifications] Budget warning error:', err);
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
        if (!(await hasFullPermission())) return;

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

    } catch (err) {
        console.warn('[Notifications] Bank transaction notification error:', err);
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function getCooldowns(): Promise<Record<string, number>> {
    try {
        const raw = await AsyncStorage.getItem(BUDGET_COOLDOWN_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}
