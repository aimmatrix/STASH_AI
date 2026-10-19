// What Stash Bot learns about living with you, kept on this phone for this account.
//
// Three kinds of memory:
//  - tricks: skills that grow with practice, a little each day, so a wave goes from stiff
//    to smooth over a week rather than in one sitting;
//  - preferences: things you said (explicit, kept until you change them) or showed again
//    and again (observed, kept only after repeated evidence over more than one visit, and
//    they fade unless seen again);
//  - moments: a few shared milestones (his first balanced coin, a goal you finished).
// Every entry says where it came from and when. One accidental tap never becomes a
// preference. The whole thing is per account (the owner id is stored inside and checked
// on load) and can be reset from the Stash screen. His soul's own memories (how he is
// treated) live in stashBotMind.ts and on the server; this file never touches them.

import type { LifeStage, PreferenceKey } from './types';

export type TrickId = 'wave' | 'coinBalance';

export interface Trick {
    /** 0–1. Shown, not hidden: the scene plays a better wave at a higher skill. */
    skill: number;
    /** Practice counted so far (at most PRACTICE_PER_DAY a day). */
    practice: number;
    today: { day: string; n: number };
    lastAt: number;
    /** The first time skill passed MASTERED. */
    masteredAt?: number;
}

export interface Preference {
    key: PreferenceKey;
    value: boolean;
    provenance: 'explicit' | 'observed';
    /** 1 for explicit; observed grows with evidence. */
    confidence: number;
    at: number;
    /** Observed preferences fade; explicit ones never expire. */
    expiresAt: number | null;
}

/** Evidence for an observed preference, before it counts. */
interface Evidence { n: number; visits: number; lastVisit: number; lastAt: number }

export type MomentKind = 'met' | 'first_balance' | 'trick_mastered' | 'goal_done' | 'grew';
export interface Moment { kind: MomentKind; at: number; v?: Record<string, string> }

export interface Intention {
    project: 'coinBalance';
    /** Attempts so far in this go. */
    attempts: number;
    progress: number;
    /** Paused by an interruption, waiting to be picked up again. */
    paused: boolean;
    /** He kept the coin in his hand when interrupted. */
    holding: boolean;
    at: number;
    expiresAt: number;
}

export interface CompanionMemory {
    v: 1;
    owner: string;
    tricks: Record<TrickId, Trick>;
    prefs: Preference[];
    evidence: Partial<Record<PreferenceKey, Evidence>>;
    moments: Moment[];
    /** Milestones and events already celebrated, so a retry or a second delivery stays quiet. */
    celebrated: string[];
    visits: { count: number; lastAt: number; lastGreetAt: number };
    intention: Intention | null;
    /** His greeting gesture once he knows you (from his seed, so it is always his). */
    signature: 'salute' | 'doubleWave' | 'antennaBlink' | null;
}

export const PRACTICE_PER_DAY = 3;
export const MASTERED = 0.8;
const MAX_MOMENTS = 24;
const MAX_CELEBRATED = 200;
const OBSERVED_DAYS = 30;
const DAY = 86_400_000;
/** Each stage can only get so good: a baby's wave is always a baby's wave. */
const STAGE_CAP: Record<LifeStage, number> = { baby: 0.35, kid: 0.6, teen: 0.85, grown: 1 };

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const newTrick = (now: number): Trick => ({ skill: 0, practice: 0, today: { day: dayOf(now), n: 0 }, lastAt: 0 });

export function newMemory(owner: string, now: number): CompanionMemory {
    return {
        v: 1, owner,
        tricks: { wave: newTrick(now), coinBalance: newTrick(now) },
        prefs: [], evidence: {}, moments: [{ kind: 'met', at: now }], celebrated: [],
        visits: { count: 0, lastAt: 0, lastGreetAt: 0 }, intention: null, signature: null,
    };
}

/** Skill from practice: quick at first, slower near the top, capped by stage. */
export function skillFor(practice: number, stage: LifeStage): number {
    return Math.min(STAGE_CAP[stage], 1 - Math.exp(-practice / 9));
}

