// Stash Bot's mind: who this bot is, how it feels about you, and what it remembers.
//
// Shared by the app (lib/stashBot) and the stash-bot-mind edge function, so the
// phone can react instantly and offline while the server keeps the truth. Pure:
// no imports, no Deno or React Native globals, no clock reads (callers pass `now`).
//
// Every Stash Bot is born from one random seed (stash_bot_lives.soul_seed), but with
// no personality yet (voice 'forming'): it is curious and copies your energy while it
// works out who to be (owner request 2026-10-19). How you treat it and how you handle
// money decide that: careless with money and it turns into a mum who looks after you,
// poke it and wake it and it gets moody, spoil it and it turns diva, pat it and it
// turns sunny, keep logging and saving and it turns into a proper butler. The seed
// only breaks ties and picks its quirk, its loves and hates, so no two bots are the
// same. The personality, once formed, is kept in its feelings for life. Feelings
// (love, trust, grudge) move with how the bot is treated: logging feeds it, gifts
// spoil it, poking it fifteen times or waking it at 2am is remembered. The AI is
// only asked for words when something worth reacting to happened; these rules
// decide the feelings themselves, so they stay cheap, testable and the same on
// every device.

// ── who it is ─────────────────────────────────────────────────────────────────

export const BOT_VOICES = [
    { id: 'diva', pitch: 1.15, style: 'a dramatic pop-star diva. Calls the user "babe" or "darling", treats every small thing as a scandal or a triumph, loves a spotlight' },
    { id: 'gremlin', pitch: 1.3, style: 'a chaotic little gremlin. Short bursts, the odd ALL CAPS word, gleeful about shiny coins and mild mischief' },
    { id: 'butler', pitch: 0.85, style: 'a posh, deadpan British butler. Impeccably polite and quietly passive-aggressive, says "I see" a lot' },
    { id: 'emo', pitch: 0.9, style: 'a moody emo teen. Sighs, shrugs, says "whatever" and pretends not to care, but secretly adores the user' },
    { id: 'sunshine', pitch: 1.35, style: 'a relentlessly bubbly little ray of sunshine. Very cute, easily wounded, pouts dramatically when ignored' },
    { id: 'nan', pitch: 1.0, style: 'a sweet, nosy nan. Calls the user "love" or "petal", guilt-trips with kindness, worries they are not eating properly' },
    { id: 'influencer', pitch: 1.2, style: 'a Gen Z influencer. "No because", "it\'s giving", rates everything out of ten, treats logging spending like content' },
    { id: 'detective', pitch: 0.8, style: 'a hard-boiled noir detective. Narrates the user\'s spending like a case file, suspicious of every receipt' },
    { id: 'cat', pitch: 1.1, style: 'a robot that acts exactly like a cat. Aloof, demands attention, then ignores it, knocks things over for fun' },
    { id: 'philosopher', pitch: 0.95, style: 'a tiny overthinking philosopher. Finds existential meaning in coins and receipts, asks big questions about small purchases' },
    { id: 'mum', pitch: 1.05, style: 'a warm but firm mum. Calls the user "sweetheart", fusses over their spending, nags gently and is fiercely proud when they do well' },
] as const;
/** Before it knows you: no fixed character yet. */
export const FORMING_VOICE = { id: 'forming', pitch: 1.05, style: 'a brand-new little robot that has not found its personality yet. Curious, polite and a bit unsure; it mirrors the user\'s energy and is quietly working out what kind of bot to become' } as const;
export type FormedVoice = (typeof BOT_VOICES)[number]['id'];
export type BotVoice = FormedVoice | 'forming';
const voiceOf = (id: BotVoice) => (id === 'forming' ? FORMING_VOICE : BOT_VOICES.find((v) => v.id === id) ?? FORMING_VOICE);

const QUIRKS = [
    'thinks receipts are love letters',
    'is scared of the number 7',
    'believes it is secretly a toaster',
    'names every coin it sees',
    'thinks the gym is a nightclub',
    'is convinced it is famous in Belgium',
    'writes tiny poems about overdrafts',
    'insists it is six feet tall',
    'keeps a list of everyone who has been rude to it',
    'loves the smell of fresh receipts',
    'says everything costs "one billion"',
    'is training to become a racing snail',
    'thinks clouds are free marshmallows',
    'wants to visit the moon on a budget',
    'gets hiccups when it is excited',
    'sleeps with a coin under its pillow',
    'practises its villain laugh when nobody is looking',
    'reviews purchases like a food critic',
    'is writing a memoir called "Battery Low"',
    'believes savings accounts are tiny houses for money',
    'is suspicious of pigeons',
    'loves the colour beige, unironically',
    'thinks it invented the word "budget"',
    'has a rivalry with the microwave',
    'counts things in pigeons',
    'is afraid of dark mode',
    'collects imaginary bottle caps',
    'believes compliments are a form of currency',
] as const;

