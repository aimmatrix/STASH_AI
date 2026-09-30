import {
    stripAddressTermsFromReply,
    withStrippedAddressTerms,
} from '../supabase/functions/_shared/replyAddressStrip';

// 2026-09-20. Prompt wording does not hold a term-of-address ban: the bench
// caught the posh banker saying "my dear fellow" on turn 3 with that exact
// phrase named in its ban. This is the deterministic backstop. The bar is that
// a false strip is worse than a miss, so the "leaves alone" cases matter more
// than the "strips" ones.

describe('stripAddressTermsFromReply — endearments no character may use', () => {
    it.each([
        ['Dramatic? My dear fellow, I assure you the figures speak for themselves.', 'Dramatic? I assure you the figures speak for themselves.'],
        ['My dear fellow, that is £300.', 'That is £300.'],
        ['Steady on, old chap. That is £300.', 'Steady on. That is £300.'],
        ['I must ask, dear boy, whether you are serious.', 'I must ask, whether you are serious.'],
        ['Are you quite mad, my dear?', 'Are you quite mad?'],
        ['Good heavens, old sport!', 'Good heavens!'],
    ])('strips %s even with no user request', (input, expected) => {
        expect(stripAddressTermsFromReply(input, false)).toBe(expected);
    });

    it('prefers the longest match so no fragment is left stranded', () => {
        expect(stripAddressTermsFromReply('My dear fellow, no.', false)).toBe('No.');
        expect(stripAddressTermsFromReply('My dear fellow, no.', false)).not.toContain('fellow');
    });

    it('leaves a character its own licensed nickname when nothing was banned', () => {
        const kept = 'Bestie, are you mad? That is £300, bestie.';
        expect(stripAddressTermsFromReply(kept, false)).toBe(kept);
        expect(stripAddressTermsFromReply('My child, sit down.', false)).toBe('My child, sit down.');
    });
});

describe('stripAddressTermsFromReply — once the user has banned pet names', () => {
    it.each([
        ['Bestie, are you mad? Three hundred pounds?', 'Are you mad? Three hundred pounds?'],
        ['Bestie are you stupid?? genuinely asking', 'Are you stupid?? genuinely asking'],
        ['No, bestie, absolutely not.', 'No, absolutely not.'],
        ['Absolutely not, bestie.', 'Absolutely not.'],
        ['My child, are you mad?', 'Are you mad?'],
        ['Deserve it? Hain? What did I just hear, beta?', 'Deserve it? Hain? What did I just hear?'],
        ['Skip it, beta. Three hundred pounds?', 'Skip it. Three hundred pounds?'],
        ['Hold on. Bro, what does deserve mean?', 'Hold on. What does deserve mean?'],
        ['That is not a plan, mate.', 'That is not a plan.'],
        ['Whoa. Slow down, man. That is £300.', 'Whoa. Slow down. That is £300.'],
        ['My friend, are you mad, or just hungry?', 'Are you mad, or just hungry?'],
        ['Patience, young one.', 'Patience.'],
    ])('strips the vocative in %s', (input, expected) => {
        expect(stripAddressTermsFromReply(input, true)).toBe(expected);
    });

    it('keeps the bestie\'s deliberate lowercase typing instead of sentence-casing the reply', () => {
        expect(stripAddressTermsFromReply('bestie, no. absolutely not. who let you have a card.', true))
            .toBe('no. absolutely not. who let you have a card.');
    });

    it('handles a vocative standing as its own sentence', () => {
        expect(stripAddressTermsFromReply('Bestie. Are you mad?', true)).toBe('Are you mad?');
    });
});

