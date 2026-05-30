import {
    NEW_CONVERSATION_INACTIVITY_MINUTES,
    NEW_CONVERSATION_INACTIVITY_MS,
    shouldResumeConversation,
} from '../lib/chatSession';

describe('shouldResumeConversation', () => {
    const NOW = 1_700_000_000_000; // fixed reference "now" (ms)
    const isoAgo = (msAgo: number) => new Date(NOW - msAgo).toISOString();
    const MIN = 60 * 1000;

    it('resumes when activity is recent (< 30 min)', () => {
        expect(shouldResumeConversation(isoAgo(5 * MIN), NOW)).toBe(true);
    });

    it('starts a new chat when activity is stale (> 30 min)', () => {
        expect(shouldResumeConversation(isoAgo(31 * MIN), NOW)).toBe(false);
    });

    it('resumes exactly at the 30-min boundary (<= threshold)', () => {
        expect(shouldResumeConversation(isoAgo(NEW_CONVERSATION_INACTIVITY_MS), NOW)).toBe(true);
    });

    it('starts a new chat just past the boundary', () => {
        expect(shouldResumeConversation(isoAgo(NEW_CONVERSATION_INACTIVITY_MS + 1), NOW)).toBe(false);
    });

    it('resumes (safe default) for null / undefined / unparseable timestamps', () => {
        expect(shouldResumeConversation(null, NOW)).toBe(true);
        expect(shouldResumeConversation(undefined, NOW)).toBe(true);
        expect(shouldResumeConversation('not-a-date', NOW)).toBe(true);
    });

    it('resumes when the timestamp is in the future (device clock skew)', () => {
        expect(shouldResumeConversation(new Date(NOW + 10 * MIN).toISOString(), NOW)).toBe(true);
    });

    it('honors a custom threshold', () => {
        expect(shouldResumeConversation(isoAgo(2 * MIN), NOW, MIN)).toBe(false);
        expect(shouldResumeConversation(isoAgo(30 * 1000), NOW, MIN)).toBe(true);
    });

    it('defaults to a 30-minute window', () => {
        expect(NEW_CONVERSATION_INACTIVITY_MINUTES).toBe(30);
        expect(NEW_CONVERSATION_INACTIVITY_MS).toBe(30 * 60 * 1000);
    });
});
