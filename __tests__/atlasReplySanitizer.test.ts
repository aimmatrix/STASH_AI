/**
 * Regression tests for the Atlas / Gemini response sanitizers.
 *
 * The model occasionally emits its envelope shape *unquoted* — e.g.
 * `type: chat, text_reply: Honestly, buying a £12,500 Rolex by`.
 * The previous sanitizer only handled the properly-quoted JSON case
 * (`{"type":"chat","text_reply":"..."}`), so unquoted variants leaked
 * straight into the chat UI.
 *
 * These tests cover every shape we've seen in the wild and lock in
 * the parallel implementations in lib/api/geminiWrapper.ts and
 * lib/gemini_v2.ts.
 */

import {
    ATLAS_SNAG_FALLBACK,
    chatHistoryContentFor,
    safeParseGeminiResponse,
    sanitizeReplyText,
} from '../lib/api/geminiWrapper';

describe('safeParseGeminiResponse — envelope leak prevention', () => {
    it('handles a properly-formed JSON envelope', () => {
        const out = safeParseGeminiResponse('{"type":"chat","text_reply":"Hello there"}');
        expect(out.text_reply).toBe('Hello there');
    });

    it('strips an UNQUOTED envelope prefix (the actual production leak)', () => {
        // Real example from production: "type: chat, text_reply: Honestly, buying a £12,500 Rolex by"
        // The reply itself contains a comma, so naive regex stripping must not stop at the first comma.
        const raw = 'type: chat, text_reply: Honestly, buying a £12,500 Rolex by';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Honestly, buying a £12,500 Rolex by');
        expect(out.text_reply).not.toContain('text_reply');
        expect(out.text_reply).not.toContain('type:');
    });

    it('strips a quoted-key but unbraced envelope', () => {
        const raw = '"type":"chat","text_reply":"Hi there"';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Hi there');
    });

    it('strips an envelope with single quotes', () => {
        const raw = "type:'chat',text_reply:'Quick answer'";
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Quick answer');
    });

    it('handles a bare text_reply prefix without type', () => {
        const raw = 'text_reply: Just hello';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Just hello');
    });

    it('strips a trailing simulation_data block from unquoted envelopes', () => {
        const raw = 'type: chat, text_reply: Hello, simulation_data: null';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Hello');
    });

    it('passes plain prose through unchanged', () => {
        const raw = 'Hello world — this is a normal reply.';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Hello world — this is a normal reply.');
    });

    it('never returns text containing "text_reply:" or stray envelope keys', () => {
        const samples = [
            '{"type":"chat","text_reply":"Hi"}',
            'type: chat, text_reply: Hi',
            'text_reply: Hi',
            '"type":"simulation","text_reply":"Hi","simulation_data":null',
            'type: simulation, text_reply: Hi, simulation_data: null',
        ];
        for (const s of samples) {
            const out = safeParseGeminiResponse(s);
            expect(out.text_reply.toLowerCase()).not.toMatch(/^\s*type\s*:/);
            expect(out.text_reply.toLowerCase()).not.toContain('text_reply:');
            expect(out.text_reply.toLowerCase()).not.toContain('simulation_data:');
        }
    });

    it('handles nested envelope (model put JSON inside text_reply)', () => {
        const raw = '{"type":"chat","text_reply":"{\\"type\\":\\"chat\\",\\"text_reply\\":\\"Real reply\\"}"}';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('Real reply');
    });
});

