// lib/widgetBotLine.ts — what the Stash Bot Home Screen widget says when its dashboard
// nudge has nothing specific to say.
//
// The nudge picker (lib/stashBot/nudges.ts) is right about the urgent things: a bill due
// tomorrow, a category over budget, a goal nearly done, a battery running out. Each of those
// already names the thing. Its two fall-backs are generic ("Hi! Everything's looking good
// today.", "Nothing logged yet today."), and on a tile that stays on the Home Screen all day
// they read as filler. This file swaps those for lines built from what the phone knows about
// THIS user, still in the bot's voice and still never an amount:
//
//   a streak, how far a goal is (as a percentage), a bill coming this week by name, how many
//   points until the bot grows, the thing it is wearing, the day of the week, the time of day.
//
// Pure and deterministic: no I/O, no clock reads (the caller passes `now`), no randomness. A
// day's fact is picked from the day number and the bot's soul seed, so the line is stable
// through the day and different tomorrow. English sources here are translated through
// constants/i18n/stashBotWidgetLineStrings.ts. {n}, {goal}, {pct}, {bill}, {day}, {stage} and
// {item} are filled after translation; names are bidi-isolated.

import type { LanguageCode } from '../constants/i18n/languages';
import { calendarDaysBetween, localDayNumber } from '../utils/calendarDays';
import { isolateName } from './currencyBidi';
import { fillTokens, translateUiString } from './i18n/translationStore';
import { STAGES, STAGE_AT, STAGE_NAMES, findItem, type StashLook, type StashStage } from './stashPet/catalog';
import type { NudgeMoodFamily, StashBotNudge } from './stashBot/nudges';

export interface WidgetLineFacts {
    now: Date;
    /** The bot's soul seed. */
    seed: number;
    family: NudgeMoodFamily;
    loggedToday: boolean;
    streakDays: number;
    goals: readonly { id: string; name: string; current: number; target: number }[];
    /** Upcoming bills; `due` is a 'YYYY-MM-DD' day. */
    bills: readonly { id: string; name: string; due: string }[];
    pet: { stage: StashStage; lifetime: number; look: StashLook } | null;
    /** The balance eye is closed: say nothing about progress towards money. */
    hideMoney: boolean;
    language?: LanguageCode;
}

/** English sources. The i18n module and its test list exactly these. */
export const WIDGET_LINES = {
    streakAtRisk: 'Log something today to keep your {n}-day streak.',
    morning: 'Morning! Anything to log from last night?',
    midday: 'Lunchtime. Log what you grabbed while you remember.',
    evening: "Dinner sorted? Log today's spending before bed.",
    streak: '{n} days logged in a row. Keep it going.',
    goal: '{goal} is {pct}% there. Keep going.',
    bill: '{bill} comes out on {day}. Just a heads up.',
    growth: "{n} more points until I'm a {stage}.",
    wearing: 'Loving my outfit: {item}.',
    monday: "New week, fresh budgets. Let's start well.",
    friday: "It's Friday. Treat yourself, then log it.",
    loggedToday: 'Logged today. Nicely done.',
    tiredStreak: 'Yawn… almost bedtime. {n} days logged in a row.',
    tiredLogged: 'Yawn… almost bedtime. Nice work today.',
    tiredNotLogged: 'Yawn… almost bedtime. Log today before I drift off?',
    asleepStreak: 'Zzz… {n} days in a row. See you in the morning.',
    asleep: 'Zzz… see you in the morning.',
} as const;

export type WidgetLineKey = keyof typeof WIDGET_LINES;

/** Every English source this file can show. */
export function allWidgetLineSources(): string[] {
    return Object.values(WIDGET_LINES);
}

/** A goal in progress but not close: the nearly-there ones are the nudge picker's own line. */
const GOAL_MIN_SHARE = 0.1;
const GOAL_MAX_SHARE = 0.9;
/** Bills this many days out or fewer (but not tomorrow: that is the nudge's own line). */
const BILL_MAX_DAYS = 7;
/** What a bot shows off first. */
const WEAR_ORDER = ['hat', 'top', 'neck', 'glasses', 'hand', 'back', 'bag', 'watch'] as const;

export function nextStage(stage: StashStage): StashStage | null {
    const i = STAGES.indexOf(stage);
    return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1] : null;
}

/** Hour of the day when the bot starts looking tired, and when it is asleep (the 3D bot's own, stash-pet/scene.js). */
export const TIRED_FROM_MINUTE = 21 * 60 + 30;
export const ASLEEP_FROM_HOUR = 23;
export const ASLEEP_UNTIL_HOUR = 6;

