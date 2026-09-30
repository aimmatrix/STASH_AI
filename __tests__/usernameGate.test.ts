import { USERNAME_GATE_CUTOFF, shouldShowUsernameGate, usernameGatePhase } from '../lib/usernameGate';

const legacy = '2026-04-01T10:00:00Z';
const fresh = '2026-09-20T10:00:00Z';

describe('shouldShowUsernameGate (D17)', () => {
    it('gates only onboarded legacy accounts without a username', () => {
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: null })).toBe(true);
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: '' })).toBe(true);
    });

    it('never gates a plan-flow account created after the cutoff', () => {
        expect(shouldShowUsernameGate({ createdAt: fresh, hasCompletedOnboarding: true, username: null })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: USERNAME_GATE_CUTOFF, hasCompletedOnboarding: true, username: null })).toBe(false);
    });

    it('does not gate while the profile is loading or onboarding is unfinished', () => {
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: null, username: null })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: false, username: null })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: undefined, username: null })).toBe(false);
    });

    it('does not gate an account that already has a username', () => {
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: 'sam' })).toBe(false);
    });

    it('does not gate when created_at is missing or unparseable', () => {
        expect(shouldShowUsernameGate({ createdAt: undefined, hasCompletedOnboarding: true, username: null })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: null, hasCompletedOnboarding: true, username: null })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: 'not a date', hasCompletedOnboarding: true, username: null })).toBe(false);
    });

    it('the cutoff is the day the username step shipped', () => {
        expect(USERNAME_GATE_CUTOFF).toBe('2026-05-18T00:00:00Z');
    });
});

describe('usernameGatePhase', () => {
    it('is off whenever the account is not gated, whatever the server said', () => {
        expect(usernameGatePhase({ gated: false, server: null })).toBe('off');
        expect(usernameGatePhase({ gated: false, server: { username: null } })).toBe('off');
        expect(usernameGatePhase({ gated: false, server: { username: 'sam' } })).toBe('off');
    });

    it('is pending while a gated account waits on the server read', () => {
        expect(usernameGatePhase({ gated: true, server: null })).toBe('pending');
    });

    it('is off once the server confirms a username', () => {
        expect(usernameGatePhase({ gated: true, server: { username: 'sam' } })).toBe('off');
    });

    it('shows only when the server confirms there is no username', () => {
        expect(usernameGatePhase({ gated: true, server: { username: null } })).toBe('show');
        expect(usernameGatePhase({ gated: true, server: { username: '' } })).toBe('show');
    });
});
