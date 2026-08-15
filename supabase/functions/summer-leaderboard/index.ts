// supabase/functions/summer-leaderboard/index.ts
//
// Leaderboards: weekly + season, solo + squads, caller's rank pinned.
//
// Reads go through the service role because ledger RLS is deliberately tight
// (own rows + own squad only) — the GLOBAL board exists only here, so what
// leaks to a client is exactly what this fn returns: usernames, points, ranks.
// Budgets and submission details never enter the response.
//
// The full aggregation is cached in-module for ~60s per scope — a leaderboard
// refresh spree during a prize hour costs one ledger scan a minute, not one
// per request. Caller-specific rank is computed per-request from the cached
// board, so the cache stays user-agnostic.

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { londonDayKey, parseSummerConfig, weekKeyFor } from '../_shared/summerLogic.ts';

const ALLOWED_ORIGINS = [
    'https://stash.astraai.co.uk',
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const CACHE_TTL_MS = 60_000;
const TOP_N = 20;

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

// deno-lint-ignore no-explicit-any
type ServiceClient = any;

interface BoardEntry {
    id: string;              // user_id or squad_id
    points: number;
    name: string;            // @username / full name / squad name
}

interface Boards {
    weekKey: string;
    solo: BoardEntry[];      // sorted desc, FULL list (rank = index + 1)
    squads: BoardEntry[];
    expiresAt: number;
}

const cache = new Map<string, Boards>();

async function buildBoards(
    serviceClient: ServiceClient,
    scope: 'week' | 'season',
    weekKey: string,
): Promise<Boards> {
    let query = serviceClient
        .from('summer_points_ledger')
        .select('user_id, squad_id, points');
    if (scope === 'week') query = query.eq('week_key', weekKey);
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);

    const soloTotals = new Map<string, number>();
    const squadTotals = new Map<string, number>();
    for (const r of rows ?? []) {
        if (r.squad_id) {
            squadTotals.set(r.squad_id, (squadTotals.get(r.squad_id) ?? 0) + (r.points ?? 0));
        } else {
            soloTotals.set(r.user_id, (soloTotals.get(r.user_id) ?? 0) + (r.points ?? 0));
        }
    }

    const soloSorted = [...soloTotals.entries()].sort((a, b) => b[1] - a[1]);
    const squadSorted = [...squadTotals.entries()].sort((a, b) => b[1] - a[1]);

    const userIds = soloSorted.map(([id]) => id);
    const squadIds = squadSorted.map(([id]) => id);
    const [{ data: profiles }, { data: squads }] = await Promise.all([
        userIds.length
            ? serviceClient.from('profiles').select('id, username, full_name').in('id', userIds)
            : Promise.resolve({ data: [] }),
        squadIds.length
            ? serviceClient.from('summer_squads').select('id, name').in('id', squadIds)
            : Promise.resolve({ data: [] }),
    ]);
    const nameOf = (id: string): string => {
        const p = (profiles ?? []).find((x: { id: string }) => x.id === id);
        return p?.username ? `@${p.username}` : (p?.full_name ?? 'Player');
    };
    const squadNameOf = (id: string): string =>
        (squads ?? []).find((x: { id: string }) => x.id === id)?.name ?? 'Squad';

    return {
        weekKey,
        solo: soloSorted.map(([id, points]) => ({ id, points, name: nameOf(id) })),
        squads: squadSorted.map(([id, points]) => ({ id, points, name: squadNameOf(id) })),
        expiresAt: Date.now() + CACHE_TTL_MS,
    };
}

function slice(board: BoardEntry[], selfId: string | null) {
    const top = board.slice(0, TOP_N).map((e, i) => ({
        rank: i + 1,
        name: e.name,
        points: e.points,
        is_you: e.id === selfId,
    }));
    const selfIdx = selfId ? board.findIndex((e) => e.id === selfId) : -1;
    return {
        top,
        you: selfIdx >= 0
            ? { rank: selfIdx + 1, name: board[selfIdx].name, points: board[selfIdx].points }
            : null,
    };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        let body: { scope?: string } = {};
        try { body = await req.json(); } catch { /* optional */ }
        const scope: 'week' | 'season' = body.scope === 'season' ? 'season' : 'week';

        const { data: cfgRows } = await serviceClient.from('summer_config').select('key, value');
        const cfg = parseSummerConfig(cfgRows);
        if (!cfg.active) return json({ active: false }, 200, req);

        const weekKey = weekKeyFor(londonDayKey());
        const cacheKey = `${scope}|${weekKey}`;
        let boards = cache.get(cacheKey);
        if (!boards || boards.expiresAt < Date.now()) {
            boards = await buildBoards(serviceClient, scope, weekKey);
            cache.set(cacheKey, boards);
        }

        const { data: participant } = await serviceClient
            .from('summer_participants')
            .select('mode, squad_id')
            .eq('user_id', user.id)
            .maybeSingle();

        return json({
            active: true,
            scope,
            week_key: weekKey,
            solo: slice(boards.solo, user.id),
            squads: slice(boards.squads, participant?.squad_id ?? null),
            mode: participant?.mode ?? null,
        }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[summer-leaderboard] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
