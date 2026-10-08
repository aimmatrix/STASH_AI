import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';
import { convertAmount } from './exchangeRates';
import { computeEventPace } from './goalDeadlines';

export interface GroupChatGoalRow {
    name: string;
    emoji?: string | null;
    target_amount: number | null;
    current_amount: number | null;
    target_date?: string | null;
    currency_code?: string | null;
}

export interface GroupChatProfileRow {
    currency_code?: string | null;
    currency_symbol?: string | null;
    // NOTE: the asker's wallet_balance / monthly_income are deliberately NOT
    // part of this context. The AI reply is posted to the WHOLE goal chat, so
    // injecting one member's private finances would leak them to every member
    // (privacy fix M4). Only the asker's CURRENCY is used, to render goal
    // figures in the currency they read.
}

function resolveCurrencyCode(code: string | null | undefined, fallback: CurrencyCode = 'GBP'): CurrencyCode {
    const upper = (code ?? '').trim().toUpperCase();
    if (upper in SUPPORTED_CURRENCIES) return upper as CurrencyCode;
    return fallback;
}

function fmt(amount: number, code: CurrencyCode): string {
    return formatMoney(Number.isFinite(amount) ? amount : 0, code);
}

function formatDeadline(targetDate: string | null | undefined): string {
    if (!targetDate) return '';
    return `, deadline ${new Date(targetDate).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })}`;
}

