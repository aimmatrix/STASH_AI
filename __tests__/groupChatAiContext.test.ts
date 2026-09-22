import { buildGroupChatAiContextLines } from '../lib/groupChatAiContext';

// lib/goalDeadlines (the plan maths) pulls utils/paydayLogic → expo-calendar,
// whose native proxy crashes under jest. Same stub the Atlas suites use.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
}));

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

    it('pre-computes the per-member weekly plan from the real headcount', async () => {
        const due = new Date();
        due.setDate(due.getDate() + 7 * 10); // 10 weeks out
        const lines = await buildGroupChatAiContextLines({
            goal: {
                name: 'Trip to Tokyo',
                target_amount: 3000,
                current_amount: 1000,
                target_date: due.toISOString().slice(0, 10),
                currency_code: 'GBP',
            },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: ['Alice'], // only one has spoken…
            memberCount: 4,          // …but four are in the goal
        });
        const plan = lines.find((l) => l.startsWith('PLAN:'));
        expect(plan).toBeDefined();
        expect(plan).toContain('£2,000.00 still to find over 10 weeks');
        expect(plan).toContain('£200.00 per week for the group');
        expect(plan).toContain('£50.00 per week each across 4 members');
    });

    it('asks for a new date instead of a weekly figure once the deadline has passed', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: { name: 'Trip', target_amount: 3000, current_amount: 1000, target_date: '2020-01-01', currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: [],
            memberCount: 2,
        });
        const plan = lines.find((l) => l.startsWith('PLAN:'));
        expect(plan).toContain('deadline has passed');
        expect(plan).toContain('across 2 members');
        expect(plan).not.toContain('per week for the group');
    });

    it('emits no plan line for an undated goal', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: { name: 'Trip', target_amount: 3000, current_amount: 1000, currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: [],
            memberCount: 2,
        });
        expect(lines.some((l) => l.startsWith('PLAN:'))).toBe(false);
    });
});
