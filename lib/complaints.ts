/**
 * lib/complaints.ts — PURE deterministic core for the AI Complaint Assistant.
 *
 * TRUST RULE: rights, deadlines, and escalation paths come from HERE (unit-tested).
 * The LLM only drafts letter prose; it never invents regulators or statutory deadlines.
 *
 * No Date.now() / new Date() inside pure functions — callers pass `now` as ISO strings.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export type ComplaintIssueType =
    | 'unauthorized_charge'
    | 'double_charge'
    | 'subscription_cancellation'
    | 'unfair_fee'
    | 'poor_service'
    | 'billing_error'
    | 'refund_refused'
    | 'other';

export type ComplaintStatus =
    | 'draft'
    | 'sent'
    | 'awaiting_response'
    | 'resolved'
    | 'escalated';

export interface ComplaintIssue {
    type: ComplaintIssueType;
    label: string;
    promptHint: string;
}

export interface RightsInfo {
    rightsSummary: string;
    escalation: string;
    responseDeadlineDays: number | null;
    regulator: string | null;
}

// ─── Issue Catalog ────────────────────────────────────────────────────────────

export const COMPLAINT_ISSUES: ComplaintIssue[] = [
    {
        type: 'unauthorized_charge',
        label: 'Unauthorised charge',
        promptHint: 'A payment was taken without your permission or knowledge.',
    },
    {
        type: 'double_charge',
        label: 'Charged twice',
        promptHint: 'You were charged more than once for the same purchase.',
    },
    {
        type: 'subscription_cancellation',
        label: "Couldn't cancel a subscription",
        promptHint: 'You tried to cancel but were still charged, or cancellation was made difficult.',
    },
    {
        type: 'unfair_fee',
        label: 'Unfair fee',
        promptHint: 'You were charged a fee you believe is unreasonable or was not clearly disclosed.',
    },
    {
        type: 'poor_service',
        label: 'Poor service',
        promptHint: 'You received service that fell significantly below the standard you paid for.',
    },
    {
        type: 'billing_error',
        label: 'Billing error',
        promptHint: 'The amount charged does not match what was agreed or shown at checkout.',
    },
    {
        type: 'refund_refused',
        label: 'Refund refused',
        promptHint: 'You requested a refund you believe you are entitled to but were denied.',
    },
    {
        type: 'other',
        label: 'Something else',
        promptHint: 'Describe your issue and what outcome you are looking for.',
    },
];

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * UK statutory window: a regulated firm has 8 weeks (56 days) to resolve a
 * complaint before the consumer can escalate to the Financial Ombudsman Service.
 */
export const FOS_DEADLINE_DAYS = 56;

// ─── UK region detection ──────────────────────────────────────────────────────

const UK_REGION_PATTERNS = [
    'uk',
    'gb',
    'united kingdom',
    'england',
    'scotland',
    'wales',
    'northern ireland',
];

function isUKRegion(region: string): boolean {
    const normalised = region.trim().toLowerCase();
    return UK_REGION_PATTERNS.some((p) => normalised === p || normalised.includes(p));
}

// ─── Per-issue rights summaries ───────────────────────────────────────────────

