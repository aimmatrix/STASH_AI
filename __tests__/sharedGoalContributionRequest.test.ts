import { contributionFingerprint, requestFor, type ContributionRequest } from '../lib/sharedGoalPlan/contributionRequest';

const base = { goalId: 'g1', goalAmount: 20, sourceAmount: 20, sourceCurrency: 'GBP', note: null as string | null, subGoalId: null as string | null };
let n = 0;
const mint = () => `req-${++n}`;

describe('shared goal contribution request id', () => {
    beforeEach(() => { n = 0; });

    it('mints a first request', () => {
        const r = requestFor({ id: null, fingerprint: null }, contributionFingerprint(base), mint);
        expect(r.id).toBe('req-1');
    });

    it('an identical retry after an uncertain attempt replays the same id', () => {
        const fp = contributionFingerprint(base);
        const first = requestFor({ id: null, fingerprint: null }, fp, mint);
        const retry = requestFor(first, fp, mint);
        expect(retry.id).toBe(first.id);
        expect(n).toBe(1);
    });

    it.each([
        ['amount', { sourceAmount: 25, goalAmount: 25 }],
        ['currency', { sourceCurrency: 'EUR' }],
        ['note', { note: 'for the deposit' }],
        ['sub-goal', { subGoalId: 'sg1' }],
        ['goal', { goalId: 'g2' }],
    ])('a different %s gets a fresh id, so the server cannot replay the old row', (_label, change) => {
        const first = requestFor({ id: null, fingerprint: null }, contributionFingerprint(base), mint);
        const kept: ContributionRequest = first;
        const second = requestFor(kept, contributionFingerprint({ ...base, ...change }), mint);
        expect(second.id).not.toBe(first.id);
        expect(second.fingerprint).toBe(contributionFingerprint({ ...base, ...change }));
    });

    it('a cleared id mints a new one even for the same contribution', () => {
        const fp = contributionFingerprint(base);
        const first = requestFor({ id: null, fingerprint: null }, fp, mint);
        const again = requestFor({ id: null, fingerprint: first.fingerprint }, fp, mint);
        expect(again.id).not.toBe(first.id);
    });
});
