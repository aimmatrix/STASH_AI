// lib/findMoney.ts — client for the "Find me money" Atlas quick action.
//
// Builds a compact, grounded payload from the SAME financial context the chat
// screen uses (lib/atlasContext.ts), calls the `find_money` gemini-proxy action,
// and validates what comes back before anything reaches the UI.
//
// The validation here is load-bearing, not defensive politeness:
//   - idea ids are checked against the real content catalogue, so a hallucinated
//     idea can never render a dead deep link (or an idea we never wrote);
//   - leak amounts are coerced to finite non-negative numbers;
//   - the whole thing degrades to "no suggestions" rather than throwing.

import { GET_MONEY_SECTIONS, type GetMoneySection } from '../constants/getMoney';
import { buildAtlasContext } from './atlasContext';
import { invokeGeminiProxy } from './gemini_v2';
import { findIdea, ideasForRegion } from './getMoneyContent';
import { getCachedRegion, resolveRegion } from './regionService';

export interface FindMoneyLeak {
    title: string;
    /** Major units, per month. Always finite and >= 0. */
    amountPerMonth: number;
    how: string;
}

export interface FindMoneyIdea {
    /** Guaranteed to exist in constants/getMoney.ts. */
    ideaId: string;
    section: GetMoneySection;
    /** The catalogue title — we render OUR copy, never the model's paraphrase. */
    title: string;
    whyYou: string;
}

export interface FindMoneyResult {
    opening: string;
    /** At most 2. */
    leaks: FindMoneyLeak[];
    /** At most 2, all deep-linkable. */
    ideas: FindMoneyIdea[];
    goalTie: { goalName: string; line: string } | null;
    currencySymbol: string;
    /** Reported on the analytics event. */
    incomeMode: string;
    hasHighGoal: boolean;
}

function asString(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, max);
}

function asAmount(value: unknown): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
}

function isSection(value: unknown): value is GetMoneySection {
    return typeof value === 'string' && (GET_MONEY_SECTIONS as readonly string[]).includes(value);
}

/**
 * Parses the model's JSON into the render shape. Never throws — an unparseable
 * or empty response becomes a result with no leaks and no ideas, which the UI
 * renders as "nothing solid to suggest right now" rather than an error.
 */
export function parseFindMoneyResponse(
    raw: string,
    meta: { currencySymbol: string; incomeMode: string; hasHighGoal: boolean },
): FindMoneyResult {
    const empty: FindMoneyResult = {
        opening: '',
        leaks: [],
        ideas: [],
        goalTie: null,
        ...meta,
    };

    let parsed: Record<string, unknown>;
    try {
        const value = JSON.parse(raw);
        if (!value || typeof value !== 'object' || Array.isArray(value)) return empty;
        parsed = value as Record<string, unknown>;
    } catch {
        return empty;
    }

    const leaks: FindMoneyLeak[] = (Array.isArray(parsed.leaks) ? parsed.leaks : [])
        .slice(0, 2)
        .map((entry) => {
            const leak = (entry ?? {}) as Record<string, unknown>;
            return {
                title: asString(leak.title, 60),
                amountPerMonth: asAmount(leak.amount_per_month),
                how: asString(leak.how, 220),
            };
        })
        // A leak with no title or no number says nothing — drop it rather than
        // rendering an empty row that looks like a finding.
        .filter((leak) => leak.title.length > 0 && leak.amountPerMonth > 0);

    const ideas: FindMoneyIdea[] = (Array.isArray(parsed.ideas) ? parsed.ideas : [])
        .slice(0, 4)
        .map((entry) => {
            const item = (entry ?? {}) as Record<string, unknown>;
            const ideaId = asString(item.idea_id, 80);
            const catalogueIdea = ideaId ? findIdea(ideaId) : undefined;
            if (!catalogueIdea || !isSection(catalogueIdea.section)) return null;
            return {
                ideaId: catalogueIdea.id,
                section: catalogueIdea.section,
                title: catalogueIdea.title,
                whyYou: asString(item.why_you, 200),
            };
        })
        .filter((idea): idea is FindMoneyIdea => idea !== null)
        .slice(0, 2);

    const tie = (parsed.goal_tie ?? null) as Record<string, unknown> | null;
    const goalName = tie ? asString(tie.goal_name, 80) : '';
    const goalLine = tie ? asString(tie.line, 220) : '';

    return {
        opening: asString(parsed.opening, 320),
        leaks,
        ideas,
        goalTie: goalName && goalLine ? { goalName, line: goalLine } : null,
        ...meta,
    };
}

/** True when the result has nothing worth rendering beyond the opening line. */
export function isFindMoneyEmpty(result: FindMoneyResult): boolean {
    return result.leaks.length === 0 && result.ideas.length === 0 && !result.goalTie;
}

/**
 * Runs the whole quick action. Rethrows the gemini_v2 error sentinels
 * (RATE_LIMIT / ATLAS_QUOTA / SERVICE_UNAVAILABLE / …) untouched so the chat
 * screen's existing error mapping handles them exactly as it does for a normal
 * Atlas turn.
 */
export async function findMoney(userId: string): Promise<FindMoneyResult> {
    const [context, region] = await Promise.all([
        buildAtlasContext(userId),
        // The ISO code (regionService), not profiles.region — that column holds a
        // country LABEL, which would never match the catalogue's region codes.
        getCachedRegion() ? Promise.resolve(getCachedRegion()!) : resolveRegion(),
    ]);

    const goals = (context.goals ?? []).slice(0, 6).map((goal) => ({
        name: goal.name,
        target_amount: goal.target_amount,
        current_amount: goal.current_amount,
        priority: goal.priority ?? 'medium',
        target_date: goal.target_date ?? null,
    }));
    const hasHighGoal = goals.some((goal) => goal.priority === 'high');

    const topCategories = (context.category_spending_history?.by_category ?? [])
        .slice(0, 8)
        .map((row) => ({ category: row.category, monthly_amount: row.monthly_average }));

    // Only ideas the hub would actually show this user are offered to the model,
    // so every suggestion it returns is one they can reach in two taps.
    const catalogue = GET_MONEY_SECTIONS.flatMap((section) =>
        ideasForRegion(section, region.code).map((idea) => ({
            id: idea.id,
            section: idea.section,
            title: idea.title,
        })),
    );

    const raw = await invokeGeminiProxy('find_money', {
        currencySymbol: context.currency_symbol,
        currencyCode: context.currency_code,
        region: region.code ?? context.region,
        incomeMode: context.income_mode ?? 'unset',
        incomeModeNote: context.income_mode_note ?? '',
        topCategories,
        subscriptions: (context.subscriptions ?? []).slice(0, 10),
        goals,
        safeToSpend: context.true_safe_to_spend,
        catalogue,
    });

    return parseFindMoneyResponse(raw, {
        currencySymbol: context.currency_symbol,
        incomeMode: context.income_mode ?? 'unset',
        hasHighGoal,
    });
}
