import { isRecoverySessionGone } from '../lib/recoverySessionError';

describe('isRecoverySessionGone', () => {
    it('returns false for no error', () => {
        expect(isRecoverySessionGone(null)).toBe(false);
        expect(isRecoverySessionGone(undefined)).toBe(false);
        expect(isRecoverySessionGone({})).toBe(false);
    });

    it('treats lapsed/expired recovery sessions as gone', () => {
        expect(isRecoverySessionGone({ message: 'Auth session missing!' })).toBe(true);
        expect(isRecoverySessionGone({ message: 'JWT expired' })).toBe(true);
        expect(isRecoverySessionGone({ message: 'invalid claim: missing sub claim' })).toBe(true);
        expect(isRecoverySessionGone({ message: 'Invalid Refresh Token: Already Used' })).toBe(true);
        expect(isRecoverySessionGone({ message: 'User not found' })).toBe(true);
        expect(isRecoverySessionGone({ status: 401, message: 'Unauthorized' })).toBe(true);
        expect(isRecoverySessionGone({ status: 403, message: 'Forbidden' })).toBe(true);
    });

    it('does NOT treat validation errors as a gone session (user stays on the password step)', () => {
        expect(isRecoverySessionGone({ message: 'Password should be at least 6 characters.' })).toBe(false);
        expect(isRecoverySessionGone({ status: 422, message: 'Password is too weak' })).toBe(false);
        expect(isRecoverySessionGone({ message: 'New password should be different from the old password.' })).toBe(false);
    });
});
