import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
    isMissingObligationReminderColumnsError,
    markObligationReminderColumnsAvailable,
    obligationsRemindersPersisted,
} from './obligationSchema';
import { currencyFractionDigits } from '../constants/Currencies';
import { supabase } from './supabase';
import {
    areNotificationsEnabled,
    requestNotificationPermissions,
} from './subscriptionNotifications';

export const DEFAULT_OBLIGATION_LEAD_DAYS = [7, 3, 1, 0] as const;

export const OBLIGATION_LEAD_OPTIONS: { days: number; label: string }[] = [
    { days: 7, label: '7 days before' },
    { days: 3, label: '3 days before' },
    { days: 1, label: '1 day before' },
    { days: 0, label: 'Due day' },
];

export interface ObligationReminderInput {
    id: string;
    name: string;
    total_amount: number;
    currency_code: string;
    next_due_date: string;
    is_active: boolean;
    reminders_enabled: boolean;
    reminder_lead_days: number[];
}

export function obligationReminderIdentifier(obligationId: string, leadDays: number): string {
    return `obligation_reminder_${obligationId}_${leadDays}`;
}

export function normalizeLeadDays(days: number[] | null | undefined): number[] {
    const valid = new Set<number>();
    for (const value of days ?? []) {
        if (Number.isInteger(value) && value >= 0 && value <= 30) {
            valid.add(value);
        }
    }
    if (valid.size === 0) return [...DEFAULT_OBLIGATION_LEAD_DAYS];
    return Array.from(valid).sort((a, b) => b - a);
}

/** Local 9:00 on (due date − leadDays). Returns null if trigger is in the past. */
export function computeReminderTrigger(
    dueDateIso: string,
    leadDays: number,
    now = new Date(),
): Date | null {
    const part = dueDateIso.slice(0, 10);
    const [ys, ms, ds] = part.split('-');
    const y = Number(ys);
    const m = Number(ms);
    const d = Number(ds);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;

    const trigger = new Date(y, m - 1, d, 9, 0, 0, 0);
    trigger.setDate(trigger.getDate() - leadDays);
    return trigger.getTime() > now.getTime() ? trigger : null;
}

export function titleForObligationReminder(leadDays: number): string {
    if (leadDays <= 0) return 'Bill due today';
    if (leadDays === 1) return 'Bill due tomorrow';
    return `Bill due in ${leadDays} days`;
}

function formatAmount(amount: number, currencyCode: string): string {
    const digits = currencyFractionDigits(currencyCode);
    try {
        return new Intl.NumberFormat(undefined, {
            style: 'currency',
            currency: currencyCode,
            maximumFractionDigits: amount % 1 === 0 ? 0 : digits,
        }).format(amount);
    } catch {
        return `${currencyCode} ${amount.toFixed(digits)}`;
    }
}

export function bodyForObligationReminder(
    name: string,
    totalAmount: number,
    currencyCode: string,
    leadDays: number,
): string {
    const amount = formatAmount(totalAmount, currencyCode);
    if (leadDays <= 0) return `${name} (${amount}) is due today.`;
    if (leadDays === 1) return `${name} (${amount}) is due tomorrow.`;
    return `${name} (${amount}) is due in ${leadDays} days.`;
}

export async function cancelObligationReminders(obligationId: string): Promise<void> {
    if (Platform.OS === 'web') return;

    await Promise.all(
        [...DEFAULT_OBLIGATION_LEAD_DAYS, ...Array.from({ length: 31 }, (_, i) => i)].map(async (leadDays) => {
            try {
                await Notifications.cancelScheduledNotificationAsync(
                    obligationReminderIdentifier(obligationId, leadDays),
                );
            } catch {
                // Notification may not exist.
            }
        }),
    );
}

export async function scheduleObligationReminders(
    obligation: ObligationReminderInput,
): Promise<void> {
    if (Platform.OS === 'web') return;

    await cancelObligationReminders(obligation.id);

    if (!obligation.is_active || !obligation.reminders_enabled) return;

    const hasPermission = await areNotificationsEnabled();
    if (!hasPermission) return;

    const leadDays = normalizeLeadDays(obligation.reminder_lead_days);
    const now = new Date();

    for (const lead of leadDays) {
        const triggerDate = computeReminderTrigger(obligation.next_due_date, lead, now);
        if (!triggerDate) continue;

        await Notifications.scheduleNotificationAsync({
            identifier: obligationReminderIdentifier(obligation.id, lead),
            content: {
                title: titleForObligationReminder(lead),
                body: bodyForObligationReminder(
                    obligation.name,
                    obligation.total_amount,
                    obligation.currency_code,
                    lead,
                ),
                ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
                sound: 'default',
                data: {
                    type: 'obligation_due',
                    obligationId: obligation.id,
                    leadDays: lead,
                },
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: triggerDate,
            },
        });
    }
}

/** Call when the user turns reminders on in the editor. */
export async function ensureNotificationPermissionForObligations(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    return requestNotificationPermissions();
}

export async function scheduleAllObligationReminders(): Promise<void> {
    if (Platform.OS === 'web') return;

    const hasPermission = await areNotificationsEnabled();
    if (!hasPermission) return;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const baseSelect = 'id, name, total_amount, currency_code, next_due_date, is_active';
    const fullSelect = `${baseSelect}, reminders_enabled, reminder_lead_days`;

    let rows: Array<Record<string, unknown>> | null = null;

    if (obligationsRemindersPersisted() !== false) {
        const withReminders = await supabase
            .from('obligations')
            .select(fullSelect)
            .eq('user_id', user.id)
            .eq('is_active', true)
            .eq('reminders_enabled', true);

        if (withReminders.error && isMissingObligationReminderColumnsError(withReminders.error)) {
            markObligationReminderColumnsAvailable(false);
        } else if (withReminders.error) {
            if (__DEV__) console.log('[ObligationNotify] fetch failed:', withReminders.error.message);
            return;
        } else {
            markObligationReminderColumnsAvailable(true);
            rows = withReminders.data as Array<Record<string, unknown>>;
        }
    }

    if (!rows) {
        const fallback = await supabase
            .from('obligations')
            .select(baseSelect)
            .eq('user_id', user.id)
            .eq('is_active', true);

        if (fallback.error) {
            if (__DEV__) console.log('[ObligationNotify] fetch failed:', fallback.error.message);
            return;
        }
        rows = fallback.data as Array<Record<string, unknown>>;
    }

    for (const row of rows ?? []) {
        await scheduleObligationReminders({
            id: String(row.id),
            name: String(row.name),
            total_amount: Number(row.total_amount),
            currency_code: String(row.currency_code ?? 'GBP'),
            next_due_date: String(row.next_due_date),
            is_active: Boolean(row.is_active),
            reminders_enabled: row.reminders_enabled == null ? true : Boolean(row.reminders_enabled),
            reminder_lead_days: normalizeLeadDays(
                Array.isArray(row.reminder_lead_days)
                    ? (row.reminder_lead_days as number[])
                    : undefined,
            ),
        });
    }

    if (__DEV__) console.log(`[ObligationNotify] Scheduled reminders for ${rows?.length ?? 0} bills`);
}
