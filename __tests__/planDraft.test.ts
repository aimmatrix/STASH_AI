const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => {
            mockMemoryStore.set(k, v);
        }),
        removeItem: jest.fn(async (k: string) => {
            mockMemoryStore.delete(k);
        }),
    },
}));

import { clearPlanDraft, emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';
import { PLAN_DRAFT_KEY, PLAN_SCREEN_ORDER, type PlanSpend } from '../components/onboarding/plan/types';

const defaults = {
    currencyCode: 'GBP',
    currencySymbol: '£',
    languageCode: 'en',
    today: '2026-09-07',
};

beforeEach(() => mockMemoryStore.clear());

describe('planDraft', () => {
    it('builds an empty draft targeting 28 days out', () => {
        const d = emptyDraft(defaults);
        expect(d.version).toBe(1);
        expect(d.screen).toBe('welcome');
        expect(d.endDate).toBe('2026-10-05');
        expect(d.dateMode).toBe('target');
        expect(d.paymentsMode).toBeNull();
        expect(d.payments).toEqual([]);
    });

    it('round-trips through storage', async () => {
        const d = emptyDraft(defaults);
        d.balanceText = '1200';
        d.screen = 'payments';
        d.payments = [
            { id: '1', name: 'Rent', amount: 600, due: '2026-09-15', kind: 'rent', source: 'manual' },
        ];
        d.paymentsMode = 'added';
        await writePlanDraft(d);

        const read = await readPlanDraft();
        expect(read?.balanceText).toBe('1200');
        expect(read?.screen).toBe('payments');
        expect(read?.payments).toHaveLength(1);
        expect(read?.paymentsMode).toBe('added');
    });

    it('returns null when there is no draft', async () => {
        expect(await readPlanDraft()).toBeNull();
    });

    it('returns null on corrupt or wrong-version blobs', async () => {
        mockMemoryStore.set(PLAN_DRAFT_KEY, 'not json');
        expect(await readPlanDraft()).toBeNull();

        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ version: 99, screen: 'welcome' }));
        expect(await readPlanDraft()).toBeNull();

        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ version: 1, screen: 'welcome' }));
        expect(await readPlanDraft()).toBeNull();
    });

    it('clears the draft', async () => {
        await writePlanDraft(emptyDraft(defaults));
        await clearPlanDraft();
        expect(await readPlanDraft()).toBeNull();
    });
});

test('rejects corrupt payment and input shapes before rendering', async () => {
    for (const changes of [{ balanceText: null }, { screen: 'unknown' }, { endDate: '2026-02-31' }, { payments: [null] }]) {
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), ...changes }));
        expect(await readPlanDraft()).toBeNull();
    }
});

test('clearing waits for queued writes so the draft cannot reappear', async () => {
    const writing = writePlanDraft(emptyDraft(defaults));
    const clearing = clearPlanDraft();
    await Promise.all([writing, clearing]);
    expect(await readPlanDraft()).toBeNull();
});

test('creator code survives email confirmation and old drafts remain readable', async () => {
    const draft = { ...emptyDraft(defaults), creatorCode: 'OLIVIA14', signupAwaitingConfirm: true };
    await writePlanDraft(draft);
    expect((await readPlanDraft())?.creatorCode).toBe('OLIVIA14');
    await writePlanDraft({ ...draft, creatorCode: undefined });
    expect(await readPlanDraft()).not.toBeNull();
});

test('a bad creator code is clamped, never a reason to discard the whole draft', async () => {
    // 'ß'.toUpperCase() is 'SS', so 32 typed characters become 64 — reachable
    // despite maxLength={32} on the field.
    const long = 'ß'.repeat(32).toUpperCase();
    expect(long.length).toBe(64);
    const draft = {
        ...emptyDraft(defaults),
        balanceText: '420',
        payments: [{ id: 'p1', name: 'Rent', amount: 500, due: '2026-09-20', kind: 'rent', source: 'manual' }],
        creatorCode: long,
    } as never;
    await writePlanDraft(draft);
    const read = await readPlanDraft();
    // Everything the student typed survives; only the cosmetic field is clamped.
    expect(read).not.toBeNull();
    expect(read?.balanceText).toBe('420');
    expect(read?.payments).toHaveLength(1);
    expect(read?.creatorCode?.length).toBeLessThanOrEqual(32);

    // Same again for a blob that reached storage before the write-side clamp.
    mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), balanceText: '420', creatorCode: long }));
    const recovered = await readPlanDraft();
    expect(recovered?.balanceText).toBe('420');
    expect(recovered?.creatorCode?.length).toBeLessThanOrEqual(32);

    // A non-string is coerced away rather than nulling the draft.
    mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), balanceText: '420', creatorCode: { evil: true } }));
    expect((await readPlanDraft())?.balanceText).toBe('420');
});

