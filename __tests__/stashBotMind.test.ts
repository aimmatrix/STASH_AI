import {
    addMemories,
    applyEvents,
    autoMemories,
    BOT_MOVES,
    buildThoughtPrompt,
    cleanEvents,
    FALLBACK_LINES,
    fallbackKey,
    fallbackLine,
    MAX_MEMORIES,
    memoryText,
    newFeelings,
    parseEulogy,
    parseFeelings,
    parseMemories,
    parseThought,
    personalityFrom,
    sceneMoodFor,
    soulFor,
    soulFromSeed,
    type BotEvent,
    type BotTally,
} from '../supabase/functions/_shared/stashBotMind';
import { STASH_BOT_UI_STRINGS } from '../constants/i18n/stashBotStrings';

const NOW = Date.UTC(2026, 9, 17, 12);
const ev = (kind: BotEvent['kind'], extra: Partial<BotEvent> = {}): BotEvent => ({ kind, at: NOW, ...extra });

const TALLY: BotTally = { pets: 0, pokes: 0, wakes: 0, gifts: 0, logs: 0, neglect: 0, gym: 0, overBudget: 0, eatingOut: 0, saving: 0 };
const tally = (t: Partial<BotTally>): BotTally => ({ ...TALLY, ...t });

describe('every Stash Bot is different', () => {
    it('a seed always makes the same bot', () => {
        expect(soulFromSeed(12345)).toEqual(soulFromSeed(12345));
    });

    it('a new bot has no personality yet: no voice, no catchphrase, every dial in the middle', () => {
        const souls = Array.from({ length: 200 }, (_, i) => soulFromSeed(i * 7919 + 1));
        souls.forEach((s) => {
            expect(s).toMatchObject({ voice: 'forming', catchphrase: '', sass: 50, moody: 50, cute: 50, drama: 50 });
            expect(s.loves).not.toBe(s.hates);
        });
        expect(new Set(souls.map((s) => s.quirk)).size).toBeGreaterThan(20); // its quirks still differ
    });

    it('once formed, two bots with the same personality still differ', () => {
        const mums = Array.from({ length: 50 }, (_, i) => soulFor(i * 104729 + 3, { voice: 'mum' }));
        mums.forEach((s) => {
            expect(s.voice).toBe('mum');
            [s.sass, s.moody, s.cute, s.drama].forEach((v) => { expect(v).toBeGreaterThanOrEqual(20); expect(v).toBeLessThanOrEqual(100); });
        });
        expect(new Set(mums.map((s) => `${s.quirk}|${s.catchphrase}|${s.cute}`)).size).toBeGreaterThan(30);
    });
});

describe('its personality comes from how you treat it', () => {
    it('stays unformed until it knows you: a few taps or a day is not enough', () => {
        expect(personalityFrom(TALLY, 1)).toBeNull();
        expect(personalityFrom(tally({ pets: 60 }), 1)).toBeNull(); // lots of pats, but it hasn't seen your money
        expect(personalityFrom(tally({ logs: 2, pets: 3 }), 1)).toBeNull();
    });

    it('careless with money: it turns into a mum', () => {
        expect(personalityFrom(tally({ logs: 3, neglect: 3, overBudget: 2, eatingOut: 2 }), 5)).toBe('mum');
    });

    it('rough with it, spoiling it, gentle with it, careful with money: each makes a different kind of bot', () => {
        expect(['emo', 'cat', 'gremlin']).toContain(personalityFrom(tally({ logs: 4, pokes: 18, wakes: 2 }), 5));
        expect(['diva', 'influencer']).toContain(personalityFrom(tally({ logs: 5, gifts: 4, pets: 3 }), 5));
        expect(['sunshine', 'nan']).toContain(personalityFrom(tally({ logs: 8, pets: 30 }), 5));
        expect(['butler', 'detective', 'philosopher']).toContain(personalityFrom(tally({ logs: 10, saving: 3, gym: 2 }), 5));
    });

    it('settles once, remembers the day, and keeps it for life (even through more events)', () => {
        let f = { ...newFeelings(NOW), tally: tally({ logs: 3, neglect: 2, overBudget: 2, eatingOut: 1 }) };
        const born = soulFromSeed(11);
        f = applyEvents(f, born, [ev('battery', { what: 'low', n: 2 })], NOW);
        expect(f.voice).toBe('mum');
        expect(f.formedAt).toBe(NOW);
        expect(soulFor(11, f).voice).toBe('mum');
        expect(autoMemories([ev('battery', { what: 'low', n: 2 })], f).map(memoryText)).toContain('The day I worked out who I am: mum.');
        const later = applyEvents(f, soulFor(11, f), Array.from({ length: 40 }, () => ev('gift', { n: 200, what: 'Crown' })), NOW + 86400000);
        expect(later.voice).toBe('mum');
        expect(parseFeelings(JSON.parse(JSON.stringify(later)), NOW + 86400000).voice).toBe('mum'); // survives the server round trip
        expect(parseFeelings({ voice: 'forming' }, NOW).voice).toBeUndefined();
        expect(parseFeelings({ voice: 'evil' }, NOW).voice).toBeUndefined();
    });
});

