// supabase/functions/giveaway/index.ts
//
// Back-to-school MacBook Neo giveaway — the ONE endpoint the client talks to
// (docs/GIVEAWAY_BTS_2026.md, lib/giveaway.ts).
//
// POST {action:'status'|'enter'|'leaderboard'}                        → authenticated user
// POST {action:'review_queue'|'review_resolve'|'adjust'|'recompute'}  → ADMIN_USER_IDS only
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
import { mapSignals, RISK_DEFAULT_THRESHOLDS, scoreRisk } from '../_shared/giveawayRisk.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const BOARD_CACHE_TTL_MS = 60_000;
const RISK_STALE_MS = 15 * 60_000;
const TOP_N = 20;
// Colour changes are cheap for the user and expensive for us (an RPC + a full
// risk recompute each). Ten writes an hour is far above any real indecision.
const ENTER_LIMIT_PER_HOUR = 10;
const ENTER_LIMIT_WINDOW_SECS = 3600;
// `status` is a WRITING call (device/IP observation, quest sync, a risk
// refresh every 15 min) plus ~10 reads. An honest session makes a handful; a
// script hammering it is the cheapest way to load the DB from one account.
const STATUS_LIMIT_PER_HOUR = 240;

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
    /** Option A (migration 20260904100000): one-time quests, streak
     *  milestones, and the second draw over post-window daily logs. */
    quest_points: Record<string, number>;
    streak_bonuses: Record<string, number>;
    retention_ends_at: string | null;
    retention_prize: string | null;
}

