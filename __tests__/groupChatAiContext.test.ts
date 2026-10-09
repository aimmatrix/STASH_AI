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
        // Real weekly dates, today through the deadline inclusive: 11, not a
        // rounded "10 weeks" (a rounded week count promised the wrong figure).
        expect(plan).toContain('£2,000.00 still to find; 11 weekly dates left including today');
        expect(plan).toContain('£181.82 per week for the group');
        expect(plan).toContain('£45.46 per week each across 4 members');
        expect(plan).toContain('EXAMPLE only');
        expect(lines).toContain('MEMBERS: 4 members in this goal (verified membership).');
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

    it('drops the redundant per-member breakdown when only one member is in the goal', async () => {
        const due = new Date();
        due.setDate(due.getDate() + 7 * 4);
        const lines = await buildGroupChatAiContextLines({
            goal: { name: 'Solo Fund', target_amount: 1000, current_amount: 200, target_date: due.toISOString().slice(0, 10), currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: [],
            memberCount: 1, // a shared goal nobody else has joined yet
        });
        const plan = lines.find((l) => l.startsWith('PLAN:'));
        expect(plan).toContain('per week for the group');
        expect(plan).not.toContain('each across');
        expect(plan).not.toContain('members'); // no plural dangling off a lone member
        expect(lines).toContain('MEMBERS: 1 member in this goal (verified membership).');
    });

    it('pluralizes "member" correctly in the passed-deadline branch', async () => {
        const lines = await buildGroupChatAiContextLines({
            goal: { name: 'Trip', target_amount: 3000, current_amount: 1000, target_date: '2020-01-01', currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [],
            subGoals: [],
            memberNames: [],
            memberCount: 1,
        });
        const plan = lines.find((l) => l.startsWith('PLAN:'));
        expect(plan).toContain('across 1 member.');
        expect(plan).not.toContain('1 members');
    });

    it('tells Atlas the PLAN line outranks a stale number in the member\'s own message', async () => {
        const due = new Date();
        due.setDate(due.getDate() + 7 * 4);
        const ongoing = await buildGroupChatAiContextLines({
            goal: { name: 'Trip', target_amount: 3000, current_amount: 1000, target_date: due.toISOString().slice(0, 10), currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [], subGoals: [], memberNames: [], memberCount: 2,
        });
        expect(ongoing.some((l) => l.startsWith('PLAN NOTE:'))).toBe(true);

        // No numeric weekly figure is ever asserted in the human ask once the
        // date has passed or the goal is funded, so there's nothing to
        // contradict — the note would just be noise there.
        const passed = await buildGroupChatAiContextLines({
            goal: { name: 'Trip', target_amount: 3000, current_amount: 1000, target_date: '2020-01-01', currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [], subGoals: [], memberNames: [], memberCount: 2,
        });
        expect(passed.some((l) => l.startsWith('PLAN NOTE:'))).toBe(false);

        const funded = await buildGroupChatAiContextLines({
            goal: { name: 'Trip', target_amount: 1000, current_amount: 1000, target_date: due.toISOString().slice(0, 10), currency_code: 'GBP' },
            goalNameFallback: 'Goal',
            profile: { currency_code: 'GBP' },
            contributions: [], subGoals: [], memberNames: [], memberCount: 2,
        });
        expect(funded.some((l) => l.startsWith('PLAN NOTE:'))).toBe(false);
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

describe('group chat AI context: completeness, signs and the persisted plan', () => {
    const goal = { name: 'Trip', target_amount: 600, current_amount: 360, target_date: '2026-11-13', currency_code: 'GBP' };
    const base = {
        goal,
        goalNameFallback: 'Goal',
        profile: { currency_code: 'GBP' },
        contributions: [] as { amount: number }[],
        subGoals: [] as { name: string; target_amount: number | null; current_amount: number | null }[],
        memberNames: [] as string[],
    };

    it('keeps a withdrawal negative instead of showing it as a contribution', async () => {
        const lines = await buildGroupChatAiContextLines({ ...base, contributions: [{ amount: 20 }, { amount: -15 }] });
        const recent = lines.find((l) => l.startsWith('RECENT ACTIVITY'));
        expect(recent).toContain('£20.00');
        expect(recent).toContain('withdrawal £15.00');
    });

    it('a failed history read is "unknown", never "none yet"', async () => {
        const lines = await buildGroupChatAiContextLines({ ...base, contributionsStatus: 'error' });
        expect(lines.some((l) => l.includes('none yet'))).toBe(false);
        expect(lines.some((l) => l.startsWith('RECENT ACTIVITY: could not be loaded'))).toBe(true);
        const sub = await buildGroupChatAiContextLines({ ...base, subGoalsStatus: 'error' });
        expect(sub.some((l) => l.startsWith('SUB-GOALS: could not be loaded'))).toBe(true);
    });

    it('marks a sub-goal funded only when it actually is', async () => {
        const lines = await buildGroupChatAiContextLines({
            ...base,
            subGoals: [{ name: 'Flights', target_amount: 200, current_amount: 200 }, { name: 'Hotel', target_amount: 300, current_amount: 120 }],
        });
        const block = lines.find((l) => l.startsWith('SUB-GOALS')) ?? '';
        expect(block).toContain('Flights: £200.00 / £200.00 (funded)');
        expect(block).not.toContain('Hotel: £120.00 / £300.00 (funded)');
    });

    it('summarises the persisted plan even when the chat never discussed it', async () => {
        const { buildGroupPlan, dedupeRoster } = jest.requireActual('../lib/sharedGoalPlan/planning');
        const plan = buildGroupPlan({
            goal: { target_amount: 600, current_amount: 360, target_date: '2026-11-13', currency: 'GBP' },
            roster: dedupeRoster([{ user_id: 'a', is_creator: true }, { user_id: 'b' }, { user_id: 'c' }]),
            commitments: ['a', 'b', 'c'].map((u) => ({ userId: u, amount: 10, currency: 'GBP', cadence: 'weekly', firstDueDate: '2026-10-09', revision: 1, acceptedAt: '2026-10-08T00:00:00Z' })),
            activity: [],
            todayKey: '2026-10-09',
        });
        const lines = await buildGroupChatAiContextLines({
            ...base,
            memberCount: 3,
            sharedPlan: { availability: 'ready', plan, summary: null, todayKey: '2026-10-09' },
        });
        const shared = lines.find((l) => l.startsWith('SHARED PLAN (saved in the app; authoritative)')) ?? '';
        expect(shared).toContain('Everyone has chosen a contribution.');
        expect(shared).toContain('£180.00 would be added by');
        expect(shared).toContain('leaving £60.00');
        expect(shared).toContain('8 weekly contributions');
        expect(shared).toContain('Projections assume each planned contribution is recorded.');
        expect(lines.some((l) => l.startsWith('HYPOTHETICAL (not agreed, not an affordability check): Example only'))).toBe(true);
        // The raw "required pace" line is replaced by the persisted plan.
        expect(lines.some((l) => l.startsWith('PLAN:'))).toBe(false);
    });

    it('an unreadable plan is never reported as "nobody has committed"', async () => {
        const lines = await buildGroupChatAiContextLines({
            ...base,
            sharedPlan: { availability: 'error', plan: null, summary: null, todayKey: '2026-10-09' },
        });
        expect(lines.some((l) => l.startsWith('SHARED PLAN: could not be loaded'))).toBe(true);
        expect(lines.some((l) => /No one has chosen/.test(l))).toBe(false);
    });

    it('keeps additions and withdrawals apart and flags a just-recorded checkpoint', async () => {
        const lines = await buildGroupChatAiContextLines({
            ...base,
            now: new Date('2026-10-09T12:00:00Z'),
            sharedPlan: {
                availability: 'error', plan: null, todayKey: '2026-10-09',
                summary: { windowDays: 30, added: 120, contributionsCount: 4, withdrawn: 20, withdrawalsCount: 1, lastContributionAt: '2026-10-09T09:00:00Z' },
            },
        });
        expect(lines).toContain('LAST 30 DAYS: £120.00 added in 4 contributions, £20.00 withdrawn in 1 withdrawal, net £100.00.');
        expect(lines.some((l) => l.startsWith('JUST RECORDED'))).toBe(true);
    });

    it('never puts the asker\'s private finances in, and never calls chat speakers the headcount', async () => {
        const lines = await buildGroupChatAiContextLines({ ...base, memberNames: ['Alice'], memberCount: 3 });
        expect(lines).toContain('RECENTLY IN THE CHAT: Alice');
        expect(lines.join('\n')).not.toMatch(/wallet|income|balance/i);
    });
});