describe('feelings follow how the bot is treated', () => {
    const soul = soulFromSeed(42);

    it('logging and gifts make it love you', () => {
        const f = applyEvents(newFeelings(NOW), soul, [ev('log'), ev('gift', { n: 300, what: 'Crown' })], NOW);
        expect(f.love).toBeGreaterThan(55);
        expect(f.tally.logs).toBe(1);
        expect(f.tally.gifts).toBe(1);
    });

    it('poking and night wake-ups build a grudge it remembers', () => {
        const f = applyEvents(newFeelings(NOW), soul, [ev('poke', { n: 12 }), ev('woke', { hour: 2 })], NOW);
        expect(f.grudge).toBeGreaterThan(8);
        expect(['sulking', 'sassy']).toContain(f.mood);
        const mem = autoMemories([ev('poke', { n: 12 }), ev('woke', { hour: 2 })], f).map(memoryText);
        expect(mem).toEqual(['You poked me 12 times in a row.', 'You woke me up at 2am. I haven\'t forgotten.']);
    });

    it('a grudge fades over days, slower for a sassier bot', () => {
        const sassy = { ...soul, sass: 100 }, sweet = { ...soul, sass: 0 };
        const start = { ...newFeelings(NOW), grudge: 60 };
        const later = NOW + 5 * 86400000;
        expect(applyEvents(start, sassy, [], later).grudge).toBeGreaterThan(applyEvents(start, sweet, [], later).grudge);
    });

    it('a critical battery scares it', () => {
        const f = applyEvents(newFeelings(NOW), soul, [ev('battery', { what: 'critical', n: 6 })], NOW);
        expect(f.mood).toBe('scared');
        expect(sceneMoodFor(f.mood)).toBe('worried');
        expect(f.tally.neglect).toBe(1);
    });

    it('being born starts from nothing', () => {
        const old = { ...newFeelings(NOW), love: 99, grudge: 80, tally: tally({ pets: 9, pokes: 9, wakes: 9, gifts: 9, logs: 9, neglect: 9, gym: 9 }) };
        const f = applyEvents(old, soul, [ev('born')], NOW);
        expect(f.love).toBe(50);
        expect(f.tally.pokes).toBe(0);
    });

    it('stored feelings are clamped on the way in', () => {
        const f = parseFeelings({ love: 900, trust: -4, grudge: 'x', mood: 'evil', tally: { pokes: 3 } }, NOW);
        expect(f).toMatchObject({ love: 100, trust: 0, grudge: 0, mood: 'happy' });
        expect(f.tally.pokes).toBe(3);
    });
});

describe('memories', () => {
    it('keeps at most MAX_MEMORIES, never forgets the day you met, never repeats a moment', () => {
        let m = addMemories([], [{ at: NOW - 30 * 86400000, w: 5, k: 'born' }], NOW);
        for (let i = 0; i < 40; i++) m = addMemories(m, [{ at: NOW - i * 3600000, w: 1, t: `memory ${i}` }], NOW);
        m = addMemories(m, [{ at: NOW, w: 1, t: 'memory 0' }], NOW);
        expect(m.length).toBe(MAX_MEMORIES);
        expect(m.some((x) => x.k === 'born')).toBe(true);
        expect(m.filter((x) => x.t === 'memory 0').length).toBe(1);
    });

    it('rejects junk', () => {
        expect(parseMemories([{ k: 'nope' }, { t: '  ' }, 5, { k: 'gift', v: { item: 'Crown', bad: 4 } }, { t: 'You gave me a hat' }]))
            .toEqual([{ at: 0, w: 1, k: 'gift', v: { item: 'Crown' } }, { at: 0, w: 1, t: 'You gave me a hat' }]);
    });
});