test('keeps the goal through signup and resume', async () => {
    await writePlanDraft({ ...emptyDraft(defaults), goal: 'aside', balanceText: '1000' });
    expect(await readPlanDraft()).toMatchObject({ goal: 'aside', balanceText: '1000' });
});

test('a v1 draft saved before D18 with a custom budget: the hidden budget and the builder detour are dropped', async () => {
    // The money step's budget question is gone, so nothing could show or
    // change this amount, yet it would keep money aside in the daily number.
    mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), screen: 'reveal',
        balanceText: '1000', budgetText: '400', buildBudget: true }));
    const read = await readPlanDraft();
    expect(read).toMatchObject({ screen: 'reveal', balanceText: '1000', buildBudget: false });
    expect(read?.budgetText).toBeUndefined();
});


test('guided budgets and the approved breakdown survive email confirmation', async () => {
    const categoryBudget = { Food: 180, Transport: 80, Entertainment: 80, Other: 60 };
    // A legacy guided draft (buildBudget is off for new drafts since D18).
    await writePlanDraft({ ...emptyDraft(defaults), buildBudget: true, screen: 'save', balanceText: '1000', budgetText: '400', categoryBudget, signupAwaitingConfirm: true });
    expect(await readPlanDraft()).toMatchObject({ buildBudget: true, categoryBudget, budgetText: '400', signupAwaitingConfirm: true });
});

test('the budget review screen can resume from storage', async () => {
    await writePlanDraft({ ...emptyDraft(defaults), screen: 'budget' });
    expect((await readPlanDraft())?.screen).toBe('budget');
});

const spend = (over: Record<string, unknown> = {}): PlanSpend => ({
    id: 'local:11111111-1111-4111-a111-111111111111',
    merchant: 'Tesco',
    amount: 4.5,
    category: 'Food',
    dateISO: '2026-09-07',
    source: 'scan',
    ...over,
}) as unknown as PlanSpend;

