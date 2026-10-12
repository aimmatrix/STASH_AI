// lib/exitSurvey.ts
//
// Records a "why are you leaving?" exit-survey response from the two churn
// moments — trial/subscription cancellation and account deletion.
//
// Two sinks, both BEST-EFFORT and NON-BLOCKING. Recording a survey must never
// throw, slow, or block a destructive flow (cancellation hand-off / account
// deletion). If a sink fails, the user still leaves cleanly.
//
//   1. PostHog  — primary churn-analysis sink (lib/analytics.ts wrapper).
//   2. Supabase `exit_surveys` table — durable store for back-office analysis.
//
// Privacy: account-deletion rows are written WITHOUT a user_id (anonymous) so
// the deletion-hardening guarantee (delete_user_account RPC purges everything
// tied to the user) is honored — we keep the aggregate churn reason, never a
// pointer back to a deleted account. Trial-cancel rows keep the user_id (the
// user still exists) for cohort analysis.

import { Platform } from 'react-native';
import { Analytics } from './analytics';
import { supabase } from './supabase';

export type ExitSurveyKind = 'trial_cancel' | 'account_delete';

export interface RecordExitSurveyParams {
  kind: ExitSurveyKind;
  /** Stable reason id from exitSurveyReasons, or null when the user skipped. */
  reasonId: string | null;
  /** Optional free-text detail accompanying the reason. */
  detail?: string;
  /** Whether the viewer was a Pro subscriber at the time. */
  wasPro?: boolean;
}

/**
 * Capture an exit-survey response. Always resolves; never rejects.
 */
export async function recordExitSurvey(params: RecordExitSurveyParams): Promise<void> {
  const { kind, reasonId, detail, wasPro } = params;
  const cleanDetail = detail?.trim() ? detail.trim() : undefined;
  // PostHog wants a non-null reason for clean funnels; "skipped" marks a dismissal.
  const reasonForEvent = reasonId ?? 'skipped';

  // 1) PostHog — primary sink. The analytics wrapper already swallows errors,
  //    but guard again so a malformed call can never bubble up here. Only
  //    `has_detail` goes to PostHog; the free text goes only to (2) below.
  try {
    if (kind === 'trial_cancel') {
      Analytics.subscriptionCancelledSurvey({
        reason: reasonForEvent,
        has_detail: !!detail?.trim(),
        was_pro: !!wasPro,
      });
    } else {
      Analytics.accountDeletionSurvey({
        reason: reasonForEvent,
        has_detail: !!detail?.trim(),
        was_pro: !!wasPro,
      });
    }
  } catch {
    // analytics must never crash a churn flow
  }

  // 2) Durable store — best-effort. Skips silently if the table is missing
  //    (e.g. migration not yet applied) or the network is unavailable.
  try {
    // account_delete is intentionally anonymous (no user_id).
    let userId: string | null = null;
    if (kind === 'trial_cancel') {
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id ?? null;
    }

    await supabase.from('exit_surveys').insert({
      user_id: userId,
      kind,
      reason: reasonId,
      detail: cleanDetail ? { text: cleanDetail } : null,
      metadata: { was_pro: !!wasPro, platform: Platform.OS },
    });
  } catch (e) {
    if (__DEV__) console.warn('[exitSurvey] durable persist failed (non-blocking):', e);
  }
}
