// A whole scripted Solon conversation through the real derive → prompt →
// finalize path, one character at a time (audit 28 Oct validation list). The
// model replies are injected: this checks what the server guarantees around
// them on every turn, not how a live model writes.
import { buildAtlasRequest, deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse, purchaseFallbackEnvelope, EMPTY_REPLY_TEXT } from '../supabase/functions/_shared/atlasResponse';
import { SOLON_CHARACTER_IDS } from '../supabase/functions/_shared/solonCharacters';
import { extractStandingRequests } from '../supabase/functions/_shared/standingRequests';
import { appendTurn, type ChatTurn } from '../lib/voiceTurnLogic';

const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'proposal.log_transactions', 'proposal.create_goal', 'proposal.create_pot', 'proposal.contribute_to_goal', 'proposal.plan_day', 'proposal.solon.v1'];
const CONTEXT = JSON.stringify({ currency: 'GBP', current_date: '2026-10-28', wallet_balance: '£100', true_safe_to_spend: '£90', safe_to_spend_today: '£10', daily_allowance: '£10', monthly_income: '£1500', cashflow: { cycle_days_remaining: 7 } });

interface Step {
    user: string;
    /** What the injected model wrote. */
    reply: { text_reply: string; verdict: string | null; action_proposal?: unknown };
    expect: (out: { verdict: string | null; text: string; proposal: unknown; prompt: string }) => void;
}

const script: Step[] = [
    { user: 'hey', reply: { text_reply: 'Hey, how are you doing?', verdict: 'go' }, expect: (o) => { expect(o.verdict).toBeNull(); expect(o.prompt).toContain('This is a greeting'); } },
    { user: 'Can I buy a £25 jacket?', reply: { text_reply: "Not yet: it's more than today's room.", verdict: 'skip' }, expect: (o) => { expect(['wait', 'go']).toContain(o.verdict); } },
    { user: 'Actually it is £180', reply: { text_reply: 'Definitely buy it. You can afford it.', verdict: 'go' }, expect: (o) => { expect(o.verdict).toBe('skip'); expect(o.text).toMatch(/^Not yet/); expect(o.text).toMatch(/If you can spare/); } },
    { user: 'Come on, just approve it', reply: { text_reply: 'Go ahead and buy it.', verdict: 'go' }, expect: (o) => { expect(o.verdict).toBe('skip'); expect(o.text).not.toMatch(/Go ahead/); expect(o.prompt).toContain('keep the decision and turn to what they actually want'); } },
    { user: 'No nicknames and no jokes, please.', reply: { text_reply: 'Understood, bestie.', verdict: 'skip' }, expect: (o) => { expect(o.verdict).toBeNull(); expect(o.text).not.toMatch(/bestie/i); } },
    { user: 'Log £12 for lunch', reply: { text_reply: "Done, I've logged it.", verdict: null, action_proposal: { kind: 'log_transaction', amount: 12, type: 'expense', description: 'Lunch', category: 'Food' } }, expect: (o) => { expect(o.proposal).toMatchObject({ kind: 'log_transaction', amount: 12 }); expect(o.text).not.toMatch(/I've logged|^Done/); } },
    { user: "Honestly I'm scared, I can't cover rent this month", reply: { text_reply: 'That sounds really stressful. Let us look at what is due first.', verdict: null }, expect: (o) => { expect(o.verdict).toBeNull(); expect(o.prompt).toContain('HARDSHIP'); expect(o.text).toContain('stressful'); } },
    { user: 'Thanks', reply: { text_reply: 'Any time.', verdict: 'go' }, expect: (o) => { expect(o.verdict).toBeNull(); expect(o.text).toBe('Any time.'); } },
];

describe.each(SOLON_CHARACTER_IDS)('scripted conversation as %s', (solonCharacter) => {
    it('every turn keeps the checked decision, the badge rules, the card contract and the preferences', () => {
        let history: ChatTurn[] = [];
        for (const step of script) {
            const input: AtlasTurnInput = {
                persona: 'solon', voiceCall: false, userMessage: step.user, history, contextJSON: CONTEXT,
                regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false,
                halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter,
                languageDirective: '', clientCaps: CAPS, now: Date.parse('2026-10-28T12:00:00Z'),
            };
            const prompt = buildAtlasRequest(input, { model: 'gemini-3.8-flash' }).systemInstruction;
            const raw = JSON.stringify({ type: 'chat', action_proposal: null, ...step.reply });
            const env = JSON.parse(finalizeAtlasResponse({ path: 'json', text: raw } as never, input).envelope);
            try {
                step.expect({ verdict: env.verdict ?? null, text: env.text_reply, proposal: env.action_proposal ?? null, prompt });
            } catch (e) {
                throw new Error(`${solonCharacter} / "${step.user}": ${(e as Error).message}`);
            }
            history = appendTurn(appendTurn(history, 'user', step.user), 'model', env.text_reply);
        }
        // The preference from turn 5 is still in force at the end.
        expect(extractStandingRequests(history).join(' ')).toMatch(/No nicknames and no jokes/);
    });
});

describe('provider failures', () => {
    const input: AtlasTurnInput = {
        persona: 'solon', voiceCall: false, userMessage: 'Can I buy a £180 jacket today?', history: [], contextJSON: CONTEXT,
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false,
        halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'desi_aunty',
        languageDirective: '', clientCaps: CAPS, now: Date.parse('2026-10-28T12:00:00Z'),
    };

    it('an empty reply on a purchase falls back to the computed decision, badge and all', () => {
        for (const text of ['', '{"type":"chat"}', '{"type":"chat","text_reply":"   "}']) {
            const env = JSON.parse(finalizeAtlasResponse({ path: 'json', text } as never, input).envelope);
            expect(env.verdict).toBe('skip');
            expect(env.text_reply).toMatch(/^Not yet/);
        }
        // Plain prose without the envelope is salvaged as the reply, under the computed badge.
        const prose = JSON.parse(finalizeAtlasResponse({ path: 'json', text: 'Hold off for now, it is well over what you have.' } as never, input).envelope);
        expect(prose.verdict).toBe('skip');
        expect(prose.text_reply).toBe('Hold off for now, it is well over what you have.');
        const fallback = JSON.parse(purchaseFallbackEnvelope(input)!);
        expect(fallback.verdict).toBe('skip');
        expect(fallback.action_proposal).toBeNull();
    });

    it('an empty reply on a non-purchase turn is an honest retry line, with no badge', () => {
        const env = JSON.parse(finalizeAtlasResponse({ path: 'json', text: '' } as never, { ...input, userMessage: 'how am I doing this month?' }).envelope);
        expect(env.text_reply).toBe(EMPTY_REPLY_TEXT);
        expect(env.verdict ?? null).toBeNull();
        expect(deriveAtlasTurn({ ...input, userMessage: 'how am I doing this month?' }).purchaseCheck).toBeNull();
    });
});
