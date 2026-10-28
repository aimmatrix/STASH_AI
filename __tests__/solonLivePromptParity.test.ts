/**
 * Prompt wording that deployed gemini-proxy v197 serves and this branch had
 * dropped (docs/audits/solon-2026-10-28/followup/reconciliation.md). It came
 * from fix/solon-responses-v2 (9ad90c84, 5f21e49b, cc78656d, 14 Oct) and was
 * live from at least v192. Removing it changes what users get today, so it
 * needs a deliberate decision, not a silent rewrite.
 */
import { buildSolonSystemPrompt, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { SOLON_CHARACTER_IDS, solonConditionalFocus } from '../supabase/functions/_shared/solonCharacters';

const CONTEXT = { currency: 'GBP', safe_to_spend_today: 40, daily_allowance: 40, true_safe_to_spend: 70, cashflow: { cycle_days_remaining: 7 } };
const base: AtlasTurnInput = {
    persona: 'solon',
    voiceCall: false,
    userMessage: '',
    history: [
        { role: 'user', parts: [{ text: 'Can I buy a £5 coffee?' }] },
        { role: 'model', parts: [{ text: 'Yes, £5 fits.' }] },
    ],
    contextJSON: JSON.stringify(CONTEXT),
    regionCode: 'GB',
    currencySymbol: '£',
    currencyCode: 'GBP',
    affordabilityEnabled: true,
} as AtlasTurnInput;

describe('live v197 prompt wording kept on the branch', () => {
    it('a thank-you leaves out money reminders and self-naming', () => {
        const focus = buildSolonSystemPrompt({ ...base, userMessage: 'thanks' }).split('CURRENT TURN:')[1] ?? '';
        expect(focus).toContain('This is a thank-you.');
        expect(focus).toContain('Leave out any instruction, reminder or sign-off about money, payday or the plan, and do not name yourself.');
    });

    it.each(SOLON_CHARACTER_IDS)('the conditional handoff for %s keeps the way through, the figure budget and the idiom ban', (character) => {
        const text = solonConditionalFocus(character);
        expect(text).toContain('Avoid the shared "You can, but only if you are ready/happy/prepared" formula');
        expect(text).toContain('When the check gives a date it fits or a cheaper price, offer that as the way through.');
        expect(text).toContain("Size the drop in words (the check sizes it) rather than adding today's allowance, the total left or a day count");
        expect(text).toContain('avoid the worn idioms "squeeze" and "tighten your belt"');
    });
});
