// family-pro-reconcile — keeps family members' Pro alive while (and only
// while) the parent genuinely holds a FAMILY subscription in RevenueCat.
//
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}   (assertCronAuth, same
//                  mechanism + TRUELAYER_CRON_SECRET fallback as
//                  promo-end-reconcile)
//   Body/query:    { "offset": 0 } / ?offset=0   → STARTING pagination cursor
//                  over the active-link rows, ordered by parent_id. One
//                  invocation then walks batches internally until the tail is
//                  exhausted or the per-run batch cap is hit — the caller never
//                  has to re-invoke with next_offset for a normal-size estate.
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
/**
 * The substring that marks an RC product/entitlement as the FAMILY plan. If the
 * ASC / Play product is ever renamed without this token in it, every parent
 * reads as not_family_active and members silently lapse — which is why a
 * near-miss (active entitlements, none matching) is logged loudly below.
 */
const RC_FAMILY_PRODUCT_MARKER = 'family';
const RC_TIMEOUT_MS = 6000;

/** Hard product cap: a family plan covers at most 2 members. */
const MAX_MEMBERS_PER_PARENT = 2;
/** Max distinct parents probed per BATCH (RC calls are serial + slow). */
const MAX_PARENTS_PER_RUN = 200;
/** Link rows scanned per batch to find those parents. */
const LINK_SCAN_ROWS = 1000;
/**
 * Batches walked inside a single invocation before we give up and report a
 * partial run. 10 × 200 = 2000 parents/run, which is well inside the edge
 * function wall clock at ~1 serial RC call per parent.
 */
const MAX_BATCHES_PER_RUN = 10;
/** Grant window. Longer than the 6h cron interval, so a few failed runs are survivable. */
const GRANT_WINDOW_MS = 72 * 60 * 60 * 1000;

/** What RC actually returned, for the near-miss warning (FINDING 7). */
interface RcDiagnostic {
    entitlementKeys: string[];
    productIdentifiers: string[];
}

type RcVerdict =
    | { state: 'family_active' }
    | { state: 'not_family_active'; diagnostic?: RcDiagnostic }
    | { state: 'unknown' };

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
    return (ent.product_identifier ?? '').toLowerCase().includes(RC_FAMILY_PRODUCT_MARKER);
}

/**
 * Tri-state RC probe for a FAMILY plan. Only a definitive 200 answer may be
 * read as "not family" — and even that only stops a top-up, it never writes.
 * RC's GET /subscribers/{id} auto-creates missing subscribers and returns 200
 * with an empty entitlement map, which is a definitive "no".
 *
 * `apiKey` is passed in, not read here: a missing key is a hard misconfiguration
 * that must fail the whole run once (see the handler), not degrade 200 parents
 * to 'unknown' behind an HTTP 200.
 */
