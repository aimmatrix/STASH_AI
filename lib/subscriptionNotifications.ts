import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { shortAccountName, unwrapEmbeddedAccount } from './accountOptions';
import { getNotificationPermissionState, requestFullPermission } from './notificationPermission';
import { reminderSound } from './notificationSounds';
import { supabase } from './supabase';

// Configure notification handler (shows notification while app is in foreground)
if (Platform.OS !== 'web') {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true,
        }),
    });
}

// Subscription, free-trial and bill (lib/obligationNotifications.ts) reminders
// show a merchant, an amount and an account name, so they need FULL
// permission: the same bar as notificationService's hasFullPermission. Quiet
// (iOS provisional) permission is asked for silently at sign-up, and its
// notifications land in Notification Centre and the lock-screen history for
// someone who never saw an OS prompt. Home's once-per-session reschedule
// (scheduleAllSubscriptionReminders / scheduleAllObligationReminders) picks
// them up once the person says yes.

/**
 * The real OS ask: iOS quiet permission is upgraded to a prompt, denied never
 * re-prompts. True only when full permission is held afterwards.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
    return (await requestFullPermission()) === 'full';
}

/** True only under full permission (see above): quiet does not show money details. */
export async function areNotificationsEnabled(): Promise<boolean> {
    return (await getNotificationPermissionState()) === 'full';
}

/**
 * Build a unique notification identifier for a subscription.
 * This allows us to cancel/update specific notifications.
 */
function getNotificationId(subscriptionId: string): string {
    return `sub_reminder_${subscriptionId}`;
}

function get24hNotificationId(subscriptionId: string): string {
    return `sub_reminder_24h_${subscriptionId}`;
}

function getTrial3dNotificationId(subscriptionId: string): string {
    return `sub_trial_end_3d_${subscriptionId}`;
}

function getTrial1dNotificationId(subscriptionId: string): string {
    return `sub_trial_end_1d_${subscriptionId}`;
}

/** " from Monzo" when we know the paying account, otherwise empty. */
export function chargedFromClause(accountName?: string | null): string {
    const name = accountName?.trim();
    return name ? ` from ${name}` : '';
}

export function bodyForSubscriptionReminder48h(
    merchant: string,
    currencySymbol: string,
    amount: number,
    accountName?: string | null,
): string {
    return `📅 ${merchant} will charge ${currencySymbol}${amount.toFixed(2)}${chargedFromClause(accountName)} in 2 days. Check your Safe-to-Spend.`;
}

export function bodyForSubscriptionReminder24h(
    merchant: string,
    currencySymbol: string,
    amount: number,
    accountName?: string | null,
): string {
    return `⏰ Final reminder: ${merchant} charges ${currencySymbol}${amount.toFixed(2)}${chargedFromClause(accountName)} tomorrow. Make sure you're covered.`;
}

export function bodyForTrialEndingReminder3d(
    merchant: string,
    currencySymbol: string,
    amount: number,
    accountName?: string | null,
): string {
    return `🆓 Heads up: your ${merchant} free trial ends in 3 days. After that, you'll be charged ${currencySymbol}${amount.toFixed(2)}${chargedFromClause(accountName)}. Cancel now if you don't want to continue.`;
}

export function bodyForTrialEndingReminder1d(
    merchant: string,
    currencySymbol: string,
    amount: number,
    accountName?: string | null,
): string {
    return `⏰ Last chance: ${merchant} converts from free trial to ${currencySymbol}${amount.toFixed(2)}${chargedFromClause(accountName)} tomorrow. Cancel today if you're not keeping it.`;
}

/**
 * Schedule a notification 48 hours before the next_billing_date.
 * If the trigger date is in the past, skip scheduling.
 */
