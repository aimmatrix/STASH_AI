// promo-end-reconcile — RC-checked revert for the "all Pro, free" Aug 2026 promo.
//
// At promo end (2026-10-01 00:00 UTC — extended twice from the original
// 2026-08-15), every promo-granted profile goes back to
// its pre-promo state UNLESS RevenueCat says the user genuinely holds the
// entitlement — RevenueCat is the source of truth, never profiles.is_pro.
//
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
//   Body: { "dry_run": true }  → probe + report, write nothing (runnable early)
//         { "limit": 40 }      → max users probed this invocation (default 40)
//
// Scheduled via pg_cron every 10 min through the early hours of promo-end day;
// each
// run works a batch and marks progress on promo_aug2026_snapshot, so the fleet
// of runs converges and later runs become cheap no-ops. The blunt nightly
// reconcile-stale-pro job (Aug 17, grace interval) remains the fallback for
// anything left unresolved.
//
// Three-way RC verdict, and the fail-safe direction matters:
//   active     → user keeps Pro; row healed to RC truth (period end from RC,
//                promo marker cleared back to the pre-promo referral value).
//   not_active → definitive 200-with-no-active-entitlement → restore snapshot.
//                Mid-promo signups were snapshotted AFTER the signup trigger
//                granted them, so a promo-shaped snapshot is restored as clean
//                freemium instead of verbatim (verbatim would keep them Pro
//                forever).
//   unknown    → RC unreachable/5xx/timeout → touch NOTHING, retry next run.
//                A transient RC outage must never demote a real subscriber.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';

// MUST match the exact timestamptz stamped on profiles.referral_pro_until by
// the latest promo-extension migration (20260823120000_promo_extend_all_pro_to_sep30.sql)
// — the candidate query below matches it with strict equality, so a stale value
// here makes every run a silent zero-row no-op and the promo never ends.
const PROMO_END_ISO = '2026-10-01T00:00:00+00:00';
const RC_ENTITLEMENT_ID = 'stash_ai_pro';
const RC_TIMEOUT_MS = 6000;
const DEFAULT_BATCH = 40;

type RcVerdict =
    | { state: 'active'; effectiveEnd: string | null }
    | { state: 'not_active' }
    | { state: 'unknown' };

/**
 * Tri-state RC probe. Unlike _shared/auth.ts's gating helper (which correctly
 * fails CLOSED to the DB verdict), this must distinguish "definitively not
 * entitled" from "couldn't ask" — only a definitive answer may trigger a
 * revert. RC's GET /subscribers/{id} auto-creates missing subscribers and
 * returns 200 with an empty entitlement map, which is itself definitive.
 */
