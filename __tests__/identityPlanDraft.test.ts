const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockStore.delete(k); }),
    },
}));

import { PLAN_DRAFT_KEY } from '../components/onboarding/plan/types';
import { emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';

const defaults = { currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: '2026-09-07' };

beforeEach(() => mockStore.clear());

async function roundTrip(preferredName: unknown) {
    const d = emptyDraft(defaults);
    mockStore.set(PLAN_DRAFT_KEY, JSON.stringify({ ...d, preferredName }));
    return readPlanDraft();
}

describe('plan draft preferredName', () => {
    it('starts empty (never prefilled)', () => {
        expect(emptyDraft(defaults).preferredName).toBeUndefined();
    });

    it.each(['José', 'Zoë Ann', '李伟', 'محمد'])('round-trips %s through storage', async (name) => {
        const d = { ...emptyDraft(defaults), preferredName: name };
        await writePlanDraft(d);
        expect((await readPlanDraft())?.preferredName).toBe(name);
    });

    it('strips whitespace runs, bidi and zero-width characters', async () => {
        expect((await roundTrip('  ‮Zoë​   Ann‬ \n'))?.preferredName).toBe('Zoë Ann');
    });

    it('clamps to 30 code points without nulling the draft', async () => {
        const read = await roundTrip('a'.repeat(45));
        expect(read).not.toBeNull();
        expect(Array.from(read!.preferredName!).length).toBe(30);
        expect(Array.from((await roundTrip('李'.repeat(40)))!.preferredName!).length).toBe(30);
    });

    it('drops a non-string value but keeps the draft', async () => {
        for (const bad of [42, {}, ['x'], true, null]) {
            const read = await roundTrip(bad);
            expect(read).not.toBeNull();
            expect(read!.preferredName).toBeUndefined();
        }
    });

    it('drops a name that is only invisible characters', async () => {
        expect((await roundTrip('​​  '))?.preferredName).toBeUndefined();
    });

    it('reads an old-shape draft that has no field', async () => {
        const d = emptyDraft(defaults);
        mockStore.set(PLAN_DRAFT_KEY, JSON.stringify(d));
        const read = await readPlanDraft();
        expect(read).not.toBeNull();
        expect(read!.preferredName).toBeUndefined();
    });
});
