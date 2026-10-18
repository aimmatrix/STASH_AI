import fs from 'fs';
import path from 'path';

import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    BOT_CHARACTERS,
    BOT_LINES,
    EVENING_HOUR,
    SLEEPY_AFTER_DAYS,
    botActivity,
    botCharacterFor,
    botMood,
    botState,
    moodForProgress,
    type BotMood,
    type BotMoodInputs,
} from '../lib/widgetBotMood';

// Monday 2026-06-22, noon local.
const NOON = new Date(2026, 5, 22, 12, 0, 0);
const at = (d: number, h: number) => new Date(2026, 5, d, h, 0, 0);

const base: BotMoodInputs = {
    character: 'solon',
    weekProgress: 0.6,
    weekDaysLeft: 7,
    weekEndsAtPayday: false,
    loggedToday: false,
    lastLoggedAt: at(21, 18).getTime(), // yesterday evening
    balanceHidden: false,
    streakDays: 0,
    now: NOON,
};

// A currency figure in any form the app formats one: a symbol, an ISO code, or a
// decimal amount. Line and sub must never match, in any language.
const CURRENCY = /[£$€¥₺₦﷼]|\b(GBP|USD|EUR|AED|OMR|TRY|NGN|CAD)\b|د\.إ|ر\.ع/;
const DECIMAL = /\d[.,٫]\d/;

describe('moodForProgress — the Swift Tone.forProgress cut-offs', () => {
    it.each<[number, BotMood]>([
        [1, 'happy'], [0.4, 'happy'],
        [0.399, 'neutral'], [0.15, 'neutral'],
        [0.149, 'concerned'], [0.01, 'concerned'],
        [0, 'shocked'], [-0.3, 'shocked'],
    ])('%s → %s', (progress, mood) => {
        expect(moodForProgress(progress)).toBe(mood);
    });

    it('matches the thresholds in targets/widget/index.swift', () => {
        const swift = fs.readFileSync(path.join(__dirname, '..', 'targets', 'widget', 'index.swift'), 'utf8');
        const tone = swift.slice(swift.indexOf('static func forProgress'), swift.indexOf('static func account'));
        expect(tone).toContain('if p <= 0 {');
        expect(tone).toContain('if p < 0.15 {');
        expect(tone).toContain('if p < 0.40 {');
    });
});

describe('botMood', () => {
    it.each<[number, BotMood]>([[0.6, 'happy'], [0.3, 'neutral'], [0.1, 'concerned'], [0, 'shocked'], [-0.5, 'shocked']])(
        'week progress %s → %s', (weekProgress, mood) => {
            expect(botMood({ ...base, weekProgress })).toBe(mood);
        },
    );

    it('a spend logged today leans happy one step', () => {
        expect(botMood({ ...base, weekProgress: 0.3, loggedToday: true })).toBe('happy');
        expect(botMood({ ...base, weekProgress: 0.1, loggedToday: true })).toBe('neutral');
        expect(botMood({ ...base, weekProgress: 0.6, loggedToday: true })).toBe('happy');
    });

    it('logging does not undo an overspent week', () => {
        expect(botMood({ ...base, weekProgress: 0, loggedToday: true })).toBe('shocked');
    });

    it(`sleepy after ${SLEEPY_AFTER_DAYS} calendar days with nothing logged, or nothing ever`, () => {
        expect(botMood({ ...base, lastLoggedAt: at(20, 9).getTime() })).toBe('happy'); // 2 days
        expect(botMood({ ...base, lastLoggedAt: at(19, 23).getTime() })).toBe('sleepy'); // 3 days
        expect(botMood({ ...base, lastLoggedAt: null })).toBe('sleepy');
        // Sleepy beats an overspent week: that figure is mostly unlogged spend.
        expect(botMood({ ...base, weekProgress: -1, lastLoggedAt: null })).toBe('sleepy');
    });

    it('no week figure → no money signal: happy when logged today, neutral otherwise', () => {
        expect(botMood({ ...base, weekProgress: null })).toBe('neutral');
        expect(botMood({ ...base, weekProgress: null, loggedToday: true })).toBe('happy');
        expect(botMood({ ...base, weekProgress: Number.NaN })).toBe('neutral');
    });

    it('the balance eye closed hides how the week is going', () => {
        expect(botMood({ ...base, weekProgress: -0.4, balanceHidden: true })).toBe('neutral');
        expect(botMood({ ...base, weekProgress: 0.05, balanceHidden: true, loggedToday: true })).toBe('happy');
    });
});

