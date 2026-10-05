/**
 * parseActionProposal — the proposals v2 kinds (log_transactions,
 * set_category_budget, delete_transaction, edit_transaction) and the
 * currency-aware amount caps.
 *
 * The rule under test: anything that is not a complete, well-formed proposal
 * is null (no card), because the card is the only confirmation the user sees.
 * A card may never apply less, more, or something other than what it states.
 */
import {
    chatHistoryContentFor,
    envelopeHasStructure,
    parseActionProposal,
    PLAN_LABEL_MAX,
    proposalAmountCap,
    safeParseGeminiResponse,
} from '../lib/api/geminiWrapper';

const TXN_ID = '3f2b8c1e-9a4d-4e7f-8b21-0c5d6e7f8a90';

describe('currency-aware amount caps', () => {
    it('lets a naira wallet run to 100,000,000 and everything else to 1,000,000', () => {
        expect(proposalAmountCap('NGN')).toBe(100_000_000);
        expect(proposalAmountCap('ngn ')).toBe(100_000_000);
        expect(proposalAmountCap('GBP')).toBe(1_000_000);
        expect(proposalAmountCap(null)).toBe(1_000_000);
        expect(proposalAmountCap(undefined)).toBe(1_000_000);
    });

    it('applies the cap to a single log', () => {
        const log = { kind: 'log_transaction', amount: 250_000_000, type: 'expense', description: 'Rent', category: 'Housing' };
        expect(parseActionProposal(log, 'NGN')).toBeNull();
        expect(parseActionProposal({ ...log, amount: 2_500_000 }, 'NGN')).toEqual({ ...log, amount: 2_500_000 });
        // No currency, or any other currency: the strict cap.
        expect(parseActionProposal({ ...log, amount: 2_500_000 })).toBeNull();
        expect(parseActionProposal({ ...log, amount: 2_500_000 }, 'GBP')).toBeNull();
    });

    it('keeps the 1,000,000 cap on plan actions for every currency (the RPC refuses more)', () => {
        expect(parseActionProposal({ kind: 'update_budget', monthly_budget: 2_000_000 }, 'NGN')).toBeNull();
        expect(parseActionProposal({ kind: 'create_goal', name: 'Car', target_amount: 5_000_000, target_date: null }, 'NGN')).toBeNull();
        expect(parseActionProposal({ kind: 'create_pot', name: 'Rent', initial_amount: 5_000_000 }, 'NGN'))
            .toEqual({ kind: 'create_pot', name: 'Rent', initial_amount: null });
    });
});

describe('log_transactions', () => {
    const item = (over: Record<string, unknown> = {}) => ({ amount: 4.5, type: 'expense', description: 'Coffee', category: 'Food', ...over });

    it('accepts 2 to 8 valid rows and snaps unknown categories to Other', () => {
        const parsed = parseActionProposal({
            kind: 'log_transactions',
            items: [item(), item({ amount: '12', description: 'Bus', category: 'transport' }), item({ type: 'income', category: 'Wages' })],
        });
        expect(parsed).toEqual({
            kind: 'log_transactions',
            items: [
                { amount: 4.5, type: 'expense', description: 'Coffee', category: 'Food' },
                { amount: 12, type: 'expense', description: 'Bus', category: 'Transport' },
                { amount: 4.5, type: 'income', description: 'Coffee', category: 'Other' },
            ],
        });
        expect(parseActionProposal({ kind: 'log_transactions', items: Array.from({ length: 8 }, () => item()) })).not.toBeNull();
    });

    it('rejects fewer than 2 or more than 8 rows', () => {
        expect(parseActionProposal({ kind: 'log_transactions', items: [item()] })).toBeNull();
        expect(parseActionProposal({ kind: 'log_transactions', items: [] })).toBeNull();
        expect(parseActionProposal({ kind: 'log_transactions', items: Array.from({ length: 9 }, () => item()) })).toBeNull();
        expect(parseActionProposal({ kind: 'log_transactions', items: 'coffee, bus' })).toBeNull();
    });

    it('rejects the whole card when any one row is bad', () => {
        for (const bad of [
            item({ amount: 0 }),
            item({ amount: -3 }),
            item({ amount: 'lots' }),
            item({ type: 'transfer' }),
            item({ description: '   ' }),
            item({ description: 'x'.repeat(81) }),
            null,
            [4.5],
        ]) {
            expect(parseActionProposal({ kind: 'log_transactions', items: [item(), bad] })).toBeNull();
        }
    });

    it('caps every row by the wallet currency', () => {
        const big = item({ amount: 3_000_000 });
        expect(parseActionProposal({ kind: 'log_transactions', items: [item(), big] }, 'GBP')).toBeNull();
        expect(parseActionProposal({ kind: 'log_transactions', items: [item(), big] }, 'NGN')).not.toBeNull();
    });
});