/** Context lines for @atlas / @solon in a shared goal chat — goal amounts stay in goal currency with FX for the asker. */
export async function buildGroupChatAiContextLines(opts: {
    goal: GroupChatGoalRow | null;
    goalNameFallback: string;
    profile: GroupChatProfileRow | null;
    contributions: Array<{ amount: number }>;
    subGoals: Array<{ name: string; target_amount: number | null; current_amount: number | null }>;
    memberNames: string[];
    /**
     * Real headcount from get_shared_goal_detail (memberNames only covers
     * members who have spoken). Drives the per-member split below so "each of
     * you puts in X a week" is arithmetic, not a guess.
     */
    memberCount?: number | null;
}): Promise<string[]> {
    const viewerCurrency = resolveCurrencyCode(opts.profile?.currency_code, 'GBP');
    const goalCurrency = resolveCurrencyCode(opts.goal?.currency_code, viewerCurrency);
    const crossCurrency = viewerCurrency !== goalCurrency;

    const lines: string[] = [];

    // M4: the asker's wallet balance and monthly income are intentionally NOT
    // injected here — this context feeds a reply posted to the entire goal
    // chat, so exposing one member's private finances would leak them to all
    // members. Goal-level data (target, progress, contributions) below is
    // shared by construction and stays.

    if (opts.goal) {
        const target = Number(opts.goal.target_amount ?? 0);
        const saved = Number(opts.goal.current_amount ?? 0);
        const emoji = opts.goal.emoji ? ` ${opts.goal.emoji}` : '';
        const deadline = formatDeadline(opts.goal.target_date);

        let goalLine =
            `GROUP GOAL (amounts in ${goalCurrency}): ${opts.goal.name}${emoji} — target ${fmt(target, goalCurrency)}, saved ${fmt(saved, goalCurrency)}${deadline}`;

        if (crossCurrency) {
            const [savedConv, targetConv] = await Promise.all([
                convertAmount(saved, goalCurrency, viewerCurrency),
                convertAmount(target, goalCurrency, viewerCurrency),
            ]);
            if (savedConv && targetConv) {
                const rate = targetConv.rate;
                goalLine +=
                    `\nSAME GOAL IN ASKER'S ${viewerCurrency} (live rate: 1 ${goalCurrency} = ${rate.toFixed(4)} ${viewerCurrency}): saved ${fmt(savedConv.converted, viewerCurrency)}, target ${fmt(targetConv.converted, viewerCurrency)}`;
            } else {
                goalLine +=
                    `\nNOTE: Goal is denominated in ${goalCurrency}; asker uses ${viewerCurrency}. Live FX unavailable — do NOT show ${goalCurrency} figures as ${viewerCurrency} without converting.`;
            }
            lines.push(
                `CURRENCY RULE: Goal progress is stored in ${goalCurrency}. The asker views their account in ${viewerCurrency}. When you mention amounts in ${viewerCurrency}, use the converted line above — never write ${fmt(target, viewerCurrency)} when the stored target is ${fmt(target, goalCurrency)}.`,
            );
        }

        lines.push(goalLine);
    } else {
        lines.push(`GROUP GOAL: ${opts.goalNameFallback}`);
    }

    // The plan, pre-computed: what the group as a whole and each member must
    // put in per week to land on the date. Atlas is asked to plan for the
    // group in "Let's plan" flows (lib/goalPlanRoute.ts), and without this it
    // divides by whoever happens to be in the transcript.
    if (opts.goal && opts.goal.target_date && Number(opts.goal.target_amount ?? 0) > 0) {
        const pace = computeEventPace({
            target_amount: Number(opts.goal.target_amount ?? 0),
            current_amount: Number(opts.goal.current_amount ?? 0),
            target_date: opts.goal.target_date,
            currency_code: goalCurrency,
        });
        const members = opts.memberCount && opts.memberCount > 0 ? Math.floor(opts.memberCount) : null;
        if (pace.funded) {
            lines.push('PLAN: the goal is fully funded — nothing more is needed.');
        } else if (pace.passed) {
            lines.push(
                `PLAN: the deadline has passed with ${fmt(pace.remaining, goalCurrency)} still to find${members ? ` across ${members} member${members === 1 ? '' : 's'}` : ''}. Suggest a new date and what an equal split per member per week would be, as an example only; each member chooses their own amount.`,
            );
        } else if (pace.weeksLeft > 0) {
            // (weeksLeft 0 while not passed = unparseable date; say nothing.)
            // Below 2 members the per-head split is just the group figure
            // restated ("each across 1 members" also reads wrong), so say it once.
            const each = members && members >= 2
                ? ` — that is ${fmt(pace.perWeek / members, goalCurrency)} per week each across ${members} members`
                : '';
            lines.push(
                `PLAN: ${fmt(pace.remaining, goalCurrency)} still to find over ${pace.weeksLeft} week${pace.weeksLeft === 1 ? '' : 's'} = ${fmt(pace.perWeek, goalCurrency)} per week for the group${each}.${each ? " The equal split is an EXAMPLE only: never say or imply that every member can afford it or has agreed to it, never compare what people have put in, and say each person can choose what works for them (and plan their own amount privately)." : ''} Offer a later date if that is more realistic.`,
            );
            // The human's own message may restate a slightly stale number (it
            // was computed when the card last rendered, not at send time) —
            // tell Atlas this freshly-fetched line wins so it never surfaces
            // the mismatch as if something were wrong.
            lines.push(
                "PLAN NOTE: the PLAN line above is computed fresh, just now, from the live goal totals — it is the authoritative figure. If the member's own message restates a slightly different weekly amount, use the PLAN figure and don't flag the mismatch.",
            );
        }
    }

    if (opts.subGoals.length > 0) {
        lines.push(
            `SUB-GOALS (${goalCurrency}):\n${opts.subGoals
                .map(
                    (s) =>
                        `  • ${s.name}: ${fmt(Number(s.current_amount ?? 0), goalCurrency)} / ${fmt(Number(s.target_amount ?? 0), goalCurrency)}`,
                )
                .join('\n')}`,
        );
    }

    if (opts.contributions.length > 0) {
        lines.push(
            `RECENT CONTRIBUTIONS (${opts.contributions.length}, ${goalCurrency}): ${opts.contributions
                .slice(0, 5)
                .map((c) => fmt(Math.abs(Number(c.amount)), goalCurrency))
                .join(', ')}`,
        );
    } else {
        lines.push('RECENT CONTRIBUTIONS: none yet');
    }

    if (opts.memberNames.length > 0) {
        lines.push(`GROUP MEMBERS: ${opts.memberNames.join(', ')}`);
    }

    return lines;
}
