// supabase/functions/summer-review/index.ts
//
// Founder review queue — the audit side of the anti-abuse stack.
//
// POST {action:'queue', status?, user_id?}       → submissions + signed photo URLs
// POST {action:'resolve', submission_id, verdict} → 'clear' | 'guilty' via RPC
//
// Gated by requireBenchAdmin (ADMIN_USER_IDS env, fail-closed) — the same
// allowlist the solon-bench endpoints use. Reads and the resolve RPC run on
// the service role: proof photos live in the private summer-proofs bucket
// whose RLS only lets OWNERS read, so review URLs are minted here (short-TTL
// signed URLs) and never via client storage access.
//
// The default queue is status='flagged' oldest-first (triage order). The
// winner audit passes status='approved' + user_id to eyeball a winner's
// shots before payout — same endpoint, same gate.

import { AuthError, authErrorResponse, requireBenchAdmin } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    // Legacy host — kept so links already shared keep resolving.
    'https://stash.astraai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const BUCKET = 'summer-proofs';
const SIGNED_URL_TTL_S = 3600;
const QUEUE_LIMIT = 50;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface RequestBody {
    action?: 'queue' | 'resolve';
    status?: 'flagged' | 'approved' | 'revoked' | 'rejected';
    user_id?: string;
    submission_id?: string;
    verdict?: 'clear' | 'guilty';
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const { serviceClient } = await requireBenchAdmin(req);

        let body: RequestBody = {};
        try { body = await req.json(); } catch { /* default action */ }
        const action = body.action ?? 'queue';

        if (action === 'resolve') {
            if (!body.submission_id || (body.verdict !== 'clear' && body.verdict !== 'guilty')) {
                return json({ error: 'submission_id and verdict (clear|guilty) required' }, 400, req);
            }
            const { data, error } = await serviceClient.rpc('summer_review_resolve', {
                p_submission_id: body.submission_id,
                p_verdict: body.verdict,
            });
            if (error) return json({ error: error.message }, 500, req);
            if (data?.error) return json(data, 409, req);
            return json(data, 200, req);
        }

        // queue
        const status = body.status ?? 'flagged';
        let query = serviceClient
            .from('summer_submissions')
            .select('id, task_id, user_id, attempt_no, photo_path, lat, lng, captured_at, confidence, checks, points, status, created_at')
            .eq('status', status)
            .order('created_at', { ascending: true })
            .limit(QUEUE_LIMIT);
        if (body.user_id) query = query.eq('user_id', body.user_id);
        const { data: subs, error: subErr } = await query;
        if (subErr) return json({ error: subErr.message }, 500, req);

        const taskIds = [...new Set((subs ?? []).map((s: { task_id: string }) => s.task_id))];
        const userIds = [...new Set((subs ?? []).map((s: { user_id: string }) => s.user_id))];
        const [{ data: tasks }, { data: profiles }, { count: flaggedCount }] = await Promise.all([
            taskIds.length
                ? serviceClient.from('summer_tasks').select('id, title, emoji, kind, max_points, day_key').in('id', taskIds)
                : Promise.resolve({ data: [] }),
            userIds.length
                ? serviceClient.from('profiles').select('id, username, full_name').in('id', userIds)
                : Promise.resolve({ data: [] }),
            serviceClient.from('summer_submissions').select('id', { count: 'exact', head: true }).eq('status', 'flagged'),
        ]);
        const taskById = new Map((tasks ?? []).map((t: { id: string }) => [t.id, t]));
        const profileById = new Map((profiles ?? []).map((p: { id: string }) => [p.id, p]));

        const items = await Promise.all((subs ?? []).map(async (s: Record<string, unknown>) => {
            let photoUrl: string | null = null;
            if (typeof s.photo_path === 'string' && s.photo_path) {
                const { data: signed } = await serviceClient.storage
                    .from(BUCKET)
                    .createSignedUrl(s.photo_path, SIGNED_URL_TTL_S);
                photoUrl = signed?.signedUrl ?? null;
            }
            return {
                ...s,
                photo_url: photoUrl,
                task: taskById.get(s.task_id as string) ?? null,
                profile: profileById.get(s.user_id as string) ?? null,
            };
        }));

        return json({ items, flagged_total: flaggedCount ?? 0 }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[summer-review] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
