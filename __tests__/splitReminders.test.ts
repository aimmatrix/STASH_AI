/* eslint-disable import/first */
/**
 * Chase-due logic + the reminder share message.
 *
 * The boundaries are the whole point: a day-2 row must NOT be flagged and a
 * day-3 row must be, because "we nagged them too early" and "we never nagged
 * them" are both real failures. The cap (3) and the two intervals (3 days from
 * bill creation, 7 days between chases) get the same treatment.
 *
 * Also pinned here: the outstanding figure is the PART-PAID remainder, never
 * `amount_owed`. Getting that wrong asks somebody for money they already sent.
 *
 * lib/splitReminders imports lib/splitBill, which pulls expo-* modules that
 * have no business loading in a node test — mocked the same way
 * __tests__/createIouBill.test.ts does.
 */
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));
jest.mock('expo-linking', () => ({}));
jest.mock('expo-web-browser', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('../lib/chatAttachments', () => ({ pickChatImage: jest.fn() }));

import { stripIsolates } from '../lib/currencyBidi';
import type { SplitBillParticipant } from '../lib/splitBill';
import {
    buildReminderMessage,
    canSendReminder,
    isChaseDue,
    lastRemindedAtMs,
    reminderCount,
    type ReminderBill,
} from '../lib/splitReminders';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-09-15T12:00:00.000Z');

function participant(over: Partial<SplitBillParticipant> = {}): SplitBillParticipant {
    return {
        id: 'p1',
        split_bill_id: 'b1',
        user_id: null,
        contact_name: 'Dan',
        amount_owed: 24,
        amount_paid: 0,
        status: 'pending',
        payment_method: null,
        payment_reference: null,
        paid_at: null,
        is_self: false,
        created_at: '2026-09-01T12:00:00.000Z',
        currency_code: 'GBP',
        amount_owed_local: 24,
        amount_paid_local: 0,
        fx_rate_locked: 1,
        settle_rail: null,
        proof_url: null,
        proof_status: 'none',
        ...over,
    };
}

function bill(over: Partial<ReminderBill> = {}): ReminderBill {
    return {
        status: 'open',
        // NOW minus 10 days, so the first-reminder clock is long past unless a
        // test moves it.
        created_at: new Date(NOW - 10 * DAY).toISOString(),
        title: 'Dinner at Padella',
        currency: 'GBP',
        invite_code: 'AB12CD',
        ...over,
    };
}

const due = (p: Partial<SplitBillParticipant>, b: Partial<ReminderBill> = {}, now = NOW) =>
    isChaseDue({ participant: participant(p), bill: bill(b), now });

describe('first reminder: 3 days from the bill being raised', () => {
    it('is not due at day 2', () => {
        expect(due({}, { created_at: new Date(NOW - 2 * DAY).toISOString() })).toBe(false);
    });

    it('is due the instant day 3 lands', () => {
        expect(due({}, { created_at: new Date(NOW - 3 * DAY).toISOString() })).toBe(true);
    });

    it('is still not due one minute before day 3', () => {
        expect(due({}, { created_at: new Date(NOW - 3 * DAY + 60_000).toISOString() })).toBe(false);
    });
});

describe('repeat reminders: 7 days from the last chase', () => {
    it('is not due 6 days after the last reminder, even on an ancient bill', () => {
        expect(
            due({
                last_reminded_at: new Date(NOW - 6 * DAY).toISOString(),
                reminder_count: 1,
            }),
        ).toBe(false);
    });

    it('is due 7 days after the last reminder', () => {
        expect(
            due({
                last_reminded_at: new Date(NOW - 7 * DAY).toISOString(),
                reminder_count: 1,
            }),
        ).toBe(true);
    });

    it('measures from last_reminded_at, not created_at — a fresh chase resets the clock', () => {
        // Bill raised 10 days ago (well past the 3-day first window) but chased
        // an hour ago: nagging again now would be the bug.
        expect(
            due({
                last_reminded_at: new Date(NOW - 60 * 60 * 1000).toISOString(),
                reminder_count: 1,
            }),
        ).toBe(false);
    });
});

describe('the cap', () => {
    it('is still due at 2 reminders', () => {
        expect(
            due({ last_reminded_at: new Date(NOW - 8 * DAY).toISOString(), reminder_count: 2 }),
        ).toBe(true);
    });

    it('is never due again at 3 reminders', () => {
        expect(
            due({ last_reminded_at: new Date(NOW - 8 * DAY).toISOString(), reminder_count: 3 }),
        ).toBe(false);
    });

    it('is never due again beyond 3, however long it has been', () => {
        expect(
            due({ last_reminded_at: new Date(NOW - 400 * DAY).toISOString(), reminder_count: 9 }),
        ).toBe(false);
    });
});

describe('who is chaseable at all', () => {
    it('never flags a row whose payment claim is waiting on the organiser', () => {
        expect(due({ proof_status: 'submitted' })).toBe(false);
        expect(due({ proof_status: 'rejected' })).toBe(true);
    });

    it('never chases a settled row', () => {
        expect(due({ status: 'paid', amount_paid_local: 24 })).toBe(false);
    });

    it('never chases a row whose remainder has been cleared, whatever the status says', () => {
        expect(due({ status: 'accepted', amount_paid_local: 24 })).toBe(false);
    });

    it('DOES chase a part-paid row — money is still outstanding', () => {
        expect(due({ status: 'accepted', amount_paid_local: 10 })).toBe(true);
    });

    it('never chases yourself', () => {
        expect(due({ is_self: true })).toBe(false);
    });

    it('never chases on a completed bill', () => {
        expect(due({}, { status: 'completed' })).toBe(false);
    });

    it('never chases on a cancelled bill', () => {
        expect(due({}, { status: 'cancelled' })).toBe(false);
    });
});

describe('missing columns (production schema today)', () => {
    it('treats an absent last_reminded_at / reminder_count as never reminded', () => {
        const p = participant();
        expect(p.last_reminded_at).toBeUndefined();
        expect(reminderCount(p)).toBe(0);
        expect(lastRemindedAtMs(p)).toBeNull();
        // Falls back to the 3-day created_at clock rather than going silent.
        expect(due({}, { created_at: new Date(NOW - 3 * DAY).toISOString() })).toBe(true);
    });

    it('treats explicit nulls the same way', () => {
        expect(reminderCount(participant({ reminder_count: null }))).toBe(0);
        expect(lastRemindedAtMs(participant({ last_reminded_at: null }))).toBeNull();
        expect(due({ last_reminded_at: null, reminder_count: null })).toBe(true);
    });

    it('treats an unparseable last_reminded_at as never reminded', () => {
        expect(lastRemindedAtMs(participant({ last_reminded_at: 'not-a-date' }))).toBeNull();
        expect(due({ last_reminded_at: 'not-a-date' })).toBe(true);
    });

    it('does not flag every row when created_at is unparseable', () => {
        expect(due({}, { created_at: 'not-a-date' })).toBe(false);
    });
});

describe('canSendReminder — the button, which is NOT capped or timed', () => {
    const can = (p: Partial<SplitBillParticipant>, b: Partial<ReminderBill> = {}, isCreator = true) =>
        canSendReminder({ participant: participant(p), bill: bill(b), isCreator });

    it('stays tappable on a bill raised seconds ago', () => {
        expect(can({}, { created_at: new Date(NOW).toISOString() })).toBe(true);
    });

    it('stays tappable past the 3-reminder cap', () => {
        expect(can({ reminder_count: 9, last_reminded_at: new Date(NOW).toISOString() })).toBe(true);
    });

    it('is hidden from a non-creator', () => {
        expect(can({}, {}, false)).toBe(false);
    });

    it('is hidden on a settled row, your own row, and a closed bill', () => {
        expect(can({ status: 'paid', amount_paid_local: 24 })).toBe(false);
        expect(can({ is_self: true })).toBe(false);
        expect(can({}, { status: 'completed' })).toBe(false);
    });

    it('is hidden while their "I paid" waits on your Confirm, and back once you say you did not get it', () => {
        expect(can({ proof_status: 'submitted' })).toBe(false);
        expect(can({ proof_status: 'rejected' })).toBe(true);
    });
});

describe('buildReminderMessage', () => {
    const msg = (p: Partial<SplitBillParticipant> = {}, displayName = 'Dan') =>
        stripIsolates(buildReminderMessage({ participant: participant(p), bill: bill(), displayName }));

    it('names the person, the bill, the amount and a joinable link', () => {
        const m = msg();
        expect(m).toContain('Dan');
        expect(m).toContain('Dinner at Padella');
        expect(m).toContain('£24.00');
        expect(m).toContain('https://stashai.co.uk/join/AB12CD?k=split');
        expect(m).not.toContain('{');
    });

    it('asks for the REMAINDER on a part-paid row, not the original share', () => {
        const m = msg({ amount_paid_local: 10 });
        expect(m).toContain('£14.00');
        expect(m).not.toContain('£24.00');
    });

    it('formats through the currency formatter — the payer’s currency, no raw number', () => {
        const m = msg({ currency_code: 'EUR', amount_owed_local: 30, amount_paid_local: 7.5 });
        expect(m).toContain('€22.50');
        expect(m).not.toContain('22.5 ');
    });

    it('keeps the money figure bidi-isolated for RTL languages', () => {
        // Un-stripped: the figure must carry the LRI…PDI wrapper, otherwise an
        // Arabic reader sees "24 of 8" where we wrote "8 of 24".
        const raw = buildReminderMessage({ participant: participant(), bill: bill(), displayName: 'Dan' });
        expect(raw).toContain('⁦£24.00⁩');
    });

    it('falls back to contact_name when no resolved display name is available', () => {
        expect(msg({ contact_name: 'Sam' }, '   ')).toContain('Sam');
    });
});

describe('declined participants are never chased', () => {
    // A declined row means "this bill isn't mine". The bill screen already
    // hides every other action for declined participants, so the reminder must
    // agree — otherwise the person screen nudges someone the bill screen has
    // written off, and the two surfaces disagree about the same row.
    it('is not chase-due even when the money is outstanding and the clock is long past', () => {
        expect(
            isChaseDue({ participant: participant({ status: 'declined' }), bill: bill(), now: NOW }),
        ).toBe(false);
    });

    it('cannot be sent a manual reminder either', () => {
        expect(
            canSendReminder({
                participant: participant({ status: 'declined' }),
                bill: bill(),
                isCreator: true,
            }),
        ).toBe(false);
    });

    it('still chases an accepted-but-unpaid row, so the guard is not over-broad', () => {
        expect(
            isChaseDue({ participant: participant({ status: 'accepted' }), bill: bill(), now: NOW }),
        ).toBe(true);
        expect(
            canSendReminder({
                participant: participant({ status: 'accepted' }),
                bill: bill(),
                isCreator: true,
            }),
        ).toBe(true);
    });
});