export async function scheduleSubscriptionReminder(
    subscriptionId: string,
    merchant: string,
    amount: number,
    nextBillingDate: string,
    currencySymbol: string = '$',
    accountName?: string | null,
): Promise<void> {
    try {
        const hasPermission = await areNotificationsEnabled();
        if (!hasPermission) {
            if (__DEV__) console.log('[SubNotify] Notifications not permitted, skipping.');
            return;
        }

        // Cancel any existing notification for this subscription first
        await cancelSubscriptionReminder(subscriptionId);

        const { sound, channelId } = await reminderSound('subscriptionDue');

        // Calculate triggers
        const billingDate = new Date(nextBillingDate);
        const trigger48h = new Date(billingDate.getTime() - (48 * 60 * 60 * 1000));
        const trigger24h = new Date(billingDate.getTime() - (24 * 60 * 60 * 1000));
        const now = new Date();

        // Schedule 48h reminder
        if (trigger48h > now) {
            await Notifications.scheduleNotificationAsync({
                identifier: getNotificationId(subscriptionId),
                content: {
                    title: 'Stash AI',
                    body: bodyForSubscriptionReminder48h(merchant, currencySymbol, amount, accountName),
                    ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
                    sound,
                    data: { subscriptionId, merchant, amount },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    ...(channelId ? { channelId } : {}),
                    date: trigger48h,
                },
            });
            if (__DEV__) console.log(`[SubNotify] ✅ Scheduled 48h reminder for ${merchant} at ${trigger48h.toLocaleString()}`);
        }

        // Schedule 24h reminder
        if (trigger24h > now) {
            await Notifications.scheduleNotificationAsync({
                identifier: get24hNotificationId(subscriptionId),
                content: {
                    title: 'Stash AI',
                    body: bodyForSubscriptionReminder24h(merchant, currencySymbol, amount, accountName),
                    ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
                    sound,
                    data: { subscriptionId, merchant, amount },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    ...(channelId ? { channelId } : {}),
                    date: trigger24h,
                },
            });
            if (__DEV__) console.log(`[SubNotify] ✅ Scheduled 24h reminder for ${merchant} at ${trigger24h.toLocaleString()}`);
        }

        if (trigger48h <= now && trigger24h <= now) {
            if (__DEV__) console.log(`[SubNotify] Both trigger dates for ${merchant} are in the past, skipping.`);
            return;
        }
    } catch (error) {
        if (__DEV__) console.log('[SubNotify] Schedule error:', error);
    }
}

/**
 * Cancel both scheduled notifications (48h and 24h) for a specific subscription.
 */
export async function cancelSubscriptionReminder(subscriptionId: string): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(getNotificationId(subscriptionId));
        await Notifications.cancelScheduledNotificationAsync(get24hNotificationId(subscriptionId));
        if (__DEV__) console.log(`[SubNotify] Cancelled 48h + 24h reminders for subscription ${subscriptionId}`);
    } catch (error) {
        // Silently ignore if notification doesn't exist
        if (__DEV__) console.log('[SubNotify] Cancel skipped (may not exist):', error);
    }
}

/**
 * Schedule two reminders for a subscription that's currently in a free trial:
 * one 3 days before the trial ends, and a final reminder 24h before. Lets the
 * user cancel before the first paid charge instead of being silently rolled
 * into a paid plan.
 *
 * Mirrors the billing-reminder pattern (3d + 1d here vs. 48h + 24h there) so
 * both flows feel consistent. Idempotent — cancels any existing trial
 * reminders before rescheduling.
 *
 * Skipped only on user-tracked subscription rows; the Stash AI Pro row is
 * managed by RevenueCat / Apple, which already notifies the user about its
 * own trial.
 */
