// Stash, the money pet: the server calls.
//
// Every number (points, stage, battery) comes from the server functions in
// supabase/migrations/20261016120000_stash_pet.sql. This file never computes a
// balance; it only reads what the server returns and shapes it for the screen.

import { supabase } from '../supabase';
import { demoRpc, STASH_PET_DEMO } from './demoServer';
import {
    cleanLook,
    lifeFromDays,
    lookForServer,
    stageForLifetime,
    type StashLife,
    type StashLook,
    type StashStage,
} from './catalog';
import { parseGoals, type ClaimableGoal, type StashGoals } from './goals';
import { parseHabits, type BodySizeProgress, type StashHabits } from './habits';

export type StashEarnReason = 'welcome' | 'daily_log' | 'goal_deposit' | 'week_under_budget' | 'pro_daily' | 'daily_goal' | 'weekly_goal';

export interface StashPetState {
    /** Server-local day for visual pacing, when supplied by the current server. */
    today?: string;
    /** Device-local visual progress, added by useStashPet and restored from its per-user cache. */
    bodySize?: BodySizeProgress;
    balance: number;
    lifetime: number;
    stage: StashStage;
    look: StashLook;
    dead: boolean;
    daysSinceLog: number;
    life: StashLife;
    owned: string[];
    loggedToday: boolean;
    goalToday: boolean;
    reboots: number;
    /** What the last 14 days of spending look like to Stash (null until the habits migration is live). */
    habits: StashHabits | null;
    /** Points this sync paid out, with why (for the celebration). */
    earned: number;
    events: { reason: StashEarnReason; points: number }[];
    created: boolean;
    /** Today's Pro +5 is in (Pro only; false until stash_pet_pro_daily answers). */
    proToday?: boolean;
    /** What the person called it at sign-up ("Bix"); null = "Stash Bot". Null until stash_bot_name_and_sleep is live. */
    name?: string | null;
    /** Not Pro: asleep, and its 7-day clock is stopped (stash_bot_name_and_sleep). */
    asleep?: boolean;
    // ── stash_bot_lifecycle (owner rules 3 Nov 2026). All absent/false on an older server. ──
    /** Trial or Pro ended on a bot that had been on: switched off, dies at offDiesAt unless Pro returns. */
    switchedOff?: boolean;
    offDiesAt?: string | null;
    /** Day 7 with no expense: 48 hours (until rescueUntil) to use a spare battery. */
    dying?: boolean;
    rescueUntil?: string | null;
    /** Spares this account has left, of 3. One per bot. */
    sparesLeft?: number;
    canUseSpare?: boolean;
    /** This bot has already had its one spare. */
    sparedThisLife?: boolean;
    diedReason?: 'battery' | 'switched_off' | null;
    /** When it shut down (null while alive). */
    diedAt?: string | null;
    /** What this sync changed in the bot's life (kept apart from payout events). */
    lifecycleEvents?: { reason: 'dying' | 'died'; cause?: 'battery' | 'switched_off' }[];
}

export type StashPetError = 'unavailable' | 'offline' | 'signed_out' | 'unknown';

/** The server functions are not live yet (migration not applied), or the network failed. */
const FUNCTION_MISSING = new Set(['PGRST202', '42883', 'PGRST205', '42P01']);

function classify(error: { code?: string; message?: string } | null): StashPetError {
    if (!error) return 'unknown';
    if (error.code && FUNCTION_MISSING.has(error.code)) return 'unavailable';
    if (error.code === '42501') return 'signed_out';
    if (/network|fetch|timed? ?out|offline/i.test(error.message || '')) return 'offline';
    return 'unknown';
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function parseState(raw: unknown): StashPetState | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const lifetime = Math.max(0, num(r.lifetime));
    const dead = r.dead === true;
    const daysSinceLog = Math.max(0, Math.min(7, num(r.days_since_log)));
    const stage = (['baby', 'kid', 'teen', 'grown'] as const).includes(r.stage as StashStage)
        ? (r.stage as StashStage)
        : stageForLifetime(lifetime);
    const events = Array.isArray(r.events)
        ? (r.events as unknown[])
            .map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>) : null))
            .filter((e): e is Record<string, unknown> => !!e && typeof e.reason === 'string')
            .map((e) => ({ reason: e.reason as StashEarnReason, points: num(e.points) }))
        : [];
    return {
        today: typeof r.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.today) ? r.today : undefined,
        balance: Math.max(0, num(r.balance)),
        lifetime,
        stage,
        look: cleanLook(r.look),
        dead,
        daysSinceLog,
        life: lifeFromDays(daysSinceLog, dead),
        owned: Array.isArray(r.owned) ? (r.owned as unknown[]).filter((k): k is string => typeof k === 'string') : [],
        loggedToday: r.logged_today === true,
        goalToday: r.goal_today === true,
        reboots: num(r.reboots),
        habits: parseHabits(r.habits),
        earned: Math.max(0, num(r.earned)),
        events,
        created: r.created === true,
        proToday: r.pro_today === true,
        name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : null,
        asleep: r.asleep === true,
        switchedOff: r.switched_off === true,
        offDiesAt: isoOrNull(r.off_dies_at),
        dying: r.dying === true && !dead,
        rescueUntil: isoOrNull(r.rescue_until),
        sparesLeft: typeof r.spares_left === 'number' ? Math.max(0, Math.min(3, r.spares_left)) : undefined,
        canUseSpare: r.can_use_spare === true && !dead,
        sparedThisLife: r.spared_this_life === true,
        diedReason: r.died_reason === 'battery' || r.died_reason === 'switched_off' ? r.died_reason : null,
        diedAt: isoOrNull(r.died_at),
        lifecycleEvents: Array.isArray(r.lifecycle_events)
            ? (r.lifecycle_events as unknown[])
                .map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>) : null))
                .filter((e): e is Record<string, unknown> => !!e && (e.reason === 'dying' || e.reason === 'died'))
                .map((e) => ({
                    reason: e.reason as 'dying' | 'died',
                    cause: e.cause === 'battery' || e.cause === 'switched_off' ? e.cause : undefined,
                }))
            : [],
    };
}

