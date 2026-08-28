// lib/retentionGrant.ts
//
// Client wrapper for the one-shot retention Pro extension
// (grant_retention_extension RPC — see the retention_grant migration).
//
// Contract mirrors lib/exitSurvey.ts: NEVER throws — a failed grant must never
// strand the user inside the cancellation flow. The server is the sole
// authority on eligibility (one grant per user EVER, atomic-claim in the RPC's
// UPDATE ... WHERE retention_granted_at IS NULL); nothing client-side gates it.
//
// On success the server has pushed profiles.subscription_current_period_end
// forward, which readServerGrantedProWindow() already honours — so the only
// client work is dropping the 60s server-grant cache. The CALLER must then
// refreshProStatus() (React context) so the UI reflects the new window.

import { supabase } from './supabase';
import { invalidateServerGrantCache } from './serverGrant';

export type RetentionGrantStatus =
  | 'granted'
  | 'already_granted'
  | 'already_covered'
  | 'error';

export interface RetentionGrantResult {
  status: RetentionGrantStatus;
  /** ISO timestamp Pro now runs to (granted / already_covered), else null. */
  until: string | null;
}

/** Ask the server for the one-time retention extension. Always resolves. */
export async function requestRetentionExtension(reason: string | null): Promise<RetentionGrantResult> {
  try {
    const { data, error } = await supabase.rpc('grant_retention_extension', {
      p_reason: reason ?? 'skipped',
    });
    if (error) {
      if (__DEV__) console.warn('[retentionGrant] rpc failed:', error.message);
      return { status: 'error', until: null };
    }

    const row = (Array.isArray(data) ? data[0] : data) as
      | { ok?: boolean; status?: string; until?: string | null }
      | null;
    const status = row?.status;

    if (status === 'granted') {
      // The profiles window just moved — drop the cached read so the next
      // entitlement check sees it instead of the stale 60s value.
      invalidateServerGrantCache();
      return { status: 'granted', until: row?.until ?? null };
    }
    if (status === 'already_granted') return { status: 'already_granted', until: null };
    if (status === 'already_covered') return { status: 'already_covered', until: row?.until ?? null };

    if (__DEV__) console.warn('[retentionGrant] unexpected rpc result:', JSON.stringify(row));
    return { status: 'error', until: null };
  } catch (e) {
    if (__DEV__) console.warn('[retentionGrant] rpc threw (non-blocking):', e);
    return { status: 'error', until: null };
  }
}