describe('spend step fields', () => {
    it('starts a new draft with no spends, an unused scan and no guided budget', () => {
        const d = emptyDraft(defaults);
        expect(d.spends).toEqual([]);
        expect(d.spendScanUsed).toBe(false);
        expect(d.buildBudget).toBe(false);
    });

    it('resumes on the spend screen with the spends intact', async () => {
        const spends = [spend(), spend({ id: 'local:2', merchant: 'Food & groceries', source: 'typed' })];
        await writePlanDraft({ ...emptyDraft(defaults), screen: 'spend', balanceText: '420', spends });
        const read = await readPlanDraft();
        expect(read?.screen).toBe('spend');
        expect(read?.balanceText).toBe('420');
        expect(read?.spends).toEqual(spends);
    });

    it('reads a legacy draft without spend fields as empty, never null', async () => {
        const legacy: Record<string, unknown> = { ...emptyDraft(defaults), buildBudget: true, balanceText: '800' };
        delete legacy.spends;
        delete legacy.spendScanUsed;
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify(legacy));
        const read = await readPlanDraft();
        expect(read).not.toBeNull();
        // buildBudget was the old default; without a built budget it is off (D18).
        expect(read).toMatchObject({ balanceText: '800', buildBudget: false, spends: [], spendScanUsed: false,
            spendIdsSent: [], autoSaveOnSignIn: false });
        expect(read?.pendingSpendRows).toBeUndefined();
    });

    it('drops malformed spends one by one and keeps the draft', async () => {
        const good = spend();
        const bad = [
            null, 'x', [], spend({ id: 'not-local' }), spend({ merchant: '   ' }), spend({ merchant: 'Starting Balance' }),
            spend({ amount: 0 }), spend({ amount: -3 }), spend({ amount: 'NaN' }), spend({ amount: 10_000_001 }),
            spend({ category: 'Initial Setup' }), spend({ category: 'Rent' }), spend({ dateISO: '2026-02-31' }),
            spend({ source: 'bank' }),
        ];
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), balanceText: '420', spends: [bad[0], good, ...bad.slice(1)] }));
        const read = await readPlanDraft();
        expect(read?.balanceText).toBe('420');
        expect(read?.spends).toEqual([good]);

        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), balanceText: '420', spends: { evil: true } }));
        expect((await readPlanDraft())?.spends).toEqual([]);
    });

    it('keeps only the first row for a repeated spend id', async () => {
        const first = spend();
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults),
            spends: [first, spend({ id: 'local:2' }), spend({ amount: 99 })] }));
        expect((await readPlanDraft())?.spends).toEqual([first, spend({ id: 'local:2' })]);
    });

    it('caps spends at 60', async () => {
        const many = Array.from({ length: 75 }, (_, i) => spend({ id: `local:${i}` }));
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), spends: many }));
        expect((await readPlanDraft())?.spends).toHaveLength(60);
    });

    it('parses the new flags strictly', async () => {
        await writePlanDraft({ ...emptyDraft(defaults), spendScanUsed: true, autoSaveOnSignIn: true,
            spendIdsSent: ['local:a', 'local:b'] });
        expect(await readPlanDraft()).toMatchObject({ spendScanUsed: true, autoSaveOnSignIn: true,
            spendIdsSent: ['local:a', 'local:b'] });

        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), spendScanUsed: 'yes',
            autoSaveOnSignIn: 1, spendIdsSent: ['local:a', 42, 'bank:1', null, 'local:b'] }));
        expect(await readPlanDraft()).toMatchObject({ spendScanUsed: false, autoSaveOnSignIn: false,
            spendIdsSent: ['local:a', 'local:b'] });

        // Over the cap: the newest 200 distinct ids survive, repeats count once.
        const ids = Array.from({ length: 250 }, (_, i) => `local:${i}`);
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), spendIdsSent: ids }));
        expect((await readPlanDraft())?.spendIdsSent).toEqual(ids.slice(-200));
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults),
            spendIdsSent: ['local:a', 'local:b', 'local:a', 'local:c', 'local:b'] }));
        expect((await readPlanDraft())?.spendIdsSent).toEqual(['local:a', 'local:b', 'local:c']);

        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), spendIdsSent: 'local:a' }));
        expect((await readPlanDraft())?.spendIdsSent).toEqual([]);
    });
});

describe('scanned rows still under review', () => {
    const row = (over: Record<string, unknown> = {}) => ({
        id: 'scan-1', merchant: 'Pret', amount: 4.2, direction: 'expense', dateISO: '2026-09-07',
        category: 'Food', confidence: 0.9, duplicate: false, duplicateReason: null, similarTo: null,
        isSubscription: false, suggestedCycle: null, ...over,
    });

    it('survive a restart (the scan is already spent)', async () => {
        const rows = [row(), row({ id: 'scan-2', merchant: 'Tesco', duplicate: true, duplicateReason: 'batch' })];
        await writePlanDraft({ ...emptyDraft(defaults), screen: 'spend', spendScanUsed: true,
            pendingSpendRows: rows as never });
        const read = await readPlanDraft();
        expect(read?.spendScanUsed).toBe(true);
        expect(read?.pendingSpendRows).toEqual(rows);
        // No image data is ever part of a row.
        expect(JSON.stringify(read)).not.toMatch(/base64|data:image/);
    });

    it('drops malformed rows one by one, and an empty list reads as none', async () => {
        const good = row();
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), screen: 'spend',
            pendingSpendRows: [null, good, row({ id: '' }), row({ amount: 0 }), row({ amount: 'x' }),
                row({ direction: 'sideways' }), row({ dateISO: '2026-02-31' }), row({ confidence: null })] }));
        expect((await readPlanDraft())?.pendingSpendRows).toEqual([good]);

        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), pendingSpendRows: [] }));
        expect((await readPlanDraft())?.pendingSpendRows).toBeUndefined();
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...emptyDraft(defaults), pendingSpendRows: { evil: true } }));
        expect((await readPlanDraft())?.pendingSpendRows).toBeUndefined();
    });
});

