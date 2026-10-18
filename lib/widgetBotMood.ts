// lib/widgetBotMood.ts — what the Stash Bot home screen widget feels and says.
//
// Pure: inputs in, { mood, line, sub } out. lib/widgetBot.ts gathers the inputs
// and writes the result to the App Group; Swift only draws it.
//
// PRIVACY. No money ever reaches this module: the week arrives as a 0–1 ring
// fraction, never an amount, so line and sub cannot contain a figure. That holds
// with private widgets off too. The bot is a nudge, not a balance readout.
//
// MOOD. The week's ring fraction picks it, with the cut-offs Tone.forProgress
// uses in targets/widget/index.swift, so the bot and the money widget agree:
//   ≥ 0.40 happy · 0.15–0.40 neutral · above 0 and under 0.15 concerned ·
//   at or below 0 shocked (worded kindly, never shaming).
// A spend logged today lifts it one step (concerned → neutral → happy); an
// overspent week stays shocked, because logging does not undo it.
// Nothing logged for SLEEPY_AFTER_DAYS calendar days → sleepy: the week figure
// is then mostly unlogged spend, so a happy face would be flattering a guess.
// No week figure (runway hero, no allowance) or the balance eye closed → no money
// signal at all: happy when something was logged today, neutral otherwise.
//
// LINE. One sentence in the user's chosen Solon character's voice, picked by the
// local day so it does not change on every write. From the evening on, a day with
// nothing logged gets that character's "log today?" line instead.
//
// Every line and sub is an ENGLISH SOURCE KEY; the caller passes the translator
// (constants/i18n/widgetBotStrings.ts carries the translations). Placeholders are
// replaced AFTER translating, never built with template literals.

import { localDayNumber } from '../utils/calendarDays';
import { normalizeSolonCharacter, type SolonCharacter } from './solonCharacter';
import { isCountableSpend } from './transactionFilters';

export type BotMood = 'happy' | 'neutral' | 'concerned' | 'shocked' | 'sleepy';

/** The characters the widget has art for: every Solon character except Recap. */
export type BotCharacter = Exclude<SolonCharacter, 'recap'>;

export const BOT_CHARACTERS: readonly BotCharacter[] = [
    'solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu',
];

/** The user's character, or Solon for anything the widget cannot draw (Recap, a bad value). */
export function botCharacterFor(value: unknown): BotCharacter {
    const c = normalizeSolonCharacter(value);
    return c === 'recap' ? 'solon' : c;
}

/** From this local hour, a day with nothing logged gets the "log today?" line. */
export const EVENING_HOUR = 18;
/** Calendar days with nothing logged before the bot dozes off. */
export const SLEEPY_AFTER_DAYS = 3;

type MoodLines = Record<BotMood, readonly string[]> & { logToday: string };

