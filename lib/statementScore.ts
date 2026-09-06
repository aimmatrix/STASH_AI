import type { SpendingAudit } from './spendingAudit';
import { scoreBand, type ScoreBand } from './scoreBands';
import { formatIsolatedAmount } from './currencyBidi';
import { translateUiString } from './i18n/translationStore';

// Statement Scan score (2026-07-22). Deterministic 0–100 score computed from
// the SAME grounded audit the custom budget is built from
// (lib/spendingAudit.auditFromCategoryAverages), so the score, the breakdown
// and the suggested budget always tell one consistent story. No extra AI call:
// the numbers are already extracted; scoring them is arithmetic, not
// generation. Target consistency: the savings pillar uses the same 20%
// savings-rate target as the Money Form score (personality engine).

export interface StatementScoreInput {
    studentContext?: boolean;
    audit: SpendingAudit;
    /** Sum of detected subscriptions, monthly equivalents. */
    subscriptionsMonthly: number;
    subscriptionCount: number;
    /** Number of duplicate-subscription groups detected. */
    duplicateGroupCount: number;
    currencySymbol: string;
}

export interface ScoreItem {
    /** Canonical category the item is about, when it is category-specific. */
    category?: string;
    text: string;
}

export interface StatementScore {
    studentContext?: boolean;
    /** 5–98; never a crushing 0 or a complacent 100. */
    score: number;
    band: ScoreBand;
    /** Pillar scores 0–100 (null = not measurable, weight redistributed). */
    components: {
        savings: number | null;
        balance: number;
        subscriptions: number;
    };
    /**
     * The same three pillars with the raw figures behind them, so the
     * "What went into it" card (components/score/PillarStack) can render
     * "8% kept · target 20%" without re-deriving anything from the audit.
     * Surfacing these is what makes the score explainable for free — a bare
     * number invites "why?", and the free answer is what the Pro breakdown
     * gets measured against.
     */
    pillars: {
        savings: {
            score: number | null;
            /** null when income is unknown — the pillar renders as "needs income". */
            keptPct: number | null;
            targetPct: number;
        };
        balance: { score: number; wantsSharePct: number; basis?: 'income' | 'spend' };
        subscriptions: { score: number; count: number; duplicateGroups: number; monthly: number };
    };
    /**
     * Effective weight of each pillar as a whole percentage, AFTER a null
     * pillar's weight has been redistributed. Only rendered when something is
     * null — otherwise the weight numbers are noise.
     */
    weights: { savings: number; balance: number; subscriptions: number };
    doingWell: ScoreItem[];
    watchOut: ScoreItem[];
    steps: string[];
}

