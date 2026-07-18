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
});
