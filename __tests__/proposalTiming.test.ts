// Local calendar days are the point here: run in a zone with a UTC offset (BST on these dates).
process.env.TZ = 'Europe/London';
/**
 * When a card's write is dated, and when a rebuilt card expires (review follow-up,
 * 29 Oct): a Solon card can be confirmed days after the reply that carried it.
 */
import { isProposalExpired, logTimestampFor } from '../lib/proposalTiming';
import type { ActionProposal } from '../lib/api/geminiWrapper';

const LUNCH = { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food', type: 'expense' } as ActionProposal;
const CONTRIBUTE = { kind: 'contribute_to_goal', goal_name: 'Holiday', amount: 20 } as ActionProposal;
const GOAL = { kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null } as ActionProposal;
const plan = (date: string) => ({ kind: 'plan_day', date, amount: 30, label: 'Night out' }) as ActionProposal;

// 29 Oct 2026 10:00 local (GMT after the 25 Oct change).
const NOW = new Date(2026, 9, 29, 10, 0, 0);

describe('the zone is really not UTC (else these tests prove nothing)', () => {
    it('has a non-zero offset in summer', () => {
        expect(new Date(2026, 6, 1).getTimezoneOffset()).not.toBe(0);
    });
});

describe('logTimestampFor', () => {
    it('dates a log at the reply that carried the card, not at the tap', () => {
        const proposedAt = '2026-10-26T12:30:00.000Z';
        expect(logTimestampFor(proposedAt, NOW)).toBe(proposedAt);
    });
    it('a live card (no reply time) logs now', () => {
        expect(logTimestampFor(undefined, NOW)).toBe(NOW.toISOString());
        expect(logTimestampFor(null, NOW)).toBe(NOW.toISOString());
        expect(logTimestampFor('not a date', NOW)).toBe(NOW.toISOString());
    });
    it('never dates a log in the future (a skewed clock)', () => {
        expect(logTimestampFor(new Date(NOW.getTime() + 60_000).toISOString(), NOW)).toBe(NOW.toISOString());
    });
});

describe('isProposalExpired', () => {
    it('a plan for a past day expires; today and later do not', () => {
        expect(isProposalExpired(plan('2026-10-28'), { now: NOW })).toBe(true);
        expect(isProposalExpired(plan('2026-10-29'), { now: NOW })).toBe(false);
        expect(isProposalExpired(plan('2026-10-30'), { now: NOW })).toBe(false);
    });
    it('a plan is judged on the LOCAL day: 00:30 BST on 1 Jul is still 30 Jun in UTC', () => {
        const justAfterMidnight = new Date(2026, 6, 1, 0, 30, 0);
        expect(justAfterMidnight.toISOString().slice(0, 10)).toBe('2026-06-30');
        expect(isProposalExpired(plan('2026-06-30'), { now: justAfterMidnight })).toBe(true);
        expect(isProposalExpired(plan('2026-07-01'), { now: justAfterMidnight })).toBe(false);
    });
    it('a contribution from an earlier local day expires; the same day does not; a live one never does', () => {
        expect(isProposalExpired(CONTRIBUTE, { proposedAt: new Date(2026, 9, 28, 23, 50).toISOString(), now: NOW })).toBe(true);
        expect(isProposalExpired(CONTRIBUTE, { proposedAt: new Date(2026, 9, 29, 0, 10).toISOString(), now: NOW })).toBe(false);
        expect(isProposalExpired(CONTRIBUTE, { now: NOW })).toBe(false);
    });
    it('logs and goals never expire (a log keeps its own date; a goal can be made late)', () => {
        const old = new Date(2026, 9, 1).toISOString();
        expect(isProposalExpired(LUNCH, { proposedAt: old, now: NOW })).toBe(false);
        expect(isProposalExpired(GOAL, { proposedAt: old, now: NOW })).toBe(false);
    });
});
