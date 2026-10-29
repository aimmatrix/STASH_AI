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

// Audit finding 4: Solon answered "Log £12 for lunch" with "ask Atlas". Solon text
// chat now shares Atlas's validated cards on a build that declared it renders them.
describe('Solon helps in the current conversation (audit finding 4)', () => {
    // What this branch's build declares on a Solon text turn (lib/gemini_v2.ts clientCapsFor, memory caps aside).
    const SOLON_TEXT_CAPS = [
        'envelope.v1', 'type.chat', 'type.simulation', 'type.cascade', 'type.affordability', 'type.complaint', 'places.v1', 'verdict.v1',
        'proposal.log_transaction', 'proposal.create_pot', 'proposal.contribute_to_goal', 'proposal.update_budget', 'proposal.create_goal',
        'proposal.shopping_list', 'proposal.log_transactions', 'proposal.delete_transaction', 'proposal.edit_transaction',
        'proposal.set_category_budget', 'proposal.plan_day', 'proposal.add_planned_bill', 'affordability_result.v1',
        'proposal.solon.v1',
    ];
    const text = (userMessage: string, extra: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({ ...base, userMessage, clientCaps: SOLON_TEXT_CAPS, ...extra });

    it('offers the everyday cards on text chat, and only those', () => {
        const d = deriveAtlasTurn(text('Log £12 for lunch'));
        expect(d.allowedKinds).toEqual(expect.arrayContaining(['log_transaction', 'log_transactions', 'create_goal', 'create_pot', 'contribute_to_goal', 'plan_day']));
        for (const kind of ['delete_transaction', 'edit_transaction', 'update_budget', 'set_category_budget', 'shopping_list', 'add_planned_bill']) {
            expect(d.allowedKinds).not.toContain(kind);
        }
    });

    it('no card on a voice call, and none for a build whose caps are only inferred', () => {
        expect(deriveAtlasTurn(text('Log £12 for lunch', { voiceCall: true })).allowedKinds).toEqual([]);
        expect(deriveAtlasTurn({ ...base, userMessage: 'Log £12 for lunch' }).allowedKinds).toEqual([]);
    });

    it('the prompt carries the card rules and schema, and no handoff to Atlas', () => {
        const prompt = buildAtlasRequest(text('Log £12 for lunch'), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).toContain('You CAN propose ONE action per reply by filling action_proposal');
        expect(prompt).toContain('"kind":"log_transaction"');
        expect(prompt).toContain('"action_proposal": null | { "kind": "<one kind from ACTIONS>"');
        expect(prompt).not.toMatch(/That's an Atlas question|point them to Atlas in the Chat tab for the card|flip over and ask/);
    });

    it('keeps a valid log card, and never lets the reply say it is already done', () => {
        const input = text('Log £12 for lunch');
        const result = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: "Done, I've logged £12 for lunch.", verdict: null, action_proposal: { kind: 'log_transaction', amount: 12, type: 'expense', description: 'Lunch', category: 'Food' } }) } as never, input);
        const env = JSON.parse(result.envelope);
        expect(env.action_proposal).toMatchObject({ kind: 'log_transaction', amount: 12, type: 'expense', category: 'Food' });
        expect(env.text_reply).not.toMatch(/I've logged|^Done/i);
        expect(env.verdict).toBeNull();
    });

    it('drops a card kind Solon may not propose and says how to do it by hand', () => {
        const input = text('Delete the cinema one');
        const result = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: "I've deleted it.", verdict: null, action_proposal: { kind: 'delete_transaction', id: 'x', description: 'Cinema', amount: 12, date: '2026-10-27' } }) } as never, input);
        const env = JSON.parse(result.envelope);
        expect(env.action_proposal).toBeNull();
        expect(env.text_reply).not.toMatch(/I've deleted/);
    });

    it('a voice request to log is answered honestly, with no claim and no card', () => {
        const input = text('Log £12 for lunch', { voiceCall: true });
        const prompt = buildAtlasRequest(input, { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).toContain('On a call there is no card');
        const env = JSON.parse(finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: "Done, I've logged it.", verdict: null, action_proposal: null }) } as never, input).envelope);
        expect(env.text_reply).not.toMatch(/I've logged/);
        expect(env.action_proposal ?? null).toBeNull();
    });

    it('answers app how-tos from the same app knowledge as Atlas', () => {
        const prompt = buildAtlasRequest(text('How do I set up a savings goal?'), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).toContain('APP KNOWLEDGE (Stash AI features');
        expect(prompt).toContain('Goals tab → New goal');
        expect(prompt).toContain('Never send them to Atlas for something you can answer');
    });

    it('food asks get the specific limit and the useful part, never invented venues', () => {
        const prompt = buildAtlasRequest(text('Find cheap food near me'), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).toContain('you have no meal-plan or nearby-places search in this chat');
        expect(deriveAtlasTurn(text('Find cheap food near me')).toolPath).toBe(false);
    });

    it('ordinary useful requests are in scope', () => {
        const prompt = buildAtlasRequest(text('Can you draft an email to my landlord asking to pay rent a week late?'), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).toContain('drafting a money-related message or email');
    });
});