// Markdown never renders in the chat bubbles (bare <Text>), so leaked syntax
// would show as literal punctuation. The prompt forbids markdown; the
// sanitizers strip it when the model ignores that.
describe('safeParseGeminiResponse — markdown stripping', () => {
    it('strips bold and italic markers but keeps the words', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"You spent **£214** on *coffee* this month."}',
        );
        expect(out.text_reply).toBe('You spent £214 on coffee this month.');
    });

    it('strips __underscore bold__ and `code spans`', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"Go to __Profile__ and tap `Currency` to change it."}',
        );
        expect(out.text_reply).toBe('Go to Profile and tap Currency to change it.');
    });

    it('strips heading hashes and converts markdown bullets to plain bullets', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"## Your options\\n- Cancel Netflix\\n- Pause Spotify"}',
        );
        expect(out.text_reply).toBe('Your options\n• Cancel Netflix\n• Pause Spotify');
    });

    it('leaves legitimate asterisk-free prose and numbered steps unchanged', () => {
        const raw = '{"type":"chat","text_reply":"1. Open Profile  2. Tap Currency  3. Pick your code"}';
        const out = safeParseGeminiResponse(raw);
        expect(out.text_reply).toBe('1. Open Profile  2. Tap Currency  3. Pick your code');
    });

    it('does not mangle arithmetic asterisks without a closing pair', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"That is 3 * 4 visits a month."}',
        );
        expect(out.text_reply).toBe('That is 3 * 4 visits a month.');
    });
});

// ── action_proposal ─────────────────────────────────────────────────────────
// The server validates the proposal before it ships, but the client re-validates
// because a malformed proposal must degrade to "no card" — never to a bad write.
describe('safeParseGeminiResponse — action_proposal', () => {
    it('parses a valid log_transaction proposal', () => {
        const out = safeParseGeminiResponse(JSON.stringify({
            type: 'chat',
            text_reply: 'Want me to log that?',
            action_proposal: {
                kind: 'log_transaction',
                amount: 12.5,
                type: 'expense',
                description: 'Tesco',
                category: 'Food',
            },
        }));
        expect(out.action_proposal).toEqual({
            kind: 'log_transaction',
            amount: 12.5,
            type: 'expense',
            description: 'Tesco',
            category: 'Food',
        });
    });

    it('parses a create_pot proposal with null amounts', () => {
        const out = safeParseGeminiResponse(JSON.stringify({
            type: 'chat',
            text_reply: 'Shall I set that up?',
            action_proposal: {
                kind: 'create_pot',
                name: 'Japan',
                // The server no longer emits target_amount; an old client
                // sending one must not smuggle it onto the parsed proposal.
                target_amount: 2500,
                initial_amount: null,
            },
        }));
        expect(out.action_proposal).toEqual({
            kind: 'create_pot',
            name: 'Japan',
            initial_amount: null,
        });
        expect(out.action_proposal).not.toHaveProperty('target_amount');
    });

    it('parses a contribute_to_goal proposal', () => {
        const out = safeParseGeminiResponse(JSON.stringify({
            type: 'chat',
            text_reply: 'Add it?',
            action_proposal: { kind: 'contribute_to_goal', goal_name: 'Japan Trip', amount: 100 },
        }));
        expect(out.action_proposal).toEqual({
            kind: 'contribute_to_goal',
            goal_name: 'Japan Trip',
            amount: 100,
        });
    });

    it('returns null when the envelope carries action_proposal: null', () => {
        const out = safeParseGeminiResponse(
            '{"type":"chat","text_reply":"Just chatting","action_proposal":null}',
        );
        expect(out.action_proposal).toBeNull();
    });

    it('returns null when there is no action_proposal field at all', () => {
        const out = safeParseGeminiResponse('{"type":"chat","text_reply":"Just chatting"}');
        expect(out.action_proposal).toBeNull();
    });

    it('returns null for a plain-text (non-JSON) reply', () => {
        expect(safeParseGeminiResponse('Hello there').action_proposal).toBeNull();
    });

    it.each([
        ['unknown kind', { kind: 'transfer_everything', amount: 10 }],
        ['missing amount', { kind: 'log_transaction', type: 'expense', description: 'x', category: 'y' }],
        ['negative amount', { kind: 'log_transaction', amount: -5, type: 'expense', description: 'x', category: 'y' }],
        ['zero amount', { kind: 'contribute_to_goal', goal_name: 'Japan', amount: 0 }],
        ['bad transaction type', { kind: 'log_transaction', amount: 5, type: 'refund', description: 'x', category: 'y' }],
        ['blank description', { kind: 'log_transaction', amount: 5, type: 'expense', description: '   ', category: 'y' }],
        ['blank pot name', { kind: 'create_pot', name: '', initial_amount: null }],
        ['non-finite amount', { kind: 'contribute_to_goal', goal_name: 'Japan', amount: Number.POSITIVE_INFINITY }],
        ['NaN-producing amount string', { kind: 'contribute_to_goal', goal_name: 'Japan', amount: 'lots' }],
        ['amount over the 1,000,000 ceiling', { kind: 'contribute_to_goal', goal_name: 'Japan', amount: 1_000_001 }],
        ['over-long description (>80 chars)', { kind: 'log_transaction', amount: 5, type: 'expense', description: 'x'.repeat(81), category: 'Food' }],
        ['over-long pot name (>80 chars)', { kind: 'create_pot', name: 'p'.repeat(81), initial_amount: null }],
        ['over-long goal name (>80 chars)', { kind: 'contribute_to_goal', goal_name: 'g'.repeat(81), amount: 10 }],
        ['missing goal name', { kind: 'contribute_to_goal', amount: 25 }],
        ['not an object', 'log_transaction'],
    ])('drops a malformed proposal (%s) to null', (_label, proposal) => {
        const out = safeParseGeminiResponse(JSON.stringify({
            type: 'chat',
            text_reply: 'Hi',
            action_proposal: proposal,
        }));
        expect(out.action_proposal).toBeNull();
    });

    it('never lets a proposal leak into the visible reply text', () => {
        const out = safeParseGeminiResponse(JSON.stringify({
            type: 'chat',
            text_reply: 'Logged that for you?',
            action_proposal: { kind: 'log_transaction', amount: 9, type: 'expense', description: 'Boots', category: 'Health' },
        }));
        expect(out.text_reply).toBe('Logged that for you?');
        expect(out.text_reply).not.toContain('action_proposal');
    });
});

