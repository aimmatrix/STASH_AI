// Stash Bot's words on the phone: everything the bot says or shows that isn't the
// AI's own reply, translated through the app's English-source tables
// (constants/i18n/stashBotStrings.ts).

import {
    FALLBACK_EPITAPHS,
    FALLBACK_LAST_WORDS,
    FALLBACK_LINES,
    MEMORY_TEMPLATES,
    type BotEvent,
    type BotFeelings,
    type BotMemory,
    type BotMood,
    type BotMove,
    type BotSoul,
    type BotVoice,
} from '../../supabase/functions/_shared/stashBotMind';
import { fillTokens, translateUiString } from '../i18n/translationStore';

const t = (s: string) => translateUiString(s);

export const VOICE_NAMES: Record<BotVoice, string> = {
    diva: 'Drama queen',
    gremlin: 'Little gremlin',
    butler: 'Posh butler',
    emo: 'Moody teen',
    sunshine: 'Ray of sunshine',
    nan: 'Sweet nan',
    influencer: 'Influencer',
    detective: 'Detective',
    cat: 'Robot cat',
    philosopher: 'Tiny philosopher',
    mum: 'Caring mum',
    forming: 'Getting to know you',
};

export const MOOD_NAMES: Record<BotMood, string> = {
    adoring: 'Adores you',
    happy: 'In a good mood',
    sassy: 'Feeling sassy',
    clingy: 'Missed you',
    dramatic: 'Being dramatic',
    chill: 'Chilled out',
    sulking: 'Sulking',
    hurt: 'Feeling hurt',
    scared: 'Scared of dying',
    cold: 'Giving you the cold shoulder',
};

export const voiceName = (v: BotVoice) => t(VOICE_NAMES[v] ?? VOICE_NAMES.forming);
/** Who it is, for the bubble and the gravestone: "Getting to know you" until it settles into someone. */
export const personalityName = (soul: Pick<BotSoul, 'voice'>) => voiceName(soul.voice);
export const moodName = (m: BotMood) => t(MOOD_NAMES[m]);

/** One of the phone's own lines for a fallback key, the same one for the same minute. */
export function fallbackText(key: string, seed: number, now: number): string {
    const lines = FALLBACK_LINES[key] ?? FALLBACK_LINES.idle;
    return t(lines[(seed + Math.floor(now / 60000)) % lines.length]);
}

/** A memory in the user's language. */
export function memoryLabel(m: BotMemory): string {
    if (m.t) return m.t;
    const template = MEMORY_TEMPLATES[m.k ?? ''];
    if (!template) return '';
    const vars: Record<string, string> = {};
    for (const [k, v] of Object.entries(m.v ?? {})) vars[`{${k}}`] = k === 'item' || k === 'stage' ? t(v) : k === 'voice' ? voiceName(v as BotVoice) : v;
    return fillTokens(t(template), vars);
}

export const epitaphFor = (voice: BotVoice) => t(FALLBACK_EPITAPHS[voice]);
export const lastWordsFallback = () => t(FALLBACK_LAST_WORDS);

/** A move to go with the phone's own line, so a reaction is never just words. */
export function moveFor(key: string, f: BotFeelings): BotMove {
    switch (key) {
        case 'born': case 'open_love': case 'pet': return 'wave';
        case 'poke': case 'woke': case 'open_sulk': return 'cross';
        case 'away': return f.grudge > 20 ? 'cross' : 'surprise';
        case 'gift': case 'week_good': return 'dance';
        case 'log': case 'goal': return 'cheer';
        case 'gym': return 'flex';
        case 'grew': case 'formed': return 'surprise';
        case 'critical': case 'glitch': case 'over_budget': return 'shake';
        default: return 'none';
    }
}

/** Roman numerals for a bot's number on its gravestone: Stash Bot II. */
export function roman(n: number): string {
    if (n <= 1) return '';
    const table: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let out = '', x = Math.min(3999, Math.floor(n));
    for (const [v, s] of table) while (x >= v) { out += s; x -= v; }
    return out;
}

/** Merge a new event into a queue: gentle pats add up instead of piling up. */
export function queueEvent(queue: readonly BotEvent[], e: BotEvent): BotEvent[] {
    const last = queue[queue.length - 1];
    if (e.kind === 'pet' && last?.kind === 'pet') return [...queue.slice(0, -1), { ...last, n: (last.n ?? 1) + (e.n ?? 1), at: e.at }];
    return [...queue, e].slice(-30);
}