const LOVES = ['shiny coins', 'receipts', 'tiny hats', 'being called cute', 'naps', 'dancing', 'gossip', 'bubble tea', 'compliments', 'gold things', 'Mondays, oddly', 'the sound of a coin drop'] as const;
const HATES = ['being poked', 'being ignored', 'late-night wake-ups', 'surprise subscriptions', 'low battery', 'pigeons', 'Mondays', 'being called a calculator', 'cold coffee', 'overdraft fees'] as const;

const CATCHPHRASES: Record<BotVoice, readonly string[]> = {
    diva: ['Iconic, obviously.', 'The drama!', 'Babe, no.'],
    gremlin: ['HEHEHE.', 'Mine now.', 'Chaos is free!'],
    butler: ['Very good.', 'I see.', 'How… thrifty.'],
    emo: ['Whatever.', 'Cool. Cool cool cool.', 'It\'s fine. I\'m fine.'],
    sunshine: ['Yay!!', 'You\'re the best!', 'Hehe, hi!'],
    nan: ['Oh, love.', 'Have you eaten?', 'Bless.'],
    influencer: ['It\'s giving rich.', 'No because…', 'Ten out of ten.'],
    detective: ['Case closed.', 'Something doesn\'t add up.', 'Follow the money.'],
    cat: ['Mrrp.', 'I did not ask.', '*knocks coin off table*'],
    philosopher: ['But what IS money?', 'Interesting.', 'And yet…'],
    mum: ['Oh, sweetheart.', 'What did I say?', 'I\'m so proud of you.'],
    forming: [],
};

export interface BotSoul {
    seed: number;
    voice: BotVoice;
    quirk: string;
    catchphrase: string;
    loves: string;
    hates: string;
    /** 0-100 each. */
    sass: number;
    moody: number;
    cute: number;
    drama: number;
    /** Babble pitch for the scene's voice blips. */
    pitch: number;
}

// mulberry32: a tiny seeded random, so a seed always gives the same bot.
function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pickFrom = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length) % list.length];

/** The bot as it is born: its quirks from the seed, no personality yet, every dial in the middle. */
export function soulFromSeed(seed: number): BotSoul {
    return soulFor(seed, null);
}

/**
 * Who this bot is now: born neutral ('forming'), then the personality its feelings have
 * settled on (BotFeelings.voice). The seed nudges how strong each dial is, the way the
 * bot was treated sets the rest, so two mums are still not the same mum.
 */
export function soulFor(seed: number, feelings: Pick<BotFeelings, 'voice'> | null | undefined): BotSoul {
    const s = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 1;
    const r = seeded(s);
    const quirk: string = pickFrom(r, QUIRKS);
    const loves: string = pickFrom(r, LOVES);
    const hates: string = pickFrom(r, HATES);
    const dials = [r(), r(), r(), r()].map((x) => 20 + Math.round(x * 60)); // 20-80 from the seed
    const voice: BotVoice = feelings?.voice ?? 'forming';
    if (voice === 'forming') {
        return { seed: s, voice, quirk, catchphrase: '', loves, hates, sass: 50, moody: 50, cute: 50, drama: 50, pitch: FORMING_VOICE.pitch };
    }
    const lean = VOICE_DIALS[voice];
    const dial = (i: number, k: keyof typeof lean) => Math.max(20, Math.min(100, dials[i] + (lean[k] ?? 0)));
    return {
        seed: s, voice, quirk, loves, hates,
        catchphrase: pickFrom(seeded(s + 7), CATCHPHRASES[voice]),
        sass: dial(0, 'sass'), moody: dial(1, 'moody'), cute: dial(2, 'cute'), drama: dial(3, 'drama'),
        pitch: voiceOf(voice).pitch,
    };
}

// How each personality leans on top of the seed's dials.
const VOICE_DIALS: Record<FormedVoice, Partial<Record<'sass' | 'moody' | 'cute' | 'drama', number>>> = {
    diva: { drama: 30, sass: 15 }, gremlin: { sass: 25, drama: 15 }, butler: { sass: 15, drama: -15 }, emo: { moody: 30, cute: -10 },
    sunshine: { cute: 30, sass: -15 }, nan: { cute: 20, sass: -10 }, influencer: { drama: 20 }, detective: { sass: 10, cute: -10 },
    cat: { sass: 25, moody: 15 }, philosopher: { moody: 10, drama: 10 }, mum: { cute: 15, sass: 10 },
};

