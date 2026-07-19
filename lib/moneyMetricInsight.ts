// lib/moneyMetricInsight.ts — content behind the Money Profile hero rings.
//
// Tapping "Form", "Today" or "Goals" on app/money-personality.tsx opens an
// explainer sheet (components/MoneyMetricSheet.tsx). Everything that sheet
// shows is built here: what the metric measures, what *this* user's score
// means, the supporting figures, and the Ask-Atlas seed for the CTA.
//
// Pure functions on purpose — no React, no network — so the wording and the
// band/status branching can be unit-tested without mounting the screen.

import {
    MONEY_FORM_BAND_META,
    moneyFormBand,
    type MoneyFormComponents,
} from './financialPersonality';
import { translateUiString } from './i18n/translationStore';
import type { DayPulse, GoalsMomentum } from './moneyFormPulse';

export type MoneyMetricKey = 'form' | 'today' | 'goals';

export interface MetricRow {
    label: string;
    value: string;
    /** Dims the value when the figure is a "not available yet" placeholder. */
    muted?: boolean;
}

export interface MetricInsight {
    key: MoneyMetricKey;
    /** Sheet heading, e.g. "Money Form". */
    title: string;
    /** Uppercase eyebrow above the heading. */
    eyebrow: string;
    score: number | null;
    /** Ring colour; null score renders the empty-ring grey inside ScoreRing. */
    color: string | undefined;
    /** Ring caption under the number — matches the hero ring's caption. */
    caption: string;
    /** Band/status pill next to the ring (null when there's nothing to judge). */
    statusLabel: string | null;
    statusColor: string | null;
    /** What the metric measures, in general. */
    whatItMeans: string;
    /** What this user's current number means. */
    scoreMeaning: string;
    /** Supporting figures behind the number. */
    rows: MetricRow[];
    /** Small print: how it's calculated / when it refreshes. */
    footnote: string;
    /** Pre-filled first message for the "Analyse with Atlas" CTA. */
    atlasSeed: string;
}

/**
 * Fill a translated template with live JS values. Token keys include their
 * braces ('{score}') — same pattern as components/AffordabilityCard.tsx.
 * Shared with app/money-personality.tsx, which re-exports it as `fill`.
 */
export function fillTemplate(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(template),
    );
}

const t = translateUiString;

/** Money formatter matching the Money Profile screen's `money()`. */
function money(cs: string, n: number): string {
    return `${cs}${Math.round(n).toLocaleString('en-US')}`;
}

function pct(n: number): string {
    return `${Math.round(n)}%`;
}

// ── Money Form ──────────────────────────────────────────────────────────────

const FORM_WHAT = 'Money Form is a single 0–100 read on how your habits are working together right now. It blends three pillars: how much of your income stays with you (Savings), how predictable your money is (Stability), and how often triggers take over (Control).';

const FORM_MEANING = {
    peak: "At {score} you're in peak form. Saving, spending rhythm and impulse control are all pulling the same way — this is about protecting what works, not fixing it.",
    solid: "At {score} you're on solid ground. The fundamentals are working; it's usually one weaker pillar keeping you off peak.",
    building: "At {score} you're building. Some habits are landing and others slip — the fastest gains come from your lowest pillar, not from doing everything at once.",
    strained: 'At {score} your habits are strained. A few of them are putting real pressure on your month, and small specific changes move this number quickly.',
    reset: "At {score} this is a reset. Don't fix everything — pick the single lowest pillar and rebuild that one. The score responds faster than you'd expect.",
    learning: "There isn't enough logged spending yet to score your Money Form. Keep logging for a few more weeks and it'll appear here.",
} as const;

const FORM_FOOTNOTE = 'Recalculated from your recent income, spending and impulse patterns every time you refresh this screen. Confidence right now: {confidence}.';

const FORM_SEED = "My Money Form score is {score} out of 100 ({band}), with pillars Savings {savings}, Stability {stability} and Control {control}. Walk me through why it's there and the one habit change that would raise it fastest.";
const FORM_SEED_PENDING = "My Money Form score isn't ready yet — Stash says it needs more logged spending. What should I focus on in the meantime, and what would give it enough to work with?";

const PILLAR_ROW_LABEL = {
    savings: 'Savings — how much of your income stays with you',
    stability: 'Stability — how predictable your money is',
    control: 'Control — how often triggers take over',
} as const;

