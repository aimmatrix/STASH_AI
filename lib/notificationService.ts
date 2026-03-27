import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// ─── Notification Identifiers ──────────────────────────────────────────────
const ID = {
    DAILY_CHECKIN: 'daily_checkin',
    REVIEW_QUEUE: 'review_queue',
    WEEKLY_SUMMARY: 'weekly_summary',
    PAYDAY: 'payday_notification',
    goal: (id: string) => `goal_reached_${id}`,
    budgetWarning: (cat: string) => `budget_warning_${cat.toLowerCase().replace(/\s+/g, '_')}`,
    bankTx: (txId: string) => `bank_tx_${txId}`,
};

// AsyncStorage key for budget warning cooldowns (prevents re-alerting within 24h)
const BUDGET_COOLDOWN_KEY = 'budget_warning_cooldowns';

// ─── Permissions ────────────────────────────────────────────────────────────

/**
 * Request notification permissions early in the app lifecycle.
 * Safe to call multiple times — no-ops if already granted.
 */
export async function requestPermissionsOnStartup(): Promise<void> {
    try {
        const { status: existing } = await Notifications.getPermissionsAsync();
        if (existing === 'granted') {
            if (__DEV__) console.log('[Notifications] Permissions already granted.');
            return;
        }
        const { status } = await Notifications.requestPermissionsAsync();
        if (__DEV__) console.log(`[Notifications] Permissions request result: ${status}`);
    } catch (err) {
        if (__DEV__) console.log('[Notifications] Permission request failed:', err);
    }
}

async function hasPermission(): Promise<boolean> {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
}

// ─── Payday ─────────────────────────────────────────────────────────────────

/**
 * Fire an immediate notification when payday is processed.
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
                title: '💰 Payday!',
                body: `Your ${currencySymbol}${amount.toLocaleString()} has landed. Time to stash it smart.`,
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
                title: `${emoji} Goal Reached!`,
                body: `You crushed your "${goalName}" target! Keep the momentum going.`,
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
                title: '🕐 End of day check-in',
                body: "Day's nearly done — have you logged your spending? A quick log keeps your budget on track.",
                sound: 'default',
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
                title: '📋 Transactions need review',
                body: `You have ${count} transaction${count > 1 ? 's' : ''} waiting for your review. Categorise them before the day ends.`,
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
                title: '📊 Weekly wrap-up',
                body: "Your weekly savings summary is ready. See how you did this week and plan for next.",
                sound: 'default',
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
                title: `⚠️ ${category} budget alert`,
                body: `You've used ${percentage.toFixed(0)}% of your ${category} budget. Consider slowing down to stay on track.`,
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
                title: '🏦 New bank transaction',
                body: `${description}: ${formattedAmount}. Tap to review and categorise it.`,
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
