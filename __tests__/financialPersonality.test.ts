import {
    coerceFinancialPersonality,
    coerceSpendingForecast,
    fetchFinancialPersonality,
    moneyFormBand,
    moneyFormConfidenceLabel,
} from '../lib/financialPersonality';
import { supabase } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('../lib/functionsErrorInfo', () => ({ isProRequiredError: jest.fn() }));

const basePayload = {
    archetype: 'balanced_builder',
    archetype_confidence: 0.85,
    summary: 'A balanced read.',
    top_category: 'Food',
    top_category_monthly: 500,
    savings_rate: 0.12,
    savings_discipline: 'building',
    income_volatility: 'steady',
    overspend_triggers: [],
    traits: {},
    data_points: 42,
    months_observed: 3,
    currency_symbol: '£',
    computed_at: '2026-07-18T12:00:00Z',
};

describe('financial personality client parsing', () => {
    const forecast = {
        target_month: '2026-09', expected_amount: 750, lower_amount: 600, upper_amount: 900,
        method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: 0,
    };

    it('preserves forecast metadata from the Pro-gated baseline RPC', async () => {
        (supabase.rpc as jest.Mock).mockResolvedValueOnce({ data: {
            personality: basePayload,
            baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3, forecast }],
        }, error: null });
        const bundle = await fetchFinancialPersonality();
        expect(bundle?.baselines[0].mean_monthly).toBe(450);
        expect(bundle?.baselines[0].forecast).toEqual(forecast);
    });

    it.each([
        { target_month: '2026-13' }, { expected_amount: Infinity }, { expected_amount: null },
        { lower_amount: 800 }, { upper_amount: 700 }, { method: 'unknown' },
        { confidence: 'certain' }, { sample_months: 0 }, { sample_months: 37 }, { backtest_mae: -1 },
    ])('falls back to historical baselines for invalid forecast metadata %j', (overrides) => {
        expect(coerceSpendingForecast({ ...forecast, ...overrides })).toBeUndefined();
    });

    it('accepts missing forecasts and unknown backtest error for legacy or early data', () => {
        expect(coerceSpendingForecast(undefined)).toBeUndefined();
        expect(coerceSpendingForecast(null)).toBeUndefined();
        expect(coerceSpendingForecast({ ...forecast, backtest_mae: null })?.backtest_mae).toBeNull();
    });
    it('coerces Money Form fields from the current RPC payload', () => {
        const parsed = coerceFinancialPersonality({
            ...basePayload,
            money_form_score: 78.4,
            money_form_components: { savings: 70, stability: 82, control: 84 },
        });

        expect(parsed?.money_form_score).toBe(78);
        expect(parsed?.money_form_components).toEqual({
            savings: 70,
            stability: 82,
            control: 84,
        });
    });

    it('keeps legacy rows compatible while they await recompute', () => {
        const parsed = coerceFinancialPersonality(basePayload);
        expect(parsed?.money_form_score).toBeNull();
        expect(parsed?.money_form_components).toEqual({
            savings: null,
            stability: null,
            control: null,
        });
    });

    it('clamps malformed score values to the public 0-100 contract', () => {
        const parsed = coerceFinancialPersonality({
            ...basePayload,
            money_form_score: 140,
            money_form_components: { savings: -10, stability: 120, control: '55' },
        });
        expect(parsed?.money_form_score).toBe(100);
        expect(parsed?.money_form_components).toEqual({
            savings: 0,
            stability: 100,
            control: 55,
        });
    });
});

describe('Money Form display metadata', () => {
    it.each([
        [92, 'peak'],
        [75, 'solid'],
        [55, 'building'],
        [35, 'strained'],
        [12, 'reset'],
        [null, 'learning'],
    ] as const)('maps %s to %s', (score, expected) => {
        expect(moneyFormBand(score)).toBe(expected);
    });

    it('keeps score confidence separate from the score band', () => {
        const parsed = coerceFinancialPersonality(basePayload)!;
        expect(moneyFormConfidenceLabel(parsed)).toBe('Solid read');
        expect(moneyFormConfidenceLabel({
            archetype_confidence: 0.35,
            months_observed: 0,
            data_points: 12,
        })).toBe('Early read');
    });
});