async function probeRevenueCat(userId: string): Promise<RcVerdict> {
    const apiKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
    if (!apiKey) return { state: 'unknown' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RC_TIMEOUT_MS);
    try {
        const res = await fetch(
            `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
            { headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal },
        );
        if (res.status >= 500) return { state: 'unknown' };
        if (!res.ok) {
            // 4xx other than auth issues means the subscriber genuinely has
            // nothing; auth misconfig must not mass-revert.
            if (res.status === 401 || res.status === 403) return { state: 'unknown' };
            return { state: 'not_active' };
        }
        const body = await res.json();
        const ent = body?.subscriber?.entitlements?.[RC_ENTITLEMENT_ID];
        if (!ent) return { state: 'not_active' };
        // The subscribers map includes EXPIRED entitlements — compare dates,
        // honouring billing grace periods (mirrors _shared/auth.ts).
        const now = Date.now();
        const expiresAt: string | null = ent.expires_date ?? null;
        const graceAt: string | null = ent.grace_period_expires_date ?? null;
        const expiryActive = !expiresAt || new Date(expiresAt).getTime() > now;
        const graceActive = !!graceAt && new Date(graceAt).getTime() > now;
        if (!expiryActive && !graceActive) return { state: 'not_active' };
        const effectiveEnd = !expiresAt
            ? null
            : (graceAt && new Date(graceAt).getTime() > new Date(expiresAt).getTime() ? graceAt : expiresAt);
        return { state: 'active', effectiveEnd };
    } catch {
        return { state: 'unknown' };
    } finally {
        clearTimeout(timer);
    }
}

interface SnapshotRow {
    id: string;
    is_pro: boolean | null;
    subscription_status: string | null;
    subscription_tier: string | null;
    subscription_current_period_end: string | null;
    referral_pro_until: string | null;
}

/** A snapshot taken after the signup trigger already granted the promo. */
function snapshotIsPromoShaped(s: SnapshotRow): boolean {
    const promoEndMs = new Date(PROMO_END_ISO).getTime();
    const ref = s.referral_pro_until ? new Date(s.referral_pro_until).getTime() : null;
    return !!s.is_pro && ref === promoEndMs;
}

async function restoreProfile(
    serviceClient: SupabaseClient,
    s: SnapshotRow,
): Promise<void> {
    const freemium = snapshotIsPromoShaped(s);
    const target = freemium
        ? {
            is_pro: false,
            subscription_status: 'inactive',
            subscription_tier: 'free',
            subscription_current_period_end: null,
            referral_pro_until: null,
        }
        : {
            is_pro: s.is_pro ?? false,
            subscription_status: s.subscription_status ?? 'inactive',
            subscription_tier: s.subscription_tier ?? 'free',
            subscription_current_period_end: s.subscription_current_period_end,
            referral_pro_until: s.referral_pro_until,
        };
    const { error } = await serviceClient.from('profiles').update(target).eq('id', s.id);
    if (error) throw new Error(`restore failed for ${s.id}: ${error.message}`);
}

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'promo-end-reconcile');
    if (authFail) return authFail;

    let payload: { dry_run?: boolean; limit?: number } = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = live run with defaults
    }
    const dryRun = !!payload.dry_run;
    const limit = Math.min(Math.max(payload.limit ?? DEFAULT_BATCH, 1), 100);

    // Live runs only make sense once the window has actually ended; dry runs
    // may rehearse at any time.
    if (!dryRun && Date.now() < new Date(PROMO_END_ISO).getTime()) {
        return new Response(
            JSON.stringify({ error: 'promo_still_active', promo_end: PROMO_END_ISO }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
    }

    const serviceClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Candidates: still promo-shaped in profiles, no verdict recorded yet.
    // Real subscribers were never granted the promo marker, so they are
    // structurally outside this set.
    const { data: candidates, error: candErr } = await serviceClient
        .from('promo_aug2026_snapshot')
        .select('id, is_pro, subscription_status, subscription_tier, subscription_current_period_end, referral_pro_until, profiles!inner(referral_pro_until, is_pro)')
        .is('reverted_at', null)
        .is('rc_checked_at', null)
        .eq('profiles.referral_pro_until', PROMO_END_ISO)
        .eq('profiles.is_pro', true)
        .limit(limit);
    if (candErr) {
        console.error('[promo-end-reconcile] candidate fetch failed:', candErr);
        return new Response(JSON.stringify({ error: 'candidate fetch failed' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    let kept = 0;
    let reverted = 0;
    let unknown = 0;
    const wouldRevert: string[] = [];

    for (const row of candidates ?? []) {
        const s = row as unknown as SnapshotRow;
        const verdict = await probeRevenueCat(s.id);

        if (verdict.state === 'unknown') {
            unknown += 1;
            continue; // leave unmarked — the next cron pass retries
        }

        if (dryRun) {
            if (verdict.state === 'active') kept += 1;
            else {
                reverted += 1;
                wouldRevert.push(s.id);
            }
            continue;
        }

        if (verdict.state === 'active') {
            // Keep Pro; heal the row to RC truth and clear the promo marker.
            const { error } = await serviceClient
                .from('profiles')
                .update({
                    is_pro: true,
                    subscription_status: 'active',
                    subscription_current_period_end: verdict.effectiveEnd,
                    referral_pro_until: s.referral_pro_until,
                })
                .eq('id', s.id);
            if (error) {
                console.error('[promo-end-reconcile] heal failed', { id: s.id, message: error.message });
                continue;
            }
            await serviceClient
                .from('promo_aug2026_snapshot')
                .update({ rc_checked_at: new Date().toISOString(), rc_active: true })
                .eq('id', s.id);
            kept += 1;
        } else {
            try {
                await restoreProfile(serviceClient, s);
            } catch (e) {
                console.error('[promo-end-reconcile]', e instanceof Error ? e.message : String(e));
                continue;
            }
            await serviceClient
                .from('promo_aug2026_snapshot')
                .update({
                    rc_checked_at: new Date().toISOString(),
                    rc_active: false,
                    reverted_at: new Date().toISOString(),
                })
                .eq('id', s.id);
            reverted += 1;
        }
    }

    // How much is left after this pass (for observability across the cron fleet).
    const { count: remaining } = await serviceClient
        .from('promo_aug2026_snapshot')
        .select('id, profiles!inner(referral_pro_until, is_pro)', { count: 'exact', head: true })
        .is('reverted_at', null)
        .is('rc_checked_at', null)
        .eq('profiles.referral_pro_until', PROMO_END_ISO)
        .eq('profiles.is_pro', true);

    return new Response(
        JSON.stringify({
            dry_run: dryRun,
            batch: (candidates ?? []).length,
            kept_rc_active: kept,
            reverted,
            rc_unknown_retry: unknown,
            remaining: remaining ?? null,
            ...(dryRun ? { would_revert_sample: wouldRevert.slice(0, 10) } : {}),
        }),
        { headers: { 'Content-Type': 'application/json' } },
    );
});
