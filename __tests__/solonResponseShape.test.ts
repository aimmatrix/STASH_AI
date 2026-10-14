/**
 * 14 Oct 2026 response-quality pass: the conditional-purchase handoff budgets figures
 * and says what the cost is (without quoting the formula it wants avoided), the thank-you line forbids reminders and self-naming, and a
 * thank-you or greeting the model cannot answer gets a short in-character line
 * instead of an error bubble.
 */
import { buildSolonSystemPrompt, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { smallTalkFallbackEnvelope, purchaseFallbackEnvelope } from '../supabase/functions/_shared/atlasResponse';
import { SOLON_CHARACTER_IDS, solonConditionalFocus, type SolonCharacter } from '../supabase/functions/_shared/solonCharacters';

const CONTEXT = {
    currency: 'GBP', safe_to_spend_today: 16, true_safe_to_spend: 110, daily_allowance: 16,
    monthly_income: 1750, spent_this_month: 1160, next_payday: '2026-10-23', cashflow: { cycle_days_remaining: 9 },
};
const base: AtlasTurnInput = {
    persona: 'solon',
    voiceCall: false,
    userMessage: '',
    history: [],
    contextJSON: JSON.stringify(CONTEXT),
    regionCode: 'GB',
    currencySymbol: '£',
    currencyCode: 'GBP',
    affordabilityEnabled: true,
    nearbyMode: 'no_location',
    hasLocation: false,
    halalOnly: false,
    roastMode: false,
    shoppingListAttached: false,
    coachIntensity: 'balanced',
    solonCharacter: 'solon',
    languageDirective: '',
    now: Date.parse('2026-10-14T12:00:00Z'),
};
const CHARACTERS: readonly SolonCharacter[] = SOLON_CHARACTER_IDS;

describe('conditional purchase handoff', () => {
    it.each(CHARACTERS)('%s: keeps the baseline avoid-sentence and adds the figure budget and idiom ban', (c) => {
        const text = solonConditionalFocus(c);
        // The avoid-sentence is load-bearing: dropping it brought the formula back in 5 of 7 dev replies.
        expect(text).toMatch(/Avoid the shared "You can, but only if you are ready\/happy\/prepared" formula/);
        expect(text).toMatch(/Use at most two deciding figures/);
        expect(text).toMatch(/When the check gives a date it fits or a cheaper price, offer that as the way through/);
        expect(text).toMatch(/Size the drop in words/);
        expect(text).toMatch(/avoid the worn idioms "squeeze" and "tighten your belt"/);
        expect(text).toMatch(/Keep the condition attached to any recommendation/);
    });

    it('never asks for a verdict-first order (dev run 1 turned that into "Only if you are ready" openers)', () => {
        for (const c of CHARACTERS) expect(solonConditionalFocus(c)).not.toMatch(/call comes first|bare yes|lead with (?:the|your) call/i);
    });

    it('gives each voice its own lens', () => {
        const lenses = CHARACTERS.map((c) => solonConditionalFocus(c).split(' Keep the condition')[0]);
        expect(new Set(lenses).size).toBe(CHARACTERS.length);
    });

    it('reaches the prompt of a conditional turn and no other', () => {
        const conditional = buildSolonSystemPrompt({ ...base, solonCharacter: 'african_mum', userMessage: 'Should I buy a £46 theatre ticket for tonight?' });
        expect(conditional).toContain('CURRENT TURN: This is a conditional purchase decision.');
        const easyYes = buildSolonSystemPrompt({ ...base, solonCharacter: 'african_mum', userMessage: 'Can I afford a £6 sandwich?' });
        expect(easyYes).not.toContain('This is a conditional purchase decision.');
    });
});

describe('thank-you turn', () => {
    it('bans reminders and self-naming', () => {
        const prompt = buildSolonSystemPrompt({ ...base, solonCharacter: 'african_mum', userMessage: "thanks, that's really helpful" });
        expect(prompt).toMatch(/This is a thank-you\./);
        expect(prompt).toMatch(/Leave out any instruction, reminder or sign-off about money, payday or the plan, and do not name yourself\./);
    });
});

describe('smallTalkFallbackEnvelope', () => {
    const reply = (over: Partial<AtlasTurnInput>) => {
        const raw = smallTalkFallbackEnvelope({ ...base, ...over });
        return raw == null ? null : JSON.parse(raw);
    };

    it.each(CHARACTERS)('%s: a thank-you gets one short line, verdict null, no proposal', (c) => {
        const env = reply({ solonCharacter: c, userMessage: 'thanks, that helps' });
        expect(env).not.toBeNull();
        expect(env.type).toBe('chat');
        expect(env.verdict).toBeNull();
        expect(env.action_proposal).toBeNull();
        expect(typeof env.text_reply).toBe('string');
        expect(env.text_reply.length).toBeGreaterThan(2);
        expect(env.text_reply.length).toBeLessThan(80);
    });

    it.each(CHARACTERS)('%s: a greeting gets a greeting', (c) => {
        const env = reply({ solonCharacter: c, userMessage: 'hey' });
        expect(env?.text_reply).toMatch(/\?|!|\.$/);
        expect(env?.verdict).toBeNull();
    });

    it('keeps every line free of terms of address, emoji and money', () => {
        for (const c of CHARACTERS) {
            for (const userMessage of ['thanks', 'thank you', 'cheers mate', 'ok thanks, that helps', 'hi', 'hello!', 'good morning']) {
                const env = reply({ solonCharacter: c, userMessage });
                expect(env?.text_reply).not.toMatch(/\b(my child|this child|beta|bestie|my friend|young one|bro|man|dear)\b/i);
                expect(env?.text_reply).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
                expect(env?.text_reply).not.toMatch(/[£$€\d]/);
            }
        }
    });

    it('is stable for one message and varies across messages', () => {
        const a = reply({ solonCharacter: 'solon', userMessage: 'thanks' })!.text_reply;
        expect(reply({ solonCharacter: 'solon', userMessage: 'thanks' })!.text_reply).toBe(a);
        const seen = new Set(['thanks', 'thank you', 'thx', 'cheers', 'ty', 'thanks so much', 'thanks a lot'].map((m) => reply({ solonCharacter: 'solon', userMessage: m })!.text_reply));
        expect(seen.size).toBeGreaterThan(1);
    });

    it('answers nothing it should not', () => {
        expect(reply({ userMessage: 'Should I buy a £46 theatre ticket for tonight?' })).toBeNull();
        expect(reply({ userMessage: 'thanks, how much is left?' })).toBeNull();
        expect(reply({ userMessage: 'I already bought the £90 trainers yesterday, whatever' })).toBeNull();
        expect(reply({ persona: 'atlas', userMessage: 'thanks' })).toBeNull();
        expect(reply({ userMessage: 'gracias', languageDirective: 'Reply in Spanish.' })).toBeNull();
        expect(reply({ userMessage: 'thanks', languageDirective: 'Reply in Spanish.' })).toBeNull();
    });

    it('does not replace the purchase fallback', () => {
        const ask = { ...base, userMessage: 'Can I afford a £30 takeaway tonight?' };
        expect(purchaseFallbackEnvelope(ask)).not.toBeNull();
        expect(smallTalkFallbackEnvelope(ask)).toBeNull();
    });
});
