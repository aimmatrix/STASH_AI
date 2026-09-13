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
import { PLAN_DRAFT_KEY } from '../components/onboarding/plan/types';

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

test('keeps the goal and chosen budget through signup and resume', async () => {
    await writePlanDraft({ ...emptyDraft(defaults), goal: 'aside', balanceText: '1000', budgetText: '400' });
    expect(await readPlanDraft()).toMatchObject({ goal: 'aside', balanceText: '1000', budgetText: '400' });
});


test('guided budgets and the approved breakdown survive email confirmation', async () => {
    const categoryBudget = { Food: 180, Transport: 80, Entertainment: 80, Other: 60 };
    await writePlanDraft({ ...emptyDraft(defaults), screen: 'save', balanceText: '1000', budgetText: '400', categoryBudget, signupAwaitingConfirm: true });
    expect(await readPlanDraft()).toMatchObject({ buildBudget: true, categoryBudget, budgetText: '400', signupAwaitingConfirm: true });
});

test('the budget review screen can resume from storage', async () => {
    await writePlanDraft({ ...emptyDraft(defaults), screen: 'budget' });
    expect((await readPlanDraft())?.screen).toBe('budget');
});