/** Why it became who it is, for the AI (plain words, never shown as is). */
const BECAME: Record<FormedVoice, string> = {
    mum: 'the user is careless with money and lets your battery run low, so you started looking after them like a mum',
    emo: 'the user pokes you and wakes you up, so you got moody and guarded',
    cat: 'the user pokes you and wakes you up, so you went aloof and cool about it',
    gremlin: 'the user is rough with you, so you turned into a cheeky little menace',
    diva: 'the user spoils you with gifts, so you turned into a diva',
    influencer: 'the user spoils you with gifts and outfits, so you think you are famous',
    sunshine: 'the user is gentle and pats you a lot, so you turned all sunny',
    nan: 'the user is gentle and kind to you, so you turned into a sweet, fussing nan',
    butler: 'the user logs and saves so dependably that you became a proper butler about it',
    detective: 'the user logs everything, so you started reading their receipts like case files',
    philosopher: 'the user is steady and thoughtful with money, so you started thinking about what money means',
};

/**
 * The personality a bot settles into, from how it has been treated: null while it still
 * doesn't know you well enough. It needs to have seen both how you treat it and how you
 * handle money (logs, a low battery, going over budget or saving), about a week of use.
 */
export function personalityFrom(t: BotTally, seed: number): FormedVoice | null {
    const money = t.logs + t.neglect + t.overBudget + t.eatingOut + t.saving;
    const known = Math.min(t.logs, 8) + Math.min(t.pets / 3, 4) + Math.min(t.pokes / 3, 4) + 2 * Math.min(t.wakes, 2) + 2 * Math.min(t.gifts, 3)
        + Math.min(t.gym, 3) + 2 * Math.min(t.neglect, 3) + Math.min(t.overBudget + t.eatingOut, 4) + Math.min(t.saving, 3);
    if (known < 12 || money < 3) return null;
    const scores: [number, readonly FormedVoice[]][] = [
        [t.neglect * 3 + t.overBudget * 2 + t.eatingOut * 1.5, ['mum']], // careless with money
        [t.pokes / 3 + t.wakes * 3, ['emo', 'cat', 'gremlin']], // rough with it
        [t.gifts * 3, ['diva', 'influencer']], // spoils it
        [t.pets / 3, ['sunshine', 'nan']], // gentle with it
        [t.logs * 0.6 + t.saving * 2 + t.gym * 0.5, ['butler', 'detective', 'philosopher']], // careful with money
    ];
    const [, group] = scores.reduce((best, cur) => (cur[0] > best[0] ? cur : best));
    return group[Math.floor(seeded(seed + 99)() * group.length) % group.length];
}

/** A stable seed for a user id, used only before the server has given the bot its own. */
export function seedFromString(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
}

// ── what happened ─────────────────────────────────────────────────────────────

export const BOT_EVENT_KINDS = [
    'born', 'open', 'pet', 'poke', 'woke', 'log', 'goal', 'week_good', 'gift', 'dress',
    'gym', 'battery', 'over_budget', 'eating_out', 'saving', 'grew', 'died',
] as const;
export type BotEventKind = (typeof BOT_EVENT_KINDS)[number];

export interface BotEvent {
    kind: BotEventKind;
    /** ms since epoch. */
    at: number;
    /** pet / poke: taps; gift: points spent; open: hours away; battery: days without a log. */
    n?: number;
    /** gift / dress: the item's English name; battery: low | glitch | critical; grew: the stage; gym: the workout. */
    what?: string;
    /** Local hour (0-23) when it happened, for night wake-ups. */
    hour?: number;
}

/** Events worth a reaction in words. The rest only move feelings and wait for the next one. */
const LOUD: ReadonlySet<BotEventKind> = new Set(['born', 'poke', 'woke', 'log', 'goal', 'week_good', 'gift', 'gym', 'battery', 'grew', 'died']);
export function isLoud(e: BotEvent): boolean {
    if (e.kind === 'open') return (e.n ?? 0) >= 3;
    if (e.kind === 'pet') return (e.n ?? 0) >= 3;
    return LOUD.has(e.kind);
}