function isoOrNull(v: unknown): string | null {
    return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: StashPetError; detail?: string };

async function call(fn: string, args?: Record<string, unknown>): Promise<Result<Record<string, unknown>>> {
    if (STASH_PET_DEMO) return { ok: true, value: await demoRpc(fn, args) };
    try {
        const { data, error } = await supabase.rpc(fn, args);
        if (error) return { ok: false, error: classify(error), detail: error.message };
        if (!data || typeof data !== 'object') return { ok: false, error: 'unknown' };
        return { ok: true, value: data as Record<string, unknown> };
    } catch (e) {
        return { ok: false, error: classify({ message: e instanceof Error ? e.message : String(e) }) };
    }
}

/** Create the pet on first call, pay out what was earned, run the battery clock. */
export async function syncStashPet(): Promise<Result<StashPetState>> {
    const r = await call('stash_pet_sync');
    if (!r.ok) return r;
    const s = parseState(r.value);
    return s ? { ok: true, value: s } : { ok: false, error: 'unknown' };
}

export type BuyFailure = 'not_enough_points' | 'too_young' | 'shut_down' | 'unknown_item' | 'pro_required' | StashPetError;

export async function buyStashItem(key: string): Promise<{ ok: true; state: StashPetState; price: number } | { ok: false; reason: BuyFailure; shortBy?: number }> {
    const r = await call('stash_pet_buy', { p_item_key: key });
    if (!r.ok) return { ok: false, reason: r.error };
    if (r.value.ok !== true) {
        const reason = (['not_enough_points', 'too_young', 'shut_down', 'unknown_item', 'pro_required'] as const).find((x) => x === r.value.error);
        return { ok: false, reason: reason ?? 'unknown', shortBy: num(r.value.short_by) || undefined };
    }
    const s = parseState(r.value);
    return s ? { ok: true, state: s, price: num(r.value.price) } : { ok: false, reason: 'unknown' };
}

export async function saveStashLook(look: StashLook): Promise<Result<StashPetState>> {
    const r = await call('stash_pet_set_look', { p_look: lookForServer(look) });
    if (!r.ok) return r;
    if (r.value.ok !== true) return { ok: false, error: 'unknown', detail: String(r.value.error ?? '') };
    const s = parseState(r.value);
    return s ? { ok: true, value: s } : { ok: false, error: 'unknown' };
}

export type NameFailure = 'too_long' | 'bad_name' | 'no_pet' | StashPetError;

/** Save the bot's name (blank = back to "Stash Bot"). The pet must exist: call syncStashPet first. */
export async function setStashBotName(name: string): Promise<{ ok: true; state: StashPetState } | { ok: false; reason: NameFailure }> {
    const r = await call('stash_pet_set_name', { p_name: name });
    if (!r.ok) return { ok: false, reason: r.error };
    if (r.value.ok !== true) {
        const reason = (['too_long', 'bad_name', 'no_pet'] as const).find((x) => x === r.value.error);
        return { ok: false, reason: reason ?? 'unknown' };
    }
    const s = parseState(r.value);
    return s ? { ok: true, state: s } : { ok: false, reason: 'unknown' };
}

/**
 * Today's asleep card (botOnboarding): mark a not-Pro account's bot asleep and read it, with
 * no battery clock and no payouts. null = no bot, offline, or a server without
 * stash_bot_name_and_sleep (then nothing is shown, and the old clock is never run).
 */
export async function sleepStashPet(): Promise<StashPetState | null> {
    const r = await call('stash_pet_sleep');
    if (!r.ok || r.value.none === true) return null;
    return parseState(r.value);
}

