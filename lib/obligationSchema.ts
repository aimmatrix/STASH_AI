import { DEFAULT_OBLIGATION_LEAD_DAYS, normalizeLeadDays } from './obligationNotifications';

export const OBLIGATIONS_LIST_SELECT_BASE = `
    id, user_id, name, total_amount, currency_code, frequency,
    next_due_date, is_active, associated_pot_id, created_at,
    pots:associated_pot_id ( name, amount_locked )
`;

export const OBLIGATIONS_LIST_SELECT_WITH_REMINDERS = `
    id, user_id, name, total_amount, currency_code, frequency,
    next_due_date, is_active, reminders_enabled, reminder_lead_days,
    associated_pot_id, created_at,
    pots:associated_pot_id ( name, amount_locked )
`;

let reminderColumnsAvailable: boolean | null = null;

export function obligationsRemindersPersisted(): boolean {
    return reminderColumnsAvailable !== false;
}

export function markObligationReminderColumnsAvailable(available: boolean): void {
    reminderColumnsAvailable = available;
}

export function isMissingObligationReminderColumnsError(error: unknown): boolean {
    const msg = String((error as { message?: string })?.message ?? error ?? '');
    return (
        /reminders_enabled|reminder_lead_days/.test(msg)
        && /does not exist|Could not find|column/.test(msg)
    );
}

export function mapObligationRow(r: Record<string, unknown>) {
    return {
        id: String(r.id),
        user_id: String(r.user_id),
        name: String(r.name),
        total_amount: Number(r.total_amount),
        currency_code: String(r.currency_code),
        frequency: r.frequency as 'weekly' | 'monthly' | 'quarterly' | 'semi_annual' | 'yearly',
        next_due_date: String(r.next_due_date),
        is_active: Boolean(r.is_active),
        reminders_enabled: r.reminders_enabled == null ? true : Boolean(r.reminders_enabled),
        reminder_lead_days: normalizeLeadDays(
            Array.isArray(r.reminder_lead_days) ? (r.reminder_lead_days as number[]) : undefined,
        ),
        associated_pot_id: r.associated_pot_id != null ? String(r.associated_pot_id) : null,
        created_at: String(r.created_at),
        pot_name: (r.pots as { name?: string } | null)?.name ?? null,
        pot_amount_locked: (r.pots as { amount_locked?: number } | null)?.amount_locked != null
            ? Number((r.pots as { amount_locked?: number }).amount_locked)
            : null,
    };
}

export function defaultReminderLeadDays(): number[] {
    return [...DEFAULT_OBLIGATION_LEAD_DAYS];
}
