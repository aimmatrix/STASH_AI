import { formatMoney, type CurrencyCode } from '../constants/Currencies';

/**
 * Pure prompt builders for the AI Whisper card (components/AIWhisper.tsx).
 *
 * The server's `chat` system prompt already establishes Atlas's persona and
 * enforces the response style (1-2 sentences, <=45 words, no greeting, no
 * closing question). These builders must NOT re-declare a role ("Act as...",
 * "Role: ...") — that conflicts with the server persona — and must NOT
 * reference "Time of Day", since the card is cached per calendar day and an
 * evening viewer would otherwise see a stale "morning" whisper.
 */

export interface FirstImpressionPromptInput {
    primaryIntent: string;
    weeklyAllowance: number;
    currencyCode: string;
}

export interface PromptResult {
    context: string;
    prompt: string;
}

/**
 * First-impression whisper for brand-new users with a real onboarding goal
 * and no spending yet.
 */
export function buildFirstImpressionPrompt(input: FirstImpressionPromptInput): PromptResult {
    const { primaryIntent, weeklyAllowance, currencyCode } = input;

    const context = `User joined with the goal "${primaryIntent}" and a weekly limit of ${formatMoney(weeklyAllowance, currencyCode as CurrencyCode)}.`;

    const prompt = `
                    The user just joined Stash AI.
                    Context: ${context}

                    Task: Write a short, natural first-impression whisper.
                    Guidelines:
                    1. Reference their specific goal ("${primaryIntent}") and weekly allowance.
                    2. Sound encouraging but grounded — no hype or generic pep talk.
                    3. Keep it to one or two short sentences, 35 words max.
                `;

    return { context, prompt };
}

export interface StandardPromptInput {
    weeklyAllowance: number;
    weeklySpending: number;
    weekProgress: number;
    safeToSpend: number;
    totalLocked: number;
    dayOfWeek: string;
    categoryBreakdown: string;
    goalsContext: string;
    recentTransactions: { description: string; amount: number }[];
    currencySymbol: string;
    currencyCode: string;
}

/**
 * Standard spending-insight whisper for returning users with real spending
 * data (or Pro users generally).
 */
export function buildStandardPrompt(input: StandardPromptInput): PromptResult {
    const {
        weeklyAllowance, weeklySpending, weekProgress, safeToSpend, totalLocked,
        dayOfWeek, categoryBreakdown, goalsContext, recentTransactions,
        currencySymbol, currencyCode,
    } = input;

    const lockedLine = totalLocked > 0
        ? `\n                    - Locked away in savings pots: ${formatMoney(totalLocked, currencyCode as CurrencyCode)}`
        : '';

    let context = `
                    Context:
                    - Weekly Total Limit: ${formatMoney(weeklyAllowance, currencyCode as CurrencyCode)}
                    - Total Spent This Week: ${formatMoney(weeklySpending, currencyCode as CurrencyCode)} (${weekProgress.toFixed(0)}% used)
                    - Safe to spend this week: ${formatMoney(safeToSpend, currencyCode as CurrencyCode)}${lockedLine}
                    - Current Day: ${dayOfWeek}

                    Category Budgets Breakdown:
                    ${categoryBreakdown}

                    ${goalsContext}
                `;

    const recentSpendLines = recentTransactions
        .filter(t => t.description !== 'Starting Balance')
        .slice(0, 5)
        .map(t => `- ${t.description}: ${formatMoney(Math.abs(t.amount), currencyCode as CurrencyCode)}`)
        .join('\n');

    if (recentSpendLines) {
        context += `\n\nRecent transactions:\n${recentSpendLines}`;
    }

    const prompt = `
                    You have the user's weekly spending and savings goals above.

                    Instructions:
                    1. Lead with a concrete insight about THIS user's spending — category pace, recent purchases, or budget headroom. Do not give generic onboarding advice.
                    2. If a specific category is >80% spent and it is mid-week (Wed-Fri), call it out specifically.
                    3. If they are well under budget, suggest moving the surplus to a "Pot" or towards their HIGHEST-PRIORITY unfinished goal (the first one listed). Never suggest putting money towards, or chase them about, a LOW-priority goal.
                    4. If the user has savings goals with deadlines, occasionally give a practical tip on how much to save per week to hit their target on time.
                    5. A little wit is fine only when it comes naturally.
                    6. Use the user's currency symbol (${currencySymbol}).
                `;

    return { context, prompt };
}