async function probeFamilyPlan(parentId: string, apiKey: string): Promise<RcVerdict> {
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
        const activeEntries = Object.entries(entitlements).filter(([, ent]) => entitlementIsActive(ent));
        for (const [key, ent] of activeEntries) {
            if (key.toLowerCase().includes(RC_FAMILY_PRODUCT_MARKER) || looksLikeFamilyProduct(ent)) {
                return { state: 'family_active' };
            }
        }

        // Near miss: this parent IS paying for something, we just could not
        // recognise it as the family plan. That is the exact shape of a
        // misnamed / renamed ASC product, so hand the caller enough to diagnose
        // it from logs alone (warned once per run, not once per parent).
        if (activeEntries.length > 0) {
            return {
                state: 'not_family_active',
                diagnostic: {
                    entitlementKeys: activeEntries.map(([key]) => key),
                    productIdentifiers: activeEntries.map(([, ent]) => ent.product_identifier ?? '(none)'),
                },
            };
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

/** Aggregate counters for one INVOCATION (i.e. across every batch it walks). */
interface RunStats {
    parentsChecked: number;
    familyActive: number;
    membersToppedUp: number;
    skippedOpenEnded: number;
    unknown: number;
    membersOverCap: number;
    /** First "active entitlements but nothing family-shaped" shape seen this run. */
    unmatchedDiagnostic: RcDiagnostic | null;
    unmatchedParents: number;
}

/**
 * One batch: scan up to LINK_SCAN_ROWS link rows from `offset`, top up the
 * members of every parent in it that RC confirms holds a family plan.
 *
 * Returns the next offset when a tail remains, or null when the scan is done.
 * Throws only on the link-row fetch — every per-parent / per-member failure is
 * logged and skipped, because one bad row must not cost the rest of the estate
 * its top-up.
 */
async function processBatch(
    serviceClient: SupabaseClient,
    apiKey: string,
    offset: number,
    untilIso: string,
    stats: RunStats,
): Promise<number | null> {
    // Distinct parents, the PostgREST way: ordering by parent_id groups the
    // rows, so a linear scan + dedupe is exact and the cursor stays a plain
    // row offset.
    const { data: linkRows, error: linkErr } = await serviceClient
        .from('family_links')
        .select('parent_id')
        .eq('status', 'active')
        .order('parent_id', { ascending: true })
        .range(offset, offset + LINK_SCAN_ROWS - 1);

    if (linkErr) throw new Error(`link fetch failed: ${linkErr.message}`);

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

    stats.parentsChecked += parents.length;

    for (const parentId of parents) {
        const verdict = await probeFamilyPlan(parentId, apiKey);

        if (verdict.state === 'unknown') {
            stats.unknown += 1;
            continue; // fail-safe: no write, next run retries
        }
        if (verdict.state === 'not_family_active') {
            if (verdict.diagnostic) {
                stats.unmatchedParents += 1;
                stats.unmatchedDiagnostic ??= verdict.diagnostic;
            }
            continue; // existing grants decay within 72h on their own
        }

        stats.familyActive += 1;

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
            stats.membersOverCap += all.length - MAX_MEMBERS_PER_PARENT;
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
                stats.skippedOpenEnded += 1;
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
            stats.membersToppedUp += 1;
        }
    }

    return nextOffset;
}

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'family-pro-reconcile');
    if (authFail) return authFail;

    // Read the RC key ONCE, before any work. Without it every probe returns
    // 'unknown', so the run would top nobody up and still answer HTTP 200 with
    // a plausible-looking body — a silent, invisible outage. A misconfiguration
    // has to fail loudly instead.
    const apiKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
    if (!apiKey) {
        console.error('[family-pro-reconcile] REVENUECAT_SECRET_API_KEY is not set — refusing to run');
        return new Response(
            JSON.stringify({
                error: 'missing_revenuecat_key',
                message: 'REVENUECAT_SECRET_API_KEY is not set; family plans cannot be verified.',
            }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
    }

    let payload: { offset?: number } = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = run with defaults
    }
    const startOffset = readOffset(req, payload);

    const serviceClient: SupabaseClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const untilIso = new Date(Date.now() + GRANT_WINDOW_MS).toISOString();

    const stats: RunStats = {
        parentsChecked: 0,
        familyActive: 0,
        membersToppedUp: 0,
        skippedOpenEnded: 0,
        unknown: 0,
        membersOverCap: 0,
        unmatchedDiagnostic: null,
        unmatchedParents: 0,
    };

    // Self-chaining: keep walking batches in-process until the tail runs out.
    // The previous version computed a next_offset and returned it to a caller
    // that never used it, so the same 200 lowest-UUID parents won every run and
    // parent #201's members lapsed unnoticed. Looping here (rather than
    // re-invoking over HTTP) keeps it one process, one set of counters.
    let cursor: number | null = startOffset;
    let batches = 0;
    let stalled = false;

    while (cursor !== null && batches < MAX_BATCHES_PER_RUN) {
        let next: number | null;
        try {
            next = await processBatch(serviceClient, apiKey, cursor, untilIso, stats);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error('[family-pro-reconcile] batch failed', { offset: cursor, message });
            return new Response(
                JSON.stringify({ error: 'batch_failed', message, next_offset: cursor, batches }),
                { status: 500, headers: { 'Content-Type': 'application/json' } },
            );
        }
        batches += 1;

        // A cursor that fails to advance would spin this loop forever.
        if (next !== null && next <= cursor) {
            console.error(
                `[family-pro-reconcile] cursor did not advance (offset=${cursor}, next=${next}) — aborting`,
            );
            stalled = true;
            break;
        }
        cursor = next;
    }

    // FINDING 7: warn ONCE per run, with what RC actually returned, so a
    // renamed store product is diagnosable straight from the function logs.
    if (stats.unmatchedDiagnostic) {
        console.warn(
            `[family-pro-reconcile] ${stats.unmatchedParents} parent(s) hold ACTIVE RevenueCat entitlements ` +
            `that do not match the '${RC_FAMILY_PRODUCT_MARKER}' marker, so their members were NOT topped up. ` +
            `First example — entitlements: [${stats.unmatchedDiagnostic.entitlementKeys.join(', ')}], ` +
            `products: [${stats.unmatchedDiagnostic.productIdentifiers.join(', ')}]. ` +
            `If the family product was renamed in App Store Connect / Play, RC_FAMILY_PRODUCT_MARKER needs updating.`,
        );
    }

    // Tail left over = the run did NOT cover every parent. That must not read as
    // success, or it becomes the same silent lapse this fix removed: answer
    // non-2xx so net._http_response surfaces it.
    const tailRemains = cursor !== null;

    return new Response(
        JSON.stringify({
            parents_checked: stats.parentsChecked,
            family_active: stats.familyActive,
            members_topped_up: stats.membersToppedUp,
            skipped_open_ended: stats.skippedOpenEnded,
            unknown: stats.unknown,
            members_over_cap: stats.membersOverCap,
            unmatched_entitlement_parents: stats.unmatchedParents,
            granted_until: untilIso,
            start_offset: startOffset,
            batches,
            complete: !tailRemains,
            next_offset: cursor,
            ...(tailRemains
                ? {
                    error: stalled ? 'cursor_stalled' : 'batch_cap_reached',
                    message: stalled
                        ? 'Pagination cursor stopped advancing; run aborted with parents unprocessed.'
                        : `Hit the ${MAX_BATCHES_PER_RUN}-batch cap with parents still unprocessed. ` +
                          `Re-invoke with offset=${cursor}, or raise MAX_BATCHES_PER_RUN.`,
                }
                : {}),
        }),
        {
            status: tailRemains ? 207 : 200,
            headers: { 'Content-Type': 'application/json' },
        },
    );
});
