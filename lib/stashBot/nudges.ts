// Stash Bot's nudges: the one thing its dashboard card asks the user to do.
//
// When the card comes into view it shows one nudge: a reaction for the 3D bot, a short
// line in the bot's own voice and at most one button. This file decides which, and is
// pure: no I/O, no clock reads (the caller passes `now`), no AI. The soul rule is that
// the AI only speaks when something happens, so these lines are the phone's own,
// English sources translated through constants/i18n/stashBotNudgeStrings.ts.
//
// Highest priority first, skipping any nudge the caps rule out:
//   1. nothing logged today            → nudge     (Log a spend)
//   2. battery low / glitch / critical  → worried   (Log to feed me)
//   3. a bill due tomorrow              → point     (See bills)
//   4. over a category budget           → worried   (See where it went)
//   5. a goal within 10% of its target  → celebrate (Open goal)
//   6. a logging-streak milestone       → celebrate
//   7. late night (bedtime, 23:00-06:00) → sleepy
//   8. otherwise                        → wave
// Caps (history from lib/stashBot/nudgeHistory.ts): the same nudge at most once every
// 6 hours, at most 4 shown per local day, and a nudge tapped today is not repeated.

import { seedFromString, soulFromSeed, type BotMood } from '../../supabase/functions/_shared/stashBotMind';
import { calendarDaysBetween } from '../../utils/calendarDays';
import { isolateName } from '../currencyBidi';
import { fillTokens, translateUiString } from '../i18n/translationStore';
import type { LanguageCode } from '../../constants/i18n/languages';
import type { StashLife } from '../stashPet/catalog';

export type StashBotReaction = 'peekIn' | 'wave' | 'point' | 'celebrate' | 'worried' | 'sleepy' | 'nudge';

export interface StashBotNudge {
    /** Stable for caps: the kind, plus what it is about (`goal_close:<goal id>`). */
    id: string;
    reaction: StashBotReaction;
    /** Already translated, names filled in. */
    line: string;
    cta?: { label: string; route: string };
    /** The kind, for PostHog: never carries user data. */
    analyticsKey: StashBotNudgeKind;
}

export const STASH_BOT_NUDGE_KINDS = ['log_today', 'hungry', 'bill_tomorrow', 'over_budget', 'goal_close', 'streak', 'late_night', 'hello'] as const;
export type StashBotNudgeKind = (typeof STASH_BOT_NUDGE_KINDS)[number];

/** How the bot feels, coarsely: picks which set of lines it says. */
export type NudgeMoodFamily = 'warm' | 'sassy' | 'sore';

export interface NudgeHistoryEntry { id: string; at: number }
export interface NudgeHistory { shown: NudgeHistoryEntry[]; tapped: NudgeHistoryEntry[] }
export const EMPTY_NUDGE_HISTORY: NudgeHistory = { shown: [], tapped: [] };

export interface StashBotNudgeInput {
    now: Date;
    /** False while there is no pet yet, or after it died: no nudge at all. */
    alive: boolean;
    /** The bot's soul seed: the same bot always picks the same line. */
    seed: number;
    /** Its current mood (useStashBot feelings); without one, its soul decides. */
    mood?: BotMood | null;
    loggedToday: boolean;
    battery: StashLife;
    daysSinceLog?: number;
    /** Upcoming bills; `due` is a 'YYYY-MM-DD' day. */
    bills?: readonly { id: string; name: string; due: string }[];
    /** This week's budgeted categories (English category names). */
    budgets?: readonly { category: string; spent: number; limit: number }[];
    goals?: readonly { id: string; name: string; current: number; target: number }[];
    /** Live logging streak (lib/loggingStreak.ts getLoggingStreak). */
    streakDays?: number;
    history?: NudgeHistory;
    /** Whether a route exists in app/; defaults to the verified table below. */
    routeExists?: (route: string) => boolean;
    language?: LanguageCode;
}

