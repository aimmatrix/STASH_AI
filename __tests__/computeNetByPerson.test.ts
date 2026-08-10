/* eslint-disable import/first */
/**
 * __tests__/computeNetByPerson.test.ts
 *
 * Person-level debt netting (hooks/useSplitBills). MONEY MATH — every
 * expectation here is a figure a user reads as "who owes who".
 *
 * The bug this suite locks down: createIouBill drops friendUserId for
 * 'i_owe_them' IOUs (the friend survives only as payee_contact_name), while
 * 'owed_to_me' IOUs keep the friend as a participant row with a user_id. The
 * same friend therefore arrives as BOTH `u:<id>` and `n:<name>`, and opposing
 * IOUs never net — the screen claimed "Dan owes you £20" AND "You owe Dan £20"
 * at the same time.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn() },
        from: jest.fn(),
        channel: jest.fn(),
        removeChannel: jest.fn(),
        functions: { invoke: jest.fn() },
    },
}));

import type { SplitBillParticipant } from '../lib/splitBill';
import {
    computeNetByPerson,
    netMinorInUserCurrency,
    personDisplayLabel,
    type DebtBill,
} from '../hooks/useSplitBills';

const ME = 'me-1';

function bill(over: Partial<DebtBill> & { id: string }): DebtBill {
    return {
        creator_id: ME,
        title: 'Bill',
        currency: 'GBP',
        status: 'open',
        direction: 'owed_to_me',
        payee_contact_name: null,
        ...over,
    } as DebtBill;
}

/** A participant row with only the columns the netting actually reads. */
function part(billId: string, over: Partial<SplitBillParticipant>): SplitBillParticipant {
    return {
        id: `${billId}-${over.user_id ?? over.contact_name ?? 'p'}`,
        split_bill_id: billId,
        user_id: null,
        contact_name: null,
        amount_owed: 0,
        amount_paid: 0,
        status: 'accepted',
        is_self: false,
        currency_code: null,
        amount_owed_local: null,
        amount_paid_local: null,
        ...over,
    } as unknown as SplitBillParticipant;
}

/** 'Dan owes me £20' — friend is a participant row carrying their user_id. */
function owedToMe(id: string, friend: { userId?: string | null; name: string }, amount: number) {
    return {
        b: bill({ id, title: `IOU · ${friend.name}`, direction: 'owed_to_me' }),
        p: [part(id, { user_id: friend.userId ?? null, contact_name: friend.name, amount_owed: amount })],
    };
}

/** 'I owe Dan £20' — friend exists ONLY as payee_contact_name; is_self debtor row. */
function iOweThem(id: string, friendName: string, amount: number) {
    return {
        b: bill({
            id,
            title: `IOU · owed to ${friendName}`,
            direction: 'i_owe_them',
            payee_contact_name: friendName,
        }),
        p: [part(id, { contact_name: 'You', is_self: true, amount_owed: amount })],
    };
}

function run(sets: { b: DebtBill; p: SplitBillParticipant[] }[], userId: string = ME) {
    const bills = sets.map((s) => s.b);
    const byBill: Record<string, SplitBillParticipant[]> = {};
    for (const s of sets) byBill[s.b.id] = s.p;
    return computeNetByPerson(bills, byBill, userId);
}

describe('computeNetByPerson — opposing IOUs with the same friend', () => {
    it('nets a linked owed_to_me against a name-only i_owe_them to zero', () => {
        const people = run([
            owedToMe('b1', { userId: 'dan-1', name: 'Dan' }, 20),
            iOweThem('b2', 'Dan', 20),
        ]);

        expect(people).toHaveLength(1);
        expect(people[0].key).toBe('u:dan-1');
        expect(people[0].userId).toBe('dan-1');
        expect(people[0].displayName).toBe('Dan');
        expect(people[0].legs).toHaveLength(2);
        expect(netMinorInUserCurrency(people[0], 'GBP', {})).toBe(0);
    });

    it('nets to the remainder, keeping the sign, when the two sides differ', () => {
        const people = run([
            owedToMe('b1', { userId: 'dan-1', name: 'Dan' }, 30),
            iOweThem('b2', 'Dan', 20),
        ]);

        expect(people).toHaveLength(1);
        // +£30 owed to you, −£20 owed by you = +£10.
        expect(netMinorInUserCurrency(people[0], 'GBP', {})).toBe(1000);
    });

    it('matches case-insensitively and ignores surrounding whitespace', () => {
        const people = run([
            owedToMe('b1', { userId: 'dan-1', name: 'Dan Smith' }, 20),
            iOweThem('b2', '  dan smith  ', 20),
        ]);

        expect(people).toHaveLength(1);
        expect(people[0].displayName).toBe('Dan Smith');
        expect(netMinorInUserCurrency(people[0], 'GBP', {})).toBe(0);
    });

    it('keeps the merged legs newest-bill-first (input order)', () => {
        const people = run([
            owedToMe('newest', { userId: 'dan-1', name: 'Dan' }, 5),
            iOweThem('middle', 'Dan', 5),
            owedToMe('oldest', { userId: 'dan-1', name: 'Dan' }, 5),
        ]);

        expect(people[0].legs.map((l) => l.billId)).toEqual(['newest', 'middle', 'oldest']);
    });

    it('does not merge a different person who only shares a first name', () => {
        const people = run([
            owedToMe('b1', { userId: 'dan-1', name: 'Dan Smith' }, 20),
            iOweThem('b2', 'Dan', 20),
        ]);

        expect(people).toHaveLength(2);
        expect(people.map((p) => p.key).sort()).toEqual(['n:dan', 'u:dan-1']);
    });
});

