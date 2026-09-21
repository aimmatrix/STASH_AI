import { buildGroupChatAiContextLines } from '../lib/groupChatAiContext';

jest.mock('../lib/exchangeRates', () => ({
    convertAmount: jest.fn(async (amount: number, from: string, to: string) => ({
        converted: amount * 2000,
        rate: 2000,
    })),
}));

describe('group chat AI context', () => {
    it('labels goal amounts in goal currency when asker matches', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: {
                name: 'Holiday',
                target_amount: 2500,
                current_amount: 500,
                currency_code: 'GBP',
            },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: ['Alice'],
        });
        const goalLine = lines.find((l) => l.startsWith('GROUP GOAL'));
        expect(goalLine).toContain('GBP');
        expect(goalLine).toContain('£2,500.00');
        expect(lines.some((l) => l.startsWith('CURRENCY RULE'))).toBe(false);
        // M4 privacy: the asker's private finances must never enter the group
        // persona context (the reply is posted to the whole chat).
        expect(lines.some((l) => l.startsWith('ASKER'))).toBe(false);
    });

    it('converts goal amounts when asker currency differs from goal currency', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: {
                name: 'Holiday',
                target_amount: 2500,
                current_amount: 500,
                currency_code: 'GBP',
            },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'NGN' },
            contributions: [],
            subGoals: [],
            memberNames: ['Alice'],
        });
        expect(lines.some((l) => l.startsWith('CURRENCY RULE'))).toBe(true);
        // "SAME GOAL IN ASKER'S NGN" — goal converted into the asker's currency
        // (this is goal data, not the asker's private wallet/income).
        expect(lines.some((l) => l.includes("ASKER'S NGN"))).toBe(true);
        expect(lines.some((l) => l.includes('£2,500.00'))).toBe(true);
        expect(lines.some((l) => l.includes('₦5,000,000.00'))).toBe(true);
        // M4 privacy: still no ASKER wallet/income line.
        expect(lines.some((l) => l.startsWith('ASKER (who summoned you)'))).toBe(false);
    });

    // Regression for 2026-09-21: the caller fetched sub-goals from a `sub_goals`
    // relation that does not exist, so this array was always empty in the real
    // app and the block below never reached the model. Both earlier cases pass
    // `subGoals: []`, which is exactly why they could not catch it.
    it('puts existing sub-goals into the prompt, in goal currency', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: {
                name: 'Holiday',
                target_amount: 2500,
                current_amount: 500,
                currency_code: 'GBP',
            },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [
                { name: 'Flights', target_amount: 900, current_amount: 300 },
                { name: 'Hotel', target_amount: 1200, current_amount: 0 },
            ],
            memberNames: ['Alice'],
        });
        const subGoalLine = lines.find((l) => l.startsWith('SUB-GOALS'));
        expect(subGoalLine).toBeDefined();
        expect(subGoalLine).toContain('SUB-GOALS (GBP)');
        expect(subGoalLine).toContain('Flights: \u00a3300.00 / \u00a3900.00');
        expect(subGoalLine).toContain('Hotel: \u00a30.00 / \u00a31,200.00');
    });

    it('omits the sub-goal block entirely when there are none', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: {
                name: 'Holiday',
                target_amount: 2500,
                current_amount: 500,
                currency_code: 'GBP',
            },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: ['Alice'],
        });
        expect(lines.some((l) => l.startsWith('SUB-GOALS'))).toBe(false);
    });
});