export function buildFormInsight(input: {
    score: number | null;
    components: MoneyFormComponents;
    confidenceLabel: string;
}): MetricInsight {
    const band = moneyFormBand(input.score);
    const bandMeta = MONEY_FORM_BAND_META[band];
    const hasScore = input.score != null;
    const rounded = hasScore ? String(Math.round(input.score!)) : '';
    const pillarValue = (v: number | null) => (v == null ? t('Still learning') : String(Math.round(v)));

    return {
        key: 'form',
        title: t('Money Form'),
        eyebrow: t('YOUR HABITS'),
        score: input.score,
        color: hasScore ? bandMeta.color : undefined,
        caption: 'of 100',
        statusLabel: hasScore ? t(bandMeta.label) : null,
        statusColor: hasScore ? bandMeta.color : null,
        whatItMeans: t(FORM_WHAT),
        scoreMeaning: hasScore
            ? fillTemplate(FORM_MEANING[band], { '{score}': rounded })
            : t(FORM_MEANING.learning),
        rows: (['savings', 'stability', 'control'] as const).map((key) => ({
            label: t(PILLAR_ROW_LABEL[key]),
            value: pillarValue(input.components[key]),
            muted: input.components[key] == null,
        })),
        footnote: fillTemplate(FORM_FOOTNOTE, { '{confidence}': t(input.confidenceLabel) }),
        atlasSeed: hasScore
            ? fillTemplate(FORM_SEED, {
                '{score}': rounded,
                '{band}': t(bandMeta.label),
                '{savings}': pillarValue(input.components.savings),
                '{stability}': pillarValue(input.components.stability),
                '{control}': pillarValue(input.components.control),
            })
            : t(FORM_SEED_PENDING),
    };
}

// ── Today ───────────────────────────────────────────────────────────────────

const TODAY_WHAT_ALLOWANCE = 'Today is a live read on how the current day is holding up against your daily allowance — the same figure behind your safe-to-spend ring on the dashboard.';
// Deliberately does NOT tell the user to set a budget: this reference is also
// what a budgeted user falls back to once the cycle's allowance reaches zero
// (deriveSafeToSpend floors it at 0), and telling them to set a budget they
// already have would be both wrong and confusing.
const TODAY_WHAT_TYPICAL = "Today is a live read on how the current day is holding up against your typical day — what you'd normally spend, learned from your own history. Stash falls back to this whenever there's no daily allowance left to measure against.";
const TODAY_WHAT_NONE = "Today is a live read on how the current day is holding up against what you can afford to spend. There's no daily allowance or typical-day figure to compare against yet, so there's no score — only what you've spent.";

const TODAY_MEANING = {
    fresh: "Nothing spent yet today, so you're starting at {score}. The score eases down as you spend against your {reference} of {refAmount}.",
    onTrack: "At {score} today is on track. You've used {used} of your {reference} ({refAmount}), leaving {remaining} for the rest of the day.",
    stretched: "At {score} today is stretched. You've spent {used} against a {reference} of {refAmount} — not a write-off, but the rest of today needs to be quiet.",
    over: "At {score} today is over the line: {used} against a {reference} of {refAmount}. One day like this won't sink your month; three in a row will.",
} as const;

const TODAY_MEANING_NO_REFERENCE = "You've spent {used} today. There's nothing to score it against yet — set a budget, or keep logging so Stash can learn your typical day, and a score will appear here.";
const TODAY_MEANING_PENDING = "Today's read is still loading, or there's no spending data for today yet.";

const TODAY_FOOTNOTE = 'Spending nothing scores 100 and using exactly your {reference} scores 70 — using what you have is fine, not a failure. Resets at midnight.';
const TODAY_FOOTNOTE_NONE = 'Resets at midnight. A score appears as soon as there is a daily allowance or a learned typical day to compare against.';

const TODAY_SEED = "I've spent {used} so far today against a {reference} of {refAmount}, which Stash scores {score} out of 100. How is my day going, and what should I watch for the rest of it?";
const TODAY_SEED_NO_REFERENCE = "I've spent {used} so far today and Stash has no daily allowance to score it against. Give me a quick read on my day and help me set a sensible daily number.";
const TODAY_SEED_PENDING = "My Money Profile has no read on today's spending yet. What does Stash need from me for a daily score, and what should I watch today?";

const TODAY_REFERENCE_LABEL = {
    allowance: 'daily allowance',
    typical: 'typical day',
} as const;

