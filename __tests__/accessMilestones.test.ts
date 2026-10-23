/**
 * Frozen activation definitions (lib/access/accessMilestones.ts; EXPERIMENT.md):
 * first value once per account; a meaningful return only on a LATER day, once a day.
 */
import { clearAccessMilestones, noteFirstValue, noteMeaningfulAction } from '../lib/access/accessMilestones';

// jest.mock calls below are hoisted above the import by babel-jest.
const store: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(store[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => { store[k] = v; return Promise.resolve(); }),
        multiRemove: jest.fn((keys: string[]) => { keys.forEach(k => delete store[k]); return Promise.resolve(); }),
    },
}));
const events: { name: string; props: Record<string, unknown> }[] = [];
jest.mock('../lib/access/accessEvents', () => ({
    emitAccessEvent: (name: string, props: Record<string, unknown>) => events.push({ name, props }),
}));

const START = Date.parse('2026-10-23T12:00:00');
beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; events.length = 0; });

test('first value fires once per account, with time since the free week started', async () => {
    expect(await noteFirstValue('u1', { path: 'scan', phase: 'active', grantStartedAt: START, now: new Date('2026-10-23T12:30:00') })).toBe(true);
    expect(await noteFirstValue('u1', { path: 'manual', phase: 'active', now: new Date('2026-10-24T09:00:00') })).toBe(false);
    expect(events).toEqual([{ name: 'first_value_reached', props: { path: 'scan', phase: 'active', minutes_since_access_start: 30 } }]);
});

test('a money action on the first-value day is activation, not a return; a later day counts once', async () => {
    await noteFirstValue('u1', { path: 'plan', phase: 'active', now: new Date('2026-10-23T13:00:00') });
    expect(await noteMeaningfulAction('u1', { action: 'expense_saved', phase: 'active', now: new Date('2026-10-23T20:00:00') })).toBe(false);
    expect(await noteMeaningfulAction('u1', { action: 'expense_saved', phase: 'active', grantStartedAt: START, now: new Date('2026-10-25T08:00:00') })).toBe(true);
    expect(await noteMeaningfulAction('u1', { action: 'scan_saved', phase: 'active', now: new Date('2026-10-25T19:00:00') })).toBe(false);
    expect(await noteMeaningfulAction('u1', { action: 'bill_reviewed', phase: 'ending_soon', now: new Date('2026-10-26T08:00:00') })).toBe(true);
    expect(events.filter(e => e.name === 'meaningful_return').map(e => e.props)).toEqual([
        { action: 'expense_saved', phase: 'active', days_since_start: 1 },
        { action: 'bill_reviewed', phase: 'ending_soon', days_since_start: undefined },
    ]);
});

test('no first value yet: nothing is a return (an app open never counts)', async () => {
    expect(await noteMeaningfulAction('u2', { action: 'expense_saved', phase: 'active', now: new Date('2026-10-25T08:00:00') })).toBe(false);
});

test('A16 markers are per account and cleared on account change', async () => {
    await noteFirstValue('u1', { path: 'plan', phase: 'active', now: new Date('2026-10-23T13:00:00') });
    await clearAccessMilestones('u1');
    expect(await noteFirstValue('u1', { path: 'plan', phase: 'active', now: new Date('2026-10-24T13:00:00') })).toBe(true);
});