describe('set_category_budget', () => {
    it('canonicalises the category and allows 0 (which clears it)', () => {
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'food', monthly_limit: 200 }))
            .toEqual({ kind: 'set_category_budget', category: 'Food', monthly_limit: 200 });
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'Transport', monthly_limit: 0 }))
            .toEqual({ kind: 'set_category_budget', category: 'Transport', monthly_limit: 0 });
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'Other', monthly_limit: '50' }))
            .toEqual({ kind: 'set_category_budget', category: 'Other', monthly_limit: 50 });
    });

    it('never budgets Savings', () => {
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'Savings', monthly_limit: 100 })).toBeNull();
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'savings', monthly_limit: 100 })).toBeNull();
    });

    it('rejects a label the canonicaliser can only place in Other', () => {
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'Zxqv', monthly_limit: 100 })).toBeNull();
    });

    it('rejects missing, negative or over-cap limits and an empty category', () => {
        for (const monthly_limit of [undefined, null, '', -1, Infinity, 1_000_001]) {
            expect(parseActionProposal({ kind: 'set_category_budget', category: 'Food', monthly_limit })).toBeNull();
        }
        expect(parseActionProposal({ kind: 'set_category_budget', category: 'Food', monthly_limit: 5_000_000 }, 'NGN')).not.toBeNull();
        expect(parseActionProposal({ kind: 'set_category_budget', category: ' ', monthly_limit: 10 })).toBeNull();
    });
});

describe('delete_transaction', () => {
    const del = { kind: 'delete_transaction', transaction_id: TXN_ID, description: 'Uber', amount: 14.2, date: '2026-09-20' };

    it('accepts a well-formed delete (id lower-cased, amount as a magnitude)', () => {
        expect(parseActionProposal(del)).toEqual(del);
        expect(parseActionProposal({ ...del, transaction_id: TXN_ID.toUpperCase(), amount: -14.2 })).toEqual(del);
    });

    it('rejects a non-uuid id, a bad date, a zero amount or a missing description', () => {
        for (const over of [
            { transaction_id: '42' },
            { transaction_id: `${TXN_ID}; drop table` },
            { transaction_id: null },
            { date: '2026-02-30' },
            { date: 'yesterday' },
            { date: undefined },
            { amount: 0 },
            { amount: 'fourteen' },
            { description: '' },
        ]) {
            expect(parseActionProposal({ ...del, ...over })).toBeNull();
        }
    });
});