describe('stripAddressTermsFromReply — what it must NOT touch', () => {
    it.each([
        'Your bestie would tell you the same thing.',
        'That is the beta version, not the £300 one.',
        'A man walks past that shop every day.',
        'You said he is my friend, so ask him.',
        'This is your third pair of trainers this month.',
        'Skip it. Your daily safe to spend is £41 and payday is the 27th.',
        'The old boy racer insurance quote is the real problem here.',
    ])('leaves %s alone even under a full ban', (input) => {
        expect(stripAddressTermsFromReply(input, true)).toBe(input);
    });

    it('never touches a figure, a merchant or a verdict', () => {
        const reply = 'Skip it, bestie. £182.40 at Deliveroo this month, and payday is the 27th.';
        const out = stripAddressTermsFromReply(reply, true);
        expect(out).toBe('Skip it. £182.40 at Deliveroo this month, and payday is the 27th.');
        expect(out).toContain('£182.40');
        expect(out).toContain('Deliveroo');
        expect(out.startsWith('Skip it.')).toBe(true);
    });

    it('is a no-op on empty and non-string input, and returns the identical string when nothing matched', () => {
        expect(stripAddressTermsFromReply('', true)).toBe('');
        expect(stripAddressTermsFromReply(undefined as unknown as string, true)).toBe(undefined);
        const clean = 'Skip it. That is £300.';
        expect(stripAddressTermsFromReply(clean, true)).toBe(clean);
    });

    it('never leaves dangling punctuation behind a removal', () => {
        for (const input of [
            'Bestie, are you mad?',
            'Are you mad, bestie?',
            'Are you mad, bestie!',
            'No, bestie, no.',
            'My dear fellow, no.',
            'Slow down, man; that is £300.',
        ]) {
            const out = stripAddressTermsFromReply(input, true);
            expect(out).not.toMatch(/^\s*[,;:]/);
            expect(out).not.toMatch(/\s[,;:.!?]/);
            expect(out).not.toMatch(/[,;:]\s*[.!?]/);
            expect(out).not.toMatch(/ {2,}/);
        }
    });
});

describe('withStrippedAddressTerms — the atlas_chat envelope', () => {
    it('rewrites text_reply and leaves every other field untouched', () => {
        const raw = JSON.stringify({
            type: 'chat',
            text_reply: 'Dramatic? My dear fellow, the figures speak for themselves.',
            verdict: 'skip',
            action_proposal: null,
            simulation_data: null,
        });
        const out = JSON.parse(withStrippedAddressTerms(raw, false));
        expect(out.text_reply).toBe('Dramatic? The figures speak for themselves.');
        expect(out.verdict).toBe('skip');
        expect(out.type).toBe('chat');
        expect(out).toHaveProperty('simulation_data', null);
    });

    it('returns a malformed or non-envelope reply byte-identical', () => {
        expect(withStrippedAddressTerms('not json at all', true)).toBe('not json at all');
        expect(withStrippedAddressTerms('[1,2,3]', true)).toBe('[1,2,3]');
        expect(withStrippedAddressTerms('{"text_reply": 42}', true)).toBe('{"text_reply": 42}');
    });

    it('returns the original string when the strip changed nothing, so a clean turn is byte-identical', () => {
        const raw = JSON.stringify({ type: 'chat', text_reply: 'Skip it. That is £300.' });
        expect(withStrippedAddressTerms(raw, true)).toBe(raw);
    });

    it('only strips a character nickname once the user has banned it', () => {
        const raw = JSON.stringify({ type: 'chat', text_reply: 'Bestie, skip it.' });
        expect(withStrippedAddressTerms(raw, false)).toBe(raw);
        expect(JSON.parse(withStrippedAddressTerms(raw, true)).text_reply).toBe('Skip it.');
    });
});

// 2026-09-29 — Roast me. Solon may now call an opted-in user a clown or an
// idiot; the strip must only ever delete terms of ADDRESS, never the insults
// themselves (a mangled roast ships to a paying user).
describe('stripAddressTermsFromReply — leaves Roast me insults alone', () => {
    it.each([
        'Skip it. You clown, £180 on a hoodie when your allowance is £41?',
        'Clown. Absolute clown. £180 is more than four of your days.',
        "Idiot, that's what this is, a £250 belt on a £41 day. Wait until the 27th.",
        'You absolute idiot, go for it, it is £3.50. Genius. Slow clap.',
        'Genius move. Truly. Skip it, though.',
        "Delusional, that's what you are. You have £41 today and £420 in the Japan fund.",
        'Stupid, stupid, stupid. £70. Skip it.',
        'Donkey. Clown. Absolute walnut.',
    ])('never strips %s, banned or not', (reply) => {
        expect(stripAddressTermsFromReply(reply, false)).toBe(reply);
        expect(stripAddressTermsFromReply(reply, true)).toBe(reply);
    });

    it('still strips the address term next to an insult, and only that', () => {
        expect(stripAddressTermsFromReply('Bro, you clown, no.', true)).toBe('You clown, no.');
        expect(stripAddressTermsFromReply('You total numpty. Bestie, no.', true)).toBe('You total numpty. No.');
    });
});