export type SpareFailure = 'not_dying' | 'too_late' | 'no_spare' | 'pro_required' | 'shut_down' | 'no_pet' | StashPetError;

/**
 * The "Use spare battery" tap (stash_bot_lifecycle). Safe to call twice: a bot already
 * rescued comes back ok with alreadyRescued and uses nothing.
 */
export async function insertSpareBattery(): Promise<{ ok: true; state: StashPetState; alreadyRescued: boolean } | { ok: false; reason: SpareFailure; state?: StashPetState }> {
    const r = await call('stash_pet_use_spare');
    if (!r.ok) return { ok: false, reason: r.error };
    const s = parseState(r.value);
    if (r.value.ok !== true) {
        const reason = (['not_dying', 'too_late', 'no_spare', 'pro_required', 'shut_down', 'no_pet'] as const).find((x) => x === r.value.error);
        return { ok: false, reason: reason ?? 'unknown', state: s ?? undefined };
    }
    return s ? { ok: true, state: s, alreadyRescued: r.value.already_rescued === true } : { ok: false, reason: 'unknown' };
}

export async function rebootStashPet(): Promise<Result<{ state: StashPetState; pointsLost: number }>> {
    const r = await call('stash_pet_reboot');
    if (!r.ok) return r;
    if (r.value.ok !== true) return { ok: false, error: 'unknown', detail: String(r.value.error ?? '') };
    const s = parseState(r.value);
    return s ? { ok: true, value: { state: s, pointsLost: num(r.value.points_lost) } } : { ok: false, error: 'unknown' };
}

export type ProDailyResult =
    | { ok: true; claimed: boolean; points: number; state: StashPetState }
    | { ok: false; reason: 'pro_required' | 'no_pet' | 'shut_down' | StashPetError };

/**
 * Pro: +5 the first time the app is opened each day (stash_pet_pro_daily). Safe to
 * call on every open: the server pays once per local day and says whether this call did.
 */
export async function claimProDaily(): Promise<ProDailyResult> {
    const r = await call('stash_pet_pro_daily');
    if (!r.ok) return { ok: false, reason: r.error };
    if (r.value.ok !== true) {
        const reason = (['pro_required', 'no_pet', 'shut_down'] as const).find((x) => x === r.value.error);
        return { ok: false, reason: reason ?? 'unknown' };
    }
    const s = parseState(r.value);
    return s ? { ok: true, claimed: r.value.claimed === true, points: num(r.value.points), state: s } : { ok: false, reason: 'unknown' };
}

/**
 * Today's goal and this week's goals (stash_pet_goals), paying whatever is newly done. claim:
 * a goal only the phone can see (a pat, a new outfit); the server counts it only on the day it
 * is today's goal. null = not live yet (migration not applied), offline, or shut down.
 */
export async function fetchStashGoals(claim?: ClaimableGoal): Promise<StashGoals | null> {
    const r = await call('stash_pet_goals', claim ? { p_claim: claim } : {});
    return r.ok ? parseGoals(r.value) : null;
}

/** The live price list (owner tunes prices in stash_pet_catalog). */
export async function fetchStashPrices(): Promise<Map<string, { price: number; minStage: StashStage }> | null> {
    if (STASH_PET_DEMO) return null;
    try {
        const { data, error } = await supabase.from('stash_pet_catalog').select('item_key, price, min_stage').eq('active', true);
        if (error || !Array.isArray(data)) return null;
        const m = new Map<string, { price: number; minStage: StashStage }>();
        for (const row of data as { item_key: string; price: number; min_stage: StashStage }[]) {
            m.set(row.item_key, { price: row.price, minStage: row.min_stage });
        }
        return m;
    } catch {
        return null;
    }
}

export type GymFailure = 'not_enough_points' | 'too_young' | 'shut_down' | 'already_today' | 'daily_limit' | 'rest' | StashPetError;

/** Record a completed workout. First daily session costs 25; extras are free. */
export async function stashGym(): Promise<{ ok: true; state: StashPetState } | { ok: false; reason: GymFailure; shortBy?: number }> {
    const { randomUUID } = require('expo-crypto') as { randomUUID: () => string };
    let r = await call('stash_pet_workout', { p_request_id: randomUUID() });
    // Older servers keep the old once-daily rules until the additive migration is applied.
    if (!r.ok && r.error === 'unavailable') r = await call('stash_pet_gym');
    if (!r.ok) return { ok: false, reason: r.error };
    if (r.value.ok !== true) {
        const reason = (['not_enough_points', 'too_young', 'shut_down', 'already_today', 'daily_limit', 'rest'] as const).find((x) => x === r.value.error);
        return { ok: false, reason: reason ?? 'unknown', shortBy: num(r.value.short_by) || undefined };
    }
    const s = parseState(r.value);
    return s ? { ok: true, state: s } : { ok: false, reason: 'unknown' };
}