const TODAY_STATUS_LABEL = {
    fresh: 'Fresh start',
    onTrack: 'On track',
    stretched: 'Stretched',
    over: 'Over the line',
} as const;

const TODAY_STATUS_COLOR = {
    fresh: '#10B981',
    onTrack: '#10B981',
    stretched: '#F59E0B',
    over: '#EF4444',
} as const;

export function buildTodayInsight(input: {
    pulse: DayPulse | null;
    currencySymbol: string;
    /** Full daily allowance from deriveSafeToSpend (0 when there is none). */
    dailyAllowance: number;
    /** Learned typical daily spend, used when there is no allowance. */
    typicalDaily: number;
}): MetricInsight {
    const cs = input.currencySymbol;
    const { pulse } = input;
    const base = {
        key: 'today' as const,
        title: t('Today'),
        eyebrow: t('YOUR DAY'),
        caption: 'day score',
    };

    if (!pulse) {
        return {
            ...base,
            score: null,
            color: undefined,
            statusLabel: null,
            statusColor: null,
            whatItMeans: t(TODAY_WHAT_NONE),
            scoreMeaning: t(TODAY_MEANING_PENDING),
            rows: [],
            footnote: t(TODAY_FOOTNOTE_NONE),
            atlasSeed: t(TODAY_SEED_PENDING),
        };
    }

    const spent = money(cs, pulse.spent);
    const refAmountRaw = pulse.reference === 'allowance' ? input.dailyAllowance : input.typicalDaily;
    const refAmount = money(cs, refAmountRaw);
    const referenceLabel = pulse.reference ? t(TODAY_REFERENCE_LABEL[pulse.reference]) : '';
    const vars = {
        '{score}': pulse.score != null ? String(pulse.score) : '',
        '{used}': spent,
        '{reference}': referenceLabel,
        '{refAmount}': refAmount,
        '{remaining}': money(cs, pulse.remaining ?? 0),
    };

    const rows: MetricRow[] = [{ label: t('Spent today'), value: spent }];
    if (pulse.reference) {
        rows.push({
            label: pulse.reference === 'allowance' ? t('Daily allowance') : t('Your typical day'),
            value: refAmount,
        });
        rows.push({
            label: t('Left for today'),
            value: money(cs, pulse.remaining ?? 0),
        });
        rows.push({ label: t('Used so far'), value: pct((pulse.pctUsed ?? 0) * 100) });
    }

    // No reference → no verdict. Showing a status pill with nothing to judge
    // against would overclaim, exactly as the "Today's spending" card does.
    if (pulse.reference == null || pulse.score == null) {
        return {
            ...base,
            score: null,
            color: undefined,
            statusLabel: null,
            statusColor: null,
            whatItMeans: t(TODAY_WHAT_NONE),
            scoreMeaning: fillTemplate(TODAY_MEANING_NO_REFERENCE, vars),
            rows,
            footnote: t(TODAY_FOOTNOTE_NONE),
            atlasSeed: fillTemplate(TODAY_SEED_NO_REFERENCE, vars),
        };
    }

    return {
        ...base,
        score: pulse.score,
        color: TODAY_STATUS_COLOR[pulse.status],
        statusLabel: t(TODAY_STATUS_LABEL[pulse.status]),
        statusColor: TODAY_STATUS_COLOR[pulse.status],
        whatItMeans: pulse.reference === 'allowance' ? t(TODAY_WHAT_ALLOWANCE) : t(TODAY_WHAT_TYPICAL),
        scoreMeaning: fillTemplate(TODAY_MEANING[pulse.status], vars),
        rows,
        footnote: fillTemplate(TODAY_FOOTNOTE, vars),
        atlasSeed: fillTemplate(TODAY_SEED, vars),
    };
}

// ── Goals ───────────────────────────────────────────────────────────────────

const GOALS_WHAT = 'Goals shows how far along you are across every active savings goal at once — everything you have put aside as a share of everything you are aiming for.';
const GOALS_WHAT_EMPTY = 'Goals shows how far along you are across your active savings goals. You do not have any active goals yet, so there is nothing to track here.';