describe('edit_transaction', () => {
    const edit = (changes: unknown) => ({ kind: 'edit_transaction', transaction_id: TXN_ID, description: 'Uber', amount: 14.2, changes });

    it('keeps only the fields that actually change', () => {
        expect(parseActionProposal(edit({ amount: 12, category: 'transport', description: 'Uber to work' }))).toEqual({
            kind: 'edit_transaction', transaction_id: TXN_ID, description: 'Uber', amount: 14.2,
            changes: { amount: 12, category: 'Transport', description: 'Uber to work' },
        });
        // Same amount (to the penny) and same name drop out; the category stays.
        expect(parseActionProposal(edit({ amount: 14.2, description: 'Uber', category: 'Transport' }))).toEqual({
            kind: 'edit_transaction', transaction_id: TXN_ID, description: 'Uber', amount: 14.2,
            changes: { category: 'Transport' },
        });
    });

    it('rejects an edit that would change nothing', () => {
        expect(parseActionProposal(edit({}))).toBeNull();
        expect(parseActionProposal(edit({ amount: 14.2, description: 'Uber' }))).toBeNull();
        expect(parseActionProposal(edit(null))).toBeNull();
        expect(parseActionProposal(edit([{ amount: 3 }]))).toBeNull();
    });

    it('rejects the card when any stated change is invalid, rather than applying part of it', () => {
        for (const changes of [
            { amount: 12, category: 'Groceries and stuff' },
            { amount: -5 },
            { amount: 0 },
            { category: 12 },
            { description: '' },
            { description: 'x'.repeat(81) },
        ]) {
            expect(parseActionProposal(edit(changes))).toBeNull();
        }
    });

    it('caps a new amount by the wallet currency', () => {
        expect(parseActionProposal(edit({ amount: 2_000_000 }), 'GBP')).toBeNull();
        expect(parseActionProposal(edit({ amount: 2_000_000 }), 'NGN')).not.toBeNull();
    });
});

describe('plan_day (a bigger day on the safe-to-spend number)', () => {
    // Mirrors the server's sanitiser (__tests__/atlasResponse.test.ts "plan_day sanitising"):
    // a card must read exactly what the server cleaned. The date WINDOW is the card's job
    // (it holds a fresh engine result), so there is no "not before today" rule here.
    const plan = (over: Record<string, unknown> = {}) => ({ kind: 'plan_day', date: '2026-09-24', amount: 15000, label: 'Night out', ...over });

    it('keeps a real date, a positive amount and a trimmed label', () => {
        expect(parseActionProposal(plan({ label: '  Night out  ' }), 'NGN'))
            .toEqual({ kind: 'plan_day', date: '2026-09-24', amount: 15000, label: 'Night out' });
        expect(parseActionProposal(plan({ amount: '15000', date: ' 2026-09-26 ' }), 'NGN'))
            .toEqual({ kind: 'plan_day', date: '2026-09-26', amount: 15000, label: 'Night out' });
    });

    it('rounds the amount to the currency and refuses one that rounds to nothing', () => {
        expect(parseActionProposal(plan({ amount: 30.456 }), 'GBP')).toMatchObject({ amount: 30.46 });
        expect(parseActionProposal(plan({ amount: 15000.6 }), 'NGN')).toMatchObject({ amount: 15001 });
        expect(parseActionProposal(plan({ amount: 12.3456 }), 'OMR')).toMatchObject({ amount: 12.346 });
        expect(parseActionProposal(plan({ amount: 0.4 }), 'NGN')).toBeNull();
        expect(parseActionProposal(plan({ amount: 0.004 }), 'GBP')).toBeNull();
    });

    it('drops a date that is not a real calendar day', () => {
        for (const date of ['2026-02-31', '2026-13-01', '2026-00-10', '2026-09-31', '24/09/2026', '2026-9-24', 'tonight', '', null, 20260924, undefined]) {
            expect(parseActionProposal(plan({ date }))).toBeNull();
        }
        expect(parseActionProposal(plan({ date: '2028-02-29' }))).not.toBeNull();
        expect(parseActionProposal(plan({ date: '2027-02-29' }))).toBeNull();
    });

    it('refuses a missing, zero, negative, non-numeric or over-cap amount', () => {
        for (const amount of [undefined, null, 0, -5, '', 'lots', Number.NaN, Infinity, {}, [30]]) {
            expect(parseActionProposal(plan({ amount }))).toBeNull();
        }
        expect(parseActionProposal(plan({ amount: 1_000_001 }), 'GBP')).toBeNull();
        expect(parseActionProposal(plan({ amount: 1_000_000 }), 'GBP')).not.toBeNull();
        expect(parseActionProposal(plan({ amount: 5_000_000 }), 'NGN')).not.toBeNull();
        expect(parseActionProposal(plan({ amount: 100_000_001 }), 'NGN')).toBeNull();
        // No currency: the strict cap.
        expect(parseActionProposal(plan({ amount: 5_000_000 }))).toBeNull();
    });

    it('uses the currency cap, not the 1,000,000 plan-RPC cap (it never goes through the RPC)', () => {
        expect(parseActionProposal(plan({ amount: 60_000_000 }), 'NGN')).toMatchObject({ kind: 'plan_day', amount: 60_000_000 });
    });

    it('gives an empty or missing label the generic one and caps a long one', () => {
        for (const label of [undefined, null, '', '   ', 42, '\n\t']) {
            expect(parseActionProposal(plan({ label }))).toMatchObject({ label: 'Bigger day' });
        }
        const long = parseActionProposal(plan({ label: `${'a'.repeat(59)} bcdef` })) as { label: string };
        expect(long.label.length).toBeLessThanOrEqual(PLAN_LABEL_MAX);
        expect(long.label).toBe('a'.repeat(59));
        expect(parseActionProposal(plan({ label: 'Night\nout\u0000  with   Sam' }))).toMatchObject({ label: 'Night out with Sam' });
        // Never splits a surrogate pair and never goes over the cap in UTF-16 units.
        const emoji = parseActionProposal(plan({ label: '🎉'.repeat(40) })) as { label: string };
        expect(emoji.label.length).toBeLessThanOrEqual(PLAN_LABEL_MAX);
        expect(emoji.label).toBe('🎉'.repeat(30));
    });

    it('survives the envelope that is stored for a reload', () => {
        const envelope = { type: 'chat', text_reply: 'Go enjoy it.', action_proposal: plan() };
        expect(envelopeHasStructure(envelope)).toBe(true);
        expect(safeParseGeminiResponse(chatHistoryContentFor(envelope)).action_proposal)
            .toEqual({ kind: 'plan_day', date: '2026-09-24', amount: 15000, label: 'Night out' });
    });
});

