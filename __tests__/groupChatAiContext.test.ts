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
            profile: { currency_code: 'GBP', wallet_balance: 1000, monthly_income: 3000 },
            contributions: [],
            subGoals: [],
            memberNames: ['Alice'],
        });
        const goalLine = lines.find((l) => l.startsWith('GROUP GOAL'));
        expect(goalLine).toContain('GBP');
        expect(goalLine).toContain('£2,500.00');
        expect(lines.some((l) => l.startsWith('CURRENCY RULE'))).toBe(false);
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
            profile: { currency_code: 'NGN', wallet_balance: 100000, monthly_income: 500000 },
            contributions: [],
            subGoals: [],
            memberNames: ['Alice'],
        });
        expect(lines.some((l) => l.startsWith('CURRENCY RULE'))).toBe(true);
        expect(lines.some((l) => l.includes("ASKER'S NGN"))).toBe(true);
        expect(lines.some((l) => l.includes('£2,500.00'))).toBe(true);
        expect(lines.some((l) => l.includes('₦5,000,000.00'))).toBe(true);
    });
});