export const NUDGE_REPEAT_GAP_MS = 6 * 3600_000;
export const NUDGES_PER_DAY = 4;
/** Within 10% of the target counts as close. */
export const GOAL_CLOSE_SHARE = 0.9;
/** The 3D bot's bedtime (stash-pet/scene.js, BED_HOUR / WAKE_HOUR). */
export const BED_HOUR = 23;
export const WAKE_HOUR = 6;
/** Mirror of lib/loggingStreak.ts STREAK_MILESTONES (a test keeps them equal): importing it
 *  would pull the notification stack into this pure file. */
export const NUDGE_STREAK_MILESTONES: readonly number[] = [3, 7, 14, 30, 60, 100];

/**
 * Every route a nudge opens, as its file under app/ (a guard test checks each exists).
 * `[id]` is a dynamic segment.
 */
export const STASH_BOT_NUDGE_ROUTES = {
    log: '/scan-expenses', // app/scan-expenses.tsx; ?from=log hands over to quick add without scan access
    bills: '/billing', // app/(tabs)/billing.tsx
    spending: '/audit', // app/(tabs)/audit.tsx
    goal: '/goals/[id]', // app/(tabs)/goals/[id].tsx
} as const;

const KNOWN_ROUTES: readonly string[] = Object.values(STASH_BOT_NUDGE_ROUTES);

/** Does a route (query string ignored) match one of the verified nudge routes? */
export function isKnownNudgeRoute(route: string): boolean {
    const path = route.split('?')[0].replace(/\/+$/, '');
    const parts = path.split('/');
    return KNOWN_ROUTES.some((known) => {
        const k = known.split('/');
        return k.length === parts.length && k.every((seg, i) => (/^\[[^\]]+\]$/.test(seg) ? parts[i].length > 0 : seg === parts[i]));
    });
}

// ── words ─────────────────────────────────────────────────────────────────────
// {n}, {bill}, {category} and {goal} stay verbatim in every language; they are filled
// after translation. Names are bidi-isolated so an English goal name reads right in Arabic.

type Lines = Record<NudgeMoodFamily, readonly string[]>;

export const NUDGE_LINES: Record<StashBotNudgeKind, Lines> & { hungry_critical: Lines } = {
    log_today: {
        warm: ['Nothing logged yet today. Feed me one receipt?', 'Psst. What did you spend today? I\'m all ears.'],
        sassy: ['Not one receipt today? Bold choice.', 'I\'m peckish. A receipt would be lovely, thanks.'],
        sore: ['No receipts today. I\'m not upset. I\'m just hungry.', 'You haven\'t fed me today. I noticed.'],
    },
    hungry: {
        warm: ['My battery\'s low. One log would perk me right up.', 'I\'m getting sleepy… {n} days without a log.'],
        sassy: ['{n} days, no snacks. I\'m wilting over here.', 'Low battery, high drama. Feed me a log?'],
        sore: ['{n} days without a log. I\'m fading a bit.', 'I don\'t want to make a fuss, but my battery is running out.'],
    },
    hungry_critical: {
        warm: ['Log today or I won\'t be here tomorrow. I\'d miss you.', 'One log keeps me alive. Please?'],
        sassy: ['Log today or I\'m gone. Dramatic, but true.', 'Last day of battery. Your move.'],
        sore: ['I\'m almost out. Log today or I\'m gone for good.', 'If you don\'t log today, this is goodbye.'],
    },
    bill_tomorrow: {
        warm: ['Heads up: {bill} is due tomorrow.', '{bill} comes out tomorrow. Just so you know.'],
        sassy: ['{bill} wants its money tomorrow. Rude, but fair.', 'Tomorrow\'s guest star: {bill}. Be ready.'],
        sore: ['{bill} is due tomorrow. I\'m telling you anyway.', 'Fine, I\'ll say it: {bill} is due tomorrow.'],
    },
    over_budget: {
        warm: ['We\'ve gone over on {category} this week. We can fix it.', '{category} is over budget. Small steps, okay?'],
        sassy: ['{category}, over budget. I\'m not judging. Much.', '{category} went over budget. Iconic, but no.'],
        sore: ['{category} is over budget. I\'m a little worried.', 'Over budget on {category}. I saw. I said nothing. Until now.'],
    },
    goal_close: {
        warm: ['{goal} is so close! Nearly there!', 'Almost done with {goal}. I\'m so proud of you.'],
        sassy: ['{goal} is nearly done. Look at you, showing off.', 'So close on {goal} I can taste it. Finish it.'],
        sore: ['{goal} is almost there. Okay, I\'m impressed.', 'Still a bit cross, but {goal} is nearly done. Well done.'],
    },
    streak: {
        warm: ['{n} days in a row! You\'re amazing.', '{n} days logged in a row. I\'m doing a happy dance.'],
        sassy: ['{n} days straight. Who even are you?', '{n} days in a row? Okay, superstar.'],
        sore: ['{n} days in a row. Fine. I\'m proud.', '{n} days in a row. I might forgive you for everything.'],
    },
    late_night: {
        warm: ['It\'s late. Sleep well, I\'ll keep an eye on things.', 'Shh… bedtime. See you in the morning.'],
        sassy: ['It\'s way past bedtime. Phone down.', 'Go to sleep. The money will still be here.'],
        sore: ['It\'s late. I\'m tired. Goodnight.', 'Bedtime. We can talk tomorrow.'],
    },
    hello: {
        warm: ['Hi! Everything\'s looking good today.', 'Hello, you. Nothing to do, just saying hi.'],
        sassy: ['Oh, hi. Just admiring how organised we are.', 'All good here. I\'ll let you know if that changes.'],
        sore: ['Hi. I\'m still here.', 'Oh. It\'s you. Everything\'s fine.'],
    },
};