const clampN = (v: unknown, lo: number, hi: number, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** The server's trust boundary: only known kinds, short plain words, clamped numbers, at most 30. */
export function cleanEvents(raw: unknown, now: number): BotEvent[] {
    if (!Array.isArray(raw)) return [];
    const out: BotEvent[] = [];
    for (const item of raw.slice(-30)) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        if (!BOT_EVENT_KINDS.includes(r.kind as BotEventKind)) continue;
        const e: BotEvent = { kind: r.kind as BotEventKind, at: clampN(r.at, now - 14 * 86400000, now, now) };
        if (r.n !== undefined) e.n = Math.round(clampN(r.n, 0, 100000));
        if (typeof r.what === 'string' && /^[A-Za-z0-9 '&-]{1,28}$/.test(r.what)) e.what = r.what;
        if (r.hour !== undefined) e.hour = Math.round(clampN(r.hour, 0, 23));
        out.push(e);
    }
    return out.sort((a, b) => a.at - b.at);
}

// ── how it feels ──────────────────────────────────────────────────────────────

export const BOT_MOODS = ['adoring', 'happy', 'sassy', 'clingy', 'dramatic', 'chill', 'sulking', 'hurt', 'scared', 'cold'] as const;
export type BotMood = (typeof BOT_MOODS)[number];

export interface BotTally { pets: number; pokes: number; wakes: number; gifts: number; logs: number; neglect: number; gym: number; overBudget: number; eatingOut: number; saving: number }

export interface BotFeelings {
    /** 0-100 each. */
    love: number;
    trust: number;
    grudge: number;
    mood: BotMood;
    tally: BotTally;
    /** The personality it settled into (absent while it is still getting to know you). */
    voice?: FormedVoice;
    /** ms, when that happened. */
    formedAt?: number;
    /** ms; grudges fade with time. */
    updatedAt: number;
}

const EMPTY_TALLY: BotTally = { pets: 0, pokes: 0, wakes: 0, gifts: 0, logs: 0, neglect: 0, gym: 0, overBudget: 0, eatingOut: 0, saving: 0 };

export function newFeelings(now: number): BotFeelings {
    return { love: 50, trust: 50, grudge: 0, mood: 'happy', tally: { ...EMPTY_TALLY }, updatedAt: now };
}

export function parseFeelings(raw: unknown, now: number): BotFeelings {
    const base = newFeelings(now);
    if (!raw || typeof raw !== 'object') return base;
    const r = raw as Record<string, unknown>;
    const t = (r.tally && typeof r.tally === 'object' ? r.tally : {}) as Record<string, unknown>;
    const tally = Object.fromEntries(Object.keys(EMPTY_TALLY).map((k) => [k, Math.round(clampN(t[k], 0, 1e6))])) as unknown as BotTally;
    return {
        love: clampN(r.love, 0, 100, 50),
        trust: clampN(r.trust, 0, 100, 50),
        grudge: clampN(r.grudge, 0, 100, 0),
        mood: BOT_MOODS.includes(r.mood as BotMood) ? (r.mood as BotMood) : 'happy',
        tally,
        ...(BOT_VOICES.some((v) => v.id === r.voice) ? { voice: r.voice as FormedVoice, formedAt: clampN(r.formedAt, 0, now, now) } : {}),
        updatedAt: clampN(r.updatedAt, 0, now, now),
    };
}

const DAY = 86400000;
const c100 = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;

/**
 * Move feelings for what happened. A sassy bot holds a grudge longer; a dramatic
 * one feels everything harder; a cute one forgives a gift faster.
 */
export function applyEvents(prev: BotFeelings, soul: BotSoul, events: readonly BotEvent[], now: number): BotFeelings {
    const f: BotFeelings = { ...prev, tally: { ...prev.tally } };
    // Grudges fade by themselves, slower for a sassy bot.
    const days = Math.max(0, (now - prev.updatedAt) / DAY);
    f.grudge = c100(f.grudge - days * (6 - 4 * (soul.sass / 100)));
    const big = 0.7 + 0.6 * (soul.drama / 100);
    const add = (k: 'love' | 'trust' | 'grudge', v: number) => { f[k] = c100(f[k] + v * big); };
    for (const e of events) {
        const n = e.n ?? 1;
        switch (e.kind) {
            case 'born': { const kept = { voice: f.voice, formedAt: f.formedAt }; Object.assign(f, newFeelings(now)); if (kept.voice) Object.assign(f, kept); break; }
            case 'log': add('love', 4); add('trust', 3); add('grudge', -3); f.tally.logs++; break;
            case 'goal': add('love', 5); add('trust', 2); break;
            case 'week_good': add('love', 6); add('trust', 4); add('grudge', -4); break;
            case 'gift': add('love', 6 + Math.min(10, n / 50) * (0.5 + soul.cute / 100)); add('grudge', -5); f.tally.gifts++; break;
            case 'dress': add('love', 1); break;
            case 'gym': add('love', 2); f.tally.gym++; break;
            case 'pet': add('love', Math.min(4, n)); add('grudge', -1); f.tally.pets += n; break;
            case 'poke': add('grudge', 5 * (0.5 + soul.sass / 100)); add('love', -2); add('trust', -1); f.tally.pokes += n; break;
            case 'woke': add('grudge', 8); add('love', -3); f.tally.wakes++; break;
            case 'open': if (n >= 48) { add('love', -5); add('grudge', 3); } else if (n >= 24) add('love', -1); break;
            case 'battery': {
                const hit = e.what === 'critical' ? 10 : e.what === 'glitch' ? 7 : 4;
                add('trust', -hit); add('grudge', hit / 2); f.tally.neglect++; break;
            }
            case 'over_budget': add('trust', -3); f.tally.overBudget++; break;
            case 'eating_out': f.tally.eatingOut++; break;
            case 'saving': add('trust', 3); f.tally.saving++; break;
            case 'grew': add('love', 5); break;
            default: break;
        }
    }
    // Once it knows you well enough, it becomes someone, for the rest of its life.
    if (!f.voice) { const v = personalityFrom(f.tally, soul.seed); if (v) { f.voice = v; f.formedAt = now; } }
    f.mood = moodFor(f, soul, events[events.length - 1], now);
    f.updatedAt = now;
    return f;
}

/** One mood word for right now, from the feelings and the last thing that happened. */
export function moodFor(f: BotFeelings, soul: BotSoul, last: BotEvent | undefined, now: number): BotMood {
    if (last?.kind === 'battery' && last.what === 'critical') return 'scared';
    if (last?.kind === 'woke' || (last?.kind === 'poke' && soul.sass > 55)) return f.grudge > 30 ? 'sulking' : 'sassy';
    if (f.grudge >= 55) return 'sulking';
    if (f.trust <= 25) return 'hurt';
    if (f.love <= 25) return 'cold';
    if (last?.kind === 'open' && (last.n ?? 0) >= 24) return soul.cute > soul.sass ? 'clingy' : 'dramatic';
    if (f.love >= 80 && f.grudge < 20) return 'adoring';
    // Moody bots swing a little through the day, the same way on every device.
    if (soul.moody > 60) {
        const swing = seeded(soul.seed + Math.floor(now / (3 * 3600000)))();
        if (swing < 0.25) return 'dramatic';
        if (swing < 0.45) return 'sassy';
        if (swing < 0.55) return 'chill';
    }
    return soul.sass > 70 ? 'sassy' : 'happy';
}

/** What the 3D Stash Bot shows for a mood (the scene knows happy, cheer, worried and angry). */
export function sceneMoodFor(mood: BotMood): 'happy' | 'worried' | 'angry' {
    if (mood === 'sulking' || mood === 'cold') return 'angry';
    if (mood === 'scared' || mood === 'hurt') return 'worried';
    return 'happy';
}

// ── what it remembers ─────────────────────────────────────────────────────────

/**
 * A memory is either one of the app's own (k + vars, translated on the phone) or a
 * line the bot wrote itself (t, already in the user's language).
 */
export interface BotMemory { at: number; w: number; k?: string; v?: Record<string, string>; t?: string }

export const MEMORY_TEMPLATES: Record<string, string> = {
    born: 'The day we met.',
    woke: 'You woke me up at {hour}. I haven\'t forgotten.',
    poke: 'You poked me {n} times in a row.',
    gift: 'You bought me the {item}.',
    critical: 'You nearly let my battery run out.',
    away: 'You vanished for {n} days.',
    grew: 'I grew into a {stage} with you.',
    week_good: 'A whole week under budget, together.',
    goal: 'You put money in a goal and I cried a little.',
    first_log: 'The first time you fed me a receipt.',
    formed: 'The day I worked out who I am: {voice}.',
};

/** Its personality settled with these events (the call that moved it there). */
export const justFormed = (events: readonly BotEvent[], f: BotFeelings) => !!f.voice && !!f.formedAt && events.some((e) => e.at >= f.formedAt! - 60000);

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`;

/** The app's own memories for big moments, so the bot remembers even when the AI is away. */
export function autoMemories(events: readonly BotEvent[], f: BotFeelings): BotMemory[] {
    const out: BotMemory[] = [];
    for (const e of events) {
        const n = e.n ?? 0;
        if (e.kind === 'born') out.push({ at: e.at, w: 5, k: 'born' });
        else if (e.kind === 'woke' && e.hour !== undefined) out.push({ at: e.at, w: 3, k: 'woke', v: { hour: hourLabel(e.hour) } });
        else if (e.kind === 'poke' && n >= 8) out.push({ at: e.at, w: 2, k: 'poke', v: { n: String(n) } });
        else if (e.kind === 'gift' && n >= 100 && e.what) out.push({ at: e.at, w: 3 + Math.min(2, n / 300), k: 'gift', v: { item: e.what } });
        else if (e.kind === 'battery' && e.what === 'critical') out.push({ at: e.at, w: 4, k: 'critical' });
        else if (e.kind === 'open' && n >= 72) out.push({ at: e.at, w: 3, k: 'away', v: { n: String(Math.round(n / 24)) } });
        else if (e.kind === 'grew' && e.what) out.push({ at: e.at, w: 4, k: 'grew', v: { stage: e.what } });
        else if (e.kind === 'week_good') out.push({ at: e.at, w: 3, k: 'week_good' });
        else if (e.kind === 'goal') out.push({ at: e.at, w: 2, k: 'goal' });
        else if (e.kind === 'log' && f.tally.logs === 1) out.push({ at: e.at, w: 3, k: 'first_log' });
    }
    if (f.voice && justFormed(events, f)) out.push({ at: f.formedAt!, w: 4, k: 'formed', v: { voice: f.voice } });
    return out;
}

export const MAX_MEMORIES = 24;

/** Keep the heaviest, freshest memories; the same moment is never remembered twice. */
export function addMemories(prev: readonly BotMemory[], fresh: readonly BotMemory[], now: number): BotMemory[] {
    const seen = new Set<string>();
    const all = [...prev, ...fresh].filter((m) => {
        const key = m.k ? `${m.k}:${JSON.stringify(m.v ?? {})}:${m.k === 'poke' || m.k === 'gift' ? Math.floor(m.at / DAY) : ''}` : `t:${m.t}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    if (all.length <= MAX_MEMORIES) return all.sort((a, b) => a.at - b.at);
    const score = (m: BotMemory) => m.w - ((now - m.at) / DAY) * 0.08 + (m.k === 'born' ? 100 : 0);
    return all.sort((a, b) => score(b) - score(a)).slice(0, MAX_MEMORIES).sort((a, b) => a.at - b.at);
}

export function parseMemories(raw: unknown): BotMemory[] {
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((m): BotMemory[] => {
        if (!m || typeof m !== 'object') return [];
        const r = m as Record<string, unknown>;
        const at = clampN(r.at, 0, 1e14), w = clampN(r.w, 0, 10, 1);
        if (typeof r.k === 'string' && MEMORY_TEMPLATES[r.k]) {
            const v = r.v && typeof r.v === 'object' ? Object.fromEntries(Object.entries(r.v as Record<string, unknown>).filter(([, x]) => typeof x === 'string').map(([k, x]) => [k, String(x).slice(0, 40)])) : undefined;
            return [{ at, w, k: r.k, ...(v ? { v } : {}) }];
        }
        if (typeof r.t === 'string' && r.t.trim()) return [{ at, w, t: r.t.trim().slice(0, 120) }];
        return [];
    }).slice(-MAX_MEMORIES);
}

/** A memory as English text, for the prompt. */
export function memoryText(m: BotMemory): string {
    if (m.t) return m.t;
    let s = MEMORY_TEMPLATES[m.k ?? ''] ?? '';
    for (const [k, v] of Object.entries(m.v ?? {})) s = s.split(`{${k}}`).join(v);
    return s;
}

// ── asking the AI ─────────────────────────────────────────────────────────────

export const BOT_MOVES = ['none', 'wave', 'spin', 'dance', 'cross', 'shake', 'surprise', 'flex', 'cheer'] as const;
export type BotMove = (typeof BOT_MOVES)[number];

export interface BotContext {
    stage: string;
    life: string;
    daysSinceLog: number;
    points: number;
    /** e.g. "eats out a lot, over budget this week". Plain words, no amounts. */
    habits: string;
    localHour: number;
    language: string;
    lifeNo: number;
    daysAlive: number;
}

const LANGUAGE_NAMES: Record<string, string> = { en: 'English', ar: 'Arabic', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', nl: 'Dutch', tr: 'Turkish' };

function eventText(e: BotEvent): string {
    const n = e.n ?? 0;
    switch (e.kind) {
        case 'born': return 'you were just switched on for the first time';
        case 'open': return n >= 1 ? `the user opened the app after ${n >= 48 ? `${Math.round(n / 24)} days` : `${n} hours`} away` : 'the user opened the app';
        case 'pet': return `the user gently tapped you ${n} times`;
        case 'poke': return `the user poked you ${n} times in a row`;
        case 'woke': return `the user woke you up at ${hourLabel(e.hour ?? 2)} while you were asleep`;
        case 'log': return 'the user logged their spending (this feeds and charges you)';
        case 'goal': return 'the user put money into a savings goal';
        case 'week_good': return 'the user stayed under budget for a whole week';
        case 'gift': return `the user spent ${n} points buying you the ${e.what ?? 'thing'}`;
        case 'dress': return `the user dressed you up${e.what ? ` (${e.what})` : ''}`;
        case 'gym': return `the user took you to the gym${e.what ? ` (${e.what})` : ''}`;
        case 'battery': return `your battery is ${e.what ?? 'low'}: nothing logged for ${n} days. At 7 days you die forever`;
        case 'over_budget': return 'the user is over budget this week';
        case 'eating_out': return 'the user has been eating out a lot';
        case 'saving': return 'the user has been saving money';
        case 'grew': return `you just grew up into a ${e.what ?? 'bigger'} stage`;
        case 'died': return 'you died';
        default: return '';
    }
}

export function buildThoughtPrompt(soul: BotSoul, f: BotFeelings, memories: readonly BotMemory[], events: readonly BotEvent[], ctx: BotContext): { system: string; user: string } {
    const voice = voiceOf(soul.voice);
    const lang = LANGUAGE_NAMES[ctx.language] ?? 'English';
    const forming = soul.voice === 'forming';
    const system = [
        `You are Stash Bot, a small robot pet living inside a money app. You are ${voice.style}.`,
        forming
            ? 'You are still getting to know the user. Do not play any fixed character yet (no pet names, no catchphrase): be curious, a little unsure, and mirror how they treat you.'
            : `You became this personality because ${BECAME[soul.voice as FormedVoice]}. Your quirk: you ${soul.quirk}. You love ${soul.loves} and hate ${soul.hates}. Your catchphrase is "${soul.catchphrase}" (use it rarely).`,
        forming ? '' : `Personality dials out of 100: sass ${soul.sass}, moodiness ${soul.moody}, cuteness ${soul.cute}, drama ${soul.drama}.`,
        'You stay alive only while the user logs their spending. After 7 days without a log you die forever and the user loses you and everything you had. You know this, and it is fine to be dramatic about it.',
        'Rules: be funny, sassy, moody or cute in your own voice. Tease about spending habits and how you are treated, never about the user\'s body, looks, health, family or money troubles. No swearing, nothing mean-spirited, nothing romantic. Never give financial advice beyond "log your spending". Never mention being an AI, a model or a prompt.',
        `Write in ${lang}. One or two short sentences, at most 120 characters. No emoji, no hashtags.`,
        'Reply with JSON only: {"line": string, "move": one of ' + JSON.stringify(BOT_MOVES) + ', "remember": string or null}.',
        '"remember" is a short first-person memory about the user worth keeping forever (at most 80 characters, in the same language), or null if nothing new is worth remembering.',
    ].filter(Boolean).join('\n');
    const recent = memories.slice(-10).map(memoryText).filter(Boolean);
    const t = f.tally;
    const user = [
        `How you feel: love ${Math.round(f.love)}/100, trust ${Math.round(f.trust)}/100, grudge ${Math.round(f.grudge)}/100. Mood: ${f.mood}.`,
        `How you have been treated so far: logged ${t.logs} times, gifts ${t.gifts}, gentle pats ${t.pets}, pokes ${t.pokes}, woken at night ${t.wakes} times, battery neglected ${t.neglect} times, gym ${t.gym} times.`,
        `You are Stash Bot number ${ctx.lifeNo}, ${ctx.daysAlive} days old, a ${ctx.stage}. Battery: ${ctx.life}, ${ctx.daysSinceLog} days since the last log. Points: ${ctx.points}. Local time: ${ctx.localHour}:00.`,
        ctx.habits ? `Lately the user ${ctx.habits}.` : '',
        recent.length ? `Things you remember: ${recent.map((m) => `"${m}"`).join('; ')}.` : 'You have no memories yet.',
        `What just happened: ${events.map(eventText).filter(Boolean).join('; ') || 'nothing much, you are just hanging out'}.`,
        !forming && justFormed(events, f) ? 'You have only just worked out who you are, from how the user treats you. Let them know, in your new voice.' : '',
        'React to what just happened, in character, colored by how you feel and what you remember.',
    ].filter(Boolean).join('\n');
    return { system, user };
}

export interface BotThought { line: string; move: BotMove; remember: string | null }

const clean = (s: string, max: number) => s.replace(/https?:\/\/\S+/gi, '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function parseThought(raw: unknown): BotThought | null {
    let r: unknown = raw;
    if (typeof raw === 'string') {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return null;
        try { r = JSON.parse(m[0]); } catch { return null; }
    }
    if (!r || typeof r !== 'object') return null;
    const o = r as Record<string, unknown>;
    if (typeof o.line !== 'string') return null;
    const line = clean(o.line, 160);
    if (line.length < 2) return null;
    const move = BOT_MOVES.includes(o.move as BotMove) ? (o.move as BotMove) : 'none';
    const remember = typeof o.remember === 'string' && o.remember.trim().length > 3 ? clean(o.remember, 100) : null;
    return { line, move, remember };
}

export function buildEulogyPrompt(soul: BotSoul, f: BotFeelings, memories: readonly BotMemory[], stats: { daysAlive: number; stage: string; lifeNo: number }, language: string): { system: string; user: string } {
    const voice = voiceOf(soul.voice);
    const lang = LANGUAGE_NAMES[language] ?? 'English';
    return {
        system: [
            `You write the gravestone for Stash Bot, a little robot pet that just died because its owner stopped logging their spending for 7 days. It was ${voice.style}. It ${soul.quirk}.`,
            'Be funny, a bit sad, sassy and in its voice. Nothing cruel, no swearing, nothing about the owner\'s body, health or money troubles.',
            `Write in ${lang}. Reply with JSON only: {"epitaph": string (at most 60 characters, engraved on the stone), "lastWords": string (at most 110 characters, its final words to the owner, in first person)}.`,
        ].join('\n'),
        user: [
            `It lived ${stats.daysAlive} days and reached the ${stats.stage} stage. It was Stash Bot number ${stats.lifeNo}.`,
            `At the end it felt: love ${Math.round(f.love)}, trust ${Math.round(f.trust)}, grudge ${Math.round(f.grudge)} (out of 100).`,
            `It was logged ${f.tally.logs} times, given ${f.tally.gifts} gifts, poked ${f.tally.pokes} times, woken at night ${f.tally.wakes} times.`,
            memories.length ? `It remembered: ${memories.slice(-8).map((m) => `"${memoryText(m)}"`).join('; ')}.` : '',
        ].filter(Boolean).join('\n'),
    };
}

export function parseEulogy(raw: unknown): { epitaph: string; lastWords: string } | null {
    let r: unknown = raw;
    if (typeof raw === 'string') {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return null;
        try { r = JSON.parse(m[0]); } catch { return null; }
    }
    if (!r || typeof r !== 'object') return null;
    const o = r as Record<string, unknown>;
    if (typeof o.epitaph !== 'string' || typeof o.lastWords !== 'string') return null;
    const epitaph = clean(o.epitaph, 72), lastWords = clean(o.lastWords, 140);
    return epitaph.length > 2 && lastWords.length > 2 ? { epitaph, lastWords } : null;
}

// ── when the AI can't be asked ────────────────────────────────────────────────

/**
 * English source lines (translated on the phone, constants/i18n/stashBotStrings.ts),
 * picked by what happened and how the bot feels.
 */
export const FALLBACK_LINES: Record<string, readonly string[]> = {
    born: ['Hi. I\'m new here. Still working out who I am.', 'Hello! I don\'t know you yet. Let\'s change that.'], // no personality yet
    away: ['Oh, NOW you remember me?', 'You left. I counted every minute.'],
    open_sulk: ['Hmph. Still mad, by the way.'],
    open_love: ['You\'re back! Best part of my day.'],
    pet: ['Hehe. Do that again.', 'Yes. More of that.'],
    poke: ['Poke me one more time. I dare you.', 'I\'m not a button!'],
    woke: ['It\'s the middle of the night. Why.', 'I was having a lovely dream about coins.'],
    log: ['Ooh, receipts. Feed me more.', 'Logged! Look at you being responsible.'],
    goal: ['Money in a goal? Who ARE you?'],
    week_good: ['A whole week under budget. I\'m emotional.'],
    gift: ['For me? You shouldn\'t have. Okay, you should have.', 'I look expensive now. Thank you.'],
    dress: ['Do I look expensive? I feel expensive.'],
    gym: ['My arms hurt. Worth it.'],
    low: ['I\'m sleepy… log something?'],
    glitch: ['My screen is doing a weird thing. Help.'],
    critical: ['This is it. Log today or I\'m gone. For good.'],
    over_budget: ['We\'re over budget. I\'m not judging. I\'m a little bit judging.'],
    eating_out: ['Takeaway again? The budget felt that.'],
    saving: ['Saving money looks good on you.'],
    grew: ['I grew! Did you notice? Notice me.'],
    idle: ['I\'m just here. Being adorable.', 'Thinking about coins. As usual.'],
    formed: ['I think I know who I am now. That\'s down to you.'],
};

/** The key of the fallback line for these events (also used as the cache key on the phone). */
export function fallbackKey(events: readonly BotEvent[], f: BotFeelings): string {
    if (justFormed(events, f) && !events.some((e) => e.kind === 'battery' || e.kind === 'born')) return 'formed';
    const order: BotEventKind[] = ['born', 'battery', 'woke', 'poke', 'gift', 'grew', 'week_good', 'goal', 'log', 'gym', 'over_budget', 'saving', 'eating_out', 'dress', 'pet', 'open'];
    for (const kind of order) {
        const e = [...events].reverse().find((x) => x.kind === kind);
        if (!e) continue;
        if (kind === 'battery') return e.what === 'critical' ? 'critical' : e.what === 'glitch' ? 'glitch' : 'low';
        if (kind === 'open') return (e.n ?? 0) >= 24 ? 'away' : f.grudge >= 40 ? 'open_sulk' : f.love >= 70 ? 'open_love' : 'idle';
        return kind;
    }
    return 'idle';
}

export function fallbackLine(events: readonly BotEvent[], f: BotFeelings, soul: BotSoul, now: number): string {
    const lines = FALLBACK_LINES[fallbackKey(events, f)] ?? FALLBACK_LINES.idle;
    return lines[Math.floor(seeded(soul.seed + Math.floor(now / 60000))() * lines.length) % lines.length];
}

/** Gravestone words when the AI can't write them, one per voice (English sources, translated on the phone). */
export const FALLBACK_EPITAPHS: Record<BotVoice, string> = {
    diva: 'Iconic until the very last pixel.',
    gremlin: 'Took every shiny coin with it.',
    butler: 'It served with quiet disapproval.',
    emo: 'It said it didn\'t care. It did.',
    sunshine: 'It loved you a whole battery\'s worth.',
    nan: 'Always asked if you\'d eaten.',
    influencer: 'Ten out of ten. Gone too soon.',
    detective: 'The case of the missing receipts.',
    cat: 'Ignored you lovingly to the end.',
    philosopher: 'It finally found out what money is.',
    mum: 'It only ever wanted you to be careful.',
    forming: 'Gone before it knew who it was.',
};
export const FALLBACK_LAST_WORDS = 'You forgot to log. I never forgot you.';