/** He practised a trick. Counts at most PRACTICE_PER_DAY times a day, so learning spans visits. */
export function practise(m: CompanionMemory, id: TrickId, stage: LifeStage, now: number, success = true): CompanionMemory {
    const t = m.tricks[id] ?? newTrick(now);
    const day = dayOf(now);
    const today = t.today.day === day ? t.today : { day, n: 0 };
    if (today.n >= PRACTICE_PER_DAY) return { ...m, tricks: { ...m.tricks, [id]: { ...t, today, lastAt: now } } };
    const practice = t.practice + (success ? 1 : 0.5);
    const skill = Math.max(t.skill, skillFor(practice, stage));
    const mastered = t.masteredAt ?? (skill >= MASTERED ? now : undefined);
    const next: Trick = { skill, practice, today: { day, n: today.n + 1 }, lastAt: now, ...(mastered ? { masteredAt: mastered } : {}) };
    let out: CompanionMemory = { ...m, tricks: { ...m.tricks, [id]: next } };
    if (mastered && !t.masteredAt) out = addMoment(out, { kind: 'trick_mastered', at: now, v: { trick: id } });
    if (id === 'coinBalance' && success && !m.moments.some((x) => x.kind === 'first_balance')) out = addMoment(out, { kind: 'first_balance', at: now });
    return out;
}

export function addMoment(m: CompanionMemory, moment: Moment): CompanionMemory {
    const moments = [...m.moments, moment];
    // keep the first meeting, then the newest
    const kept = moments.length <= MAX_MOMENTS ? moments : [moments[0], ...moments.slice(-(MAX_MOMENTS - 1))];
    return { ...m, moments: kept };
}

export function wasCelebrated(m: CompanionMemory, key: string): boolean {
    return m.celebrated.includes(key);
}
export function markCelebrated(m: CompanionMemory, key: string): CompanionMemory {
    if (m.celebrated.includes(key)) return m;
    return { ...m, celebrated: [...m.celebrated, key].slice(-MAX_CELEBRATED) };
}

/** Something the user said, from settings or a reply. Replaces any observed guess. */
export function setPreference(m: CompanionMemory, key: PreferenceKey, value: boolean, now: number): CompanionMemory {
    const prefs = m.prefs.filter((p) => p.key !== key);
    prefs.push({ key, value, provenance: 'explicit', confidence: 1, at: now, expiresAt: null });
    const { [key]: _drop, ...evidence } = m.evidence;
    return { ...m, prefs, evidence };
}

/**
 * Something the user did that hints at a liking (tapping his antenna, clapping after a
 * trick). Becomes a preference only after 4 times over at least 2 visits; never
 * overrides what they said.
 */
export function observe(m: CompanionMemory, key: PreferenceKey, now: number): CompanionMemory {
    if (m.prefs.some((p) => p.key === key && p.provenance === 'explicit')) return m;
    const e = m.evidence[key] ?? { n: 0, visits: 0, lastVisit: -1, lastAt: 0 };
    const visit = m.visits.count;
    const next: Evidence = { n: e.n + 1, visits: e.visits + (e.lastVisit === visit ? 0 : 1), lastVisit: visit, lastAt: now };
    let out: CompanionMemory = { ...m, evidence: { ...m.evidence, [key]: next } };
    if (next.n >= 4 && next.visits >= 2) {
        const confidence = Math.min(0.9, 0.4 + next.n * 0.05);
        const prefs = out.prefs.filter((p) => p.key !== key);
        prefs.push({ key, value: true, provenance: 'observed', confidence, at: now, expiresAt: now + OBSERVED_DAYS * DAY });
        out = { ...out, prefs };
    }
    return out;
}

/** The preference's value with its confidence (0 when unknown or expired). */
export function likes(m: CompanionMemory, key: PreferenceKey, now: number): number {
    const p = m.prefs.find((x) => x.key === key && (x.expiresAt === null || x.expiresAt > now));
    return p && p.value ? p.confidence : 0;
}
export function prefers(m: CompanionMemory, key: PreferenceKey, now: number): boolean {
    return likes(m, key, now) > 0;
}

/** A visit starts: count it, drop what has expired. */
export function startVisit(m: CompanionMemory, now: number, seed: number): CompanionMemory {
    const count = m.visits.count + 1;
    // after five visits he has a greeting of his own
    const signature = m.signature ?? (count >= 5 ? (['salute', 'doubleWave', 'antennaBlink'] as const)[seed % 3] : null);
    return {
        ...m,
        visits: { ...m.visits, count, lastAt: now },
        prefs: m.prefs.filter((p) => p.expiresAt === null || p.expiresAt > now),
        intention: m.intention && m.intention.expiresAt > now ? m.intention : null,
        signature,
    };
}

// ── loading ─────────────────────────────────────────────────────────────────

const num = (v: unknown, d: number, lo = 0, hi = Number.MAX_SAFE_INTEGER) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const PREF_KEYS: readonly PreferenceKey[] = ['less_chat', 'likes_coin_trick', 'likes_antenna', 'no_greeting'];
const MOMENT_KINDS: readonly MomentKind[] = ['met', 'first_balance', 'trick_mastered', 'goal_done', 'grew'];

