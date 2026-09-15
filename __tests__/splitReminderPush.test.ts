/**
 * Server-side split-bill reminder planning. Pins the same 3/7/cap-3 cadence
 * the in-app badge uses, plus the debtor-vs-creator audience split the cron
 * actually sends.
 */
import {
    FIRST_REMINDER_AFTER_DAYS as clientFirst,
    REPEAT_REMINDER_AFTER_DAYS as clientRepeat,
    MAX_REMINDERS as clientMax,
} from '../lib/splitReminders';
import {
    FIRST_REMINDER_AFTER_DAYS,
    REPEAT_REMINDER_AFTER_DAYS,
    MAX_REMINDERS,
    remainingFromAmounts,
    isNudgeDue,
    isParticipantNudgeable,
    planSends,
    renderSplitPush,
    type ReminderCandidate,
} from '../supabase/functions/_shared/splitReminderLogic';

jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));
jest.mock('expo-linking', () => ({}));
jest.mock('expo-web-browser', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('../lib/chatAttachments', () => ({ pickChatImage: jest.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-09-15T12:00:00.000Z');

function candidate(over: Partial<ReminderCandidate> = {}): ReminderCandidate {
    return {
        participantId: 'p1',
        billId: 'b1',
        billTitle: 'Dinner at Padella',
        billStatus: 'open',
        billCreatedAt: new Date(NOW - 10 * DAY).toISOString(),
        billCurrency: 'GBP',
        creatorId: 'creator',
        userId: 'debtor',
        contactName: 'Dan',
        isSelf: false,
        participantStatus: 'accepted',
        proofStatus: 'none',
        remaining: 14,
        remainingCurrency: 'GBP',
        lastRemindedAt: null,
        reminderCount: 0,
        ...over,
    };
}

describe('cadence constants match the in-app badge', () => {
    it('uses the same 3 / 7 / cap 3', () => {
        expect(FIRST_REMINDER_AFTER_DAYS).toBe(clientFirst);
        expect(REPEAT_REMINDER_AFTER_DAYS).toBe(clientRepeat);
        expect(MAX_REMINDERS).toBe(clientMax);
        expect(FIRST_REMINDER_AFTER_DAYS).toBe(3);
        expect(REPEAT_REMINDER_AFTER_DAYS).toBe(7);
        expect(MAX_REMINDERS).toBe(3);
    });
});

describe('remainingFromAmounts', () => {
    it('uses the local remainder, never amount_owed alone', () => {
        expect(remainingFromAmounts(24, 24, 10)).toBe(14);
        expect(remainingFromAmounts(null, 24, 0)).toBe(24);
        expect(remainingFromAmounts(5, 99, 5)).toBe(0);
    });
});

describe('isNudgeDue', () => {
    it('is not due at day 2 and is due the instant day 3 lands', () => {
        expect(isNudgeDue({
            now: NOW,
            createdAt: new Date(NOW - 2 * DAY).toISOString(),
            lastSentAt: null,
            sentCount: 0,
        })).toBe(false);
        expect(isNudgeDue({
            now: NOW,
            createdAt: new Date(NOW - 3 * DAY).toISOString(),
            lastSentAt: null,
            sentCount: 0,
        })).toBe(true);
    });

    it('repeats 7 days after the last send and stops at 3', () => {
        expect(isNudgeDue({
            now: NOW,
            createdAt: new Date(NOW - 40 * DAY).toISOString(),
            lastSentAt: new Date(NOW - 6 * DAY).toISOString(),
            sentCount: 1,
        })).toBe(false);
        expect(isNudgeDue({
            now: NOW,
            createdAt: new Date(NOW - 40 * DAY).toISOString(),
            lastSentAt: new Date(NOW - 7 * DAY).toISOString(),
            sentCount: 1,
        })).toBe(true);
        expect(isNudgeDue({
            now: NOW,
            createdAt: new Date(NOW - 40 * DAY).toISOString(),
            lastSentAt: new Date(NOW - 40 * DAY).toISOString(),
            sentCount: 3,
        })).toBe(false);
    });
});

describe('planSends', () => {
    const tokens = new Set(['creator', 'debtor']);
    const none = new Set<string>();

    it('pushes a claimed debtor and the creator on an overdue open bill', () => {
        const planned = planSends({
            now: NOW,
            candidates: [candidate()],
            logs: [],
            optedOut: none,
            tokenUserIds: tokens,
        });
        const kinds = planned.map((p) => p.kind).sort();
        expect(kinds).toEqual(['creator', 'debtor']);
        expect(planned.find((p) => p.kind === 'debtor')?.recipientUserId).toBe('debtor');
        expect(planned.find((p) => p.kind === 'creator')?.recipientUserId).toBe('creator');
        expect(planned.find((p) => p.kind === 'creator')?.amount).toContain('14');
    });

    it('does not push an unclaimed participant as a debtor — there is no device', () => {
        const planned = planSends({
            now: NOW,
            candidates: [candidate({ userId: null })],
            logs: [],
            optedOut: none,
            tokenUserIds: tokens,
        });
        expect(planned.map((p) => p.kind)).toEqual(['creator']);
    });

    it('skips declined, paid, self, pending-proof, opted-out, and no-token recipients', () => {
        const base = { now: NOW, logs: [], optedOut: none, tokenUserIds: tokens };
        expect(planSends({ ...base, candidates: [candidate({ participantStatus: 'declined' })] })).toEqual([]);
        expect(planSends({ ...base, candidates: [candidate({ participantStatus: 'paid', remaining: 0 })] })).toEqual([]);
        expect(planSends({ ...base, candidates: [candidate({ isSelf: true })] })).toEqual([]);
        expect(planSends({ ...base, candidates: [candidate({ proofStatus: 'submitted' })] })).toEqual([]);
        expect(planSends({
            now: NOW,
            candidates: [candidate()],
            logs: [],
            optedOut: new Set(['creator', 'debtor']),
            tokenUserIds: tokens,
        })).toEqual([]);
        expect(planSends({
            now: NOW,
            candidates: [candidate()],
            logs: [],
            optedOut: none,
            tokenUserIds: none,
        })).toEqual([]);
    });

    it('a share-sheet chase (last_reminded_at) suppresses the creator push until 7 days later', () => {
        const planned = planSends({
            now: NOW,
            candidates: [candidate({
                lastRemindedAt: new Date(NOW - 60 * 60 * 1000).toISOString(),
                reminderCount: 1,
            })],
            logs: [],
            optedOut: none,
            tokenUserIds: tokens,
        });
        expect(planned.map((p) => p.kind)).toEqual(['debtor']);
    });

    it('a debtor log does not silence the creator badge clock', () => {
        const planned = planSends({
            now: NOW,
            candidates: [candidate()],
            logs: [{
                participantId: 'p1',
                recipientUserId: 'debtor',
                kind: 'debtor',
                sentAt: new Date(NOW - 60 * 60 * 1000).toISOString(),
            }],
            optedOut: none,
            tokenUserIds: tokens,
        });
        expect(planned.map((p) => p.kind)).toEqual(['creator']);
    });

    it('sends at most one push per recipient, oldest bill first', () => {
        const older = candidate({
            participantId: 'old',
            billId: 'old-bill',
            billCreatedAt: new Date(NOW - 20 * DAY).toISOString(),
            contactName: 'Sam',
        });
        const newer = candidate({
            participantId: 'new',
            billId: 'new-bill',
            billCreatedAt: new Date(NOW - 10 * DAY).toISOString(),
            contactName: 'Priya',
            userId: 'other-debtor',
        });
        const planned = planSends({
            now: NOW,
            candidates: [newer, older],
            logs: [],
            optedOut: none,
            tokenUserIds: new Set(['creator', 'debtor', 'other-debtor']),
        });
        const creatorSends = planned.filter((p) => p.kind === 'creator');
        expect(creatorSends).toHaveLength(1);
        expect(creatorSends[0].name).toBe('Sam');
    });
});

describe('renderSplitPush', () => {
    it('fills tokens and never leaves a brace behind', () => {
        const copy = renderSplitPush('debtor', 'en', {
            amount: '£14.00',
            name: 'Dan',
            title: 'Dinner at Padella',
        });
        expect(copy.title).toBe('You still owe £14.00');
        expect(copy.body).toContain('Dinner at Padella');
        expect(copy.title + copy.body).not.toContain('{');
    });

    it('falls back to English for an unknown language', () => {
        const copy = renderSplitPush('creator', 'xx', {
            amount: '£14.00',
            name: 'Dan',
            title: 'Dinner',
        });
        expect(copy.title).toContain('Dan');
        expect(copy.title).toContain('£14.00');
    });
});

describe('isParticipantNudgeable', () => {
    it('rejects pending proof only when asked (push path)', () => {
        const row = {
            isSelf: false,
            billStatus: 'open',
            participantStatus: 'accepted',
            remaining: 12,
            proofStatus: 'submitted' as const,
        };
        expect(isParticipantNudgeable({ ...row, skipPendingProof: true })).toBe(false);
        expect(isParticipantNudgeable({ ...row, skipPendingProof: false })).toBe(true);
    });
});