// {goals} interpolates as "1 goal" / "4 goals" (see goalCountLabel) so the
// single-goal case — the most common state for a new user — reads correctly.
const GOALS_MEANING = {
    nearlyThere: "At {pct}% you're nearly there — {saved} of {target} across {goals}. Worth deciding now what happens to the money once you get there.",
    strong: "At {pct}% you're well underway: {saved} of {target} across {goals}. The habit is working; the question is whether the pace matches when you need the money.",
    early: 'At {pct}% this is still building — {saved} of {target} across {goals}. Small automatic top-ups beat occasional big ones here.',
    justStarted: "At {pct}% you've just started: {saved} of {target} across {goals}. The first few contributions are the ones that build the habit.",
} as const;

const GOALS_MEANING_EMPTY = "You don't have an active savings goal yet. Even a small one — a buffer, a trip, a replacement phone — gives your spare money somewhere to go.";

const GOALS_COUNT_ONE = '1 goal';
const GOALS_COUNT_MANY = '{n} goals';

const GOALS_FOOTNOTE = 'Completed goals drop out of these totals.';
// Joined onto GOALS_FOOTNOTE with an explicit space, so no translation has to
// carry (and risk trimming) a leading one.
const GOALS_FOOTNOTE_OTHER_CURRENCY_ONE = 'Another active goal is held in a different currency, so it is left out to keep the totals honest.';
const GOALS_FOOTNOTE_OTHER_CURRENCY_MANY = 'Another {n} active goals are held in different currencies, so they are left out to keep the totals honest.';
const GOALS_FOOTNOTE_EMPTY = 'Create a goal and this ring starts tracking it.';

const GOALS_SEED = "I've saved {saved} of {target} across {goals}, which is {pct}%. Am I pacing well, and how could I speed up without squeezing essentials?";
const GOALS_SEED_EMPTY = "I don't have any savings goals set up yet. Based on how I spend, what goal should I start with and how much should I put aside each month?";

/** "1 goal" / "4 goals" — keeps the single-goal case grammatical. */
function goalCountLabel(n: number): string {
    return n === 1 ? t(GOALS_COUNT_ONE) : fillTemplate(GOALS_COUNT_MANY, { '{n}': String(n) });
}

function goalsMeaningKey(p: number): keyof typeof GOALS_MEANING {
    if (p >= 0.75) return 'nearlyThere';
    if (p >= 0.4) return 'strong';
    if (p >= 0.15) return 'early';
    return 'justStarted';
}

export function buildGoalsInsight(input: {
    momentum: GoalsMomentum | null;
    currencySymbol: string;
}): MetricInsight {
    const cs = input.currencySymbol;
    const m = input.momentum;
    const base = {
        key: 'goals' as const,
        title: t('Goals'),
        eyebrow: t('YOUR SAVINGS'),
        caption: 'saved',
        statusLabel: null,
        statusColor: null,
    };

    if (!m) {
        return {
            ...base,
            score: null,
            color: undefined,
            whatItMeans: t(GOALS_WHAT_EMPTY),
            scoreMeaning: t(GOALS_MEANING_EMPTY),
            rows: [],
            footnote: t(GOALS_FOOTNOTE_EMPTY),
            atlasSeed: t(GOALS_SEED_EMPTY),
        };
    }

    const percent = Math.round(m.pct * 100);
    const vars = {
        '{pct}': String(percent),
        '{saved}': money(cs, m.totalSaved),
        '{target}': money(cs, m.totalTarget),
        '{goals}': goalCountLabel(m.activeCount),
    };

    const rows: MetricRow[] = [
        { label: t('Saved so far'), value: money(cs, m.totalSaved) },
        { label: t('Total target'), value: money(cs, m.totalTarget) },
        { label: t('Active goals'), value: String(m.activeCount) },
    ];
    if (m.topGoal) {
        rows.push({
            label: `${m.topGoal.emoji} ${m.topGoal.name}`,
            value: pct(m.topGoal.pct * 100),
        });
    }

    return {
        ...base,
        score: percent,
        color: '#10B981',
        whatItMeans: t(GOALS_WHAT),
        scoreMeaning: fillTemplate(GOALS_MEANING[goalsMeaningKey(m.pct)], vars),
        rows,
        footnote: m.otherCurrencyCount > 0
            ? `${t(GOALS_FOOTNOTE)} ${m.otherCurrencyCount === 1
                ? t(GOALS_FOOTNOTE_OTHER_CURRENCY_ONE)
                : fillTemplate(GOALS_FOOTNOTE_OTHER_CURRENCY_MANY, {
                    '{n}': String(m.otherCurrencyCount),
                })}`
            : t(GOALS_FOOTNOTE),
        atlasSeed: fillTemplate(GOALS_SEED, vars),
    };
}
