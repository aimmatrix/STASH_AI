/**
 * getCurrentDeclaredNoSpendDays() is never another login's: in the gap after a login switch (before the controller's
 * effect clears the set) a figure computed for the new account must not exempt the previous account's days.
 */
import { getCurrentDeclaredNoSpendDays, setDeclaredNoSpendDays } from '../lib/catchUpNoSpendDays';
import { noteSignedOut } from '../lib/signOutEpoch';
import { computeSafeToSpend, type LoadedSafeToSpendInputs } from '../lib/safeToSpendInputs';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
jest.mock('../lib/safeToSpend', () => ({ deriveSafeToSpend: jest.fn((inputs: unknown) => ({ inputsSeen: inputs })) }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const derive = require('../lib/safeToSpend').deriveSafeToSpend as jest.Mock;

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const inputs = (over: Partial<LoadedSafeToSpendInputs> = {}) => ({ ...over }) as LoadedSafeToSpendInputs;

beforeEach(() => { setDeclaredNoSpendDays(null, []); derive.mockClear(); });
afterAll(() => setDeclaredNoSpendDays(null, []));

describe('getCurrentDeclaredNoSpendDays', () => {
    it('with the account named, only that account\'s days come back', () => {
        setDeclaredNoSpendDays(A, ['2026-11-03']);
        expect(getCurrentDeclaredNoSpendDays(A)).toHaveLength(1);
        expect(getCurrentDeclaredNoSpendDays(B)).toBeUndefined();
        expect(getCurrentDeclaredNoSpendDays(null)).toBeUndefined();
    });

    it('without a name, the days survive until a sign-out happens, then they are gone at once', () => {
        setDeclaredNoSpendDays(A, ['2026-11-03']);
        expect(getCurrentDeclaredNoSpendDays()).toHaveLength(1);
        noteSignedOut(); // the controller has not cleared the set yet
        expect(getCurrentDeclaredNoSpendDays()).toBeUndefined();
        // The same account signing back in sets its days again and gets them.
        setDeclaredNoSpendDays(A, ['2026-11-03']);
        expect(getCurrentDeclaredNoSpendDays()).toHaveLength(1);
    });

    it('nothing is ever held with the flag off', () => {
        expect(getCurrentDeclaredNoSpendDays()).toBeUndefined();
        expect(getCurrentDeclaredNoSpendDays(A)).toBeUndefined();
    });
});

describe('computeSafeToSpend', () => {
    it('exempts the days of the account the inputs belong to', () => {
        setDeclaredNoSpendDays(A, ['2026-11-03']);
        computeSafeToSpend(inputs({ userId: A }));
        expect(derive.mock.calls[0][0].noSpendDays).toHaveLength(1);
    });

    it('does not exempt another account\'s days, whatever the gap after a login switch looks like', () => {
        setDeclaredNoSpendDays(A, ['2026-11-03']); // previous login, not yet cleared
        computeSafeToSpend(inputs({ userId: B }));
        expect(derive.mock.calls[0][0].noSpendDays).toBeUndefined();
    });

    it('inputs with no owner (built by hand) are guarded by the sign-out epoch', () => {
        setDeclaredNoSpendDays(A, ['2026-11-03']);
        noteSignedOut();
        computeSafeToSpend(inputs());
        expect(derive.mock.calls[0][0].noSpendDays).toBeUndefined();
    });

    it('an explicit noSpendDays from the caller always wins', () => {
        setDeclaredNoSpendDays(A, ['2026-11-03']);
        computeSafeToSpend(inputs({ userId: B, noSpendDays: [5] }));
        expect(derive.mock.calls[0][0].noSpendDays).toEqual([5]);
    });
});