/** English sources, at most 60 characters each (pinned by a test). */
export const BOT_LINES: Record<BotCharacter, MoodLines> = {
    solon: {
        happy: ['Nicely paced. This week is going well.', 'You are well on track this week.'],
        neutral: ['Steady so far. Keep it simple.', 'On track. A quiet day keeps it that way.'],
        concerned: ['Getting tight. Keep the next few days light.', 'Not much room left this week. Go gently.'],
        shocked: ['Over for this week. Next week is a fresh start.', 'This week ran over. We can plan the next one.'],
        sleepy: ['A quiet few days. Log a spend to wake me.'],
        logToday: 'Spent anything today? Log it with me.',
    },
    african_mum: {
        happy: ['See? I knew you could do it. Well done!', 'Look at you, saving like I taught you.'],
        neutral: ['Fine, fine. But remember, we have food at home.', 'Not bad. Now stay away from the takeaway.'],
        concerned: ['Slow down, my child. The week is not finished.', 'Is money growing on trees now? Go easy.'],
        shocked: ['Over already? Come, we will fix it together.', 'We went over. No panic, we start fresh.'],
        sleepy: ['You have gone quiet. Come, tell me what you spent.'],
        logToday: 'Did you buy food outside today? Log it for me.',
    },
    desi_aunty: {
        happy: ['Beta, so proud! I am telling all the aunties.', 'Wah, beta! Saving like a topper this week.'],
        neutral: ['Okay beta, not bad. Not great. Okay.', 'Steady week, beta. Aunty is watching, lovingly.'],
        concerned: ['Beta, so much shopping? Aunty is only asking.', 'A little tight, beta. Make chai at home this week.'],
        shocked: ['Beta, over budget? Come, we will sort it out.', 'It happens, beta. New week, new you.'],
        sleepy: ['Beta, no news for days? Log something for Aunty.'],
        logToday: 'Beta, what did you spend today? Tell Aunty.',
    },
    posh_banker: {
        happy: ['Splendid. One is almost impressed.', 'An exemplary week. Do carry on.'],
        neutral: ['Adequate. One expects nothing less.', 'Steady. Perfectly acceptable, frankly.'],
        concerned: ['Rather tight. One suggests restraint.', 'The margins are thinning. Do take care.'],
        shocked: ['Over budget. Regrettable, but recoverable.', 'The week is spent. We regroup next week.'],
        sleepy: ['No entries for days. Most irregular.'],
        logToday: 'The ledger is empty today. Do enter something.',
    },
    gen_z_bestie: {
        happy: ["Bestie, you're thriving. Main character energy.", 'Not you saving money? Iconic.'],
        neutral: ["We're vibing. Low-key on track.", "Calm week so far. We're fine."],
        concerned: ['Bestie, the budget is giving tight.', "Okay, slow down. We're running a bit low."],
        shocked: ["Bestie, we went over. It's okay, we reset.", 'Oops, over budget. No judgement, fresh week soon.'],
        sleepy: ['Hello? You ghosted me. Log something.'],
        logToday: 'Spill. What did you buy today?',
    },
    wise_shifu: {
        happy: ['The patient saver walks a smooth road.', 'Well done. The river is calm this week.'],
        neutral: ['Steady steps reach the mountain top.', 'Balance is the way. Keep walking.'],
        concerned: ['When the path narrows, walk slowly.', 'Few grains remain. Spend them wisely.'],
        shocked: ['Even the master stumbles. Rise and begin again.', 'The cup overflowed. Empty it and start anew.'],
        sleepy: ['Many days of silence. Share one spend with me.'],
        logToday: 'Before sleep, the wise write down the day.',
    },
};

/** Sub-line sources, at most 40 characters each once filled. No money, only days. */
export const BOT_SUB_DAYS_LEFT = '{days} days left this week';
export const BOT_SUB_LAST_DAY = 'Last day of the week';
export const BOT_SUB_DAYS_TO_PAYDAY = '{days} days until payday';
export const BOT_SUB_PAYDAY_TOMORROW = 'Payday tomorrow';
export const BOT_SUB_STREAK = '{count} days logged in a row';

/** Every source this module can emit, for the i18n wiring test. */
export const WIDGET_BOT_UI_STRINGS: readonly string[] = [
    ...BOT_CHARACTERS.flatMap((c) => {
        const l = BOT_LINES[c];
        return [...l.happy, ...l.neutral, ...l.concerned, ...l.shocked, ...l.sleepy, l.logToday];
    }),
    BOT_SUB_DAYS_LEFT,
    BOT_SUB_LAST_DAY,
    BOT_SUB_DAYS_TO_PAYDAY,
    BOT_SUB_PAYDAY_TOMORROW,
    BOT_SUB_STREAK,
];

/** A row the dashboard already fetched: only its sign, category and timestamps are read. */
export interface BotActivityRow {
    amount: number | string | null | undefined;
    created_at?: string | null;
    recorded_at?: string | null;
    category?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
    exclude_from_budget?: boolean | null;
}

export interface BotActivity {
    /** A countable spend dated or recorded today. */
    loggedToday: boolean;
    /** When Stash last recorded any row (epoch ms), or null with none. */
    lastLoggedAt: number | null;
}