describe('computeNetByPerson — mixed linked and name-only bills', () => {
    it('folds a name-only split bill into the linked person', () => {
        const people = run([
            // A real split bill where Sara joined with an account.
            { b: bill({ id: 'b1', title: 'Dinner' }), p: [part('b1', { user_id: 'sara-1', contact_name: 'Sara', amount_owed: 12 })] },
            // …and an off-app IOU typed as a bare name.
            iOweThem('b2', 'Sara', 4),
        ]);

        expect(people).toHaveLength(1);
        expect(people[0].key).toBe('u:sara-1');
        expect(people[0].legs.map((l) => l.sign)).toEqual([1, -1]);
        expect(netMinorInUserCurrency(people[0], 'GBP', {})).toBe(800);
    });

    it('leaves an unrelated name-only person alone', () => {
        const people = run([
            owedToMe('b1', { userId: 'dan-1', name: 'Dan' }, 20),
            iOweThem('b2', 'Priya', 7),
        ]);

        expect(people).toHaveLength(2);
        const priya = people.find((p) => p.key === 'n:priya');
        expect(priya).toBeDefined();
        expect(netMinorInUserCurrency(priya!, 'GBP', {})).toBe(-700);
    });

    it('subtracts partial payments before netting', () => {
        const people = run([
            {
                b: bill({ id: 'b1', title: 'Trip' }),
                p: [part('b1', { user_id: 'dan-1', contact_name: 'Dan', amount_owed: 50, amount_paid: 20 })],
            },
            iOweThem('b2', 'Dan', 10),
        ]);

        // (50 − 20) − 10 = 20.
        expect(netMinorInUserCurrency(people[0], 'GBP', {})).toBe(2000);
    });
});

describe('computeNetByPerson — ambiguous names never merge', () => {
    it('keeps a name-only bucket separate when two linked people share a name', () => {
        const people = run([
            owedToMe('b1', { userId: 'dan-1', name: 'Dan' }, 20),
            owedToMe('b2', { userId: 'dan-2', name: 'dan' }, 15),
            iOweThem('b3', 'Dan', 5),
        ]);

        expect(people).toHaveLength(3);
        expect(people.map((p) => p.key).sort()).toEqual(['n:dan', 'u:dan-1', 'u:dan-2']);
        // The £5 must stay where it was — not netted against either namesake.
        const nameOnly = people.find((p) => p.key === 'n:dan')!;
        expect(netMinorInUserCurrency(nameOnly, 'GBP', {})).toBe(-500);
        expect(netMinorInUserCurrency(people.find((p) => p.key === 'u:dan-1')!, 'GBP', {})).toBe(2000);
        expect(netMinorInUserCurrency(people.find((p) => p.key === 'u:dan-2')!, 'GBP', {})).toBe(1500);
    });

    it('never merges into a person whose name is only a generated stand-in', () => {
        const people = run([
            // Joined someone else's 'owed_to_me' bill: no is_self row for the
            // organiser, so their name is unknown.
            {
                b: bill({ id: 'b1', creator_id: 'org-1', title: 'Ski trip', direction: 'owed_to_me' }),
                p: [part('b1', { user_id: ME, contact_name: 'Me', amount_owed: 40 })],
            },
            iOweThem('b2', 'Organiser · Ski trip', 40),
        ]);

        expect(people).toHaveLength(2);
        expect(people.find((p) => p.key === 'u:org-1')?.fallback).toEqual({
            template: 'Organiser · {title}',
            tokens: { '{title}': 'Ski trip' },
        });
    });
});

