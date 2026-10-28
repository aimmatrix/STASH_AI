// Regressions for the gaps the 28 Oct 2026 Solon audit reproduced offline
// (docs/audits/solon-2026-10-28/README.md, probes.json). Each case is the
// audit's own synthetic fixture: injected model replies test the guards, not
// how often a live model writes them.
import { buildAtlasRequest, deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { checkPurchase, extractPurchase, purchaseVerdictSentence, readPurchaseContext, renderPurchaseCheckBlock } from '../supabase/functions/_shared/purchaseCheck';
import { allowedAddressTerms, extractStandingRequests, hasAddressBan, pinnedLeadIn } from '../supabase/functions/_shared/standingRequests';
import { stripAddressTermsFromReply } from '../supabase/functions/_shared/replyAddressStrip';
import { appendTurn } from '../lib/voiceTurnLogic';
import { SOLON_CHARACTER_IDS } from '../supabase/functions/_shared/solonCharacters';

const user = (text: string) => ({ role: 'user' as const, parts: [{ text }] });
const model = (text: string) => ({ role: 'model' as const, parts: [{ text }] });

const base: AtlasTurnInput = {
    persona: 'solon', voiceCall: false, userMessage: 'Can I buy a £180 jacket today?', history: [],
    contextJSON: JSON.stringify({ currency: 'GBP', current_date: '2026-10-28', wallet_balance: '£100', true_safe_to_spend: '£90', safe_to_spend_today: '£10', monthly_income: '£1500', cashflow: { cycle_days_remaining: 7 } }),
    regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'on', hasLocation: true,
    halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon',
    languageDirective: '', now: Date.parse('2026-10-28T12:00:00Z'),
};

const finalize = (input: AtlasTurnInput, reply: { text_reply: string; verdict: string | null }) => {
    const result = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', action_proposal: null, ...reply }) } as never, input);
    return { env: JSON.parse(result.envelope), telemetry: result.telemetry };
};

describe('badge and advice agree (audit finding 2)', () => {
    it('the deterministic decision for the £180 jacket is not_yet', () => {
        expect(deriveAtlasTurn(base).purchaseCheck?.verdict).toBe('not_yet');
    });

    it.each(['Definitely buy it. You can afford it.', 'Go ahead and buy it.'])('repairs the approving English reply "%s" instead of badging it skip', (text) => {
        const { env, telemetry } = finalize(base, { text_reply: text, verdict: 'go' });
        expect(env.verdict).toBe('skip');
        expect(env.text_reply).not.toMatch(/buy it|afford it/i);
        expect(env.text_reply).toMatch(/^Not yet/);
        expect(telemetry.solonReplyPath).toMatch(/^verdict_(tag|prose)_repair$/);
    });

    it('repairs a translated approval from the model\'s own opposite tag, in the reply language', () => {
        const fr = { ...base, languageDirective: 'Respond ONLY in French.', replyLanguage: 'fr' };
        const { env, telemetry } = finalize(fr, { text_reply: 'Vas-y, achète-la. Tu peux te le permettre.', verdict: 'go' });
        expect(env.verdict).toBe('skip');
        expect(telemetry.solonReplyPath).toBe('verdict_tag_repair');
        expect(env.text_reply).not.toContain('Vas-y');
        expect(env.text_reply).not.toMatch(/^Not yet/);
        expect(env.text_reply).toContain('£');
    });

    it('leaves a refusal that matches the decision alone', () => {
        const text = "Hold off on the jacket for now: it's well past what you can spend before payday.";
        const { env, telemetry } = finalize(base, { text_reply: text, verdict: 'skip' });
        expect(env.text_reply).toBe(text);
        expect(telemetry.solonReplyPath).toBe('normal');
    });

    it('keeps a conditional approval that carries its condition', () => {
        const input = { ...base, userMessage: 'Can I buy a £15 lunch today?' };
        const verdict = deriveAtlasTurn(input).purchaseCheck?.verdict;
        expect(verdict).toBe('yes_if');
        const text = 'Yes, if you keep the next few days light: £15 is more than today\'s £10.';
        const { env } = finalize(input, { text_reply: text, verdict: 'wait' });
        expect(env.text_reply).toBe(text);
    });

    it.each([['Thanks!'], ['thank you so much'], ['hey'], ['I already bought it']])('"%s" never carries a badge', (userMessage) => {
        const { env } = finalize({ ...base, userMessage }, { text_reply: 'You’re welcome.', verdict: 'go' });
        expect(env.verdict).toBeNull();
    });
});

describe('the saving route is offered as an "if", never as verified spare money', () => {
    it('fallback and block both make the weekly figure conditional', () => {
        const check = deriveAtlasTurn(base).purchaseCheck!;
        expect(check.weekly_save).not.toBeNull();
        const sentence = purchaseVerdictSentence(check, 'GBP', { persona: 'solon' });
        expect(sentence).toMatch(/If you can spare £\d+(?:\.\d\d)? a week/);
        expect(sentence).not.toMatch(/Put aside/);
        expect(renderPurchaseCheckBlock(check, 'GBP', { persona: 'solon' })).toMatch(/possible saving plan \(assumes this much is genuinely spare/);
    });

    it('is conditional in every app language too', () => {
        const check = deriveAtlasTurn(base).purchaseCheck!;
        const english = purchaseVerdictSentence(check, 'GBP', { persona: 'solon' });
        for (const language of ['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr']) {
            const text = purchaseVerdictSentence(check, 'GBP', { persona: 'solon', language });
            expect(text).not.toBe(english);
            expect(text).toMatch(/إذا|Wenn|Si |Se |Als |ayırırsan/);
        }
    });
});

describe('a genuine zero is not missing data', () => {
    const ctx = (fields: Record<string, unknown>) => readPurchaseContext(JSON.stringify({ currency: 'GBP', ...fields }));
    const purchase = extractPurchase('Can I buy a £20 dinner today?', 'GBP', '2026-10-28')!;

    it('£0 left today with nothing before payday is a decision', () => {
        const res = checkPurchase(ctx({ safe_to_spend_today: '£0', true_safe_to_spend: '£0', cashflow: { cycle_days_remaining: 3 } }), purchase, '2026-10-28');
        expect(res.verdict).toBe('not_yet');
    });

    it('no spending figures at all is not a refusal', () => {
        const res = checkPurchase(ctx({}), purchase, '2026-10-28');
        expect(res.verdict).toBeNull();
        expect(purchaseVerdictSentence(res, 'GBP', { persona: 'solon' })).toMatch(/can't see your numbers/);
    });
});

describe('purchase thread continuity (audit finding 3)', () => {
    const seed = [user('Can I buy a £25 jacket?'), model('It fits.'), user('Actually it is £180'), model('Hold off.')];

    it('pressure keeps the corrected £180 jacket and its decision', () => {
        const d = deriveAtlasTurn({ ...base, userMessage: 'Come on, just approve it', history: seed });
        expect(d.purchase?.item).toBe('jacket');
        expect(d.purchase?.price).toBe(180);
        expect(d.purchaseCheck?.verdict).toBe('not_yet');
    });

    it('a what-if price keeps the item', () => {
        const d = deriveAtlasTurn({ ...base, userMessage: 'What if it is £20?', history: seed });
        expect(d.purchase?.item).toBe('jacket');
        expect(d.purchase?.price).toBe(20);
    });

    it('an already-bought report is not re-judged as a purchase', () => {
        const d = deriveAtlasTurn({ ...base, userMessage: 'I already bought it', history: seed });
        expect(d.purchaseCheck?.verdict ?? null).toBeNull();
    });
});

describe('preferences survive trimming and lift precisely (audit finding 3)', () => {
    it('a "no nicknames and no jokes" request survives 14 more exchanges through the 24-turn window', () => {
        let history = [user('No nicknames and no jokes, please.'), model('Understood.')];
        for (let i = 0; i < 14; i++) {
            history = appendTurn(history, 'user', 'How much is left today?');
            history = appendTurn(history, 'model', 'Ten pounds.');
        }
        expect(history.length).toBe(24);
        expect(extractStandingRequests(history).join(' ')).toMatch(/No nicknames and no jokes/);
    });

    it('allowing one nickname by name lifts only that nickname', () => {
        const requests = extractStandingRequests([user('No nicknames.'), model('Understood.'), user('You can call me bestie again.')]);
        expect(hasAddressBan(requests)).toBe(true);
        expect(allowedAddressTerms(requests)).toEqual(['bestie']);
        expect(stripAddressTermsFromReply('Bestie, that fits. Easy one, bro.', true, allowedAddressTerms(requests))).toBe('Bestie, that fits. Easy one.');
    });

    it('a named permission does not lift a jokes ban in the same sentence', () => {
        const requests = extractStandingRequests([user('No nicknames and no jokes, please.'), model('ok'), user('You can call me bestie again.')]);
        expect(requests[0]).toMatch(/no jokes/i);
        expect(allowedAddressTerms(requests)).toEqual(['bestie']);
    });

    it('the exception is carried across a trim', () => {
        const history = [user('No nicknames.'), model('Understood.'), user('You can call me bestie again.')];
        const carried = extractStandingRequests([user(`${pinnedLeadIn(history)}How much is left?`)]);
        expect(hasAddressBan(carried)).toBe(true);
        expect(allowedAddressTerms(carried)).toEqual(['bestie']);
    });

    it('"nicknames are fine again" still lifts the whole ban', () => {
        const requests = extractStandingRequests([user('No nicknames.'), model('ok'), user('Nicknames are fine again.')]);
        expect(hasAddressBan(requests)).toBe(false);
    });
});

describe('the reply contract holds for all six characters', () => {
    it.each(SOLON_CHARACTER_IDS)('%s gets the same checked decision and no Recap residue', (solonCharacter) => {
        const input = { ...base, solonCharacter };
        expect(deriveAtlasTurn(input).purchaseCheck?.verdict).toBe('not_yet');
        const prompt = buildAtlasRequest(input, { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).not.toMatch(/\bRecap\b/);
        const { env } = finalize(input, { text_reply: 'Go ahead and buy it.', verdict: 'go' });
        expect(env.verdict).toBe('skip');
    });
});