/**
 * Read a saved memory for `owner`. Anything for another account, an unknown version or a
 * damaged value gives a fresh memory, never someone else's.
 */
export function parseMemory(raw: unknown, owner: string, now: number): CompanionMemory {
    const fresh = newMemory(owner, now);
    if (!raw || typeof raw !== 'object') return fresh;
    const r = raw as Record<string, unknown>;
    if (r.v !== 1 || r.owner !== owner) return fresh;
    const trick = (v: unknown): Trick => {
        const t = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
        const td = (t.today && typeof t.today === 'object' ? t.today : {}) as Record<string, unknown>;
        return {
            skill: num(t.skill, 0, 0, 1), practice: num(t.practice, 0, 0, 10_000),
            today: { day: typeof td.day === 'string' ? td.day : dayOf(now), n: num(td.n, 0, 0, PRACTICE_PER_DAY) },
            lastAt: num(t.lastAt, 0, 0, now),
            ...(typeof t.masteredAt === 'number' ? { masteredAt: num(t.masteredAt, now, 0, now) } : {}),
        };
    };
    const tr = (r.tricks && typeof r.tricks === 'object' ? r.tricks : {}) as Record<string, unknown>;
    const prefs = Array.isArray(r.prefs) ? r.prefs.flatMap((p): Preference[] => {
        const o = (p && typeof p === 'object' ? p : null) as Record<string, unknown> | null;
        if (!o || !PREF_KEYS.includes(o.key as PreferenceKey) || typeof o.value !== 'boolean') return [];
        const provenance = o.provenance === 'explicit' ? 'explicit' : 'observed';
        return [{ key: o.key as PreferenceKey, value: o.value, provenance, confidence: num(o.confidence, 0.5, 0, 1), at: num(o.at, now, 0, now), expiresAt: provenance === 'explicit' ? null : num(o.expiresAt, now, 0) }];
    }) : [];
    const ev = (r.evidence && typeof r.evidence === 'object' ? r.evidence : {}) as Record<string, unknown>;
    const evidence: Partial<Record<PreferenceKey, Evidence>> = {};
    for (const k of PREF_KEYS) {
        const e = ev[k] as Record<string, unknown> | undefined;
        if (e && typeof e === 'object') evidence[k] = { n: num(e.n, 0, 0, 1000), visits: num(e.visits, 0, 0, 1000), lastVisit: num(e.lastVisit, -1, -1), lastAt: num(e.lastAt, 0, 0, now) };
    }
    const moments = Array.isArray(r.moments) ? r.moments.flatMap((x): Moment[] => {
        const o = (x && typeof x === 'object' ? x : null) as Record<string, unknown> | null;
        if (!o || !MOMENT_KINDS.includes(o.kind as MomentKind)) return [];
        const v = o.v && typeof o.v === 'object' ? Object.fromEntries(Object.entries(o.v as Record<string, unknown>).filter(([, s]) => typeof s === 'string').map(([k, s]) => [k, String(s).slice(0, 40)])) : undefined;
        return [{ kind: o.kind as MomentKind, at: num(o.at, now, 0, now), ...(v ? { v } : {}) }];
    }).slice(-MAX_MOMENTS) : fresh.moments;
    const vi = (r.visits && typeof r.visits === 'object' ? r.visits : {}) as Record<string, unknown>;
    const it = (r.intention && typeof r.intention === 'object' ? r.intention : null) as Record<string, unknown> | null;
    const intention: Intention | null = it && it.project === 'coinBalance' && num(it.expiresAt, 0) > now
        ? { project: 'coinBalance', attempts: num(it.attempts, 0, 0, 50), progress: num(it.progress, 0, 0, 1), paused: it.paused === true, holding: it.holding === true, at: num(it.at, now, 0, now), expiresAt: num(it.expiresAt, now) }
        : null;
    const sig = (['salute', 'doubleWave', 'antennaBlink'] as const).find((s) => s === r.signature) ?? null;
    return {
        v: 1, owner,
        tricks: { wave: trick(tr.wave), coinBalance: trick(tr.coinBalance) },
        prefs, evidence, moments: moments.length ? moments : fresh.moments,
        celebrated: Array.isArray(r.celebrated) ? r.celebrated.filter((s): s is string => typeof s === 'string').slice(-MAX_CELEBRATED) : [],
        visits: { count: num(vi.count, 0, 0, 1e6), lastAt: num(vi.lastAt, 0, 0, now), lastGreetAt: num(vi.lastGreetAt, 0, 0, now) },
        intention, signature: sig,
    };
}