/** Read today's logging and the last activity from rows the dashboard already holds. */
export function botActivity(rows: readonly BotActivityRow[], now: Date): BotActivity {
    const today = localDayNumber(now);
    let loggedToday = false;
    let lastLoggedAt: number | null = null;
    for (const row of rows) {
        const created = row.created_at ? Date.parse(row.created_at) : NaN;
        const recorded = row.recorded_at ? Date.parse(row.recorded_at) : NaN;
        const at = Number.isFinite(recorded) ? recorded : created;
        if (Number.isFinite(at) && (lastLoggedAt === null || at > lastLoggedAt)) lastLoggedAt = at;
        if (loggedToday || !isCountableSpend(row)) continue;
        loggedToday = [created, recorded].some((t) => Number.isFinite(t) && localDayNumber(new Date(t)) === today);
    }
    return { loggedToday, lastLoggedAt };
}

export interface BotMoodInputs {
    character: BotCharacter;
    /** The week's ring fraction (WeeklySafeToSpend.progress), or null when there is no week figure. */
    weekProgress: number | null;
    /** Days left in the week including today, and whether payday ends it. */
    weekDaysLeft?: number | null;
    weekEndsAtPayday?: boolean;
    loggedToday: boolean;
    lastLoggedAt: number | null;
    /** The balance eye is closed: the bot must not hint at how the week is going. */
    balanceHidden: boolean;
    streakDays: number;
    now: Date;
}

export interface BotState {
    mood: BotMood;
    line: string;
    sub: string | null;
}

/** The Swift Tone.forProgress cut-offs. */
export function moodForProgress(progress: number): BotMood {
    if (progress <= 0) return 'shocked';
    if (progress < 0.15) return 'concerned';
    if (progress < 0.40) return 'neutral';
    return 'happy';
}

const LIFT: Partial<Record<BotMood, BotMood>> = { concerned: 'neutral', neutral: 'happy' };

export function botMood(inputs: BotMoodInputs): BotMood {
    const { weekProgress, loggedToday, lastLoggedAt, balanceHidden, now } = inputs;
    if (lastLoggedAt === null || localDayNumber(now) - localDayNumber(new Date(lastLoggedAt)) >= SLEEPY_AFTER_DAYS) {
        return 'sleepy';
    }
    if (balanceHidden || weekProgress === null || !Number.isFinite(weekProgress)) {
        return loggedToday ? 'happy' : 'neutral';
    }
    const mood = moodForProgress(weekProgress);
    return loggedToday ? LIFT[mood] ?? mood : mood;
}

function botSub(inputs: BotMoodInputs, t: (s: string) => string): string | null {
    const days = inputs.weekDaysLeft;
    if (days != null && Number.isFinite(days) && days >= 1) {
        if (inputs.weekEndsAtPayday) {
            return days === 1 ? t(BOT_SUB_PAYDAY_TOMORROW) : t(BOT_SUB_DAYS_TO_PAYDAY).replace('{days}', String(days));
        }
        return days === 1 ? t(BOT_SUB_LAST_DAY) : t(BOT_SUB_DAYS_LEFT).replace('{days}', String(days));
    }
    if (inputs.streakDays >= 2) return t(BOT_SUB_STREAK).replace('{count}', String(inputs.streakDays));
    return null;
}

/** The widget's mood, line and sub-line, translated with `t`. */
export function botState(inputs: BotMoodInputs, t: (s: string) => string = (s) => s): BotState {
    const mood = botMood(inputs);
    const lines = BOT_LINES[inputs.character] ?? BOT_LINES.solon;
    const evening = inputs.now.getHours() >= EVENING_HOUR;
    const variants = lines[mood];
    const source = mood !== 'sleepy' && evening && !inputs.loggedToday
        ? lines.logToday
        : variants[localDayNumber(inputs.now) % variants.length];
    return { mood, line: t(source), sub: botSub(inputs, t) };
}