function ukRightsSummary(issueType: ComplaintIssueType): string {
    switch (issueType) {
        case 'unauthorized_charge':
            return (
                'You have the right to a refund of any unauthorised payment taken from your account. ' +
                'The firm must investigate and, if the payment was not authorised by you, restore your funds promptly. ' +
                'Keep any evidence of the unexpected charge.'
            );
        case 'double_charge':
            return (
                'You have the right to have duplicate charges corrected and the excess amount returned to you. ' +
                'The firm is obliged to investigate billing errors and issue a refund for any overcharge. ' +
                'Provide any receipts or statements showing the duplicate transaction.'
            );
        case 'subscription_cancellation':
            return (
                'You have the right to cancel a subscription and to not be charged after a valid cancellation has been made. ' +
                'If you followed the firm\'s stated cancellation process, any charges taken after that point may be recoverable. ' +
                'Keep a record of your cancellation confirmation or any correspondence.'
            );
        case 'unfair_fee':
            return (
                'You have the right to challenge fees that were not clearly disclosed or that appear disproportionate. ' +
                'You may request a full written breakdown of any fee charged and the contractual basis for it. ' +
                'If the fee was not disclosed in the terms you agreed to, you may have grounds to request a refund.'
            );
        case 'poor_service':
            return (
                'You have the right to receive the standard of service described in your contract or reasonably expected for the price paid. ' +
                'Where the firm has materially failed to deliver what was agreed, you may be entitled to a remedy such as a partial refund or repeat performance. ' +
                'Document the specific ways the service fell short.'
            );
        case 'billing_error':
            return (
                'You have the right to be charged only the amount agreed or displayed at the point of sale. ' +
                'The firm must correct any billing discrepancy and refund any overcharge once confirmed. ' +
                'Retain your original confirmation or receipt showing the agreed price.'
            );
        case 'refund_refused':
            return (
                'Depending on the nature of the purchase, you may have a right to a refund under the firm\'s own policy or consumer protection principles. ' +
                'If the firm has refused a refund without reasonable justification, you can escalate your complaint formally. ' +
                'Clearly state the basis on which you believe you are entitled to a refund.'
            );
        case 'other':
        default:
            return (
                'You have the right to have your complaint investigated fairly and to receive a written response from the firm. ' +
                'Keep a record of all communications and note key dates. ' +
                'If you are not satisfied with the outcome, you may have options to escalate.'
            );
    }
}

