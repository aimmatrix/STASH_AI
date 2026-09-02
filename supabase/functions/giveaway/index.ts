// supabase/functions/giveaway/index.ts
//
// Back-to-school MacBook Neo giveaway — the ONE endpoint the client talks to
// (docs/GIVEAWAY_BTS_2026.md, lib/giveaway.ts).
//
// POST {action:'status'|'enter'|'leaderboard'}            → authenticated user
// POST {action:'review_queue'|'review_resolve'|'adjust'}  → ADMIN_USER_IDS only
//
// Why everything funnels through here rather than through RLS:
//   • entry and points must be written by the service role, so the ledger stays
//     append-only and no client can mint itself a ticket;
//   • every status/enter call is also the fingerprint sample (device + hashed
//     IP) the fraud scorer runs on — a client-side write would hand a farmer
//     the ability to earn without ever being observed;
//   • risk_level is invisible to the entrant by design (shadow exclusion), so
//     it must never travel through a table the client can read.
//
// giveaway_config.active is the real kill switch: when it is false this
// function returns a fully-populated {active:false} shape so an old client can
// render it without crashing, and writes nothing.

import { AuthError, authErrorResponse, requireAuthenticatedUser, requireBenchAdmin } from '../_shared/auth.ts';
import { isDisposableEmailDomain, scoreRisk, type RiskSignals } from '../_shared/giveawayRisk.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const BOARD_CACHE_TTL_MS = 60_000;
const RISK_STALE_MS = 15 * 60_000;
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
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

interface DeviceSignals {
    install_id?: string | null;
    vendor_id?: string | null;
    platform?: string | null;
    model?: string | null;
    os_version?: string | null;
    is_physical?: boolean | null;
    is_rooted?: boolean | null;
    locale?: string | null;
    timezone?: string | null;
    app_version?: string | null;
    screen?: string | null;
}

interface RequestBody {
    action?: string;
    colour?: string;
    device?: DeviceSignals | null;
    tos_accepted?: boolean;
    level?: string;
    user_id?: string;
    verdict?: string;
    note?: string | null;
    points?: number;
}

// ── Config ──────────────────────────────────────────────────────────────────

interface GiveawayConfig {
    active: boolean;
    starts_at: string | null;
    ends_at: string | null;
    prize: string;
    colours: string[];
    entry_points: number;
    daily_points: number;
    referral_day_points: number;
    referral_days: number;
    referral_points_cap: number;
    min_age: number;
    risk_review_threshold: number;
    risk_exclude_threshold: number;
}

/** Mirrors the INSERT in migration 20260903100000. */
const CONFIG_DEFAULTS: GiveawayConfig = {
    active: false,
    starts_at: '2026-09-14T00:00:00Z',
    ends_at: '2026-10-12T00:00:00Z',
    prize: 'MacBook Neo',
    colours: ['silver', 'blush', 'indigo', 'citrus'],
    entry_points: 2,
    daily_points: 1,
    referral_day_points: 1,
    referral_days: 5,
    referral_points_cap: 50,
    min_age: 16,
    risk_review_threshold: 40,
    risk_exclude_threshold: 70,
};