/** Button labels: each says what happens when tapped. */
export const NUDGE_CTA_LABELS = {
    log: 'Log a spend',
    feed: 'Log to feed me',
    bills: 'See bills',
    spending: 'See where it went',
    goal: 'Open goal',
} as const;

/** Every English source this file can show (the i18n module and its test list these). */
export function allNudgeSources(): string[] {
    const lines = Object.values(NUDGE_LINES).flatMap((byMood) => Object.values(byMood).flat());
    return [...lines, ...Object.values(NUDGE_CTA_LABELS)];
}

export function moodFamily(mood: BotMood | null | undefined, seed: number): NudgeMoodFamily {
    switch (mood) {
        case 'adoring': case 'happy': case 'clingy': case 'chill': return 'warm';
        case 'sassy': case 'dramatic': return 'sassy';
        case 'sulking': case 'hurt': case 'cold': case 'scared': return 'sore';
        default: return soulFromSeed(seed).sass > 70 ? 'sassy' : 'warm'; // moodFor's own default
    }
}

/** The same bot always says the same variant of a nudge, so it sounds like itself. */
export function pickVariant(lines: readonly string[], seed: number, kind: string): string {
    return lines[seedFromString(`${Math.trunc(seed)}:${kind}`) % lines.length];
}

// ── picking ───────────────────────────────────────────────────────────────────

interface Candidate {
    kind: StashBotNudgeKind;
    id: string;
    reaction: StashBotReaction;
    lines: Lines;
    vars?: Record<string, string>;
    cta?: { label: string; route: string };
}

const sameLocalDay = (at: number, now: Date) => calendarDaysBetween(new Date(at), now) === 0;

