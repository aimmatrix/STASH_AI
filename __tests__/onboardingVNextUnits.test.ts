/**
 * Small contracts around the vNext candidate:
 *  · flow selection (lib/plan/onboardingFlow.ts): explicit choices only, a
 *    flag that cannot be read is off, the dev override is dead outside __DEV__;
 *  · plan recovery (lib/plan/planRecovery.ts): this phone's vNext extras for
 *    the SAME saved plan survive the server read; a newer plan from elsewhere
 *    drops them; the server's own answer wins once it has the column;
 *  · computePlan's optional currency keeps every other caller byte-identical.
 */

let mockFlags: { vnext: () => boolean; swipe: () => boolean } = { vnext: () => false, swipe: () => true };
jest.mock('../lib/featureFlags', () => ({
    isOnboardingVNextEnabled: () => mockFlags.vnext(),
    isSwipeOnboardingEnabled: () => mockFlags.swipe(),
}));
const mockRead = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: mockRead }) }),
    upsert: jest.fn(async () => ({ error: null })),
}) } }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { chooseFreshFlow, DEV_FLOW_OVERRIDE_KEY, flagFlow, readDevFlowOverride, writeDevFlowOverride } from '../lib/plan/onboardingFlow';
import { markPlanHome } from '../lib/plan/planHome';
import { computePlan } from '../lib/plan/planMath';
import { recoverPlanHome } from '../lib/plan/planRecovery';

beforeEach(async () => {
    await AsyncStorage.clear();
    mockFlags = { vnext: () => false, swipe: () => true };
    mockRead.mockReset();
});

describe('flow selection', () => {
    it('defaults to the existing flows', () => {
        expect(flagFlow()).toBe('swipe');
        mockFlags.swipe = () => false;
        expect(flagFlow()).toBe('questions');
    });
    it('the vNext flag wins only when it is readably on', () => {
        mockFlags.vnext = () => true;
        expect(flagFlow()).toBe('vnext');
        mockFlags.vnext = () => { throw new Error('flags unavailable'); };
        expect(flagFlow()).toBe('swipe');
    });
    it('the development override is used in development builds only', async () => {
        await writeDevFlowOverride('vnext', true);
        expect(await readDevFlowOverride(true)).toBe('vnext');
        expect(await readDevFlowOverride(false)).toBeNull();
        expect(await chooseFreshFlow(false)).toBe('swipe');
        expect(await chooseFreshFlow(true)).toBe('vnext');
        // A store build never even writes it.
        await writeDevFlowOverride(null, false);
        expect(await AsyncStorage.getItem(DEV_FLOW_OVERRIDE_KEY)).toBe('vnext');
        await AsyncStorage.setItem(DEV_FLOW_OVERRIDE_KEY, 'not-a-flow');
        expect(await readDevFlowOverride(true)).toBeNull();
    });
});

describe('recoverPlanHome keeps this phone’s vNext extras for the same plan', () => {
    const savedAt = '2026-10-23T10:00:00.000Z';
    const row = { end_date: '2026-11-02', date_mode: 'date', payments_mode: 'added', saved_at: '2026-10-23T10:00:00+00:00', protected_amount: '100.00' };

    it('before the migration: the server row has no vNext columns, the device keeps them', async () => {
        await markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt, flow: 'vnext', billsUnknown: true, openingBalance: 500 });
        mockRead.mockResolvedValue({ data: row, error: null });
        expect(await recoverPlanHome('u1')).toMatchObject({ flow: 'vnext', billsUnknown: true, openingBalance: 500, protectedAmount: 100 });
    });

    it('a plan saved again elsewhere (different time) does not inherit them', async () => {
        await markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt, flow: 'vnext', billsUnknown: true, openingBalance: 500 });
        mockRead.mockResolvedValue({ data: { ...row, saved_at: '2026-10-24T09:00:00+00:00' }, error: null });
        const marker = await recoverPlanHome('u1');
        expect(marker?.flow).toBeUndefined();
        expect(marker?.billsUnknown).toBeUndefined();
    });

    it('after the migration the server answers for every device', async () => {
        mockRead.mockResolvedValue({ data: { ...row, onboarding_flow: 'vnext', bills_unknown: true }, error: null });
        expect(await recoverPlanHome('u1')).toMatchObject({ flow: 'vnext', billsUnknown: true });
        await markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt, flow: 'vnext', billsUnknown: true });
        mockRead.mockResolvedValue({ data: { ...row, onboarding_flow: 'vnext', bills_unknown: false }, error: null });
        expect((await recoverPlanHome('u1'))?.billsUnknown).toBeUndefined();
    });
});

describe('computePlan currency', () => {
    const input = { today: '2026-10-23', balance: 100.005, endDate: '2026-10-26', dateMode: 'date' as const, payments: [], paymentsMode: 'none' as const };
    it('is unchanged without a currency, and for every 2-decimal one', () => {
        expect(computePlan(input)).toEqual(computePlan({ ...input, currencyCode: 'GBP' }));
        expect(computePlan({ ...input, currencyCode: 'EUR' }).daily).toBe(computePlan(input).daily);
    });
    it('keeps a 3-decimal currency\'s sums in its own minor unit; the daily is floored to what labels show', () => {
        const omr = computePlan({ ...input, currencyCode: 'OMR' });
        expect(omr.left).toBeCloseTo(100.005, 6);
        // 33.335 a day would be shown as 33.34 (rounded up) by two-decimal labels.
        expect(omr.daily).toBe(33.33);
        expect(omr.daily! * 3).toBeLessThanOrEqual(omr.left!);
    });
});