async function loadConfig(db: ServiceClient): Promise<GiveawayConfig> {
    const { data } = await db.from('giveaway_config').select('key, value');
    const m = new Map<string, unknown>((data ?? []).map((r: Row) => [r.key, r.value]));
    const num = (k: keyof GiveawayConfig, d: number) => {
        const v = m.get(k);
        return typeof v === 'number' && Number.isFinite(v) ? v : d;
    };
    const str = (k: keyof GiveawayConfig, d: string | null) => {
        const v = m.get(k);
        return typeof v === 'string' && v.length > 0 ? v : d;
    };
    const colours = m.get('colours');
    return {
        active: m.get('active') === true,
        starts_at: str('starts_at', CONFIG_DEFAULTS.starts_at),
        ends_at: str('ends_at', CONFIG_DEFAULTS.ends_at),
        prize: str('prize', CONFIG_DEFAULTS.prize) ?? CONFIG_DEFAULTS.prize,
        colours: Array.isArray(colours) && colours.length
            ? colours.filter((c): c is string => typeof c === 'string')
            : CONFIG_DEFAULTS.colours,
        entry_points: num('entry_points', CONFIG_DEFAULTS.entry_points),
        daily_points: num('daily_points', CONFIG_DEFAULTS.daily_points),
        referral_day_points: num('referral_day_points', CONFIG_DEFAULTS.referral_day_points),
        referral_days: num('referral_days', CONFIG_DEFAULTS.referral_days),
        referral_points_cap: num('referral_points_cap', CONFIG_DEFAULTS.referral_points_cap),
        min_age: num('min_age', CONFIG_DEFAULTS.min_age),
        risk_review_threshold: num('risk_review_threshold', CONFIG_DEFAULTS.risk_review_threshold),
        risk_exclude_threshold: num('risk_exclude_threshold', CONFIG_DEFAULTS.risk_exclude_threshold),
    };
}

// ── Fingerprinting ──────────────────────────────────────────────────────────