describe('unknown kinds', () => {
    it('drops anything the client does not know, including the internal set_balance', () => {
        for (const kind of ['set_balance', 'transfer', 'delete_all', '', undefined]) {
            expect(parseActionProposal({ kind, target_balance: 100 })).toBeNull();
        }
        expect(parseActionProposal([{ kind: 'log_transaction' }])).toBeNull();
        expect(parseActionProposal('log_transaction')).toBeNull();
    });
});

describe('affordability_result on the stored envelope', () => {
    const result = {
        version: 1, verdict: 'yes', currency: 'GBP', item: 'trainers', price: 60, per: 'once',
        split_ways: null, your_share: null, window: 'today', window_days: 1, window_budget: 80,
        left_after: 20, per_day_after: 18.5, ceiling: 150, next_money_date: '2026-09-30',
        wait_until: null, daily_impact: null, yearly_cost: null, reason_code: 'fits_today',
    };

    it('a valid result makes the reply persist as an envelope, so the card survives a reload', () => {
        const envelope = { type: 'chat', text_reply: 'Yes, go for it.', affordability_result: result };
        expect(envelopeHasStructure(envelope)).toBe(true);
        const stored = chatHistoryContentFor(envelope);
        expect(safeParseGeminiResponse(stored).affordability_result).toEqual(result);
    });

    it('a malformed result persists as plain text and parses to null', () => {
        const envelope = { type: 'chat', text_reply: 'Yes, go for it.', affordability_result: { ...result, verdict: 'maybe' } };
        expect(envelopeHasStructure(envelope)).toBe(false);
        expect(chatHistoryContentFor(envelope)).toBe('Yes, go for it.');
        expect(safeParseGeminiResponse(JSON.stringify(envelope)).affordability_result).toBeNull();
    });
});
