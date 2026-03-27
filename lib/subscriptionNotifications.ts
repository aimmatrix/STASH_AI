import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Configure notification handler (shows notification while app is in foreground)
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

/**
 * Request notification permissions.
 * Returns true if granted, false otherwise.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;

    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
}

/**
 * Check if notification permissions are currently granted.
 */
export async function areNotificationsEnabled(): Promise<boolean> {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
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

/**
 * Schedule a notification 48 hours before the next_billing_date.
 * If the trigger date is in the past, skip scheduling.
 */
export async function scheduleSubscriptionReminder(
    subscriptionId: string,
    merchant: string,
    amount: number,
    nextBillingDate: string,
    currencySymbol: string = '$'
): Promise<void> {
    try {
        const hasPermission = await areNotificationsEnabled();
        if (!hasPermission) {
            if (__DEV__) console.log('[SubNotify] Notifications not permitted, skipping.');
            return;
        }

        // Cancel any existing notification for this subscription first
        await cancelSubscriptionReminder(subscriptionId);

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
                    title: '📅 Subscription in 2 days',
                    body: `${merchant} will charge ${currencySymbol}${amount.toFixed(2)} in 2 days. Check your Safe-to-Spend.`,
                    ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
                    sound: 'default',
                    data: { subscriptionId, merchant, amount },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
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
                    title: '⏰ Subscription tomorrow',
                    body: `Final reminder: ${merchant} charges ${currencySymbol}${amount.toFixed(2)} tomorrow. Make sure you're covered.`,
                    ...(Platform.OS === 'android' ? { color: '#F59E0B' } : {}),
                    sound: 'default',
                    data: { subscriptionId, merchant, amount },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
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
            .select('id, merchant, amount, next_billing_date')
            .eq('user_id', user.id)
            .eq('is_active', true);

        if (!subs || subs.length === 0) return;

        for (const sub of subs) {
            await scheduleSubscriptionReminder(
                sub.id,
                sub.merchant,
                Number(sub.amount),
                sub.next_billing_date,
                currencySymbol
            );
        }

        if (__DEV__) console.log(`[SubNotify] Scheduled reminders for ${subs.length} subscriptions`);
    } catch (error) {
        if (__DEV__) console.log('[SubNotify] Bulk schedule error:', error);
    }
}