describe('botState lines', () => {
    it('daytime: a line from the mood, the same all day, from the character', () => {
        const morning = botState({ ...base, character: 'posh_banker', now: at(22, 8) });
        const afternoon = botState({ ...base, character: 'posh_banker', now: at(22, 17) });
        expect(morning.mood).toBe('happy');
        expect(BOT_LINES.posh_banker.happy).toContain(morning.line);
        expect(afternoon.line).toBe(morning.line);
    });

    it('variants rotate by day', () => {
        const lines = new Set([22, 23].map((d) => botState({ ...base, now: at(d, 12) }).line));
        expect(lines.size).toBe(2);
    });

    it(`from ${EVENING_HOUR}:00 with nothing logged today → the character's "log today?" line`, () => {
        expect(botState({ ...base, character: 'gen_z_bestie', now: at(22, EVENING_HOUR) }).line)
            .toBe(BOT_LINES.gen_z_bestie.logToday);
        expect(botState({ ...base, character: 'gen_z_bestie', now: at(22, EVENING_HOUR - 1) }).line)
            .not.toBe(BOT_LINES.gen_z_bestie.logToday);
        // The mood still tells the truth about the week.
        expect(botState({ ...base, weekProgress: 0.1, now: at(22, 20) }).mood).toBe('concerned');
    });

    it('logged today → no nag in the evening', () => {
        const s = botState({ ...base, loggedToday: true, now: at(22, 21) });
        expect(s.line).not.toBe(BOT_LINES.solon.logToday);
        expect(BOT_LINES.solon.happy).toContain(s.line);
    });

    it('a sleepy bot asks to be woken, not "log today?"', () => {
        const s = botState({ ...base, lastLoggedAt: null, now: at(22, 21) });
        expect(s.mood).toBe('sleepy');
        expect(BOT_LINES.solon.sleepy).toContain(s.line);
    });

    it('an overspent week is worded kindly in every voice', () => {
        for (const c of BOT_CHARACTERS) {
            for (const line of BOT_LINES[c].shocked) {
                expect(line).not.toMatch(/\b(idiot|stupid|shame|failure|useless|disgrace)\b/i);
            }
        }
    });

    it('the translator is applied to the line and the sub', () => {
        const s = botState(base, (src) => `<${src}>`);
        expect(s.line.startsWith('<')).toBe(true);
        expect(s.sub).toBe('<{days} days left this week>'.replace('{days}', '7'));
    });
});

describe('botState sub-line (days, never money)', () => {
    it.each<[Partial<BotMoodInputs>, string | null]>([
        [{ weekDaysLeft: 3 }, '3 days left this week'],
        [{ weekDaysLeft: 1 }, 'Last day of the week'],
        [{ weekDaysLeft: 4, weekEndsAtPayday: true }, '4 days until payday'],
        [{ weekDaysLeft: 1, weekEndsAtPayday: true }, 'Payday tomorrow'],
        [{ weekDaysLeft: null, streakDays: 5 }, '5 days logged in a row'],
        [{ weekDaysLeft: null, streakDays: 1 }, null],
        [{ weekDaysLeft: null, streakDays: 0 }, null],
    ])('%j → %s', (patch, sub) => {
        expect(botState({ ...base, ...patch }).sub).toBe(sub);
    });
});

