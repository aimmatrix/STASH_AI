// family-pro-reconcile — keeps family members' Pro alive while (and only
// while) the parent genuinely holds a FAMILY subscription in RevenueCat.
//
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}   (assertCronAuth, same
//                  mechanism + TRUELAYER_CRON_SECRET fallback as
//                  promo-end-reconcile)
//   Body/query:    { "offset": 0 } / ?offset=0   → pagination cursor over the
//                  active-link rows, ordered by parent_id.
//
// Design (grant-by-decay, never demote):
//   The only column this function writes is profiles.family_pro_until, and it
//   only ever writes it FORWARD to now+72h. A DB trigger derives is_pro and the
//   period end from that column. Nothing here revokes anything — if a parent
//   stops paying, we simply stop topping up and the member's grant lapses on
//   its own inside 72h. That makes an RC outage harmless: a missed run costs
//   at most a delayed top-up, never a wrongful demotion.
//
// Three-way RC verdict, mirroring promo-end-reconcile:
//   family_active     → top up this parent's members.
//   not_family_active → touch nothing (grant decays naturally).
//   unknown           → RC unreachable / 5xx / auth misconfig / timeout →
//                       touch nothing, count it, retry next run.
//
// "Family" is stricter than "Pro": the parent merely holding an individual
// stash_ai_pro entitlement grants members NOTHING. It must be an active
// entitlement whose product_identifier contains 'family', or an active
// entitlement literally keyed 'family_pro'.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';

const RC_ENTITLEMENT_ID = 'stash_ai_pro';
const RC_FAMILY_ENTITLEMENT_ID = 'family_pro';
const RC_TIMEOUT_MS = 6000;

/** Hard product cap: a family plan covers at most 2 members. */
const MAX_MEMBERS_PER_PARENT = 2;
/** Max distinct parents probed per invocation (RC calls are serial + slow). */
const MAX_PARENTS_PER_RUN = 200;
/** Link rows scanned per invocation to find those parents. */
const LINK_SCAN_ROWS = 1000;
/** Grant window. Longer than the 6h cron interval, so a few failed runs are survivable. */
const GRANT_WINDOW_MS = 72 * 60 * 60 * 1000;

type RcVerdict = { state: 'family_active' } | { state: 'not_family_active' } | { state: 'unknown' };

interface RcEntitlement {
    expires_date?: string | null;
    grace_period_expires_date?: string | null;
    product_identifier?: string | null;
}

/** Active = no expiry, or expiry/grace still in the future (mirrors promo-end-reconcile). */
function entitlementIsActive(ent: RcEntitlement | undefined | null): boolean {
    if (!ent) return false;
    const now = Date.now();
    const expiresAt = ent.expires_date ?? null;
    const graceAt = ent.grace_period_expires_date ?? null;
    const expiryActive = !expiresAt || new Date(expiresAt).getTime() > now;
    const graceActive = !!graceAt && new Date(graceAt).getTime() > now;
    return expiryActive || graceActive;
}

function looksLikeFamilyProduct(ent: RcEntitlement): boolean {
    return (ent.product_identifier ?? '').toLowerCase().includes('family');
}

/**
 * Tri-state RC probe for a FAMILY plan. Only a definitive 200 answer may be
 * read as "not family" — and even that only stops a top-up, it never writes.
 * RC's GET /subscribers/{id} auto-creates missing subscribers and returns 200
 * with an empty entitlement map, which is a definitive "no".
 */
async function probeFamilyPlan(parentId: string): Promise<RcVerdict> {
    const apiKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
    if (!apiKey) return { state: 'unknown' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RC_TIMEOUT_MS);
    try {
        const res = await fetch(
            `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(parentId)}`,
            { headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal },
        );
        if (res.status >= 500) return { state: 'unknown' };
        if (!res.ok) {
            // Auth misconfig must never look like "nobody has family".
            if (res.status === 401 || res.status === 403) return { state: 'unknown' };
            return { state: 'not_family_active' };
        }
        const body = await res.json();
        const entitlements = (body?.subscriber?.entitlements ?? {}) as Record<string, RcEntitlement>;

        // 1. The standard Pro entitlement, sold via a family-shaped product.
        const pro = entitlements[RC_ENTITLEMENT_ID];
        if (entitlementIsActive(pro) && looksLikeFamilyProduct(pro)) return { state: 'family_active' };

        // 2. A dedicated family entitlement id.
        if (entitlementIsActive(entitlements[RC_FAMILY_ENTITLEMENT_ID])) return { state: 'family_active' };

        // 3. Any other active entitlement whose product is family-shaped.
        for (const [key, ent] of Object.entries(entitlements)) {
            if (!entitlementIsActive(ent)) continue;
            if (key.toLowerCase().includes('family') || looksLikeFamilyProduct(ent)) {
                return { state: 'family_active' };
            }
        }
        return { state: 'not_family_active' };
    } catch {
        return { state: 'unknown' };
    } finally {
        clearTimeout(timer);
    }
}

interface MemberProfile {
    id: string;
    is_pro: boolean | null;
    subscription_current_period_end: string | null;
    family_pro_until: string | null;
}

/**
 * An open-ended Pro in their own right (lifetime / comped / manually granted):
 * Pro, no period end, and no family grant explaining it. Writing a 72h window
 * onto that row would let the trigger clamp a forever entitlement down to three
 * days. Never touch these.
 */
function isOpenEndedPro(p: MemberProfile): boolean {
    return p.is_pro === true &&
        p.subscription_current_period_end === null &&
        p.family_pro_until === null;
}

function readOffset(req: Request, payload: { offset?: number }): number {
    const fromBody = typeof payload.offset === 'number' ? payload.offset : null;
    if (fromBody !== null) return Math.max(0, Math.floor(fromBody));
    const raw = new URL(req.url).searchParams.get('offset');
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
}

Deno.serve(async (req) => {
    const authFail = assertCronAuth(req, 'LIFECYCLE_CRON_SECRET');
    if (authFail) return authFail;

    let payload: { offset?: number } = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = run with defaults
    }
    const offset = readOffset(req, payload);

    const serviceClient: SupabaseClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Distinct parents, the PostgREST way: ordering by parent_id groups the
    // rows, so a linear scan + dedupe is exact and the cursor stays a plain
    // row offset.
    const { data: linkRows, error: linkErr } = await serviceClient
        .from('family_links')
        .select('parent_id')
        .eq('status', 'active')
        .order('parent_id', { ascending: true })
        .range(offset, offset + LINK_SCAN_ROWS - 1);

    if (linkErr) {
        return new Response(JSON.stringify({ error: `link fetch failed: ${linkErr.message}` }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const rows = (linkRows ?? []) as { parent_id: string }[];
    const parents: string[] = [];
    const seen = new Set<string>();
    let consumedRows = 0;
    let capped = false;
    for (const row of rows) {
        if (!seen.has(row.parent_id)) {
            if (parents.length >= MAX_PARENTS_PER_RUN) {
                capped = true;
                break;
            }
            seen.add(row.parent_id);
            parents.push(row.parent_id);
        }
        consumedRows += 1;
    }
    // More to do if we stopped at the parent cap, or if the scan window filled.
    const moreLikely = capped || rows.length === LINK_SCAN_ROWS;
    const nextOffset = moreLikely ? offset + consumedRows : null;
    if (moreLikely) {
        console.warn(`[family-pro-reconcile] more parents remain — re-invoke with offset=${nextOffset}`);
    }

    const untilIso = new Date(Date.now() + GRANT_WINDOW_MS).toISOString();

    let familyActive = 0;
    let membersToppedUp = 0;
    let skippedOpenEnded = 0;
    let unknown = 0;
    let membersOverCap = 0;

    for (const parentId of parents) {
        const verdict = await probeFamilyPlan(parentId);

        if (verdict.state === 'unknown') {
            unknown += 1;
            continue; // fail-safe: no write, next run retries
        }
        if (verdict.state === 'not_family_active') {
            continue; // existing grants decay within 72h on their own
        }

        familyActive += 1;

        const { data: memberLinks, error: memberErr } = await serviceClient
            .from('family_links')
            .select('id, member_id, created_at')
            .eq('parent_id', parentId)
            .eq('status', 'active')
            .order('created_at', { ascending: true });

        if (memberErr) {
            console.error('[family-pro-reconcile] member link fetch failed', {
                parentId,
                message: memberErr.message,
            });
            continue;
        }

        const all = (memberLinks ?? []) as { id: string; member_id: string; created_at: string }[];
        if (all.length > MAX_MEMBERS_PER_PARENT) {
            membersOverCap += all.length - MAX_MEMBERS_PER_PARENT;
            console.warn(
                `[family-pro-reconcile] parent ${parentId} has ${all.length} active links; ` +
                `only the first ${MAX_MEMBERS_PER_PARENT} by created_at are covered`,
            );
        }
        const covered = all.slice(0, MAX_MEMBERS_PER_PARENT);

        for (const link of covered) {
            const { data: profile, error: profileErr } = await serviceClient
                .from('profiles')
                .select('id, is_pro, subscription_current_period_end, family_pro_until')
                .eq('id', link.member_id)
                .maybeSingle();

            if (profileErr) {
                console.error('[family-pro-reconcile] profile fetch failed', {
                    memberId: link.member_id,
                    message: profileErr.message,
                });
                continue;
            }
            if (!profile) continue;

            if (isOpenEndedPro(profile as MemberProfile)) {
                skippedOpenEnded += 1;
                continue;
            }

            const { error: updErr } = await serviceClient
                .from('profiles')
                .update({ family_pro_until: untilIso })
                .eq('id', link.member_id);

            if (updErr) {
                console.error('[family-pro-reconcile] top-up failed', {
                    memberId: link.member_id,
                    message: updErr.message,
                });
                continue;
            }
            membersToppedUp += 1;
        }
    }

    return new Response(
        JSON.stringify({
            parents_checked: parents.length,
            family_active: familyActive,
            members_topped_up: membersToppedUp,
            skipped_open_ended: skippedOpenEnded,
            unknown,
            members_over_cap: membersOverCap,
            granted_until: untilIso,
            next_offset: nextOffset,
        }),
        { headers: { 'Content-Type': 'application/json' } },
    );
});
