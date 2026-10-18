// Stash Bot's mind: the server calls.
//
// stash_bot_soul (supabase/migrations/20261017150000_stash_bot_soul.sql) says which
// bot is alive and, after a death, what its gravestone says. The stash-bot-mind edge
// function moves its feelings and asks the AI for words. Both can be missing (not
// deployed yet, offline): callers fall back to a local bot (lib/stashBot/local.ts)
// so Stash Bot still has a personality and reacts, it just remembers on this phone.

import {
    parseFeelings,
    parseMemories,
    type BotEvent,
    type BotFeelings,
    type BotMemory,
    type BotMood,
    type BotMove,
} from '../../supabase/functions/_shared/stashBotMind';
import { supabase } from '../supabase';
import { STASH_PET_DEMO } from '../stashPet/demoServer';

export interface BotLife {
    lifeNo: number;
    seed: number;
    bornAt: number;
    feelings: BotFeelings | null;
    memories: BotMemory[];
    lastLine: string | null;
    lastLineAt: number | null;
}

export interface BotGrave {
    lifeNo: number;
    seed: number;
    bornAt: number;
    diedAt: number;
    memories: BotMemory[];
    feelings: BotFeelings | null;
    epitaph: string | null;
    lastWords: string | null;
    stats: { points: number; lifetime: number; stage: string; items: number; days: number };
}

export interface BotSoulState { life: BotLife | null; grave: BotGrave | null }

export interface BotReply {
    /** The bot's own words (already in the user's language), or a key for a translated line. */
    line: string | null;
    fallbackKey: string | null;
    move: BotMove;
    mood: BotMood;
    sceneMood: 'happy' | 'worried' | 'angry';
    feelings: BotFeelings;
    memories: BotMemory[];
}

export type BotCallError = 'pro_required' | 'unavailable' | 'offline' | 'rate_limited' | 'dead' | 'unknown';

const MISSING = new Set(['PGRST202', '42883', 'PGRST205', '42P01']);
const ms = (v: unknown) => { const n = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(n) ? n : null; };
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

export function parseSoul(raw: unknown, now = Date.now()): BotSoulState | null {
    if (!raw || typeof raw !== 'object' || (raw as Record<string, unknown>).ok !== true) return null;
    const r = raw as Record<string, unknown>;
    const life = r.life && typeof r.life === 'object' ? (r.life as Record<string, unknown>) : null;
    const grave = r.grave && typeof r.grave === 'object' ? (r.grave as Record<string, unknown>) : null;
    const feelings = (v: unknown) => (v && typeof v === 'object' && Object.keys(v).length ? parseFeelings(v, now) : null);
    const stats = (grave?.final_stats && typeof grave.final_stats === 'object' ? grave.final_stats : {}) as Record<string, unknown>;
    return {
        life: life ? {
            lifeNo: num(life.life_no, 1),
            seed: num(life.seed, 1),
            bornAt: ms(life.born_at) ?? now,
            feelings: feelings(life.feelings),
            memories: parseMemories(life.memories),
            lastLine: typeof life.last_line === 'string' ? life.last_line : null,
            lastLineAt: ms(life.last_line_at),
        } : null,
        grave: grave ? {
            lifeNo: num(grave.life_no, 1),
            seed: num(grave.seed, 1),
            bornAt: ms(grave.born_at) ?? now,
            diedAt: ms(grave.died_at) ?? now,
            memories: parseMemories(grave.memories),
            feelings: feelings(grave.feelings),
            epitaph: typeof grave.epitaph === 'string' ? grave.epitaph : null,
            lastWords: typeof grave.last_words === 'string' ? grave.last_words : null,
            stats: { points: num(stats.points), lifetime: num(stats.lifetime), stage: typeof stats.stage === 'string' ? stats.stage : 'baby', items: num(stats.items), days: Math.max(1, num(stats.days, 1)) },
        } : null,
    };
}

export async function fetchBotSoul(): Promise<{ ok: true; value: BotSoulState } | { ok: false; error: BotCallError }> {
    if (STASH_PET_DEMO) return { ok: false, error: 'unavailable' }; // the demo keeps its bot on the phone
    try {
        const { data, error } = await supabase.rpc('stash_bot_soul');
        if (error) return { ok: false, error: MISSING.has(String(error.code)) ? 'unavailable' : /network|fetch/i.test(error.message) ? 'offline' : 'unknown' };
        const s = parseSoul(data);
        return s ? { ok: true, value: s } : { ok: false, error: 'unknown' };
    } catch {
        return { ok: false, error: 'offline' };
    }
}

async function invoke(body: Record<string, unknown>): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: BotCallError }> {
    if (STASH_PET_DEMO) return { ok: false, error: 'unavailable' };
    try {
        const { data, error } = await supabase.functions.invoke('stash-bot-mind', { body });
        if (!error && data && typeof data === 'object') return { ok: true, data: data as Record<string, unknown> };
        const status = (error as { context?: { status?: number } } | null)?.context?.status;
        if (status === 402) return { ok: false, error: 'pro_required' };
        if (status === 404 || status === 503) return { ok: false, error: 'unavailable' };
        if (status === 429) return { ok: false, error: 'rate_limited' };
        if (status === 409) return { ok: false, error: 'dead' };
        return { ok: false, error: /fetch|network/i.test(String(error?.message ?? '')) ? 'offline' : 'unknown' };
    } catch {
        return { ok: false, error: 'offline' };
    }
}

const MOVES: readonly BotMove[] = ['none', 'wave', 'spin', 'dance', 'cross', 'shake', 'surprise', 'flex', 'cheer'];
const MOODS: readonly BotMood[] = ['adoring', 'happy', 'sassy', 'clingy', 'dramatic', 'chill', 'sulking', 'hurt', 'scared', 'cold'];

/** Tell the mind what happened; it answers with words, a move and how it feels now. */
export async function askBot(events: BotEvent[], lang: string, hour: number): Promise<{ ok: true; value: BotReply } | { ok: false; error: BotCallError }> {
    const r = await invoke({ action: 'react', events, lang, hour });
    if (!r.ok) return r;
    const d = r.data, now = Date.now();
    const line = typeof d.line === 'string' && d.line.trim() ? d.line.trim() : null;
    const fallbackKey = typeof d.fallback_key === 'string' ? d.fallback_key : null;
    if (!line && !fallbackKey) return { ok: false, error: 'unknown' };
    return {
        ok: true,
        value: {
            line,
            fallbackKey,
            move: MOVES.includes(d.move as BotMove) ? (d.move as BotMove) : 'none',
            mood: MOODS.includes(d.mood as BotMood) ? (d.mood as BotMood) : 'happy',
            sceneMood: d.scene_mood === 'angry' || d.scene_mood === 'worried' ? d.scene_mood : 'happy',
            feelings: parseFeelings(d.feelings, now),
            memories: parseMemories(d.memories),
        },
    };
}

/** The gravestone words (written once by the AI, then kept). null = use the phone's own. */
export async function askEulogy(lang: string): Promise<{ epitaph: string; lastWords: string } | null> {
    const r = await invoke({ action: 'eulogy', lang });
    if (!r.ok) return null;
    const { epitaph, last_words: lastWords } = r.data;
    return typeof epitaph === 'string' && typeof lastWords === 'string' && epitaph && lastWords ? { epitaph, lastWords } : null;
}
