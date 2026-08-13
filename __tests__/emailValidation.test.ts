// Tests for the shared email-address validation used by BOTH the sign-up
// screen and the edge functions. Deno-free module, imported directly.

import {
    classifyEmailAddress,
    suggestDomainCorrection,
} from '../supabase/functions/_shared/emailValidation';

describe('classifyEmailAddress', () => {
    it('accepts ordinary addresses', () => {
        expect(classifyEmailAddress('alex@gmail.com').verdict).toBe('ok');
        expect(classifyEmailAddress('a.b+tag@company.co.uk').verdict).toBe('ok');
        expect(classifyEmailAddress('user@privaterelay.appleid.com').verdict).toBe('ok');
    });

    it('rejects malformed addresses', () => {
        expect(classifyEmailAddress('not-an-email').verdict).toBe('malformed');
        expect(classifyEmailAddress('a@b').verdict).toBe('malformed');
        expect(classifyEmailAddress('').verdict).toBe('malformed');
        expect(classifyEmailAddress('two@@at.com').verdict).toBe('malformed');
    });

    it('rejects reserved TLDs that can never receive mail', () => {
        expect(classifyEmailAddress('dev@stashai.test').verdict).toBe('reserved');
        expect(classifyEmailAddress('qa@stashai-qa.test').verdict).toBe('reserved');
        expect(classifyEmailAddress('me@box.local').verdict).toBe('reserved');
        expect(classifyEmailAddress('x@thing.invalid').verdict).toBe('reserved');
    });

    it('rejects reserved documentation domains', () => {
        expect(classifyEmailAddress('stash@example.com').verdict).toBe('reserved');
        expect(classifyEmailAddress('demo@testing.com').verdict).toBe('reserved');
    });

    it('is case- and whitespace-insensitive', () => {
        expect(classifyEmailAddress('  Dev@StashAI.TEST  ').verdict).toBe('reserved');
    });

    it('flags likely typos of common providers without blocking them', () => {
        const r = classifyEmailAddress('fin@gmai.con');
        expect(r.verdict).toBe('likely_typo');
        expect(r.suggestion).toBe('fin@gmail.com');
    });
});

describe('suggestDomainCorrection', () => {
    it('corrects the typos actually seen in this project', () => {
        expect(suggestDomainCorrection('gmai.con')).toBe('gmail.com');
        expect(suggestDomainCorrection('icoud.com')).toBe('icloud.com');
        expect(suggestDomainCorrection('gmial.com')).toBe('gmail.com');
        expect(suggestDomainCorrection('outlok.com')).toBe('outlook.com');
    });

    it('leaves correct domains alone', () => {
        expect(suggestDomainCorrection('gmail.com')).toBeNull();
        expect(suggestDomainCorrection('icloud.com')).toBeNull();
        expect(suggestDomainCorrection('privaterelay.appleid.com')).toBeNull();
    });

    it('does not guess wildly for unrelated domains', () => {
        expect(suggestDomainCorrection('company.co.uk')).toBeNull();
        expect(suggestDomainCorrection('gn.com')).toBeNull();
    });
});