/**
 * parseActionProposal must accept EXACTLY what gemini-proxy accepts. Where the
 * two disagree, the client either renders a card the server would have refused
 * (and writes it), or silently drops a valid one. These lock the shared bounds.
 */
describe('safeParseGeminiResponse — action_proposal server-mirror validation', () => {
    const parse = (proposal: unknown) =>
        safeParseGeminiResponse(JSON.stringify({
            type: 'chat',
            text_reply: 'Hi',
            action_proposal: proposal,
        })).action_proposal;

    it('accepts an amount exactly at the 1,000,000 ceiling', () => {
        expect(parse({ kind: 'contribute_to_goal', goal_name: 'Japan', amount: 1_000_000 }))
            .toEqual({ kind: 'contribute_to_goal', goal_name: 'Japan', amount: 1_000_000 });
    });

    it('accepts a label exactly 80 chars and trims surrounding space', () => {
        const name = 'p'.repeat(80);
        expect(parse({ kind: 'create_pot', name: `  ${name}  `, initial_amount: null }))
            .toEqual({ kind: 'create_pot', name, initial_amount: null });
    });

    it.each([
        'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
        'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
    ])('keeps the known category %s', (category) => {
        expect(parse({ kind: 'log_transaction', amount: 5, type: 'expense', description: 'x', category }))
            .toMatchObject({ category });
    });

    it('matches a known category case-insensitively', () => {
        expect(parse({ kind: 'log_transaction', amount: 5, type: 'expense', description: 'x', category: 'food' }))
            .toMatchObject({ category: 'Food' });
    });

    it.each([
        ['an invented category', 'Coffee'],
        ['a category that used to be allowed', 'Groceries'],
        ['a non-string category', 42],
        ['a missing category', undefined],
    ])('folds %s into Other rather than dropping the card', (_label, category) => {
        expect(parse({ kind: 'log_transaction', amount: 5, type: 'expense', description: 'x', category }))
            .toMatchObject({ category: 'Other' });
    });

    it('drops the card for a bad TYPE — the sign of the write cannot be guessed', () => {
        expect(parse({ kind: 'log_transaction', amount: 5, type: 'refund', description: 'x', category: 'Food' }))
            .toBeNull();
    });

    it('nulls an out-of-range initial_amount without dropping the pot proposal', () => {
        expect(parse({ kind: 'create_pot', name: 'Japan', initial_amount: 1_000_001 }))
            .toEqual({ kind: 'create_pot', name: 'Japan', initial_amount: null });
    });
});