describe('computeNetByPerson — cross-currency legs', () => {
    it('emits each leg in its own currency and never re-derives FX', () => {
        const people = run([
            {
                // The viewer owes an off-app payee, locked in EUR at accept time.
                b: bill({ id: 'b1', title: 'Hotel', currency: 'GBP', direction: 'i_owe_them', payee_contact_name: 'Dan' }),
                p: [part('b1', { contact_name: 'You', is_self: true, amount_owed: 10, currency_code: 'EUR', amount_owed_local: 12 })],
            },
            owedToMe('b2', { userId: 'dan-1', name: 'Dan' }, 20),
        ]);

        expect(people).toHaveLength(1);
        const dan = people[0];
        expect(dan.currencies.sort()).toEqual(['EUR', 'GBP']);
        const eur = dan.legs.find((l) => l.currency === 'EUR')!;
        // The locked local snapshot wins over the bill-currency column.
        expect(eur.minor).toBe(1200);
        expect(eur.sign).toBe(-1);
        // +£20 − (€12 × 0.5) = 2000 − 600 = 1400.
        expect(netMinorInUserCurrency(dan, 'GBP', { EUR: 0.5 })).toBe(1400);
        // A missing rate is never guessed.
        expect(netMinorInUserCurrency(dan, 'GBP', {})).toBeNull();
    });

    it('merging does not collapse two currencies into one', () => {
        const people = run([
            {
                b: bill({ id: 'b1', title: 'Dinner', currency: 'USD' }),
                p: [part('b1', { user_id: 'dan-1', contact_name: 'Dan', amount_owed: 10 })],
            },
            iOweThem('b2', 'Dan', 10),
        ]);

        const dan = people[0];
        expect(dan.legs.map((l) => `${l.currency}${l.sign > 0 ? '+' : '-'}`)).toEqual(['USD+', 'GBP-']);
        // $10 × 0.8 = £8 owed to you, £10 owed by you → −£2.
        expect(netMinorInUserCurrency(dan, 'GBP', { USD: 0.8 })).toBe(-200);
    });
});

describe('computeNetByPerson — labels for people we hold no name for', () => {
    it('names each joined bill by its title instead of one repeated literal', () => {
        const people = run([
            {
                b: bill({ id: 'b1', creator_id: 'org-1', title: 'Ski trip', direction: 'owed_to_me' }),
                p: [part('b1', { user_id: ME, contact_name: 'Me', amount_owed: 40 })],
            },
            {
                b: bill({ id: 'b2', creator_id: 'org-2', title: 'Pizza', direction: 'owed_to_me' }),
                p: [part('b2', { user_id: ME, contact_name: 'Me', amount_owed: 8 })],
            },
        ]);

        expect(people.map((p) => personDisplayLabel(p))).toEqual([
            'Organiser · Ski trip',
            'Organiser · Pizza',
        ]);
    });

    it('falls back to a plain label when the bill has no title', () => {
        const people = run([
            {
                b: bill({ id: 'b1', creator_id: 'org-1', title: '', direction: 'owed_to_me' }),
                p: [part('b1', { user_id: ME, contact_name: 'Me', amount_owed: 40 })],
            },
        ]);

        expect(personDisplayLabel(people[0])).toBe('Bill organiser');
        expect(people[0].legs[0].titleIsFallback).toBe(true);
        expect(people[0].legs[0].billTitle).toBe('Split bill');
    });

    it('prefers the organiser real name when their is_self row carries one', () => {
        const people = run([
            {
                b: bill({ id: 'b1', creator_id: 'org-1', title: 'Taxi', direction: 'i_owe_them' }),
                p: [
                    part('b1', { user_id: 'org-1', contact_name: 'Priya', is_self: true, amount_owed: 0 }),
                    part('b1', { user_id: ME, contact_name: 'Me', amount_owed: 6 }),
                ],
            },
        ]);

        expect(personDisplayLabel(people[0])).toBe('Priya');
        expect(people[0].fallback).toBeUndefined();
        // Organiser fronted the money on an i_owe_them bill → they owe the viewer.
        expect(netMinorInUserCurrency(people[0], 'GBP', {})).toBe(600);
    });

    it('keeps unnamed off-app payees as separate rows per bill', () => {
        const people = run([
            {
                b: bill({ id: 'b1', title: 'Taxi', direction: 'i_owe_them', payee_contact_name: null }),
                p: [part('b1', { contact_name: 'You', is_self: true, amount_owed: 9 })],
            },
            {
                b: bill({ id: 'b2', title: 'Coffee', direction: 'i_owe_them', payee_contact_name: '  ' }),
                p: [part('b2', { contact_name: 'You', is_self: true, amount_owed: 3 })],
            },
        ]);

        expect(people).toHaveLength(2);
        expect(people.map((p) => p.key)).toEqual(['n:bill:b1', 'n:bill:b2']);
        expect(people.every((p) => personDisplayLabel(p) === 'Someone')).toBe(true);
    });
});

describe('computeNetByPerson — settled and cancelled exposure', () => {
    it('drops paid, declined and cancelled rows before netting', () => {
        const people = run([
            {
                b: bill({ id: 'b1', title: 'Dinner' }),
                p: [
                    part('b1', { user_id: 'dan-1', contact_name: 'Dan', amount_owed: 20, status: 'paid' }),
                    part('b1', { user_id: 'sara-1', contact_name: 'Sara', amount_owed: 5, status: 'declined' }),
                ],
            },
            { b: bill({ id: 'b2', title: 'Void', status: 'cancelled' }), p: [part('b2', { user_id: 'dan-1', contact_name: 'Dan', amount_owed: 99 })] },
        ]);

        expect(people).toEqual([]);
    });

    it('returns nothing without a signed-in user', () => {
        const { b, p } = owedToMe('b1', { userId: 'dan-1', name: 'Dan' }, 20);
        expect(computeNetByPerson([b], { b1: p }, undefined)).toEqual([]);
    });
});