function candidates(input: StashBotNudgeInput, t: (s: string) => string): Candidate[] {
    const { now } = input;
    const hour = now.getHours();
    const bedtime = hour >= BED_HOUR || hour < WAKE_HOUR;
    const out: Candidate[] = [];
    const logRoute = `${STASH_BOT_NUDGE_ROUTES.log}?from=log`;

    // The day starts at wake-up: "nothing logged today" at 2am would be nagging.
    if (!input.loggedToday && hour >= WAKE_HOUR) {
        out.push({ kind: 'log_today', id: 'log_today', reaction: 'nudge', lines: NUDGE_LINES.log_today, cta: { label: NUDGE_CTA_LABELS.log, route: logRoute } });
    }
    if (input.battery === 'low' || input.battery === 'glitch' || input.battery === 'critical') {
        out.push({
            kind: 'hungry',
            id: 'hungry',
            reaction: 'worried',
            lines: input.battery === 'critical' ? NUDGE_LINES.hungry_critical : NUDGE_LINES.hungry,
            vars: { '{n}': String(Math.max(2, Math.round(input.daysSinceLog ?? 2))) },
            cta: { label: NUDGE_CTA_LABELS.feed, route: logRoute },
        });
    }
    const bill = (input.bills ?? [])
        .filter((b) => b.name.trim() && calendarDaysBetween(now, new Date(`${b.due.slice(0, 10)}T12:00:00`)) === 1)
        .sort((a, b) => a.name.localeCompare(b.name))[0];
    if (bill) {
        out.push({ kind: 'bill_tomorrow', id: `bill_tomorrow:${bill.id}`, reaction: 'point', lines: NUDGE_LINES.bill_tomorrow, vars: { '{bill}': isolateName(bill.name.trim()) }, cta: { label: NUDGE_CTA_LABELS.bills, route: STASH_BOT_NUDGE_ROUTES.bills } });
    }
    // The category furthest over, by share of its limit.
    const over = (input.budgets ?? [])
        .filter((b) => b.limit > 0 && b.spent > b.limit && b.category.trim())
        .sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0];
    if (over) {
        out.push({ kind: 'over_budget', id: `over_budget:${over.category}`, reaction: 'worried', lines: NUDGE_LINES.over_budget, vars: { '{category}': isolateName(t(over.category)) }, cta: { label: NUDGE_CTA_LABELS.spending, route: STASH_BOT_NUDGE_ROUTES.spending } });
    }
    // The goal nearest done; a finished one is already celebrated elsewhere.
    const goal = (input.goals ?? [])
        .filter((g) => g.target > 0 && g.current < g.target && g.current >= g.target * GOAL_CLOSE_SHARE && g.name.trim())
        .sort((a, b) => b.current / b.target - a.current / a.target)[0];
    if (goal) {
        out.push({ kind: 'goal_close', id: `goal_close:${goal.id}`, reaction: 'celebrate', lines: NUDGE_LINES.goal_close, vars: { '{goal}': isolateName(goal.name.trim()) }, cta: { label: NUDGE_CTA_LABELS.goal, route: STASH_BOT_NUDGE_ROUTES.goal.replace('[id]', encodeURIComponent(goal.id)) } });
    }
    const streak = input.streakDays ?? 0;
    if (input.loggedToday && NUDGE_STREAK_MILESTONES.includes(streak)) {
        out.push({ kind: 'streak', id: `streak:${streak}`, reaction: 'celebrate', lines: NUDGE_LINES.streak, vars: { '{n}': String(streak) } });
    }
    if (bedtime) out.push({ kind: 'late_night', id: 'late_night', reaction: 'sleepy', lines: NUDGE_LINES.late_night });
    else out.push({ kind: 'hello', id: 'hello', reaction: 'wave', lines: NUDGE_LINES.hello });
    return out;
}

/** The one nudge to show now, or null (no live bot, or the caps say it has said enough). */
export function pickStashBotNudge(input: StashBotNudgeInput): StashBotNudge | null {
    if (!input.alive || input.battery === 'dead') return null;
    const { now } = input;
    const nowMs = now.getTime();
    const history = input.history ?? EMPTY_NUDGE_HISTORY;
    if (history.shown.filter((e) => sameLocalDay(e.at, now)).length >= NUDGES_PER_DAY) return null;
    const routeExists = input.routeExists ?? isKnownNudgeRoute;
    const t = (s: string) => translateUiString(s, input.language);
    const family = moodFamily(input.mood, input.seed);

    for (const c of candidates(input, t)) {
        if (c.cta && !routeExists(c.cta.route)) continue; // a nudge that asks for something needs its button
        if (history.shown.some((e) => e.id === c.id && nowMs - e.at >= 0 && nowMs - e.at < NUDGE_REPEAT_GAP_MS)) continue;
        if (history.tapped.some((e) => e.id === c.id && sameLocalDay(e.at, now))) continue;
        const source = pickVariant(c.lines[family], input.seed, c.kind);
        return {
            id: c.id,
            reaction: c.reaction,
            line: fillTokens(t(source), c.vars ?? {}),
            ...(c.cta ? { cta: { label: t(c.cta.label), route: c.cta.route } } : {}),
            analyticsKey: c.kind,
        };
    }
    return null;
}