/** Mirrors the INSERTs in migrations 20260903100000 + 20260904100000. */
const CONFIG_DEFAULTS: GiveawayConfig = {
    active: false,
    // 5 September 2026 at 00:00 Europe/London (BST, UTC+1).
    starts_at: '2026-09-04T23:00:00Z',
    // 1 October 2026 at 00:00 Europe/London (BST, UTC+1).
    ends_at: '2026-09-30T23:00:00Z',
    prize: 'MacBook Neo',
    colours: ['silver', 'blush', 'indigo', 'citrus'],
    entry_points: 2,
    daily_points: 1,
    referral_day_points: 1,
    referral_days: 5,
    referral_points_cap: 50,
    min_age: 16,
    risk_review_threshold: RISK_DEFAULT_THRESHOLDS.review,
    risk_exclude_threshold: RISK_DEFAULT_THRESHOLDS.exclude,
    quest_points: { connect: 5, budget: 3, goal: 3, notifications: 3 },
    streak_bonuses: { '7': 3, '14': 5, '30': 8 },
    // Ships disabled; the runbook enables it once the build that understands
    // `phase` has adoption (see the migration comment).
    retention_ends_at: null,
    retention_prize: '1 year of Stash Pro',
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
    // Positive-integer maps only; a malformed row falls back to the default
    // so the points the client shows always match what the SQL awards.
    const intMap = (k: keyof GiveawayConfig, d: Record<string, number>) => {
        const v = m.get(k);
        if (!v || typeof v !== 'object' || Array.isArray(v)) return d;
        const out: Record<string, number> = {};
        for (const [key, val] of Object.entries(v as Record<string, unknown>)) {
            if (typeof val === 'number' && Number.isInteger(val) && val > 0) out[key] = val;
        }
        return Object.keys(out).length ? out : d;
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
        quest_points: intMap('quest_points', CONFIG_DEFAULTS.quest_points),
        streak_bonuses: intMap('streak_bonuses', CONFIG_DEFAULTS.streak_bonuses),
        // A JSON null row disables the retention draw — str() maps it to null,
        // and the SQL side (giveaway_phase) treats it the same way.
        retention_ends_at: m.has('retention_ends_at') ? str('retention_ends_at', null) : CONFIG_DEFAULTS.retention_ends_at,
        retention_prize: str('retention_prize', CONFIG_DEFAULTS.retention_prize),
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

/**
 * Probed live 2026-09-04: Cloudflare sets `cf-connecting-ip` to the real
 * client and rejects any client-supplied value outright (error 1000), and the
 * gateway REWRITES x-forwarded-for rather than appending — a spoofed XFF never
 * reaches the function. Prefer the header that cannot be forged, keep XFF as
 * the fallback for any path that skips Cloudflare.
 */
function clientIp(req: Request): string {
    const cf = req.headers.get('cf-connecting-ip');
    if (cf) return cf.trim();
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

/**
 * Stable hash of a device.
 *
 * With an install_id (or a vendor_id) the hash identifies a real handset, and
 * a collision between two accounts genuinely means "same phone". WITHOUT one,
 * the inputs are only platform + model + OS major + screen — which every owner
 * of the same popular handset shares, so a model-only hash would collide
 * across thousands of unrelated entrants and hand each of them a
 * `shared_device` reason worth 45+ points. That is an exclusion for owning an
 * iPhone 15.
 *
 * So when there is no hardware id, the caller's user_id goes into the hash:
 * the row is still a stable per-user device key (dedupe on repeat calls still
 * works), but it can never equal another account's. Cross-user device overlap
 * is then driven by install_id / vendor_id equality alone — see the matching
 * guard in giveaway_signals / giveaway_review_queue.
 */
async function deviceHashOf(d: DeviceSignals, userId: string): Promise<string> {
    const osMajor = String(d.os_version ?? '').split('.')[0] ?? '';
    const installId = typeof d.install_id === 'string' && d.install_id.length > 0 ? d.install_id : '';
    const vendorId = typeof d.vendor_id === 'string' && d.vendor_id.length > 0 ? d.vendor_id : '';
    const hardwareId = installId || vendorId;
    return await sha256Hex([
        d.platform ?? '',
        d.model ?? '',
        osMajor,
        d.screen ?? '',
        vendorId,
        installId,
        hardwareId ? '' : `user:${userId}`,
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
            const hash = await deviceHashOf(device, userId);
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

/**
 * Recompute one entrant's risk. Writes the four risk_* columns and NOTHING
 * else — review_verdict is a human's decision and must survive every
 * recomputation, which is what makes "cleared" stick.
 *
 * `cascade` refreshes the referrer once (the referral_ring signal is scored on
 * the referrer, so a referee turning bad has to move THEIR row). One level, no
 * recursion: a ring of referrers cannot make this walk the whole graph.
 *
 * Returns false only when the score could NOT be established (signals RPC or
 * the write failed) so the admin `recompute` sweep can report exactly which
 * entrants still carry a stale score. A user who has not entered, or whose
 * score is simply still fresh, is not a failure.
 */
async function refreshRisk(
    db: ServiceClient,
    userId: string,
    cfg: GiveawayConfig,
    force: boolean,
    cascade = true,
): Promise<boolean> {
    try {
        const { data: entry } = await db
            .from('giveaway_entries')
            .select('risk_computed_at')
            .eq('user_id', userId)
            .maybeSingle();
        if (!entry) return true; // nothing to score until they enter
        if (!force && entry.risk_computed_at) {
            const age = Date.now() - new Date(entry.risk_computed_at).getTime();
            if (Number.isFinite(age) && age < RISK_STALE_MS) return true;
        }

        const { data: raw, error } = await db.rpc('giveaway_signals', { p_user_id: userId });
        if (error || !raw) return false;

        const result = scoreRisk(mapSignals(raw as Row), {
            review: cfg.risk_review_threshold,
            exclude: cfg.risk_exclude_threshold,
        });
        const { error: writeError } = await db.from('giveaway_entries').update({
            risk_score: result.score,
            risk_level: result.level,
            risk_reasons: result.reasons,
            risk_computed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }).eq('user_id', userId);
        if (writeError) return false;

        if (cascade) {
            const { data: profile } = await db
                .from('profiles').select('referred_by').eq('id', userId).maybeSingle();
            if (profile?.referred_by) {
                await refreshRisk(db, profile.referred_by, cfg, true, false);
            }
        }
        return true;
    } catch (e) {
        console.warn('[giveaway] risk refresh skipped:', e instanceof Error ? e.message : e);
        return false;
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
        points: { total: 0, entry: 0, daily: 0, referral: 0, quests: 0, streak: 0 },
        day_key: new Date().toISOString().slice(0, 10),
        today_logged: false,
        rank: null,
        participants: 0,
        referral: referralBlock(cfg, null, 0),
        age_eligible: true,
        min_age: cfg.min_age,
        entry_points: cfg.entry_points,
        daily_points: cfg.daily_points,
        phase: null,
        quests: [],
        streak: { current: 0, bonuses: cfg.streak_bonuses, earned: [] },
        // Round two is a surprise mechanic — nothing about it leaves the
        // server while the giveaway is off.
        retention: { ends_at: null, prize: null, points: 0 },
    };
}

// ── Option A: quests / streak / retention ───────────────────────────────────

interface QuestRow { code: string; points: number; done: boolean; ready: boolean }
interface QuestsSync {
    phase: 'main' | 'retention' | null;
    quests: QuestRow[];
    streak: { current: number; bonuses: Record<string, number>; earned: number[] };
}

function retentionBlock(cfg: GiveawayConfig, points: number) {
    return { ends_at: cfg.retention_ends_at, prize: cfg.retention_prize, points };
}

/**
 * Awards any newly-satisfied one-time quest (server-side, on state) and
 * returns the quest/streak picture. Runs BEFORE the score read in buildStatus
 * so a quest earned on this very open is already in `points`. Failure here
 * must never take the status call down: the user just sees no quests until
 * the next open.
 */
async function syncQuests(db: ServiceClient, userId: string, cfg: GiveawayConfig): Promise<QuestsSync> {
    const empty: QuestsSync = { phase: null, quests: [], streak: { current: 0, bonuses: cfg.streak_bonuses, earned: [] } };
    try {
        const { data, error } = await db.rpc('giveaway_quests_sync', { p_user_id: userId });
        if (error || !data || typeof data !== 'object') {
            if (error) console.warn('[giveaway] quests sync failed:', error.message);
            return empty;
        }
        const raw = data as Row;
        const phase = raw.phase === 'main' || raw.phase === 'retention' ? raw.phase : null;
        const quests: QuestRow[] = Array.isArray(raw.quests)
            ? raw.quests
                .filter((q: Row) => q && typeof q.code === 'string')
                .map((q: Row) => ({
                    code: q.code,
                    points: typeof q.points === 'number' ? q.points : 0,
                    done: q.done === true,
                    ready: q.ready === true,
                }))
            : [];
        const streakRaw = (raw.streak ?? {}) as Row;
        const bonuses = streakRaw.bonuses && typeof streakRaw.bonuses === 'object' && !Array.isArray(streakRaw.bonuses)
            ? (streakRaw.bonuses as Record<string, number>)
            : cfg.streak_bonuses;
        const earned = Array.isArray(streakRaw.earned)
            ? streakRaw.earned.filter((n: unknown): n is number => typeof n === 'number')
            : [];
        return {
            phase,
            quests,
            streak: { current: typeof streakRaw.current === 'number' ? streakRaw.current : 0, bonuses, earned },
        };
    } catch (e) {
        console.warn('[giveaway] quests sync threw:', e instanceof Error ? e.message : e);
        return empty;
    }
}

/**
 * Age policy (H3, founder-decided): a KNOWN age below min_age may not enter
 * and cannot win. A null age — or the 0/negative that an onboarding quirk can
 * leave behind — is UNKNOWN, not underage: those users enter, stay eligible,
 * and prove their age at claim time from the winner dossier. Mirrors
 * giveaway_scores.eligible and the guard in giveaway_enter.
 */
function ageEligible(age: unknown, minAge: number): boolean {
    if (typeof age !== 'number' || !Number.isFinite(age)) return true;
    return age <= 0 || age >= minAge;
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
    // Sequenced before the score read on purpose (see syncQuests).
    const extras = await syncQuests(db, userId, cfg);

    const SCORE_COLS = 'points, entry_points, daily_points, referral_points, quest_points, streak_points, retention_points, friends_credited';
    const LEGACY_SCORE_COLS = 'points, entry_points, daily_points, referral_points, friends_credited';

    const [{ data: profile }, { data: entry }, scoreRes, { count: participants }] = await Promise.all([
        db.from('profiles').select('referral_code, age').eq('id', userId).maybeSingle(),
        db.from('giveaway_entries').select('colour, entered_at, timezone').eq('user_id', userId).maybeSingle(),
        db.from('giveaway_scores').select(SCORE_COLS).eq('user_id', userId).maybeSingle(),
        db.from('giveaway_entries').select('user_id', { count: 'exact', head: true }),
    ]);

    // Deploy-order guard: if this function ships before migration
    // 20260904100000, the new columns 42703 and a null score would render
    // every entrant at 0 points / last place. Fall back to the legacy column
    // list instead of serving zeros.
    let score: Row | null = scoreRes.data ?? null;
    if (scoreRes.error) {
        console.warn('[giveaway] score select failed, retrying legacy columns:', scoreRes.error.message);
        const legacy = await db.from('giveaway_scores').select(LEGACY_SCORE_COLS).eq('user_id', userId).maybeSingle();
        if (legacy.error) console.error('[giveaway] legacy score select failed:', legacy.error.message);
        score = legacy.data ?? null;
    }

    // Round two is for people already in the draw. Entry is closed after
    // ends_at (giveaway_enter → 'closed'), so a non-entrant in the retention
    // window must see the giveaway as not running — on THIS build and on every
    // older one — rather than an "Enter" CTA that can only fail.
    if (extras.phase === 'retention' && !entry) return inactiveStatus(cfg);

    // The day key MUST come from the same source the trigger and
    // giveaway_ledger_adjust use, or "today_logged" disagrees with the ledger
    // for anyone who has travelled: the timezone pinned on the entry (blank →
    // Europe/London inside giveaway_day_key, never the live profile).
    const pinnedTz = typeof entry?.timezone === 'string' ? entry.timezone : '';
    const { data: dayKeyRaw } = await db.rpc('giveaway_day_key', {
        p_at: new Date().toISOString(),
        p_tz: pinnedTz,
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
        quests: score?.quest_points ?? 0,
        streak: score?.streak_points ?? 0,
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
        age_eligible: ageEligible(profile?.age, cfg.min_age),
        min_age: cfg.min_age,
        entry_points: cfg.entry_points,
        daily_points: cfg.daily_points,
        phase: extras.phase,
        quests: extras.quests,
        streak: extras.streak,
        retention: retentionBlock(cfg, score?.retention_points ?? 0),
    };
}

// ── Leaderboard ─────────────────────────────────────────────────────────────

interface BoardRow {
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    colour: string;
    points: number;
    /** Board tie-break, and the key for splicing an excluded caller back in. */
    entered_at: string;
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
                entered_at: r.entered_at ?? '',
            };
        }),
        expiresAt: Date.now() + BOARD_CACHE_TTL_MS,
    };
}

/**
 * Insert the caller into the cached board at the position they WOULD occupy,
 * then trim back to TOP_N.
 *
 * Shadow exclusion only works if it is unobservable. An excluded entrant whose
 * points put them 4th sees a board that skips straight from 3rd to 5th and a
 * `you.rank` of 4 that appears nowhere in the list — a tell anyone comparing
 * two phones would spot in seconds. So the board is built once, user-agnostic
 * and cached, and the caller's own row is spliced in per request.
 *
 * Ordering matches buildBoard: points DESC, then entered_at ASC.
 */
function spliceCaller(top: BoardRow[], self: BoardRow): BoardRow[] {
    let at = 0;
    while (
        at < top.length
        && (top[at].points > self.points
            || (top[at].points === self.points && top[at].entered_at <= self.entered_at))
    ) at++;
    const merged = top.slice();
    merged.splice(at, 0, self);
    return merged.slice(0, TOP_N);
}

async function leaderboard(db: ServiceClient, userId: string, cfg: GiveawayConfig) {
    if (!cfg.active) {
        return { active: false, generated_at: new Date().toISOString(), participants: 0, top: [], you: null };
    }
    if (!boardCache || boardCache.expiresAt < Date.now()) boardCache = await buildBoard(db);

    // The caller's own row is resolved per-request, never from the cached board:
    // they may sit outside the top 20, or be shadow-excluded from it entirely.
    const { data: score } = await db
        .from('giveaway_scores')
        .select('points, colour, entered_at, effective_level')
        .eq('user_id', userId).maybeSingle();
    const points = score?.points ?? 0;
    const you = score ? { rank: await rankFor(db, points), points } : null;

    // An excluded caller is missing from the cached board, so their view is
    // rebuilt with their own row put back where it belongs. Everyone else's
    // board — and the cache — is untouched.
    let top = boardCache.top;
    if (score && score.effective_level === 'excluded' && points > 0) {
        const { data: self } = await db
            .from('profiles').select('id, nickname, username, full_name, avatar_url')
            .eq('id', userId).maybeSingle();
        top = spliceCaller(top, {
            user_id: userId,
            display_name: displayName(self ?? undefined),
            avatar_url: self?.avatar_url ?? null,
            colour: score.colour,
            points,
            entered_at: score.entered_at ?? '',
        });
    }

    return {
        active: true,
        generated_at: new Date().toISOString(),
        participants: boardCache.participants,
        top: top.map((r, i) => ({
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

const ADMIN_ACTIONS = new Set(['review_queue', 'review_resolve', 'adjust', 'recompute']);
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
                // The kill switch means STOP: an inactive giveaway writes no
                // device rows and no IP rows. Fingerprinting users for a promo
                // that has been switched off is data we have no basis to keep,
                // and it would keep accruing silently after a mid-promo abort.
                if (!cfg.active) return json(inactiveStatus(cfg), 200, req);
                // Per user (see `enter`); a limiter hiccup (null) never blocks.
                const { data: statusAllowed } = await db.rpc('rate_limit_hit', {
                    p_bucket: 'giveaway_status',
                    p_ip: user.id,
                    p_limit: STATUS_LIMIT_PER_HOUR,
                    p_window_secs: ENTER_LIMIT_WINDOW_SECS,
                });
                if (statusAllowed === false) {
                    return json({ error: 'Too many requests — try again later' }, 429, req);
                }
                await recordObservation(db, user.id, body.device, req);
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

                // Per USER, not per IP: entry is authenticated, and a shared
                // campus NAT must not let one farmer lock out a whole hall.
                const { data: allowed } = await db.rpc('rate_limit_hit', {
                    p_bucket: 'giveaway_enter',
                    p_ip: user.id,
                    p_limit: ENTER_LIMIT_PER_HOUR,
                    p_window_secs: ENTER_LIMIT_WINDOW_SECS,
                });
                if (allowed === false) {
                    return json({ error: 'Too many changes — try again later' }, 429, req);
                }

                await recordObservation(db, user.id, body.device, req);

                // Re-picking the colour they already have is a no-op, and the
                // client sends it on every re-render of the entry card. Doing
                // the RPC + a forced risk recompute for it turns one tap into
                // an amplification lever (giveaway_signals is the heaviest
                // query in the feature).
                const { data: existing } = await db
                    .from('giveaway_entries').select('colour').eq('user_id', user.id).maybeSingle();
                if (existing && existing.colour === body.colour) {
                    const unchanged = await buildStatus(db, user.id, cfg);
                    return json({ ...unchanged, first_time: false }, 200, req);
                }

                const { data: result, error } = await db.rpc('giveaway_enter', {
                    p_user_id: user.id,
                    p_colour: body.colour,
                });
                if (error) {
                    // Never hand a PostgREST message to the client: it leaks
                    // schema and, in a constraint violation, other users' data.
                    console.error('[giveaway] enter failed:', error.message);
                    return json({ error: 'Could not enter the giveaway' }, 500, req);
                }
                if (!result?.ok) {
                    const status = result?.status ?? 'unknown';
                    if (status === 'underage') return json({ error: 'underage' }, 403, req);
                    const message = status === 'inactive'
                        ? 'The giveaway is not open'
                        : status === 'closed'
                            ? 'The giveaway has closed'
                            : status === 'invalid_colour'
                                ? 'Pick one of the available colours'
                                : status === 'profile_pending'
                                    ? 'Finish setting up your profile first'
                                    : 'Could not enter the giveaway';
                    return json({ error: message },
                        status === 'inactive' || status === 'closed' ? 409 : 400, req);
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

            // Risk is otherwise only computed when a user touches the feature,
            // so a quiet entrant can reach the draw never scored at all, and a
            // threshold change never reaches anyone who stopped opening the
            // app. This is the pre-draw sweep: run it, THEN triage the queue.
            case 'recompute': {
                if (typeof body.user_id === 'string') {
                    if (!UUID_RE.test(body.user_id)) {
                        return json({ error: 'user_id must be a uuid' }, 400, req);
                    }
                    const ok = await refreshRisk(db, body.user_id, cfg, true);
                    return json({ ok: true, recomputed: ok ? 1 : 0, failed: ok ? [] : [body.user_id] }, 200, req);
                }

                const { data: rows, error } = await db.from('giveaway_entries').select('user_id');
                if (error) {
                    console.error('[giveaway] recompute list failed:', error.message);
                    return json({ error: 'Could not list entries' }, 500, req);
                }
                const failed: string[] = [];
                let recomputed = 0;
                // Sequential on purpose: giveaway_signals is the heaviest query
                // in the feature and this runs over every entrant. Cascade is
                // off because the sweep visits the referrers anyway.
                for (const row of (rows ?? []) as Row[]) {
                    const id = String(row.user_id);
                    if (await refreshRisk(db, id, cfg, true, false)) recomputed++;
                    else failed.push(id);
                }
                return json({ ok: true, recomputed, failed }, 200, req);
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
