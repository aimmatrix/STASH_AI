import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';
import { convertAmount } from './exchangeRates';
import { localDayKey, requiredPace, storedDateToKey, toMajor, toMinor } from './goalCoach/schedule';
import type { GroupPlan } from './sharedGoalPlan/planning';
import type { SharedPlanActivitySummary } from './sharedGoalPlan/client';
import { deriveSharedPlanView, equalSplitLine, type SharedPlanAvailability } from './sharedGoalPlan/view';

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

/** Completeness of one fetched input: a failed read must never read as "none". */
export type ContextFetchStatus = 'ok' | 'error';

function resolveCurrencyCode(code: string | null | undefined, fallback: CurrencyCode = 'GBP'): CurrencyCode {
    const upper = (code ?? '').trim().toUpperCase();
    if (upper in SUPPORTED_CURRENCIES) return upper as CurrencyCode;
    return fallback;
}

function fmt(amount: number, code: CurrencyCode): string {
    return formatMoney(Number.isFinite(amount) ? amount : 0, code);
}

/** ", deadline 1 Dec 2026" from a stored timestamptz or bare date, on the user's calendar day. */
function formatDeadline(targetDate: string | null | undefined): string {
    const key = storedDateToKey(targetDate ?? null);
    if (!key) return '';
    const [y, m, d] = key.split('-').map(Number);
    return `, deadline ${new Date(y, m - 1, d).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Context lines for @atlas / @solon in a shared goal chat — goal amounts stay in goal currency with FX for the asker. */
export async function buildGroupChatAiContextLines(opts: {
    goal: GroupChatGoalRow | null;
    goalNameFallback: string;
    profile: GroupChatProfileRow | null;
    /** Signed goal-ledger rows, newest first: contributions positive, withdrawals negative. */
    contributions: { amount: number }[];
    /** 'error' = the read failed: the history is UNKNOWN, not empty. */
    contributionsStatus?: ContextFetchStatus;
    subGoals: { name: string; target_amount: number | null; current_amount: number | null }[];
    subGoalsStatus?: ContextFetchStatus;
    /** Members who have spoken recently. NOT the headcount (see memberCount). */
    memberNames: string[];
    /**
     * Verified headcount (owner + members, each once). Drives the equal-split
     * EXAMPLE only; it is never inferred from who has spoken.
     */
    memberCount?: number | null;
    /**
     * The persisted group plan (lib/sharedGoalPlan). When present it is the
     * authoritative plan Atlas summarises, even if the chat never discussed it.
     */
    sharedPlan?: {
        availability: SharedPlanAvailability;
        plan: GroupPlan | null;
        summary: SharedPlanActivitySummary | null;
        todayKey: string;
    } | null;
    now?: Date;
}): Promise<string[]> {
    const viewerCurrency = resolveCurrencyCode(opts.profile?.currency_code, 'GBP');
    const goalCurrency = resolveCurrencyCode(opts.goal?.currency_code, viewerCurrency);
    const crossCurrency = viewerCurrency !== goalCurrency;
    const now = opts.now ?? new Date();
    const todayKey = opts.sharedPlan?.todayKey ?? localDayKey(now);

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
            `GROUP GOAL (amounts in ${goalCurrency}): ${opts.goal.name}${emoji} — target ${fmt(target, goalCurrency)}, saved ${fmt(saved, goalCurrency)}${deadline || ', no date set'}`;

        if (crossCurrency) {
            const [savedConv, targetConv] = await Promise.all([
                convertAmount(saved, goalCurrency, viewerCurrency),
                convertAmount(target, goalCurrency, viewerCurrency),
            ]);
            if (savedConv && targetConv) {
                const rate = targetConv.rate;
                goalLine +=
                    `\nSAME GOAL IN ASKER'S ${viewerCurrency} (estimate at today's rate: 1 ${goalCurrency} = ${rate.toFixed(4)} ${viewerCurrency}; future rates will differ): saved ${fmt(savedConv.converted, viewerCurrency)}, target ${fmt(targetConv.converted, viewerCurrency)}`;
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

    const members = opts.memberCount && opts.memberCount > 0 ? Math.floor(opts.memberCount) : null;
    if (members) lines.push(`MEMBERS: ${members} member${members === 1 ? '' : 's'} in this goal (verified membership).`);

    const sp = opts.sharedPlan;
    if (sp) {
        // The persisted plan, rendered by the same code as the goal screen.
        if (sp.availability === 'ready' && sp.plan) {
            const view = deriveSharedPlanView({ plan: sp.plan, viewerId: null, availability: 'ready', todayKey });
            lines.push(`SHARED PLAN (saved in the app; authoritative): ${[view.headline, view.commitments, view.outcome, view.conditionalNote].filter(Boolean).join(' ')}`);
            if (sp.plan.excluded.length > 0) {
                lines.push('SHARED PLAN NOTE: some saved contributions are not counted (a member left, or the amount is in another currency).');
            }
            const example = equalSplitLine(sp.plan, todayKey);
            if (example) lines.push(`HYPOTHETICAL (not agreed, not an affordability check): ${example}`);
        } else if (sp.availability === 'loading') {
            lines.push('SHARED PLAN: not loaded yet. Do not say whether anyone has chosen a contribution.');
        } else {
            lines.push('SHARED PLAN: could not be loaded right now. Do not say nobody has chosen a contribution; say the plan could not be loaded and members can still add contributions.');
        }
    } else if (opts.goal && Number(opts.goal.target_amount ?? 0) > 0) {
        // No persisted-plan data (older call sites): the arithmetic only, from
        // REAL weekly dates (today through the deadline), never rounded weeks.
        const targetMinor = toMinor(Number(opts.goal.target_amount ?? 0), goalCurrency);
        const savedMinor = toMinor(Number(opts.goal.current_amount ?? 0), goalCurrency);
        const remainingMinor = Math.max(0, targetMinor - savedMinor);
        const deadlineKey = storedDateToKey(opts.goal.target_date ?? null);
        if (remainingMinor <= 0) {
            lines.push('PLAN: the goal is fully funded — nothing more is needed.');
        } else if (deadlineKey) {
            const pace = requiredPace({ remainingMinor, firstDueKey: todayKey, cadence: 'weekly', deadlineKey });
            const remaining = fmt(toMajor(remainingMinor, goalCurrency), goalCurrency);
            if (!pace || pace.deadlinePassed) {
                lines.push(
                    `PLAN: the deadline has passed with ${remaining} still to find${members ? ` across ${members} member${members === 1 ? '' : 's'}` : ''}. Suggest reviewing the date; each member chooses their own amount.`,
                );
            } else {
                const perGroup = toMajor(pace.perContributionMinor, goalCurrency);
                const each = members && members >= 2
                    ? ` — an equal split would be ${fmt(toMajor(Math.ceil(pace.perContributionMinor / members), goalCurrency), goalCurrency)} per week each across ${members} members (EXAMPLE only: never say or imply anyone can afford it or has agreed to it, never compare members, and say each person chooses their own amount)`
                    : '';
                lines.push(
                    `PLAN: ${remaining} still to find; ${pace.opportunities} weekly date${pace.opportunities === 1 ? '' : 's'} left including today = ${fmt(perGroup, goalCurrency)} per week for the group${each}. Offer a later date if that is more realistic.`,
                );
                lines.push(
                    "PLAN NOTE: the PLAN line above is computed fresh, just now, from the live goal totals — it is the authoritative figure. If the member's own message restates a slightly different weekly amount, use the PLAN figure and don't flag the mismatch.",
                );
            }
        }
    }

    if (opts.subGoalsStatus === 'error') {
        lines.push('SUB-GOALS: could not be loaded. Do not say any part of the goal is funded.');
    } else if (opts.subGoals.length > 0) {
        lines.push(
            `SUB-GOALS (${goalCurrency}):\n${opts.subGoals
                .map((s) => {
                    const cur = Number(s.current_amount ?? 0);
                    const tgt = Number(s.target_amount ?? 0);
                    const funded = tgt > 0 && cur >= tgt ? ' (funded)' : '';
                    return `  • ${s.name}: ${fmt(cur, goalCurrency)} / ${fmt(tgt, goalCurrency)}${funded}`;
                })
                .join('\n')}`,
        );
    }

    // Recorded activity: additions and withdrawals kept apart, signs preserved.
    if (opts.contributionsStatus === 'error') {
        lines.push('RECENT ACTIVITY: could not be loaded right now. Do not say there have been no contributions.');
    } else if (opts.contributions.length > 0) {
        const recent = opts.contributions.slice(0, 5).map((c) => {
            const amt = Number(c.amount);
            return amt < 0 ? `withdrawal ${fmt(Math.abs(amt), goalCurrency)}` : fmt(amt, goalCurrency);
        });
        lines.push(`RECENT ACTIVITY (${goalCurrency}, newest first): ${recent.join(', ')}`);
    } else {
        lines.push('RECENT CONTRIBUTIONS: none yet');
    }

    const summary = sp?.summary;
    if (summary) {
        const net = summary.added - summary.withdrawn;
        lines.push(
            `LAST ${summary.windowDays} DAYS: ${fmt(summary.added, goalCurrency)} added in ${summary.contributionsCount} contribution${summary.contributionsCount === 1 ? '' : 's'}, ${fmt(summary.withdrawn, goalCurrency)} withdrawn in ${summary.withdrawalsCount} withdrawal${summary.withdrawalsCount === 1 ? '' : 's'}, net ${net < 0 ? '−' : ''}${fmt(Math.abs(net), goalCurrency)}.`,
        );
        const last = summary.lastContributionAt ? Date.parse(summary.lastContributionAt) : NaN;
        if (Number.isFinite(last) && now.getTime() - last >= 0 && now.getTime() - last < DAY_MS) {
            lines.push('JUST RECORDED: a contribution was recorded in the last day. Acknowledge the progress if relevant; do not ask for another contribution in this reply.');
        }
    }

    if (opts.memberNames.length > 0) {
        lines.push(`RECENTLY IN THE CHAT: ${opts.memberNames.join(', ')}`);
    }

    return lines;
}
