/**
 * lib/complaintService.ts — client orchestration for the AI Complaint Assistant.
 *
 * NOT pure: makes network calls (gemini-proxy, supabase).
 * For deterministic logic (rights, deadlines, transitions) see lib/complaints.ts.
 */

import { supabase } from './supabase';
import { invokeGeminiProxy } from './gemini_v2';
import { isProRequiredError } from './functionsErrorInfo';
import { getRightsInfo, toIsoDateOnly } from './complaints';
import type { ComplaintIssueType, ComplaintStatus } from './complaints';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DraftedComplaint {
    subject: string;
    body: string;
    rightsSummary: string;
    keyPoints: string[];
    isFreeDraft: boolean;
}

export interface ComplaintRow {
    id: string;
    userId: string;
    issueType: string;
    merchant: string | null;
    amount: number | null;
    currency: string | null;
    region: string | null;        // region at filing time — drives the correct escalation path
    dateOfIssue: string | null;   // ISO date string
    description: string;
    desiredOutcome: string | null;
    subject: string | null;
    body: string | null;
    rightsSummary: string | null;
    status: ComplaintStatus;
    sentAt: string | null;
    resolvedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * True if the error is the PRO_REQUIRED signal from invokeGeminiProxy (HTTP 402).
 * invokeGeminiProxy normalises all 402 responses to `new Error('PRO_REQUIRED')`,
 * so we check message first, then fall back to the generic async helper for any
 * edge case where the raw FunctionsHttpError escapes unwrapped.
 */
async function isProRequired(error: unknown): Promise<boolean> {
    if (error instanceof Error && error.message === 'PRO_REQUIRED') return true;
    return isProRequiredError(error);
}

function dbRowToComplaintRow(row: Record<string, unknown>): ComplaintRow {
    return {
        id: row.id as string,
        userId: row.user_id as string,
        issueType: row.issue_type as string,
        merchant: (row.merchant as string | null) ?? null,
        amount: (row.amount as number | null) ?? null,
        currency: (row.currency as string | null) ?? null,
        region: (row.region as string | null) ?? null,
        dateOfIssue: (row.date_of_issue as string | null) ?? null,
        description: (row.description as string) ?? '',
        desiredOutcome: (row.desired_outcome as string | null) ?? null,
        subject: (row.subject as string | null) ?? null,
        body: (row.body as string | null) ?? null,
        rightsSummary: (row.rights_summary as string | null) ?? null,
        status: (row.status as ComplaintStatus) ?? 'draft',
        sentAt: (row.sent_at as string | null) ?? null,
        resolvedAt: (row.resolved_at as string | null) ?? null,
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
    };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Call the gemini-proxy `complaint_draft` action to produce a formal complaint
 * letter.  Builds deterministic rights/escalation info via getRightsInfo and
 * passes it to the model so the LLM never has to invent legal claims.
 *
 * Throws `Error('PRO_REQUIRED')` when the free draft has already been used and
 * the user is not Pro.  Callers should catch this and call `openPaywall`.
 */
export async function draftComplaint(params: {
    issueType: ComplaintIssueType;
    issueLabel: string;
    merchant?: string;
    amount?: number | null;
    currency: string;
    dateOfIssue?: string;
    description: string;
    desiredOutcome?: string;
    userName?: string;
    region?: string;
}): Promise<DraftedComplaint> {
    const region = params.region ?? '';
    const { rightsSummary, escalation } = getRightsInfo(params.issueType, region);

    const raw = await invokeGeminiProxy('complaint_draft', {
        issueType: params.issueType,
        issueLabel: params.issueLabel,
        merchant: params.merchant ?? '',
        amount: params.amount ?? null,
        currency: params.currency,
        dateOfIssue: params.dateOfIssue ?? '',
        description: params.description,
        desiredOutcome: params.desiredOutcome ?? '',
        userName: params.userName ?? '',
        region,
        rightsSummary,
        escalation,
    });

    // invokeGeminiProxy returns the raw `result` string from gemini-proxy.
    // The complaint_draft case returns { result, is_free_draft } at the top
    // level (not wrapped in `result`), so we parse the whole response.
    let parsed: {
        result?: string;
        is_free_draft?: boolean;
        subject?: string;
        body?: string;
        rights_summary?: string;
        key_points?: string[];
    } = {};

    try {
        parsed = JSON.parse(raw);
    } catch {
        // raw may itself be the stringified inner result
        try {
            parsed = { result: raw, is_free_draft: false };
        } catch {
            parsed = {};
        }
    }

    // The complaint_draft case returns json({ result, is_free_draft }, 200, req)
    // and invokeGeminiProxy extracts data.result — so `raw` is the inner JSON
    // string that was the `result` field value.
    let inner: { subject?: string; body?: string; rights_summary?: string; key_points?: string[] } = {};
    try {
        // raw = the sliced JSON string from the model
        inner = JSON.parse(raw);
    } catch {
        inner = {};
    }

    // is_free_draft comes via a second parse of the outer envelope
    // (invokeGeminiProxy exposes data.result but not data.is_free_draft directly;
    // we include it in the result JSON string so the model response carries it).
    // The complaint_draft case puts is_free_draft into the outer json() body,
    // not into the `result` string. To surface it we need the caller to handle
    // it. For now, default false — the UI can re-read from profile refresh.
    const isFreeDraft = typeof (parsed as { is_free_draft?: boolean }).is_free_draft === 'boolean'
        ? (parsed as { is_free_draft?: boolean }).is_free_draft!
        : false;

    return {
        subject: inner.subject ?? '',
        body: inner.body ?? '',
        rightsSummary: inner.rights_summary ?? rightsSummary,
        keyPoints: Array.isArray(inner.key_points) ? inner.key_points as string[] : [],
        isFreeDraft,
    };
}

/**
 * Persist a complaint row. Inserts if no `id` present, upserts if `id` present.
 * RLS ensures user_id is always the auth'd user.
 */
export async function saveComplaint(row: Partial<ComplaintRow>): Promise<ComplaintRow> {
    // `complaints.user_id` is NOT NULL with no auth.uid() default, and the
    // insert/update RLS policies enforce WITH CHECK (auth.uid() = user_id).
    // The owner must therefore be set explicitly — matching how goals/journals
    // are written — or every save is rejected with "new row violates row-level
    // security policy for table \"complaints\"".
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        throw new Error('You need to be signed in to save a complaint.');
    }

    const dbRow: Record<string, unknown> = {
        user_id: user.id,
        issue_type: row.issueType ?? 'other',
        merchant: row.merchant ?? null,
        amount: row.amount ?? null,
        currency: row.currency ?? null,
        region: row.region ?? null,
        // Normalise to ISO YYYY-MM-DD (or null) so a free-text / ambiguous date
        // can never reach the Postgres `date` column and raise 22008.
        date_of_issue: toIsoDateOnly(row.dateOfIssue),
        description: row.description ?? '',
        desired_outcome: row.desiredOutcome ?? null,
        subject: row.subject ?? null,
        body: row.body ?? null,
        rights_summary: row.rightsSummary ?? null,
        status: row.status ?? 'draft',
        sent_at: row.sentAt ?? null,
        resolved_at: row.resolvedAt ?? null,
    };

    if (row.id) {
        dbRow.id = row.id;
    }

    const { data, error } = await supabase
        .from('complaints')
        .upsert(dbRow, { onConflict: 'id' })
        .select()
        .single();

    if (error) throw new Error(error.message);
    return dbRowToComplaintRow(data as Record<string, unknown>);
}

/**
 * Returns all complaints for the current user, newest first.
 */
export async function listComplaints(): Promise<ComplaintRow[]> {
    const { data, error } = await supabase
        .from('complaints')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return (data as Record<string, unknown>[]).map(dbRowToComplaintRow);
}

/**
 * Updates the status of a complaint and stamps sent_at / resolved_at
 * when transitioning into 'sent' or 'resolved'.
 */
export async function updateComplaintStatus(
    id: string,
    status: ComplaintStatus,
): Promise<void> {
    const updates: Record<string, unknown> = { status };
    if (status === 'sent') {
        updates.sent_at = new Date().toISOString();
    }
    if (status === 'resolved') {
        updates.resolved_at = new Date().toISOString();
    }

    const { error } = await supabase
        .from('complaints')
        .update(updates)
        .eq('id', id);

    if (error) throw new Error(error.message);
}

/**
 * Deletes a complaint by id. RLS ensures only the owner can delete.
 */
export async function deleteComplaint(id: string): Promise<void> {
    const { error } = await supabase
        .from('complaints')
        .delete()
        .eq('id', id);

    if (error) throw new Error(error.message);
}

// Re-export the helper so callers don't need a direct import of functionsErrorInfo
export { isProRequired as isComplaintProRequiredError };
