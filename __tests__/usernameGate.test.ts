import { USERNAME_GATE_CUTOFF, isUsernameGateCandidate, shouldShowUsernameGate } from '../lib/usernameGate';

const legacy = '2026-04-01T10:00:00Z';
const fresh = '2026-09-20T10:00:00Z';

describe('shouldShowUsernameGate (D17)', () => {
    it('gates only onboarded legacy accounts without a username', () => {
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: null, profileFieldsLoaded: true })).toBe(true);
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: '', profileFieldsLoaded: true })).toBe(true);
    });

    it('never gates a plan-flow account created after the cutoff', () => {
        expect(shouldShowUsernameGate({ createdAt: fresh, hasCompletedOnboarding: true, username: null, profileFieldsLoaded: true })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: USERNAME_GATE_CUTOFF, hasCompletedOnboarding: true, username: null, profileFieldsLoaded: true })).toBe(false);
    });

    it('does not gate while the profile is loading or onboarding is unfinished', () => {
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: null, username: null, profileFieldsLoaded: true })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: false, username: null, profileFieldsLoaded: true })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: undefined, username: null, profileFieldsLoaded: true })).toBe(false);
    });

    it('does not gate an account that already has a username', () => {
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: 'sam', profileFieldsLoaded: true })).toBe(false);
    });

    it('does not gate when created_at is missing or unparseable', () => {
        expect(shouldShowUsernameGate({ createdAt: undefined, hasCompletedOnboarding: true, username: null, profileFieldsLoaded: true })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: null, hasCompletedOnboarding: true, username: null, profileFieldsLoaded: true })).toBe(false);
        expect(shouldShowUsernameGate({ createdAt: 'not a date', hasCompletedOnboarding: true, username: null, profileFieldsLoaded: true })).toBe(false);
    });

    it('never gates until a server read has answered the profile fields', () => {
        // Slow or offline launch: onboarding answered from cache, username never read.
        expect(shouldShowUsernameGate({ createdAt: legacy, hasCompletedOnboarding: true, username: null, profileFieldsLoaded: false })).toBe(false);
        // It is still a candidate, which is what makes the caller ask the server.
        expect(isUsernameGateCandidate({ createdAt: legacy, hasCompletedOnboarding: true, username: null })).toBe(true);
        expect(isUsernameGateCandidate({ createdAt: fresh, hasCompletedOnboarding: true, username: null })).toBe(false);
        expect(isUsernameGateCandidate({ createdAt: legacy, hasCompletedOnboarding: true, username: 'sam' })).toBe(false);
    });

    it('the cutoff is the day the username step shipped', () => {
        expect(USERNAME_GATE_CUTOFF).toBe('2026-05-18T00:00:00Z');
    });
});
