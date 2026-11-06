/**
 * lib/catchUp/retry.ts restates the expense queue's retry rules so the check-in
 * sync stays free of the offline queue's native imports. This pins the two copies together.
 */
import { MAX_FLUSH_ATTEMPTS, isPermanentFailure as queuePermanent, nextRetryDelayMs as queueDelay } from '../lib/offlineQueue';
import { MAX_ATTEMPTS, isPermanentFailure, nextRetryDelayMs } from '../lib/catchUp/retry';

jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(() => () => undefined), fetch: jest.fn() },
}));


describe('catch-up retry rules match the expense queue', () => {
    it('same attempt budget', () => {
        expect(MAX_ATTEMPTS).toBe(MAX_FLUSH_ATTEMPTS);
    });

    it('same backoff curve', () => {
        for (const n of [0, 1, 2, 3, 4, 5, 8, 12, 40]) expect(nextRetryDelayMs(n)).toBe(queueDelay(n));
    });

    it('same permanent-failure classification', () => {
        const codes = ['', '22003', '23505', '23514', '42703', '42P01', '42883', '42501', 'PGRST301', '57014', '08006', '40001'];
        for (const code of codes) expect(isPermanentFailure({ code })).toBe(queuePermanent({ code }));
        expect(isPermanentFailure(null)).toBe(queuePermanent(null));
        expect(isPermanentFailure(new Error('x'))).toBe(queuePermanent(new Error('x')));
    });
});