const pick = <T>(list: readonly T[], day: number, seed: number, salt: number): T => list[Math.abs(Math.trunc(day + seed + salt)) % list.length];

interface Fact { key: WidgetLineKey; vars?: Record<string, string> }

function helloFacts(f: WidgetLineFacts, t: (s: string) => string): Fact[] {
    const { now } = f;
    const day = localDayNumber(now);
    const out: Fact[] = [];

    if (f.loggedToday && f.streakDays >= 2) out.push({ key: 'streak', vars: { '{n}': String(f.streakDays) } });

    if (!f.hideMoney) {
        const goals = f.goals.filter((g) => g.name.trim() && g.target > 0 && g.current > 0
            && g.current >= g.target * GOAL_MIN_SHARE && g.current < g.target * GOAL_MAX_SHARE);
        if (goals.length) {
            const g = pick(goals, day, f.seed, 1);
            out.push({ key: 'goal', vars: { '{goal}': isolateName(g.name.trim()), '{pct}': String(Math.floor((g.current / g.target) * 100)) } });
        }
    }

    const bills = f.bills
        .map((b) => ({ b, days: calendarDaysBetween(now, new Date(`${b.due.slice(0, 10)}T12:00:00`)) }))
        .filter(({ b, days }) => b.name.trim() && days >= 2 && days <= BILL_MAX_DAYS)
        .sort((a, b) => a.days - b.days || a.b.name.localeCompare(b.b.name));
    if (bills.length) {
        const { b, days } = bills[0];
        const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
        out.push({ key: 'bill', vars: { '{bill}': isolateName(b.name.trim()), '{day}': when.toLocaleDateString(f.language ?? 'en', { weekday: 'long' }) } });
    }

    if (f.pet) {
        const next = nextStage(f.pet.stage);
        if (next) {
            const left = Math.max(1, STAGE_AT[next] - Math.max(0, Math.floor(f.pet.lifetime)));
            out.push({ key: 'growth', vars: { '{n}': String(left), '{stage}': t(STAGE_NAMES[next]) } });
        }
        const slot = WEAR_ORDER.find((s) => f.pet!.look.wear?.[s]);
        const item = slot ? findItem(slot, f.pet.look.wear[slot]) : undefined;
        if (item) out.push({ key: 'wearing', vars: { '{item}': isolateName(t(item.name)) } });
    }

    const weekday = now.getDay();
    if (weekday === 1) out.push({ key: 'monday' });
    if (weekday === 5) out.push({ key: 'friday' });
    if (f.loggedToday) out.push({ key: 'loggedToday' });
    return out;
}

/**
 * The widget's line for a nudge: the nudge's own where it names something (a bill, a category, a goal,
 * a failing battery, a milestone), and a line built from this user's own facts where it would have
 * been generic. A grumpy bot keeps its grumpy lines.
 */
export function specificLine(nudge: StashBotNudge, f: WidgetLineFacts): string {
    if (f.family === 'sore') return nudge.line;
    const t = (s: string) => translateUiString(s, f.language);
    const fill = (fact: Fact) => fillTokens(t(WIDGET_LINES[fact.key]), fact.vars ?? {});
    const day = localDayNumber(f.now);
    const hour = f.now.getHours();

    if (nudge.analyticsKey === 'log_today') {
        if (f.streakDays >= 2) return fill({ key: 'streakAtRisk', vars: { '{n}': String(f.streakDays) } });
        return fill({ key: hour < 11 ? 'morning' : hour < 16 ? 'midday' : 'evening' });
    }
    if (nudge.analyticsKey === 'hello' || nudge.analyticsKey === 'late_night') {
        const facts = helloFacts(f, t);
        if (facts.length === 0) return nudge.line;
        return fill(pick(facts, day, f.seed, 7));
    }
    return nudge.line;
}

/** What the tile says from 21:30 (tired) and from 23:00 to 06:00 (asleep); the widget picks by the clock. */
export function nightLines(f: WidgetLineFacts, nudge: StashBotNudge): { tired: string; asleep: string } {
    if (f.family === 'sore') return { tired: nudge.line, asleep: nudge.line };
    const t = (s: string) => translateUiString(s, f.language);
    const fill = (key: WidgetLineKey, vars: Record<string, string> = {}) => fillTokens(t(WIDGET_LINES[key]), vars);
    const streak = f.loggedToday && f.streakDays >= 2 ? { '{n}': String(f.streakDays) } : null;
    return {
        tired: streak ? fill('tiredStreak', streak) : f.loggedToday ? fill('tiredLogged') : fill('tiredNotLogged'),
        asleep: streak ? fill('asleepStreak', streak) : fill('asleep'),
    };
}