describe('the server only trusts clean events', () => {
    it('drops unknown kinds, odd words and runaway numbers', () => {
        const out = cleanEvents([
            { kind: 'gift', at: NOW, n: 1e9, what: 'Crown' },
            { kind: 'gift', at: NOW, what: '<script>' },
            { kind: 'hack', at: NOW },
            { kind: 'woke', at: NOW + 1e9, hour: 99 },
            'nope',
        ], NOW);
        expect(out).toEqual([
            { kind: 'gift', at: NOW, n: 100000, what: 'Crown' },
            { kind: 'gift', at: NOW },
            { kind: 'woke', at: NOW, hour: 23 },
        ]);
    });
});

describe('talking to the AI', () => {
    const ctx = { stage: 'kid', life: 'full', daysSinceLog: 0, points: 120, habits: 'has been eating out a lot', localHour: 3, language: 'fr', lifeNo: 2, daysAlive: 5 };
    it('a new bot is asked to be curious, not to play a character', () => {
        const born = soulFromSeed(7);
        const p = buildThoughtPrompt(born, newFeelings(NOW), [], [ev('born')], ctx);
        expect(p.system).toMatch(/not found its personality yet/);
        expect(p.system).toMatch(/still getting to know the user/);
        expect(p.system).not.toContain(born.quirk);
        expect(p.system).not.toMatch(/dials/);
    });

    it('the prompt carries the personality, why it became that, feelings, memories and what happened', () => {
        const soul = soulFor(7, { voice: 'mum' });
        const f = applyEvents(newFeelings(NOW), soul, [ev('woke', { hour: 3 })], NOW);
        const p = buildThoughtPrompt(soul, f, [{ at: NOW, w: 3, k: 'gift', v: { item: 'Crown' } }], [ev('woke', { hour: 3 })], ctx);
        expect(p.system).toContain(soul.quirk);
        expect(p.system).toMatch(/warm but firm mum/);
        expect(p.system).toMatch(/careless with money/);
        expect(p.system).toContain('French');
        expect(p.system).toMatch(/never about the user's body/);
        expect(p.user).toContain('You bought me the Crown.');
        expect(p.user).toContain('woke you up at 3am');
        expect(p.user).toContain('number 2');
    });

    it('reads the reply, and refuses a broken one', () => {
        expect(parseThought('```json\n{"line":"Rude. It is 3am.","move":"cross","remember":"You woke me at 3am"}\n```'))
            .toEqual({ line: 'Rude. It is 3am.', move: 'cross', remember: 'You woke me at 3am' });
        expect(parseThought({ line: 'Hi https://evil.example', move: 'explode', remember: null })).toEqual({ line: 'Hi', move: 'none', remember: null });
        expect(parseThought('not json')).toBeNull();
        expect(parseThought({ move: 'wave' })).toBeNull();
        expect(BOT_MOVES).toContain('none');
        expect(parseEulogy({ epitaph: 'Iconic.', lastWords: 'Log your coffee.' })).toEqual({ epitaph: 'Iconic.', lastWords: 'Log your coffee.' });
        expect(parseEulogy({ epitaph: 'x' })).toBeNull();
    });
});

describe('when the AI is away', () => {
    const soul = soulFromSeed(99);
    it('picks a line for the biggest thing that happened', () => {
        const f = newFeelings(NOW);
        expect(fallbackKey([ev('pet', { n: 3 }), ev('battery', { what: 'critical' })], f)).toBe('critical');
        expect(fallbackKey([ev('open', { n: 50 })], f)).toBe('away');
        expect(fallbackKey([], f)).toBe('idle');
        expect(FALLBACK_LINES.woke).toContain(fallbackLine([ev('woke', { hour: 2 })], f, soul, NOW));
    });

    it('every fallback line and memory can be translated', () => {
        const lines = Object.values(FALLBACK_LINES).flat();
        lines.forEach((l) => expect(STASH_BOT_UI_STRINGS).toContain(l));
    });
});
