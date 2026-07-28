// lib/cascade/cascadeLogic.ts
//
// Pure helpers for the "cascade" — Stash's envelope flow visualisation.
// A cascade walks money from monthly income through fixed bills, goal/pot
// commitments, and savings, ending in safe-to-spend.
//
// The Atlas chat returns a `cascade` response when the user asks to visualise
// or rebalance their flow ("show my cascade", "what if I bumped Holiday by
// £200/mo", "where does my money actually go"). The CascadeCard renders the
// returned shape; this module is for sanity checks + local what-if math the
// client can do without round-tripping to the model.

export type CascadeEnvelope =
    | 'income'
    | 'bills'
    | 'subscriptions'
    | 'goals'
    | 'pots'
    | 'savings'
    | 'safe-to-spend';

export interface CascadeStep {
    envelope: CascadeEnvelope;
    label: string;
    amount: number;          // major units (e.g. pounds), positive
    delta?: number;          // change vs baseline if this is a what-if
}

export interface CascadeData {
    total_income: number;
    steps: CascadeStep[];
    remaining: number;             // safe-to-spend after all steps
    scenario_label?: string;       // e.g. "Holiday goal +£200/mo"
    is_sustainable: boolean;       // false → remaining < 5% of income
}

const SUSTAINABILITY_FLOOR = 0.05; // remaining must be ≥ 5% of income

/**
 * Validates a cascade returned by the model. Returns a sanitised version
 * with arithmetic re-derived from the steps so the UI never displays a
 * mathematically inconsistent flow.
 */
export function normaliseCascade(input: Partial<CascadeData>): CascadeData {
    const total_income = Math.max(0, Number(input.total_income) || 0);
    const steps = (input.steps ?? [])
        .filter((s): s is CascadeStep => !!s && typeof s.amount === 'number' && s.envelope !== 'income')
        .map((s) => ({
            envelope: s.envelope,
            label: String(s.label ?? envelopeLabel(s.envelope)),
            amount: Math.max(0, Number(s.amount) || 0),
            delta: s.delta != null ? Number(s.delta) : undefined,
        }));

    const allocated = steps.reduce((sum, s) => sum + s.amount, 0);
    const remaining = Math.max(0, total_income - allocated);
    const is_sustainable = total_income === 0
        ? true
        : remaining >= total_income * SUSTAINABILITY_FLOOR;

    return {
        total_income,
        steps,
        remaining,
        scenario_label: input.scenario_label ? String(input.scenario_label) : undefined,
        is_sustainable,
    };
}

export function envelopeLabel(env: CascadeEnvelope): string {
    switch (env) {
        case 'income':         return 'Money in';
        case 'bills':          return 'Bills';
        case 'subscriptions':  return 'Subscriptions';
        case 'goals':          return 'Goals';
        case 'pots':           return 'Pots';
        case 'savings':        return 'Savings';
        // NOT "Safe to spend" — reserved for the canonical daily headline
        // (lib/safeToSpend.ts); this is the income-waterfall remainder.
        case 'safe-to-spend':  return 'Left to spend';
    }
}

export function envelopeColor(env: CascadeEnvelope): string {
    switch (env) {
        case 'income':         return '#10B981'; // emerald
        case 'bills':          return '#EF4444'; // rose
        case 'subscriptions':  return '#F59E0B'; // amber
        case 'goals':          return '#3B82F6'; // blue
        case 'pots':           return '#8B5CF6'; // violet
        case 'savings':        return '#14B8A6'; // teal
        case 'safe-to-spend':  return '#10B981'; // emerald
    }
}