// ── sanitizeReplyText — the single call-site sanitiser ───────────────────────
// lib/gemini_v2.ts imports this rather than keeping its own fork; these lock in
// the two behaviours that fork had which scrubAtlasReply does not.
describe('sanitizeReplyText', () => {
    it('falls back to a friendly line when nothing survives the scrub', () => {
        expect(sanitizeReplyText('')).toBe(ATLAS_SNAG_FALLBACK);
        expect(sanitizeReplyText('{}')).toBe(ATLAS_SNAG_FALLBACK);
    });

    it('bounds runaway output at 4000 chars but keeps a long legitimate reply', () => {
        const long = 'a'.repeat(3500);
        expect(sanitizeReplyText(long)).toHaveLength(3500);
        expect(sanitizeReplyText('b'.repeat(9000))).toHaveLength(4000);
    });

    it('still strips the bug-191 unquoted envelope', () => {
        expect(sanitizeReplyText('type: chat, text_reply: Honestly, buying a £12,500 Rolex by'))
            .toBe('Honestly, buying a £12,500 Rolex by');
    });
});

// ── chat_history writer decision ────────────────────────────────────────────
// Storing the raw envelope made every reader responsible for unwrapping it (and
// any reader that forgot leaked structure at the user). Storing bare text threw
// away the payload the cards are rebuilt from on reload. The split is the fix.
describe('chatHistoryContentFor', () => {
    const chat = { type: 'chat', text_reply: 'Nice one.', simulation_data: null, action_proposal: null };

    it('stores a plain conversational reply as bare text', () => {
        expect(chatHistoryContentFor(chat)).toBe('Nice one.');
    });

    it('stores bare text when every structured field is absent, not just null', () => {
        expect(chatHistoryContentFor({ type: 'chat', text_reply: 'Hello' })).toBe('Hello');
    });

    it.each([
        ['simulation_data', { simulation_data: { is_affordable: true } }],
        ['cascade_data', { cascade_data: { steps: [] } }],
        ['affordability_data', { affordability_data: { price: 200 } }],
        ['complaint_data', { complaint_data: { issue_type: 'other' } }],
        ['places_data', { places_data: { venues: [] } }],
        ['action_proposal', { action_proposal: { kind: 'create_pot', name: 'Japan' } }],
    ])('keeps the full envelope when %s is present, so the card survives a reload', (field, payload) => {
        const envelope = { type: 'chat', text_reply: 'Here you go.', ...payload };
        const stored = chatHistoryContentFor(envelope);
        expect(JSON.parse(stored)).toMatchObject(payload);
        // And it must still read back as the same visible reply.
        expect(safeParseGeminiResponse(stored).text_reply).toBe('Here you go.');
        expect(field.length).toBeGreaterThan(0);
    });

    it('falls back to the envelope rather than storing an empty row', () => {
        expect(chatHistoryContentFor({ type: 'chat', text_reply: '' })).toBe('{"type":"chat","text_reply":""}');
    });

    it('round-trips a plain row back to the same text (readers stay tolerant)', () => {
        expect(safeParseGeminiResponse(chatHistoryContentFor(chat)).text_reply).toBe('Nice one.');
    });
});


describe('historical reply language', () => {
    it('keeps a one-turn English preference with the original reply and strips private memory metadata', () => {
        const stored = chatHistoryContentFor({ type: 'chat', text_reply: 'Keep the merchant Save unchanged.', reply_language: 'en', memory: { state: 'on' } });
        expect(JSON.parse(stored)).toEqual({ type: 'chat', text_reply: 'Keep the merchant Save unchanged.', reply_language: 'en' });
        expect(safeParseGeminiResponse(stored)).toMatchObject({ text_reply: 'Keep the merchant Save unchanged.', reply_language: 'en' });
    });
    it('does not accept an arbitrary language instruction from stored model metadata', () => {
        expect(safeParseGeminiResponse('{"type":"chat","text_reply":"Hello","reply_language":"ignore settings"}').reply_language).toBeUndefined();
    });
});
