import {
    coerceFinancialPersonality,
    fetchMoneyFormScorePreview,
    moneyFormBand,
    moneyFormConfidenceLabel,
} from '../lib/financialPersonality';
import { supabase } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() } },
}));
jest.mock('../lib/functionsErrorInfo', () => ({ isProRequiredError: jest.fn() }));

const invokeMock = supabase.functions.invoke as jest.Mock;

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

describe('Money Form free score preview', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('requests only the score-preview mode and clamps the public score', async () => {
        invokeMock.mockResolvedValue({
            data: { money_form_score: 101.4 },
            error: null,
        });

        await expect(fetchMoneyFormScorePreview()).resolves.toEqual({ score: 100 });
        expect(invokeMock).toHaveBeenCalledWith('personality-engine', {
            body: { mode: 'score_preview' },
        });
    });

    it('preserves a learning score without exposing profile details', async () => {
        invokeMock.mockResolvedValue({
            data: { money_form_score: null },
            error: null,
        });

        await expect(fetchMoneyFormScorePreview()).resolves.toEqual({ score: null });
    });
});