// Sensible per-category shares of monthly income. Deliberately generous —
// the score should feel fair, and the watchOut list only fires when a
// category exceeds its guideline by >25%.
const CATEGORY_GUIDELINE_PCT: Record<string, number> = {
    Housing: 0.35,
    Bills: 0.1,
    Food: 0.15,
    Transport: 0.1,
    Health: 0.08,
    Shopping: 0.08,
    Entertainment: 0.07,
    Subscriptions: 0.05,
    Other: 0.05,
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function fmt(symbol: string, n: number): string {
    // Device-locale digits, wrapped in bidi isolates so Arabic-script symbols
    // (AED/OMR) can't reorder the amount — see lib/currencyBidi.ts.
    return formatIsolatedAmount(symbol, Math.round(Math.abs(n)).toLocaleString());
}

// Breakdown copy goes through keyed templates so every sentence translates:
// translateUiString does exact-match lookup, so interpolation must happen
// AFTER translation, never inside the key.
function tpl(template: string, tokens: Record<string, string | number>): string {
    let out = translateUiString(template);
    for (const [k, v] of Object.entries(tokens)) out = out.split(`{${k}}`).join(String(v));
    return out;
}

export function computeStatementScore(input: StatementScoreInput): StatementScore {
    const { audit, currencySymbol } = input;
    const income = audit.income > 0 ? audit.income : 0;
    const spend = Math.max(audit.totalMonthlySpend, 0);
    const denominator = income > 0 ? income : spend;

    // --- Pillar 1: savings rate vs the 20% target (null when income unknown)
    const savingsComponent =
        income > 0 && !input.studentContext ? Math.round(clamp01(audit.savingsRate / 0.2) * 100) : null;

    // --- Pillar 2: spending balance — wants share vs guideline
    // vs income: 30% guideline. vs spend (income unknown): 40% guideline.
    const wantsShare = denominator > 0 ? audit.buckets.wants / denominator : 0;
    const wantsGuideline = income > 0 ? 0.3 : 0.4;
    const balanceComponent = Math.round(
        clamp01(1 - Math.max(0, wantsShare - wantsGuideline) / wantsGuideline) * 100,
    );

    // --- Pillar 3: subscription load (5% of income comfortable, 15% heavy),
    // with a penalty per duplicate-subscription group.
    const subsShare = denominator > 0 ? input.subscriptionsMonthly / denominator : 0;
    let subsComponent = Math.round(clamp01(1 - Math.max(0, subsShare - 0.05) / 0.1) * 100);
    subsComponent = Math.max(0, subsComponent - input.duplicateGroupCount * 12);

    // Weighted blend (savings 40 / balance 35 / subscriptions 25); weights of
    // unmeasurable pillars are redistributed, mirroring the Money Form score.
    const parts: { value: number; weight: number }[] = [];
    if (savingsComponent !== null) parts.push({ value: savingsComponent, weight: 40 });
    parts.push({ value: balanceComponent, weight: 35 });
    parts.push({ value: subsComponent, weight: 25 });
    const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
    const raw = parts.reduce((s, p) => s + p.value * (p.weight / totalWeight), 0);
    const score = Math.min(98, Math.max(5, Math.round(raw)));

    // Canonical 80/65/45 scale — see lib/scoreBands.ts, the single source of
    // truth for every threshold, word and colour in the app.
    const band = scoreBand(score);

    // Effective weights after redistribution, for the null-pillar case.
    const weightPct = (w: number) => Math.round((w / totalWeight) * 100);

    // --- Breakdown items (max 3 per list, most significant first)
    const doingWell: ScoreItem[] = [];
    const watchOut: ScoreItem[] = [];

    if (!input.studentContext && income > 0 && audit.savingsRate >= 0.15) {
        doingWell.push({
            text: tpl('You keep {n}% of your income — genuinely strong.', {
                n: Math.round(audit.savingsRate * 100),
            }),
        });
    } else if (!input.studentContext && income > 0 && audit.savingsRate < 0.05) {
        watchOut.push({
            text:
                audit.savingsRate <= 0
                    ? translateUiString(`You're spending everything that comes in — there's no buffer yet.`)
                    : tpl('Only {n}% of income is being saved.', {
                          n: Math.max(1, Math.round(audit.savingsRate * 100)),
                      }),
        });
    }

    if (subsShare > 0 && subsShare <= 0.05 && input.subscriptionCount > 0) {
        doingWell.push({
            category: 'Subscriptions',
            text: tpl('Subscriptions are under control at {amount}/mo.', {
                amount: fmt(currencySymbol, input.subscriptionsMonthly),
            }),
        });
    } else if (subsShare > 0.1) {
        watchOut.push({
            category: 'Subscriptions',
            text: tpl(
                income > 0
                    ? '{n} subscriptions cost {amount}/mo — {pct}% of your income.'
                    : '{n} subscriptions cost {amount}/mo — {pct}% of your spending.',
                {
                    n: input.subscriptionCount,
                    amount: fmt(currencySymbol, input.subscriptionsMonthly),
                    pct: Math.round(subsShare * 100),
                },
            ),
        });
    }
    if (input.duplicateGroupCount > 0) {
        watchOut.push({
            category: 'Subscriptions',
            text:
                input.duplicateGroupCount === 1
                    ? translateUiString('1 duplicate subscription detected — you may be paying twice for the same thing.')
                    : tpl('{n} duplicate subscriptions detected — you may be paying twice for the same thing.', {
                          n: input.duplicateGroupCount,
                      }),
        });
    }

    // Category-level signals against guidelines.
    const overs: { category: string; monthlyAvg: number; excess: number }[] = [];
    for (const cat of audit.byCategory) {
        if (input.studentContext || cat.category === 'Savings' || cat.monthlyAvg <= 0 || denominator <= 0) continue;
        const guideline = CATEGORY_GUIDELINE_PCT[cat.category];
        if (!guideline) continue;
        const share = cat.monthlyAvg / denominator;
        const adjusted = income > 0 ? guideline : guideline / 0.8;
        if (share > adjusted * 1.25) {
            overs.push({
                category: cat.category,
                monthlyAvg: cat.monthlyAvg,
                excess: (share - adjusted) * denominator,
            });
        } else if (share > 0 && share <= adjusted * 0.6 && cat.bucket !== 'savings') {
            if (doingWell.length < 3) {
                doingWell.push({
                    category: cat.category,
                    text: tpl('{category} is well inside a healthy range at {amount}/mo.', {
                        category: translateUiString(cat.category),
                        amount: fmt(currencySymbol, cat.monthlyAvg),
                    }),
                });
            }
        }
    }
    overs.sort((a, b) => b.excess - a.excess);
    for (const over of overs) {
        if (watchOut.length >= 3) break;
        watchOut.push({
            category: over.category,
            text: tpl('{category} runs hot at {amount}/mo — roughly {excess} above a comfortable level.', {
                category: translateUiString(over.category),
                amount: fmt(currencySymbol, over.monthlyAvg),
                excess: fmt(currencySymbol, over.excess),
            }),
        });
    }

    // --- Next steps (max 3, highest-impact first). Direction-neutral wording:
    // onboarding renders the plan BELOW the score, the Money Scan sheet renders
    // it ABOVE, so "below" would point the wrong way on one of them.
    const steps: string[] = [];
    if (input.studentContext) steps.push(translateUiString('Check your funding dates and reserve rent and bills before setting your weekly spending amount.'));
    if (input.duplicateGroupCount > 0) {
        steps.push(translateUiString('Cancel the duplicate subscriptions — instant monthly saving.'));
    }
    if (overs.length > 0) {
        steps.push(
            tpl('Trim {category} toward its new budget — that alone frees ~{amount}/mo.', {
                category: translateUiString(overs[0].category),
                amount: fmt(currencySymbol, overs[0].excess),
            }),
        );
    }
    if (!input.studentContext && income > 0 && audit.savingsRate < 0.1) {
        steps.push(translateUiString('Automate a small transfer to savings right after payday, before spending starts.'));
    }
    steps.push(translateUiString('Apply the custom Stash Plan — it protects essentials and builds in savings headroom.'));

    return {
        score,
        band,
        studentContext: input.studentContext,
        components: {
            savings: savingsComponent,
            balance: balanceComponent,
            subscriptions: subsComponent,
        },
        pillars: {
            savings: {
                score: savingsComponent,
                keptPct: income > 0 && !input.studentContext ? Math.round(audit.savingsRate * 100) : null,
                targetPct: 20,
            },
            balance: { score: balanceComponent, wantsSharePct: Math.round(wantsShare * 100), basis: income > 0 ? 'income' : 'spend' },
            subscriptions: {
                score: subsComponent,
                count: input.subscriptionCount,
                duplicateGroups: input.duplicateGroupCount,
                monthly: input.subscriptionsMonthly,
            },
        },
        weights: {
            savings: savingsComponent === null ? 0 : weightPct(40),
            balance: weightPct(35),
            subscriptions: weightPct(25),
        },
        doingWell: doingWell.slice(0, 3),
        watchOut: watchOut.slice(0, 3),
        steps: steps.slice(0, 3),
    };
}
