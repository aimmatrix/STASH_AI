/**
 * A credited check-in reaches the reminder: a fact recorded (or undone) through the REAL foundation emits the change
 * event, and the mounted hook (hooks/useCatchUpReminderSync, mounted by app/_layout.tsx) re-evaluates that account's
 * slots. Another account's check-in does not.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook } from '@testing-library/react-native';
import { recordCatchUp, undoCatchUp } from '../lib/catchUp/controller';
import { useCatchUpReminderSync } from '../hooks/useCatchUpReminderSync';
import { createHarness } from './helpers/catchUpFakes';

jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => true }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'aaaaaaaa-0000-4000-8000-000000000001' } }) }));
const mockSync = jest.fn(async (_id: string) => undefined);
jest.mock('../lib/loggingReminder', () => ({ syncCatchUpReminderSlots: (id: string) => mockSync(id) }));

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';

beforeEach(() => mockSync.mockClear());

it('a recorded check-in and its undo each re-evaluate the reminder for that account', async () => {
    const h = createHarness(A);
    renderHook(() => useCatchUpReminderSync());
    expect(mockSync).toHaveBeenCalledTimes(1); // on mount

    let operationId = '';
    await act(async () => {
        const result = await recordCatchUp(A, { kind: 'up_to_date' }, h.deps);
        if (result.ok) operationId = result.operationId;
    });
    expect(operationId).not.toBe('');
    const afterRecord = mockSync.mock.calls.length;
    expect(afterRecord).toBeGreaterThan(1);
    expect(mockSync).toHaveBeenLastCalledWith(A);

    await act(async () => { await undoCatchUp(A, operationId, h.deps); });
    expect(mockSync.mock.calls.length).toBeGreaterThan(afterRecord);
    expect(mockSync).toHaveBeenLastCalledWith(A);
});

it('another account\'s check-in does not touch this account\'s reminder', async () => {
    const h = createHarness(B);
    renderHook(() => useCatchUpReminderSync());
    mockSync.mockClear();
    await act(async () => { await recordCatchUp(B, { kind: 'up_to_date' }, h.deps); });
    expect(mockSync).not.toHaveBeenCalled();
});

it('app/_layout.tsx mounts the sync hook at the root', () => {
    const layout = readFileSync(join(__dirname, '..', 'app/_layout.tsx'), 'utf8');
    expect(layout).toMatch(/function RootLayoutNav[\s\S]*?useCatchUpReminderSync\(\);/);
});
