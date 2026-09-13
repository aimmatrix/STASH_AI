import { parseActionProposal } from '../lib/api/geminiWrapper';
it('accepts a zero monthly budget without treating a missing budget as zero', () => {
    expect(parseActionProposal({ kind: 'update_budget', monthly_budget: 0 })).toEqual({ kind: 'update_budget', monthly_budget: 0 });
    for (const value of [null, undefined, '', true, -20, Infinity, 1000001]) {
        expect(parseActionProposal({ kind: 'update_budget', monthly_budget: value })).toBeNull();
    }
});
it('requires a real goal target and rejects impossible calendar dates', () => {
    const proposal = { kind: 'create_goal', name: 'Laptop', target_amount: 800, target_date: '2027-05-01' };
    expect(parseActionProposal(proposal)).toEqual(proposal);
    for (const date of ['2027-02-29', '2027-02-31', 'next Friday', '2027-13-01']) {
        expect(parseActionProposal({ ...proposal, target_date: date })).toBeNull();
    }
    expect(parseActionProposal({ ...proposal, target_amount: null })).toBeNull();
});