describe('botCharacterFor — Recap and anything unknown fall back to Solon', () => {
    it.each(['recap', null, undefined, '', 'santa', 42])('%p → solon', (value) => {
        expect(botCharacterFor(value)).toBe('solon');
    });

    it.each(BOT_CHARACTERS)('%s passes through', (c) => {
        expect(botCharacterFor(c)).toBe(c);
    });

    it('every widget character has lines; recap has none', () => {
        expect(Object.keys(BOT_LINES).sort()).toEqual([...BOT_CHARACTERS].sort());
        expect(BOT_CHARACTERS).not.toContain('recap');
    });
});

describe('botActivity', () => {
    const iso = (d: Date) => d.toISOString();

    it('a countable spend dated or recorded today counts as logged today', () => {
        expect(botActivity([{ amount: -4.5, created_at: iso(at(22, 9)) }], NOON).loggedToday).toBe(true);
        // Logged today for yesterday's date.
        expect(botActivity([{ amount: -4.5, created_at: iso(at(21, 9)), recorded_at: iso(at(22, 8)) }], NOON).loggedToday).toBe(true);
        expect(botActivity([{ amount: -4.5, created_at: iso(at(21, 9)) }], NOON).loggedToday).toBe(false);
    });

    it('income, transfers and budget-excluded rows are not a logged spend, but are activity', () => {
        const rows = [
            { amount: 1200, created_at: iso(at(22, 9)) },
            { amount: -50, category: 'Goal', created_at: iso(at(22, 10)) }, // money moved to a goal
            { amount: -9, exclude_from_budget: true, created_at: iso(at(22, 11)) },
        ];
        const a = botActivity(rows, NOON);
        expect(a.loggedToday).toBe(false);
        expect(a.lastLoggedAt).toBe(at(22, 11).getTime());
    });

    it('the last activity prefers recorded_at and is null with no rows', () => {
        expect(botActivity([], NOON)).toEqual({ loggedToday: false, lastLoggedAt: null });
        const a = botActivity([{ amount: -1, created_at: iso(at(10, 9)), recorded_at: iso(at(20, 9)) }], NOON);
        expect(a.lastLoggedAt).toBe(at(20, 9).getTime());
    });
});

describe('privacy: line and sub never carry a currency figure, in any language', () => {
    const moods: Partial<BotMoodInputs>[] = [
        { weekProgress: 0.8 }, { weekProgress: 0.3 }, { weekProgress: 0.1 }, { weekProgress: -0.2 },
        { lastLoggedAt: null }, { weekProgress: null, streakDays: 12 },
        { weekDaysLeft: 6, weekEndsAtPayday: true }, { weekDaysLeft: 1 },
    ];
    const hours = [9, EVENING_HOUR + 2];
    const days = [22, 23];

    it.each(SUPPORTED_LANGUAGE_CODES)('%s', (lang) => {
        const t = (s: string) => translateUiString(s, lang);
        let checked = 0;
        for (const character of BOT_CHARACTERS) {
            for (const patch of moods) {
                for (const h of hours) {
                    for (const d of days) {
                        const { line, sub } = botState({ ...base, ...patch, character, now: at(d, h) }, t);
                        expect(line).not.toMatch(CURRENCY);
                        expect(line).not.toMatch(/\d/);
                        expect(line.length).toBeLessThanOrEqual(60);
                        if (sub !== null) {
                            expect(sub).not.toMatch(CURRENCY);
                            expect(sub).not.toMatch(DECIMAL);
                            expect(sub.length).toBeLessThanOrEqual(40);
                        }
                        checked++;
                    }
                }
            }
        }
        expect(checked).toBe(BOT_CHARACTERS.length * moods.length * hours.length * days.length);
    });

    it('the guard itself catches a figure', () => {
        expect('Only £4.50 left').toMatch(CURRENCY);
        expect('12,40 € übrig').toMatch(CURRENCY);
        expect('٤٫٥ د.إ').toMatch(CURRENCY);
        expect('4.50 left').toMatch(DECIMAL);
    });
});
