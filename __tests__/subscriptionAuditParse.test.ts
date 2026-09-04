import {
    sanitizeNextStep,
    sanitizeSubscriptionAlternative,
    sanitizeSubscriptionAlternatives,
} from '../lib/subscriptionAuditParse';

describe('sanitizeSubscriptionAlternative', () => {
    it('keeps a well-formed cheaper option', () => {
        expect(sanitizeSubscriptionAlternative({
            name: 'YouTube Music',
            typicalMonthly: 10.99,
            saving: 1,
            why: 'Same catalogue, cheaper ad-free plan.',
        })).toEqual({
            name: 'YouTube Music',
            typicalMonthly: 10.99,
            saving: 1,
            why: 'Same catalogue, cheaper ad-free plan.',
        });
    });

    it('allows a free-tier typicalMonthly of 0', () => {
        const alt = sanitizeSubscriptionAlternative({
            name: 'Free tier',
            typicalMonthly: 0,
            why: 'Keep access without paying.',
        });
        expect(alt?.typicalMonthly).toBe(0);
    });

    it('drops nameless or oversized rows instead of rendering junk', () => {
        expect(sanitizeSubscriptionAlternative({ typicalMonthly: 9 })).toBeNull();
        expect(sanitizeSubscriptionAlternative({ name: 'x'.repeat(81) })).toBeNull();
        expect(sanitizeSubscriptionAlternative(null)).toBeNull();
    });
});

describe('sanitizeSubscriptionAlternatives', () => {
    it('caps at 3 and skips invalid entries', () => {
        const out = sanitizeSubscriptionAlternatives([
            { name: 'A' },
            { name: '' },
            { name: 'B' },
            { name: 'C' },
            { name: 'D' },
        ]);
        expect(out.map((a) => a.name)).toEqual(['A', 'B', 'C']);
    });

    it('returns [] for a non-array', () => {
        expect(sanitizeSubscriptionAlternatives(undefined)).toEqual([]);
        expect(sanitizeSubscriptionAlternatives({ name: 'A' })).toEqual([]);
    });
});

describe('sanitizeNextStep', () => {
    it('trims and clamps the next-step line', () => {
        expect(sanitizeNextStep('  Switch before the 12th.  ')).toBe('Switch before the 12th.');
        expect(sanitizeNextStep('x'.repeat(200)).length).toBe(180);
        expect(sanitizeNextStep(12)).toBe('');
    });
});
