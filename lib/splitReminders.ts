// lib/splitReminders.ts
//
// Chasing a participant who hasn't settled.
//
// WHY THE SHARE SHEET STILL EXISTS: most split-bill participants are not app
// users — `split_bill_participants.user_id` stays NULL until somebody claims
// the row — so there is often no device to push to. WhatsApp/SMS from the
// creator's own phone is the channel that reaches those people. The daily
// cron (`notify-split-reminder`) additionally pushes (a) claimed debtors who
// do have a token and (b) the creator, using the same 3/7/cap-3 cadence as
// the badge below. See supabase/functions/_shared/splitReminderLogic.ts.
//
// NOT A SECOND SOURCE OF TRUTH: the outstanding figure comes from
// `remainingOwedLocal` and is rendered by `formatSplitAmountIsolated`, exactly
// as both split-bill screens do. Partial payments live in `split_payments`, so
// `amount_owed` on its own is the WRONG number and is never used here.
//
// SCHEMA CAVEAT: `last_reminded_at` / `reminder_count` are not in production
// yet, and `hooks/useSplitBills.ts` selects participants with an explicit
// column list, so today both arrive as `undefined`. Every read below treats
// undefined/null as "never reminded, count 0", which degrades to: the chase
// clock is measured from the bill's `created_at` and the cap never engages.
// That is the intended fallback, not a bug.

import { buildInviteUrl } from './inviteLinks';
import { fillTokens, translateUiString } from './i18n/translationStore';
import {
    formatSplitAmountIsolated,
    remainingOwedLocal,
    type SplitBill,
    type SplitBillParticipant,
} from './splitBill';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days from bill creation before the first chase is considered overdue. */
export const FIRST_REMINDER_AFTER_DAYS = 3;
/** Days between chases once at least one reminder has gone out. */
export const REPEAT_REMINDER_AFTER_DAYS = 7;
/**
 * After three reminders we stop *highlighting* the row. The button itself is
 * never capped — see `canSendReminder`.
 */
export const MAX_REMINDERS = 3;

/** Only the bill fields this module reads — keeps the pure helpers testable. */
export type ReminderBill = Pick<SplitBill, 'status' | 'created_at' | 'title' | 'currency' | 'invite_code'>;

/**
 * How many reminders have been sent. Tolerates the column being absent
 * (`undefined`), NULL, or a non-numeric value: all mean zero.
 */
export function reminderCount(p: Pick<SplitBillParticipant, 'reminder_count'>): number {
    const n = Number(p.reminder_count ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * `last_reminded_at` as epoch ms, or null when no reminder has been sent (the
 * column is missing, NULL, or holds an unparseable value).
 */
export function lastRemindedAtMs(p: Pick<SplitBillParticipant, 'last_reminded_at'>): number | null {
    const raw = p.last_reminded_at;
    if (!raw) return null;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : null;
}

/**
 * Is there still money outstanding on this row?
 *
 * `status !== 'paid'` alone is not enough (a row can be part-paid and still
 * open) and `remainingOwedLocal > 0` alone is not enough (a row marked paid in
 * cash can carry a stale remainder), so both must hold.
 */
export function isUnsettled(p: SplitBillParticipant): boolean {
    return p.status !== 'paid' && remainingOwedLocal(p) > 0;
}

/**
 * They say they've paid (a screenshot or "I've paid") and it's waiting on the
 * organiser's Confirm. The next move is the organiser's, so there is nobody
 * to chase: a reminder here would ask them to pay money they say they sent.
 */
function awaitsCreditor(p: SplitBillParticipant): boolean {
    return p.proof_status === 'submitted';
}

/**
 * Should the UI HIGHLIGHT this participant as overdue a chase?
 *
 * This governs the badge only. It does NOT gate the button — the creator is an
 * adult and may chase whenever they like, cap or no cap.
 *
 * `now` is injected so this stays pure and boundary-testable; never call
 * Date.now() in here.
 */
export function isChaseDue(input: {
    participant: SplitBillParticipant;
    bill: ReminderBill;
    now: number;
}): boolean {
    const { participant: p, bill, now } = input;

    if (p.is_self) return false;
    if (bill.status !== 'open') return false;
    // A participant who DECLINED has said the bill isn't theirs. Chasing them
    // anyway is the wrong social default, and the bill screen already hides
    // every other action for declined rows — the two screens must agree.
    if (p.status === 'declined') return false;
    if (awaitsCreditor(p)) return false;
    if (!isUnsettled(p)) return false;
    if (reminderCount(p) >= MAX_REMINDERS) return false;

    const lastReminded = lastRemindedAtMs(p);
    if (lastReminded !== null) {
        return now - lastReminded >= REPEAT_REMINDER_AFTER_DAYS * DAY_MS;
    }

    // No reminder yet: the clock runs from when the bill was raised. An
    // unparseable created_at leaves us with no anchor — say "not due" rather
    // than flag every row on a data glitch.
    const created = Date.parse(bill.created_at);
    if (!Number.isFinite(created)) return false;
    return now - created >= FIRST_REMINDER_AFTER_DAYS * DAY_MS;
}

/**
 * Can the creator send a reminder at all? Unlike `isChaseDue` this has no
 * timing and no cap: any unsettled, non-self, non-declined row on an open bill
 * qualifies, however many reminders have already gone out.
 */
export function canSendReminder(input: {
    participant: SplitBillParticipant;
    bill: ReminderBill;
    isCreator: boolean;
}): boolean {
    const { participant: p, bill, isCreator } = input;
    if (!isCreator) return false;
    if (p.is_self) return false;
    if (bill.status !== 'open') return false;
    if (p.status === 'declined') return false; // see isChaseDue
    if (awaitsCreditor(p)) return false;
    return isUnsettled(p);
}

/**
 * The outstanding figure for this row, already formatted.
 *
 * `remainingOwedLocal` is denominated in the PAYER's currency, so it is
 * formatted with `currency_code` (falling back to the bill currency for rows
 * that never accepted) — the same pairing both split screens use. Never
 * toFixed money, never hand-concatenate a symbol.
 */
export function formatOutstanding(p: SplitBillParticipant, bill: Pick<ReminderBill, 'currency'>): string {
    return formatSplitAmountIsolated(remainingOwedLocal(p), p.currency_code || bill.currency);
}

/**
 * The share-sheet body.
 *
 * One translatable sentence with {tokens} rather than a template literal: the
 * app translates by matching the exact English source string, so a literal
 * would ship untranslated. Tokens also keep word order correct in languages
 * that don't put the name first.
 *
 * `buildShareMessage` in lib/inviteLinks.ts was NOT reused: it composes a
 * "Join my split bill" INVITE — no name, no amount, and the wrong framing for
 * somebody already on the bill. `buildInviteUrl` (the part that matters) is
 * reused verbatim.
 *
 * `displayName` is passed in rather than read off the row: both screens have
 * already resolved nickname → profile → contact_name, and re-deriving it here
 * would be a second source of truth.
 */
export function buildReminderMessage(input: {
    participant: SplitBillParticipant;
    bill: ReminderBill;
    displayName: string;
}): string {
    const { participant: p, bill, displayName } = input;
    const name = displayName.trim() || p.contact_name;
    return fillTokens(
        translateUiString(
            'Hi {name} — a quick reminder about {title}: {amount} is still outstanding. You can settle up here: {link}',
        ),
        {
            '{name}': name,
            '{title}': bill.title,
            '{amount}': formatOutstanding(p, bill),
            '{link}': buildInviteUrl('split', bill.invite_code),
        },
    );
}
