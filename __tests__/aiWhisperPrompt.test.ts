import { buildFirstImpressionPrompt, buildStandardPrompt } from '../lib/aiWhisperPrompt';

describe('aiWhisperPrompt', () => {
    describe('buildFirstImpressionPrompt', () => {
        const result = buildFirstImpressionPrompt({
            primaryIntent: 'Save for a trip to Japan',
            weeklyAllowance: 150,
            currencyCode: 'GBP',
        });

        it('does not re-declare a role that conflicts with the server persona', () => {
            expect(result.context).not.toMatch(/Act as/i);
            expect(result.prompt).not.toMatch(/Act as/i);
            expect(result.context).not.toMatch(/Role:/i);
            expect(result.prompt).not.toMatch(/Role:/i);
        });

        it('does not reference Time of Day', () => {
            expect(result.context).not.toMatch(/Time of Day/i);
            expect(result.prompt).not.toMatch(/Time of Day/i);
        });

        it('includes the currency symbol via formatted allowance and the goal', () => {
            expect(result.context).toContain('£150');
            expect(result.context).toContain('Save for a trip to Japan');
            expect(result.prompt).toContain('Save for a trip to Japan');
        });
    });

    describe('buildStandardPrompt', () => {
        const manyTransactions = Array.from({ length: 8 }, (_, i) => ({
            description: `Purchase ${i + 1}`,
            amount: -(i + 1) * 10,
        }));

        const result = buildStandardPrompt({
            weeklyAllowance: 200,
            weeklySpending: 120,
            weekProgress: 60,
            safeToSpend: 80,
            totalLocked: 500,
            dayOfWeek: 'Wednesday',
            categoryBreakdown: '- Food: Spent £50 of £100 limit',
            goalsContext: 'Savings Goals:\n- 🎌 Japan Trip [HIGH priority]: 40% done, £600 remaining',
            recentTransactions: manyTransactions,
            currencySymbol: '£',
            currencyCode: 'GBP',
        });

        it('does not re-declare a role that conflicts with the server persona', () => {
            expect(result.context).not.toMatch(/Act as/i);
            expect(result.prompt).not.toMatch(/Act as/i);
            expect(result.context).not.toMatch(/Role:/i);
            expect(result.prompt).not.toMatch(/Role:/i);
        });

        it('does not reference Time of Day but keeps Current Day', () => {
            expect(result.context).not.toMatch(/Time of Day/i);
            expect(result.prompt).not.toMatch(/Time of Day/i);
            expect(result.context).toContain('Current Day: Wednesday');
        });

        it('includes the currency symbol and the goal name', () => {
            expect(result.prompt).toContain('£');
            expect(result.context).toContain('Japan Trip');
        });

        it('caps recent transactions at 5', () => {
            const matches = result.context.match(/Purchase \d+/g) || [];
            expect(matches.length).toBe(5);
            expect(result.context).toContain('Purchase 1');
            expect(result.context).toContain('Purchase 5');
            expect(result.context).not.toContain('Purchase 6');
        });

        it('omits the recent transactions block when there are none', () => {
            const noTxns = buildStandardPrompt({
                weeklyAllowance: 200,
                weeklySpending: 120,
                weekProgress: 60,
                safeToSpend: 80,
                totalLocked: 0,
                dayOfWeek: 'Monday',
                categoryBreakdown: '- Food: Spent £0 of £100 limit',
                goalsContext: '',
                recentTransactions: [{ description: 'Starting Balance', amount: 0 }],
                currencySymbol: '£',
                currencyCode: 'GBP',
            });
            expect(noTxns.context).not.toContain('Recent transactions');
        });
    });
});
