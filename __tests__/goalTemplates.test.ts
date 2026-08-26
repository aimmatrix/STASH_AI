import {
    GOAL_TEMPLATES,
    GOAL_TEMPLATE_CATEGORIES,
    applyTemplate,
    roundToFriendlyAmount,
    templatesForCategory,
} from '../lib/goalTemplates';

jest.mock('../lib/exchangeRates', () => ({
    peekExchangeRate: jest.fn(),
}));

const { peekExchangeRate } = jest.requireMock('../lib/exchangeRates');

describe('goalTemplates catalogue', () => {
    it('every template is valid and belongs to a declared category', () => {
        const categories = new Set(GOAL_TEMPLATE_CATEGORIES.map((c) => c.key));
        const ids = new Set<string>();
        for (const t of GOAL_TEMPLATES) {
            expect(categories.has(t.category)).toBe(true);
            expect(t.emoji.length).toBeGreaterThan(0);
            expect(t.name.trim().length).toBeGreaterThan(0);
            expect(t.suggestedAmountGbp).toBeGreaterThan(0);
            expect(t.suggestedWeeks).toBeGreaterThan(0);
            expect(ids.has(t.id)).toBe(false);
            ids.add(t.id);
        }
    });

    it('every category has at least one template', () => {
        for (const c of GOAL_TEMPLATE_CATEGORIES) {
            expect(templatesForCategory(c.key).length).toBeGreaterThan(0);
        }
    });
});

describe('roundToFriendlyAmount', () => {
    it('keeps small values whole', () => {
        expect(roundToFriendlyAmount(7.4)).toBe(7);
        expect(roundToFriendlyAmount(0.3)).toBe(1);
    });

    it('rounds to two significant digits', () => {
        expect(roundToFriendlyAmount(123)).toBe(120);
        expect(roundToFriendlyAmount(248_000)).toBe(250_000);
        expect(roundToFriendlyAmount(96)).toBe(96);
    });

    it('handles non-finite input', () => {
        expect(roundToFriendlyAmount(NaN)).toBe(0);
        expect(roundToFriendlyAmount(-5)).toBe(0);
    });
});

describe('applyTemplate', () => {
    const trainers = GOAL_TEMPLATES.find((t) => t.id === 'trainers')!;

    beforeEach(() => {
        peekExchangeRate.mockReset();
    });

    it('keeps the GBP anchor for GBP viewers without touching FX', () => {
        const applied = applyTemplate(trainers, 'GBP', new Date(2026, 7, 26));
        expect(applied.targetAmount).toBe(120);
        expect(peekExchangeRate).not.toHaveBeenCalled();
    });

    it('converts and rounds for foreign-currency viewers', () => {
        peekExchangeRate.mockReturnValue(2050); // GBP→NGN
        const applied = applyTemplate(trainers, 'NGN', new Date(2026, 7, 26));
        expect(peekExchangeRate).toHaveBeenCalledWith('GBP', 'NGN');
        expect(applied.targetAmount).toBe(250_000); // 246,000 → friendly 250,000
    });

    it('falls back to the GBP figure when no rate is cached', () => {
        peekExchangeRate.mockReturnValue(null);
        const applied = applyTemplate(trainers, 'NGN', new Date(2026, 7, 26));
        expect(applied.targetAmount).toBe(120);
    });

    it('sets the deadline suggestedWeeks from today as a local YYYY-MM-DD', () => {
        const applied = applyTemplate(trainers, 'GBP', new Date(2026, 7, 26)); // 26 Aug + 6wk
        expect(applied.targetDate).toBe('2026-10-07');
    });

    it('carries emoji and name through', () => {
        const applied = applyTemplate(trainers, 'GBP');
        expect(applied.emoji).toBe('👟');
        expect(applied.name).toBe('Trainers');
    });
});
