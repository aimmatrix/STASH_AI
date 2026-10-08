// lib/retentionGrant.ts
//
// Client wrapper for the one-shot retention Pro extension
// (grant_retention_extension RPC — see the retention_grant migration).
//
// Contract mirrors lib/exitSurvey.ts: NEVER throws — a failed grant must never
// strand the user inside the cancellation flow. The server is the sole
// authority on eligibility (2026-10-08: a verified account with a current,
// PAID production store subscription; one grant per account and per store
// subscription EVER). The client only asks first so it never shows an offer
// the server will refuse.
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
  | 'not_eligible'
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
    if (status === 'not_eligible' || status === 'verification_required') return { status: 'not_eligible', until: null };

    if (__DEV__) console.warn('[retentionGrant] unexpected rpc result:', JSON.stringify(row));
    return { status: 'error', until: null };
  } catch (e) {
    if (__DEV__) console.warn('[retentionGrant] rpc threw (non-blocking):', e);
    return { status: 'error', until: null };
  }
}

/**
 * Whether the server would honour the retention offer right now. Read-only.
 * Any failure (old server without my_retention_offer, offline) answers false:
 * hiding an offer is always safe, showing one the server refuses is not.
 */
export async function isRetentionOfferAvailable(): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('my_retention_offer');
    if (error) return false;
    const row = (Array.isArray(data) ? data[0] : data) as { status?: string } | null;
    return row?.status === 'eligible';
  } catch {
    return false;
  }
}