describe('swipe variant fields', () => {
    const swipeDraft = () => ({
        ...emptyDraft(defaults),
        variant: 'swipe' as const,
        screen: 'extras' as const,
        swipeAnswers: { rent: { yes: true, amount: 529 }, groceries: { yes: false } },
        swipeFor: { endDate: '2026-10-05', currencyCode: 'GBP' },
    });

    it('a swipe draft survives storage on both of its own screens', async () => {
        for (const screen of ['swipe', 'extras', 'currency'] as const) {
            await writePlanDraft({ ...swipeDraft(), screen });
            expect(await readPlanDraft()).toMatchObject({
                variant: 'swipe', screen,
                swipeAnswers: { rent: { yes: true, amount: 529 }, groceries: { yes: false } },
                swipeFor: { endDate: '2026-10-05', currencyCode: 'GBP' },
            });
        }
    });

    it('a chosen first due date and a given name survive storage; bad ones are dropped', async () => {
        await writePlanDraft({
            ...swipeDraft(),
            swipeAnswers: { rent: { yes: true, amount: 529, first: '2026-09-20', name: 'Halls fee' }, bills: { yes: true, amount: 84, first: '2026-02-31' } },
        });
        expect((await readPlanDraft())?.swipeAnswers).toEqual({
            rent: { yes: true, amount: 529, first: '2026-09-20', name: 'Halls fee' },
            bills: { yes: true, amount: 84 },
        });
    });

    it('a live draft has none of it', async () => {
        await writePlanDraft(emptyDraft(defaults));
        const read = await readPlanDraft();
        expect(read?.variant).toBeUndefined();
        expect(read?.swipeAnswers).toBeUndefined();
        expect(read?.swipeFor).toBeUndefined();
    });

    it('the variant screens come after every live screen in the analytics order', () => {
        expect(PLAN_SCREEN_ORDER.slice(0, 8)).toEqual(['welcome', 'money', 'date', 'spend', 'reveal', 'payments', 'budget', 'save']);
        expect(PLAN_SCREEN_ORDER.slice(8)).toEqual(['swipe', 'extras', 'currency', 'statement']);
    });

    it('resumes at the date step when the variant is not (or no longer) on', async () => {
        await writePlanDraft({ ...swipeDraft(), variant: undefined });
        const read = await readPlanDraft();
        expect(read?.screen).toBe('date');
        expect(read?.variant).toBeUndefined();
    });

    it('a bad answer or variant is dropped on its own, never a reason to lose the draft', async () => {
        const dirty = {
            ...swipeDraft(),
            variant: 'other',
            swipeAnswers: { rent: { yes: true, amount: -5 }, nope: { yes: true }, bills: 'x', transport: { yes: false } },
            swipeFor: { endDate: 'not a date', currencyCode: 'GBP' },
            balanceText: '800',
        };
        mockMemoryStore.set(PLAN_DRAFT_KEY, JSON.stringify(dirty));
        const read = await readPlanDraft();
        expect(read).not.toBeNull();
        expect(read?.balanceText).toBe('800');
        expect(read?.variant).toBeUndefined();
        expect(read?.swipeAnswers).toEqual({ rent: { yes: true }, transport: { yes: false } });
        expect(read?.swipeFor).toBeUndefined();
        expect(read?.screen).toBe('date');
    });
});


describe('v3 durable draft', () => {
    const answers = Object.fromEntries(['going_out', 'groceries', 'transport', 'subscriptions', 'bills', 'rent'].map(id => [id, { yes: true, amount: 0 }]));
    it('preserves all six answers, explicit zero, currency confirmation and start date', async () => {
        await writePlanDraft({ ...emptyDraft(defaults), variant: 'swipe', swipeVersion: 3, screen: 'reveal', swipeAnswers: answers, currencyConfirmed: true, swipeStartDate: defaults.today });
        expect(await readPlanDraft()).toMatchObject({ swipeVersion: 3, screen: 'reveal', swipeAnswers: answers, currencyConfirmed: true, swipeStartDate: defaults.today });
    });
    it('incomplete cards resume at the first unanswered card, never the save screen', async () => {
        await writePlanDraft({ ...emptyDraft(defaults), variant: 'swipe', swipeVersion: 3, screen: 'save', swipeAnswers: { going_out: { yes: false }, subscriptions: { yes: true } } });
        expect(await readPlanDraft()).toMatchObject({ screen: 'swipe', swipeAnswers: { going_out: { yes: false } } });
        expect((await readPlanDraft())?.swipeAnswers?.subscriptions).toBeUndefined();
    });
    it('requires currency confirmation on resuming a downstream draft', async () => {
        await writePlanDraft({ ...emptyDraft(defaults), variant: 'swipe', swipeVersion: 3, screen: 'save', swipeAnswers: answers });
        expect((await readPlanDraft())?.screen).toBe('currency');
    });
});