function genericRightsSummary(issueType: ComplaintIssueType): string {
    switch (issueType) {
        case 'unauthorized_charge':
            return (
                'You have the right to dispute any payment taken without your authorisation and to request a refund. ' +
                'Contact the firm in writing and keep a record of your complaint and any evidence of the charge.'
            );
        case 'double_charge':
            return (
                'You have the right to request correction of a duplicate charge and to receive a refund of the excess amount. ' +
                'Provide the firm with evidence of both transactions.'
            );
        case 'subscription_cancellation':
            return (
                'You have the right to cancel a subscription and should not be charged after following the firm\'s cancellation process. ' +
                'Keep a record of your cancellation request and any confirmation you received.'
            );
        case 'unfair_fee':
            return (
                'You may request a written explanation of any fee charged and the basis for it. ' +
                'If the fee was not disclosed at the time you entered the agreement, you may have grounds to dispute it.'
            );
        case 'poor_service':
            return (
                'You have the right to receive the level of service you paid for. ' +
                'Document the specific shortfalls and the impact on you when raising your complaint.'
            );
        case 'billing_error':
            return (
                'You have the right to be charged only the amount agreed at the point of purchase. ' +
                'Provide the firm with evidence of the agreed amount and request a correction in writing.'
            );
        case 'refund_refused':
            return (
                'You may have a right to a refund depending on the firm\'s stated policy and the circumstances of your purchase. ' +
                'State clearly why you believe you are entitled to a refund and ask for the firm\'s formal position in writing.'
            );
        case 'other':
        default:
            return (
                'You have the right to have your complaint investigated and to receive a written response from the firm. ' +
                'Keep a record of all communications and key dates.'
            );
    }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns deterministic, region-aware rights and escalation information.
 * Conservative: no specific statute numbers; generic enough to be accurate.
 */
export function getRightsInfo(issueType: ComplaintIssueType, region: string): RightsInfo {
    if (isUKRegion(region)) {
        return {
            rightsSummary: ukRightsSummary(issueType),
            escalation:
                'If the firm does not resolve your complaint within 8 weeks, or you are unhappy with their final response, ' +
                'you can refer it free of charge to the Financial Ombudsman Service.',
            responseDeadlineDays: FOS_DEADLINE_DAYS,
            regulator: 'the Financial Ombudsman Service (FOS)',
        };
    }

    return {
        rightsSummary: genericRightsSummary(issueType),
        escalation:
            'Keep a written record. If the firm does not resolve your complaint in a reasonable time, ' +
            'ask for its final response and escalate to the relevant financial regulator or ombudsman in your country.',
        responseDeadlineDays: null,
        regulator: null,
    };
}

/**
 * Returns true when the complaint is ready to be escalated to the regulator.
 * Only possible when: status is 'sent' or 'awaiting_response', the region has
 * a statutory deadline, and that deadline has passed.
 */
export function canEscalate(
    status: ComplaintStatus,
    sentAtISO: string | null,
    nowISO: string,
    region: string,
): boolean {
    if (status !== 'sent' && status !== 'awaiting_response') return false;
    const days = daysUntilEscalation(sentAtISO, nowISO, region);
    if (days === null) return false;
    return days <= 0;
}

/**
 * Returns the number of days remaining before the user can escalate,
 * or null if there is no applicable deadline (non-UK region, no sentAt, etc.).
 * A negative value means the deadline has already passed.
 */
export function daysUntilEscalation(
    sentAtISO: string | null,
    nowISO: string,
    region: string,
): number | null {
    const { responseDeadlineDays } = getRightsInfo('other', region);
    if (responseDeadlineDays === null) return null;
    if (!sentAtISO) return null;

    const sentMs = new Date(sentAtISO).getTime();
    const nowMs = new Date(nowISO).getTime();
    const elapsedDays = Math.floor((nowMs - sentMs) / 86_400_000);
    return responseDeadlineDays - elapsedDays;
}

/**
 * Returns the legal next statuses for a given current status.
 * Used by the tracker UI to populate the status-change control.
 */
export function nextStatuses(status: ComplaintStatus): ComplaintStatus[] {
    switch (status) {
        case 'draft':
            return ['sent'];
        case 'sent':
            return ['awaiting_response', 'resolved'];
        case 'awaiting_response':
            return ['resolved', 'escalated'];
        case 'escalated':
            return ['resolved'];
        case 'resolved':
            return [];
    }
}

/**
 * Validates user input before triggering an AI draft.
 * Returns { ok: true } or { ok: false, error: string }.
 */
export function validateComplaintInput(i: {
    issueType: string;
    description: string;
}): { ok: boolean; error?: string } {
    const knownTypes: ComplaintIssueType[] = COMPLAINT_ISSUES.map((c) => c.type);
    if (!knownTypes.includes(i.issueType as ComplaintIssueType)) {
        return { ok: false, error: 'Add a bit more detail so I can draft a strong complaint.' };
    }
    if (i.description.trim().length < 10) {
        return { ok: false, error: 'Add a bit more detail so I can draft a strong complaint.' };
    }
    return { ok: true };
}

/**
 * Normalise a user- or AI-supplied date into a Postgres-safe `YYYY-MM-DD`
 * string, or `null` when it can't be confidently parsed.
 *
 * Postgres `date` columns reject ambiguous free text: "23/06/2026" is read as
 * month 23 and raises 22008 "date/time field value out of range". The complaint
 * composer now uses a calendar picker (which always yields ISO), but this guard
 * ensures no caller — including AI-prefilled cards — can ever push an invalid
 * string into `complaints.date_of_issue`.
 *
 * Accepts ISO `YYYY-MM-DD` (with an optional time suffix that is discarded) and
 * UK day-first `DD/MM/YYYY` or `DD-MM-YYYY`; anything else falls back to a
 * best-effort Date parse, then to `null`. Deterministic — depends only on its
 * argument — and never throws.
 */
export function toIsoDateOnly(value: string | null | undefined): string | null {
    if (value == null) return null;
    const s = String(value).trim();
    if (s === '') return null;

    const pad = (n: number): string => String(n).padStart(2, '0');
    const isValidYmd = (y: number, m: number, d: number): boolean => {
        if (m < 1 || m > 12 || d < 1 || d > 31) return false;
        const probe = new Date(y, m - 1, d);
        return probe.getFullYear() === y && probe.getMonth() === m - 1 && probe.getDate() === d;
    };

    // Already ISO (YYYY-MM-DD), tolerating a trailing time component.
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) {
        const y = Number(iso[1]); const m = Number(iso[2]); const d = Number(iso[3]);
        return isValidYmd(y, m, d) ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
    }

    // UK day-first: DD/MM/YYYY or DD-MM-YYYY (matches the old free-text placeholder).
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (dmy) {
        const d = Number(dmy[1]); const m = Number(dmy[2]); const y = Number(dmy[3]);
        return isValidYmd(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
    }

    // Best-effort parse for anything else (e.g. "23 June 2026"); local
    // components so a parsed day never shifts across the date line.
    const parsed = new Date(s);
    if (Number.isNaN(parsed.getTime())) return null;
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
}