async function sha256Hex(input: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

let saltMemo: string | null = null;
/** Peppers the IP hashes. Without a secret salt a leaked table would be a
 *  rainbow-table exercise (the v4 space is small), so this must never default
 *  to a constant — the service key derivation is the fallback. */
async function ipSalt(): Promise<string> {
    if (saltMemo) return saltMemo;
    const explicit = Deno.env.get('GIVEAWAY_IP_SALT');
    saltMemo = explicit && explicit.length > 0
        ? explicit
        : await sha256Hex(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? 'giveaway-no-salt');
    return saltMemo;
}

function clientIp(req: Request): string {
    const xff = req.headers.get('x-forwarded-for');
    if (xff) return xff.split(',')[0].trim();
    return req.headers.get('x-real-ip') ?? 'unknown';
}

/** /24 for IPv4, /48 for IPv6 — "same household or campus", roughly. */
function ipPrefix(ip: string): string {
    if (ip.includes(':')) return ip.split(':').slice(0, 4).join(':');
    const octets = ip.split('.');
    return octets.length === 4 ? octets.slice(0, 3).join('.') : ip;
}

async function deviceHashOf(d: DeviceSignals): Promise<string> {
    const osMajor = String(d.os_version ?? '').split('.')[0] ?? '';
    return await sha256Hex([
        d.platform ?? '',
        d.model ?? '',
        osMajor,
        d.screen ?? '',
        d.vendor_id ?? '',
        d.install_id ?? '',
    ].join('|'));
}

/**
 * Record what device and (hashed) network this call came from. Best-effort by
 * design: a fingerprinting hiccup must never stop a user entering or seeing
 * their points — the worst case is one missing observation.
 *
 * The raw IP is never written or logged; only sha256(salt‖ip) leaves this
 * function's scope.
 */
async function recordObservation(
    db: ServiceClient,
    userId: string,
    device: DeviceSignals | null | undefined,
    req: Request,
): Promise<void> {
    try {
        const nowIso = new Date().toISOString();

        if (device && typeof device === 'object') {
            const hash = await deviceHashOf(device);
            const descriptive = {
                install_id: device.install_id ?? null,
                vendor_id: device.vendor_id ?? null,
                platform: device.platform ?? null,
                model: device.model ?? null,
                os_version: device.os_version ?? null,
                is_physical: typeof device.is_physical === 'boolean' ? device.is_physical : null,
                is_rooted: typeof device.is_rooted === 'boolean' ? device.is_rooted : null,
                locale: device.locale ?? null,
                timezone: device.timezone ?? null,
                app_version: device.app_version ?? null,
                screen: device.screen ?? null,
            };
            const { data: existing } = await db
                .from('giveaway_devices')
                .select('id, seen_count')
                .eq('user_id', userId)
                .eq('device_hash', hash)
                .maybeSingle();
            if (existing) {
                await db.from('giveaway_devices')
                    .update({ ...descriptive, last_seen: nowIso, seen_count: (existing.seen_count ?? 0) + 1 })
                    .eq('id', existing.id);
            } else {
                await db.from('giveaway_devices')
                    .insert({ user_id: userId, device_hash: hash, ...descriptive });
            }
        }

        const ip = clientIp(req);
        if (ip && ip !== 'unknown') {
            const salt = await ipSalt();
            const ipHash = await sha256Hex(`${salt}|${ip}`);
            const prefixHash = await sha256Hex(`${salt}|${ipPrefix(ip)}`);
            const { data: existing } = await db
                .from('giveaway_ips')
                .select('seen_count')
                .eq('user_id', userId)
                .eq('ip_hash', ipHash)
                .maybeSingle();
            if (existing) {
                await db.from('giveaway_ips')
                    .update({ last_seen: nowIso, seen_count: (existing.seen_count ?? 0) + 1, ip_prefix_hash: prefixHash })
                    .eq('user_id', userId)
                    .eq('ip_hash', ipHash);
            } else {
                await db.from('giveaway_ips')
                    .insert({ user_id: userId, ip_hash: ipHash, ip_prefix_hash: prefixHash });
            }
        }
    } catch (e) {
        console.warn('[giveaway] observation skipped:', e instanceof Error ? e.message : e);
    }
}

// ── Risk ────────────────────────────────────────────────────────────────────

function signalsFrom(raw: Row): RiskSignals {
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const nn = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const b = (v: unknown) => v === true;
    const tri = (v: unknown) => (typeof v === 'boolean' ? v : null);
    return {
        shared_device_users: n(raw.shared_device_users),
        shared_device_with_referrer: b(raw.shared_device_with_referrer),
        shared_ip_with_referrer: b(raw.shared_ip_with_referrer),
        shared_ip_users_max: n(raw.shared_ip_users_max),
        shared_prefix_users_max: n(raw.shared_prefix_users_max),
        is_physical: tri(raw.is_physical),
        is_rooted: tri(raw.is_rooted),
        email_disposable: isDisposableEmailDomain(typeof raw.email_domain === 'string' ? raw.email_domain : ''),
        email_plus_addressed: b(raw.email_plus_addressed),
        email_base_shared_users: n(raw.email_base_shared_users),
        referred: b(raw.referred),
        minutes_signup_to_entry: nn(raw.minutes_signup_to_entry),
        minutes_signup_to_first_log: nn(raw.minutes_signup_to_first_log),
        logged_days: n(raw.logged_days),
        distinct_amounts: n(raw.distinct_amounts),
        max_abs_amount: nn(raw.max_abs_amount),
        referees_total: n(raw.referees_total),
        referees_flagged: n(raw.referees_flagged),
    };
}

/**
 * Recompute one entrant's risk. Writes the four risk_* columns and NOTHING
 * else — review_verdict is a human's decision and must survive every
 * recomputation, which is what makes "cleared" stick.
 *
 * `cascade` refreshes the referrer once (the referral_ring signal is scored on
 * the referrer, so a referee turning bad has to move THEIR row). One level, no
 * recursion: a ring of referrers cannot make this walk the whole graph.
 */
async function refreshRisk(
    db: ServiceClient,
    userId: string,
    cfg: GiveawayConfig,
    force: boolean,
    cascade = true,
): Promise<void> {
    try {
        const { data: entry } = await db
            .from('giveaway_entries')
            .select('risk_computed_at')
            .eq('user_id', userId)
            .maybeSingle();
        if (!entry) return; // nothing to score until they enter
        if (!force && entry.risk_computed_at) {
            const age = Date.now() - new Date(entry.risk_computed_at).getTime();
            if (Number.isFinite(age) && age < RISK_STALE_MS) return;
        }

        const { data: raw, error } = await db.rpc('giveaway_signals', { p_user_id: userId });
        if (error || !raw) return;

        const result = scoreRisk(signalsFrom(raw as Row), {
            review: cfg.risk_review_threshold,
            exclude: cfg.risk_exclude_threshold,
        });
        await db.from('giveaway_entries').update({
            risk_score: result.score,
            risk_level: result.level,
            risk_reasons: result.reasons,
            risk_computed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }).eq('user_id', userId);

        if (cascade) {
            const { data: profile } = await db
                .from('profiles').select('referred_by').eq('id', userId).maybeSingle();
            if (profile?.referred_by) {
                await refreshRisk(db, profile.referred_by, cfg, true, false);
            }
        }
    } catch (e) {
        console.warn('[giveaway] risk refresh skipped:', e instanceof Error ? e.message : e);
    }
}

// ── Status ──────────────────────────────────────────────────────────────────

function referralBlock(cfg: GiveawayConfig, code: string | null, friends: number) {
    return {
        code,
        friends_credited: friends,
        points_per_friend: cfg.referral_days * cfg.referral_day_points,
        points_cap: cfg.referral_points_cap,
    };
}

/** Every field the client's GiveawayStatus declares, with nothing to render.
 *  An old build must be able to parse this without a single optional-chain. */
function inactiveStatus(cfg: GiveawayConfig) {
    return {
        active: false,
        starts_at: cfg.starts_at,
        ends_at: cfg.ends_at,
        prize: cfg.prize,
        colours: cfg.colours,
        entered: false,
        colour: null,
        entered_at: null,
        points: { total: 0, entry: 0, daily: 0, referral: 0 },
        day_key: new Date().toISOString().slice(0, 10),
        today_logged: false,
        rank: null,
        participants: 0,
        referral: referralBlock(cfg, null, 0),
        age_eligible: true,
        min_age: cfg.min_age,
        entry_points: cfg.entry_points,
        daily_points: cfg.daily_points,
    };
}

/** 1-based rank over the non-excluded field. Excluded entrants get their
 *  would-be rank so the shadow ban stays invisible to them. */
async function rankFor(db: ServiceClient, points: number): Promise<number> {
    const { count } = await db
        .from('giveaway_scores')
        .select('user_id', { count: 'exact', head: true })
        .neq('effective_level', 'excluded')
        .gt('points', points);
    return (count ?? 0) + 1;
}

async function buildStatus(db: ServiceClient, userId: string, cfg: GiveawayConfig) {
    const [{ data: profile }, { data: entry }, { data: score }, { count: participants }] = await Promise.all([
        db.from('profiles').select('timezone, referral_code, age').eq('id', userId).maybeSingle(),
        db.from('giveaway_entries').select('colour, entered_at').eq('user_id', userId).maybeSingle(),
        db.from('giveaway_scores')
            .select('points, entry_points, daily_points, referral_points, friends_credited')
            .eq('user_id', userId).maybeSingle(),
        db.from('giveaway_entries').select('user_id', { count: 'exact', head: true }),
    ]);

    const { data: dayKeyRaw } = await db.rpc('giveaway_day_key', {
        p_at: new Date().toISOString(),
        p_tz: profile?.timezone ?? '',
    });
    const dayKey = typeof dayKeyRaw === 'string' && dayKeyRaw.length
        ? dayKeyRaw
        : new Date().toISOString().slice(0, 10);

    const { count: todayRows } = await db
        .from('giveaway_points_ledger')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('dedupe_key', `daily:${dayKey}`);

    const points = {
        total: score?.points ?? 0,
        entry: score?.entry_points ?? 0,
        daily: score?.daily_points ?? 0,
        referral: score?.referral_points ?? 0,
    };

    return {
        active: true,
        starts_at: cfg.starts_at,
        ends_at: cfg.ends_at,
        prize: cfg.prize,
        colours: cfg.colours,
        entered: !!entry,
        colour: entry?.colour ?? null,
        entered_at: entry?.entered_at ?? null,
        points,
        day_key: dayKey,
        today_logged: (todayRows ?? 0) > 0,
        rank: entry ? await rankFor(db, points.total) : null,
        participants: participants ?? 0,
        referral: referralBlock(cfg, profile?.referral_code ?? null, score?.friends_credited ?? 0),
        age_eligible: profile?.age === null || profile?.age === undefined || profile.age >= cfg.min_age,
        min_age: cfg.min_age,
        entry_points: cfg.entry_points,
        daily_points: cfg.daily_points,
    };
}

// ── Leaderboard ─────────────────────────────────────────────────────────────

interface BoardRow {
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    colour: string;
    points: number;
}
interface Board {
    top: BoardRow[];
    participants: number;
    expiresAt: number;
}
let boardCache: Board | null = null;

function displayName(p: Row | undefined): string {
    if (!p) return 'Stash user';
    if (p.nickname) return p.nickname;
    if (p.username) return p.username;
    if (typeof p.full_name === 'string' && p.full_name.trim()) return p.full_name.trim().split(/\s+/)[0];
    return 'Stash user';
}

async function buildBoard(db: ServiceClient): Promise<Board> {
    const [{ data: rows }, { count: participants }] = await Promise.all([
        db.from('giveaway_scores')
            .select('user_id, points, colour, entered_at')
            .neq('effective_level', 'excluded')
            .gt('points', 0)
            .order('points', { ascending: false })
            .order('entered_at', { ascending: true })
            .limit(TOP_N),
        db.from('giveaway_entries').select('user_id', { count: 'exact', head: true }),
    ]);

    const ids = (rows ?? []).map((r: Row) => r.user_id);
    const { data: profiles } = ids.length
        ? await db.from('profiles').select('id, nickname, username, full_name, avatar_url').in('id', ids)
        : { data: [] };

    return {
        participants: participants ?? 0,
        top: (rows ?? []).map((r: Row) => {
            const p = (profiles ?? []).find((x: Row) => x.id === r.user_id);
            return {
                user_id: r.user_id,
                display_name: displayName(p),
                avatar_url: p?.avatar_url ?? null,
                colour: r.colour,
                points: r.points ?? 0,
            };
        }),
        expiresAt: Date.now() + BOARD_CACHE_TTL_MS,
    };
}

async function leaderboard(db: ServiceClient, userId: string, cfg: GiveawayConfig) {
    if (!cfg.active) {
        return { active: false, generated_at: new Date().toISOString(), participants: 0, top: [], you: null };
    }
    if (!boardCache || boardCache.expiresAt < Date.now()) boardCache = await buildBoard(db);

    // The caller's own row is resolved per-request, never from the cached board:
    // they may sit outside the top 20, or be shadow-excluded from it entirely.
    const { data: score } = await db
        .from('giveaway_scores').select('points').eq('user_id', userId).maybeSingle();
    const you = score ? { rank: await rankFor(db, score.points ?? 0), points: score.points ?? 0 } : null;

    return {
        active: true,
        generated_at: new Date().toISOString(),
        participants: boardCache.participants,
        top: boardCache.top.map((r, i) => ({
            rank: i + 1,
            user_id: r.user_id,
            display_name: r.display_name,
            avatar_url: r.avatar_url,
            colour: r.colour,
            points: r.points,
            is_you: r.user_id === userId,
        })),
        you,
    };
}

// ── Dispatch ────────────────────────────────────────────────────────────────

const ADMIN_ACTIONS = new Set(['review_queue', 'review_resolve', 'adjust']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    let body: RequestBody = {};
    try { body = (await req.json()) ?? {}; } catch { /* status by default */ }
    const action = typeof body.action === 'string' ? body.action : 'status';

    try {
        const { user, serviceClient } = ADMIN_ACTIONS.has(action)
            ? await requireBenchAdmin(req)
            : await requireAuthenticatedUser(req);
        const db = serviceClient;
        const cfg = await loadConfig(db);

        switch (action) {
            case 'status': {
                await recordObservation(db, user.id, body.device, req);
                if (!cfg.active) return json(inactiveStatus(cfg), 200, req);
                const status = await buildStatus(db, user.id, cfg);
                await refreshRisk(db, user.id, cfg, false);
                return json(status, 200, req);
            }

            case 'enter': {
                if (typeof body.colour !== 'string' || !cfg.colours.includes(body.colour)) {
                    return json({ error: 'Pick one of the available colours' }, 400, req);
                }
                if (body.tos_accepted !== true) {
                    return json({ error: 'Terms must be accepted to enter' }, 400, req);
                }
                await recordObservation(db, user.id, body.device, req);

                const { data: result, error } = await db.rpc('giveaway_enter', {
                    p_user_id: user.id,
                    p_colour: body.colour,
                });
                if (error) return json({ error: error.message }, 500, req);
                if (!result?.ok) {
                    const status = result?.status ?? 'unknown';
                    const message = status === 'inactive'
                        ? 'The giveaway is not open'
                        : status === 'invalid_colour'
                            ? 'Pick one of the available colours'
                            : status === 'profile_pending'
                                ? 'Finish setting up your profile first'
                                : 'Could not enter the giveaway';
                    return json({ error: message }, status === 'inactive' ? 409 : 400, req);
                }

                await refreshRisk(db, user.id, cfg, true);
                const status = await buildStatus(db, user.id, cfg);
                return json({ ...status, first_time: result.status === 'entered' }, 200, req);
            }

            case 'leaderboard':
                return json(await leaderboard(db, user.id, cfg), 200, req);

            case 'review_queue': {
                const level = typeof body.level === 'string' ? body.level : 'review';
                if (!['ok', 'review', 'excluded', 'all'].includes(level)) {
                    return json({ error: 'level must be ok|review|excluded|all' }, 400, req);
                }
                const { data, error } = await db.rpc('giveaway_review_queue', { p_level: level });
                if (error) return json({ error: error.message }, 500, req);
                return json(data ?? { items: [], counts: { ok: 0, review: 0, excluded: 0 } }, 200, req);
            }

            case 'review_resolve': {
                if (typeof body.user_id !== 'string' || !UUID_RE.test(body.user_id)) {
                    return json({ error: 'user_id must be a uuid' }, 400, req);
                }
                if (body.verdict !== 'clear' && body.verdict !== 'exclude') {
                    return json({ error: 'verdict must be clear|exclude' }, 400, req);
                }
                const { data, error } = await db.rpc('giveaway_review_resolve', {
                    p_user_id: body.user_id,
                    p_verdict: body.verdict,
                    p_note: body.note ?? null,
                });
                if (error) return json({ error: error.message }, 500, req);
                if (!data?.ok) {
                    return json({ error: data?.status === 'not_entered' ? 'That user has not entered' : 'Could not resolve' },
                        data?.status === 'not_entered' ? 404 : 400, req);
                }
                // A verdict changes the ring signal on whoever referred them.
                const { data: profile } = await db
                    .from('profiles').select('referred_by').eq('id', body.user_id).maybeSingle();
                if (profile?.referred_by) await refreshRisk(db, profile.referred_by, cfg, true, false);
                return json({ ok: true, status: data.status }, 200, req);
            }

            case 'adjust': {
                if (typeof body.user_id !== 'string' || !UUID_RE.test(body.user_id)) {
                    return json({ error: 'user_id must be a uuid' }, 400, req);
                }
                if (typeof body.points !== 'number' || !Number.isInteger(body.points) || body.points === 0) {
                    return json({ error: 'points must be a non-zero integer' }, 400, req);
                }
                const { data, error } = await db.rpc('giveaway_ledger_adjust', {
                    p_user_id: body.user_id,
                    p_points: body.points,
                    p_note: body.note ?? null,
                });
                if (error) return json({ error: error.message }, 500, req);
                if (!data?.ok) return json({ error: data?.status ?? 'Could not adjust' }, 400, req);
                return json(data, 200, req);
            }

            default:
                return json({ error: `Unknown action: ${action}` }, 400, req);
        }
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[giveaway] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