export async function scheduleFreeTrialEndingReminder(
    subscriptionId: string,
    merchant: string,
    amount: number,
    trialEndDate: string,
    currencySymbol: string = '$',
    accountName?: string | null,
): Promise<void> {
    try {
        const hasPermission = await areNotificationsEnabled();
        if (!hasPermission) {
            if (__DEV__) console.log('[SubNotify] Notifications not permitted, skipping trial reminder.');
            return;
        }

        // Always cancel existing trial reminders before scheduling fresh ones.
        await cancelFreeTrialEndingReminder(subscriptionId);

        const { sound, channelId } = await reminderSound('subscriptionDue');
        const endDate = new Date(trialEndDate);
        const now = new Date();
        const trigger3d = new Date(endDate.getTime() - (3 * 24 * 60 * 60 * 1000));
        const trigger1d = new Date(endDate.getTime() - (24 * 60 * 60 * 1000));

        if (trigger3d > now) {
            await Notifications.scheduleNotificationAsync({
                identifier: getTrial3dNotificationId(subscriptionId),
                content: {
                    title: 'Stash AI',
                    body: bodyForTrialEndingReminder3d(merchant, currencySymbol, amount, accountName),
                    ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
                    sound,
                    data: { subscriptionId, merchant, amount, kind: 'trial_end_3d' },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    ...(channelId ? { channelId } : {}),
                    date: trigger3d,
                },
            });
            if (__DEV__) console.log(`[SubNotify] ✅ Scheduled 3d trial-end reminder for ${merchant} at ${trigger3d.toLocaleString()}`);
        }

        if (trigger1d > now) {
            await Notifications.scheduleNotificationAsync({
                identifier: getTrial1dNotificationId(subscriptionId),
                content: {
                    title: 'Stash AI',
                    body: bodyForTrialEndingReminder1d(merchant, currencySymbol, amount, accountName),
                    ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
                    sound,
                    data: { subscriptionId, merchant, amount, kind: 'trial_end_1d' },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    ...(channelId ? { channelId } : {}),
                    date: trigger1d,
                },
            });
            if (__DEV__) console.log(`[SubNotify] ✅ Scheduled 1d trial-end reminder for ${merchant} at ${trigger1d.toLocaleString()}`);
        }

        if (trigger3d <= now && trigger1d <= now) {
            if (__DEV__) console.log(`[SubNotify] Trial-end triggers for ${merchant} are in the past, skipping.`);
        }
    } catch (error) {
        if (__DEV__) console.log('[SubNotify] Trial reminder schedule error:', error);
    }
}

/**
 * Cancel both trial-ending reminders (3d + 1d) for a subscription.
 * Call when the user toggles trial off, edits the trial date, or removes the
 * subscription entirely.
 */
export async function cancelFreeTrialEndingReminder(subscriptionId: string): Promise<void> {
    try {
        await Notifications.cancelScheduledNotificationAsync(getTrial3dNotificationId(subscriptionId));
        await Notifications.cancelScheduledNotificationAsync(getTrial1dNotificationId(subscriptionId));
        if (__DEV__) console.log(`[SubNotify] Cancelled 3d + 1d trial-end reminders for subscription ${subscriptionId}`);
    } catch (error) {
        if (__DEV__) console.log('[SubNotify] Trial cancel skipped (may not exist):', error);
    }
}

/**
 * Schedule reminders for ALL active subscriptions.
 * Call this on app startup or after any bulk changes.
 */
export async function scheduleAllSubscriptionReminders(currencySymbol: string = '$'): Promise<void> {
    try {
        const hasPermission = await areNotificationsEnabled();
        if (!hasPermission) return;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data: subs } = await supabase
            .from('subscriptions')
            .select('id, merchant, amount, next_billing_date, source_account:bank_accounts!source_bank_account_id(account_name, card_name)')
            .eq('user_id', user.id)
            .eq('is_active', true);

        if (!subs || subs.length === 0) return;

        for (const sub of subs) {
            const accountName = shortAccountName(unwrapEmbeddedAccount(
                (sub as { source_account?: unknown }).source_account,
            ));
            await scheduleSubscriptionReminder(
                sub.id,
                sub.merchant,
                Number(sub.amount),
                sub.next_billing_date,
                currencySymbol,
                accountName,
            );
        }

        if (__DEV__) console.log(`[SubNotify] Scheduled reminders for ${subs.length} subscriptions`);
    } catch (error) {
        if (__DEV__) console.log('[SubNotify] Bulk schedule error:', error);
    }
}