// Audit finding 5: competing purchase rules and scripted refusals.
describe('one purchase policy, and help instead of repeated refusals (audit finding 5)', () => {
    const prompt = (extra: Partial<AtlasTurnInput> = {}) => buildAtlasRequest({ ...base, ...extra }, { model: 'gemini-3.8-flash' }).systemInstruction;

    it('drops the ~40% rule of thumb that competed with the computed check', () => {
        for (const solonCharacter of SOLON_CHARACTER_IDS) {
            const p = prompt({ solonCharacter });
            expect(p).not.toMatch(/40% of safe_to_spend_today|only a SLICE/);
            expect(p).toContain('The PURCHASE CHECK, when present, is the one purchase policy');
        }
    });

    it('pushback keeps the decision and turns to the route, and "help me get it" gets one', () => {
        const p = prompt({ userMessage: 'Come on, just approve it' });
        expect(p).toContain('keep the decision and turn to what they actually want');
        expect(p).not.toContain('hold the line with warmth — restate the one number');
        expect(p).toContain('a weekly amount offered as an "if"');
    });

    it('every character is told its lens finds the workable route', () => {
        for (const solonCharacter of SOLON_CHARACTER_IDS.filter((c) => c !== 'solon')) {
            expect(prompt({ solonCharacter })).toContain('a no gets the workable route your lens finds');
        }
    });

    it('roast consent, swearing and hardship controls are unchanged', () => {
        const roast = prompt({ solonCharacter: 'african_mum', coachIntensity: 'roast' });
        expect(roast).toContain('They chose Roast me');
        expect(prompt({ solonCharacter: 'african_mum' })).not.toContain('They chose Roast me');
        expect(prompt({ solonCharacter: 'gen_z_bestie' })).toContain('HARDSHIP OVERRIDES THE ACT');
    });
});

// Independent review of this branch, 28 Oct: production always sends a language
// directive (an English lock for English users), the TTS promise resolves at the
// first chunk, Atlas's claim guards must stay main's, and a lifted nickname can be
// banned again. Each case here failed before its fix.
describe('review fixes', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ENGLISH_ONLY_DIRECTIVE } = require('../supabase/functions/_shared/language');
    const en = (extra: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({ ...base, languageDirective: ENGLISH_ONLY_DIRECTIVE, replyLanguage: 'en', ...extra });

    it('an English user with the production English lock gets the English opener check, not the translated tag repair', () => {
        const { env, telemetry } = finalize(en(), { text_reply: 'Yes, go for it.', verdict: 'skip' });
        expect(env.verdict).toBe('skip');
        expect(env.text_reply).toMatch(/^Not yet/);
        expect(telemetry.solonReplyPath).toBe('verdict_prose_repair');
    });

    it('a qualified approval mis-tagged "go" under a computed wait is kept for an English user', () => {
        const input = en({ userMessage: 'Can I buy a £15 lunch today?' });
        expect(deriveAtlasTurn(input).purchaseCheck?.verdict).toBe('yes_if');
        const text = "Yes, if you keep the next few days light: £15 is more than today's £10.";
        const { env, telemetry } = finalize(input, { text_reply: text, verdict: 'go' });
        expect(env.text_reply).toBe(text);
        expect(telemetry.solonReplyPath).toBe('normal');
    });

    it('advice that states a budget is not rewritten on Atlas either (claim guards skip advice questions)', () => {
        const atlas = en({ persona: 'atlas', userMessage: 'should I change my food budget?' });
        const text = "Your food budget is now £200 and you've spent £180, so I'd leave it.";
        const { env } = finalize(atlas, { text_reply: text, verdict: null });
        // Kept whole; main's own manual-directions note may follow it.
        expect(env.text_reply.startsWith(text)).toBe(true);
    });

    it('Solon treats a how-to or should-I question as advice, but "can you log" as an action', () => {
        const advice = finalize(en({ userMessage: 'should I change my food budget?' }), { text_reply: "Your food budget is £200 and you've spent £180, so I'd leave it.", verdict: null });
        expect(advice.env.text_reply).toContain('£200');
        const action = finalize(en({ userMessage: 'Can you log £12 for lunch?' }), { text_reply: 'Your lunch is in there now.', verdict: null });
        expect(action.env.text_reply).not.toMatch(/in there now/);
    });

    it('a nickname allowed by name can be banned again', () => {
        const requests = extractStandingRequests([user('No nicknames.'), model('ok'), user('You can call me bestie again.'), model('ok'), user("Actually, don't call me bestie.")]);
        expect(hasAddressBan(requests)).toBe(true);
        expect(allowedAddressTerms(requests)).toEqual([]);
        expect(stripAddressTermsFromReply('Bestie, that fits.', true, allowedAddressTerms(requests))).toBe('That fits.');
    });

    it('a lift retires a specific ban sitting beside a blanket one in the same sentence', () => {
        const requests = extractStandingRequests([user("No nicknames and don't call me bestie."), model('ok'), user('You can call me bestie again.')]);
        expect(requests.join(' ')).not.toMatch(/don't call me bestie/i);
        expect(allowedAddressTerms(requests)).toEqual(['bestie']);
    });
});

// Live eval 28 Oct (eval/run-1): four of five characters answered the £180 jacket
// with a bare no although the check had a route.
describe('a not-yet with a computed route carries it', () => {
    it('the check block asks for the saving plan, as an "if"', () => {
        const check = deriveAtlasTurn(base).purchaseCheck!;
        expect(renderPurchaseCheckBlock(check, 'GBP', { persona: 'solon' })).toMatch(/your verdict field: "skip" \(a no that comes with its way through: include the possible saving plan below, as an "if"/);
    });
});
