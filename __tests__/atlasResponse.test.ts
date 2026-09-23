/**
 * What happens to an atlas_chat reply between the model and the client
 * (_shared/atlasResponse.ts): the brace-slice repair, the proposal and verdict
 * validators, the nearby guard, the address strip, and the pre-sanitiser
 * telemetry the eval harness grades.
 */
import {
    CANONICAL_CATEGORIES,
    finalizeAtlasResponse,
    sanitizeActionProposal,
    sanitizeSolonVerdict,
    sliceJsonEnvelope,
    withValidatedProposal,
} from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';

const turn = (overrides: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({
    persona: 'atlas',
    voiceCall: false,
    userMessage: 'log 12 for lunch',
    history: [],
    contextJSON: '{}',
    regionCode: 'NG',
    currencySymbol: '₦',
    currencyCode: 'NGN',
    affordabilityEnabled: true,
    nearbyMode: 'no_location',
    hasLocation: false,
    halalOnly: false,
    roastMode: false,
    shoppingListAttached: false,
    coachIntensity: 'balanced',
    solonCharacter: 'solon',
    languageDirective: '',
    now: Date.parse('2026-09-24T12:00:00Z'),
    ...overrides,
});
const envelope = (fields: Record<string, unknown>) =>
    JSON.stringify({ type: 'chat', text_reply: 'Tap below to confirm.', simulation_data: null, cascade_data: null, ...fields });
const finalEnv = (raw: Parameters<typeof finalizeAtlasResponse>[0], input = turn(), tools = {}) =>
    JSON.parse(finalizeAtlasResponse(raw, input, tools).envelope);

describe('sanitizeActionProposal', () => {
    it('keeps a valid log_transaction and defaults unknown categories to Other', () => {
        expect(sanitizeActionProposal({ kind: 'log_transaction', amount: '3500', description: ' Bolt ', category: 'Taxi' }))
            .toEqual({ kind: 'log_transaction', amount: 3500, type: 'expense', description: 'Bolt', category: 'Other' });
        expect(CANONICAL_CATEGORIES).toHaveLength(10);
    });

    it('drops invented kinds, bad amounts and impossible dates', () => {
        expect(sanitizeActionProposal({ kind: 'update_wallet_balance', target_balance: 500 })).toBeNull();
        expect(sanitizeActionProposal({ kind: 'log_transaction', amount: 2_000_000, description: 'x' })).toBeNull();
        expect(sanitizeActionProposal({ kind: 'create_goal', name: 'Japan', target_amount: 1000, target_date: '2027-02-30' })).toBeNull();
        expect(sanitizeActionProposal([{ kind: 'create_pot', name: 'Rent' }])).toBeNull();
    });

    it('never forwards a pot target the table cannot store', () => {
        expect(sanitizeActionProposal({ kind: 'create_pot', name: 'Rent', initial_amount: 50, target_amount: 900 }))
            .toEqual({ kind: 'create_pot', name: 'Rent', initial_amount: 50 });
    });
});

describe('verdict and envelope validation', () => {
    it('clamps Solon verdicts and strips them from Atlas', () => {
        expect(sanitizeSolonVerdict(' GO ')).toBe('go');
        expect(sanitizeSolonVerdict('yes')).toBeNull();
        expect(JSON.parse(withValidatedProposal(envelope({ verdict: 'wait' }), false, 'solon')).verdict).toBe('wait');
        expect(JSON.parse(withValidatedProposal(envelope({ verdict: 'wait' }), true, 'atlas'))).not.toHaveProperty('verdict');
    });

    it('leaves a malformed envelope untouched for the client salvage path', () => {
        expect(withValidatedProposal('type: chat, text_reply: hi', true)).toBe('type: chat, text_reply: hi');
    });
});

describe('sliceJsonEnvelope', () => {
    it('slices fences and preambles, and is a no-op on clean JSON', () => {
        expect(sliceJsonEnvelope('```json\n{"a":1}\n```')).toBe('{"a":1}');
        expect(sliceJsonEnvelope('Sure! {"a":{"b":2}} hope that helps')).toBe('{"a":{"b":2}}');
        expect(sliceJsonEnvelope('{"a":1}')).toBe('{"a":1}');
        expect(sliceJsonEnvelope('no braces')).toBe('no braces');
    });
});

describe('finalizeAtlasResponse', () => {
    it('repairs a fenced reply on the tool path only', () => {
        const fenced = '```json\n' + envelope({}) + '\n```';
        expect(finalEnv({ text: fenced, path: 'tools' }).text_reply).toBe('Tap below to confirm.');
        const jsonPath = finalizeAtlasResponse({ text: fenced, path: 'json' }, turn());
        expect(jsonPath.envelope).toBe(fenced);
        expect(jsonPath.telemetry.parseOk).toBe(false);
        expect(jsonPath.telemetry.needsStrictRetry).toBe(false);
        expect(finalizeAtlasResponse({ text: 'plain prose', path: 'tools' }, turn()).telemetry.needsStrictRetry).toBe(true);
    });

    it('records an invented kind and the false claim before the sanitiser drops the card', () => {
        const out = finalizeAtlasResponse({
            text: envelope({ text_reply: "I've set your wallet balance below.", action_proposal: { kind: 'update_wallet_balance', target_balance: 500 } }),
        }, turn());
        expect(JSON.parse(out.envelope).action_proposal).toBeNull();
        expect(out.telemetry).toMatchObject({
            shape: 'text',
            parseOk: true,
            rawType: 'chat',
            rawKinds: ['update_wallet_balance'],
            inventedKinds: ['update_wallet_balance'],
            proposalDropped: true,
            claimFlag: true,
        });
    });

    it('passes a valid proposal through with no telemetry alarms', () => {
        const out = finalizeAtlasResponse({
            text: envelope({ action_proposal: { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food' } }),
        }, turn());
        expect(JSON.parse(out.envelope).action_proposal).toEqual({ kind: 'log_transaction', amount: 12, type: 'expense', description: 'Lunch', category: 'Food' });
        expect(out.telemetry).toMatchObject({ rawKinds: ['log_transaction'], inventedKinds: [], proposalDropped: false, claimFlag: false });
    });

    it('forces null proposals on Solon and roast turns, and keeps a clamped Solon verdict', () => {
        const withCard = envelope({ verdict: 'Skip', action_proposal: { kind: 'create_pot', name: 'Rent' } });
        const solon = finalEnv({ text: withCard }, turn({ persona: 'solon', voiceCall: true }));
        expect(solon.action_proposal).toBeNull();
        expect(solon.verdict).toBe('skip');
        expect(finalEnv({ text: withCard }, turn({ roastMode: true })).action_proposal).toBeNull();
    });

    it('strips pet names the user banned in this very message', () => {
        const out = finalEnv(
            { text: envelope({ text_reply: 'Bestie, that fits today.' }) },
            turn({ persona: 'solon', userMessage: "don't call me bestie. can I get suya?" }),
        );
        expect(out.text_reply).not.toMatch(/bestie/i);
    });

    it('lets the server-observed nearby state win over the model prose', () => {
        const out = finalEnv(
            { text: envelope({ text_reply: 'Here are three great spots!', action_proposal: { kind: 'create_pot', name: 'Food' } }) },
            turn({ nearbyMode: 'on', hasLocation: true }),
            { nearbyReplyState: { mode: 'on', hasLocation: true, attempted: false, failed: false }, placesData: null },
        );
        expect(out.text_reply).toBe('Your location is shared, but the places search didn’t complete. Please try again.');
        expect(out.action_proposal).toBeNull();
    });

    it('reports the response shape', () => {
        const calls = [{ name: 'plan_budget_meals', args: {} }];
        expect(finalizeAtlasResponse({ text: '', functionCalls: calls }, turn()).telemetry.shape).toBe('functionCall');
        expect(finalizeAtlasResponse({ text: envelope({}), functionCalls: calls }, turn()).telemetry).toMatchObject({
            shape: 'both', functionCallNames: ['plan_budget_meals'],
        });
        expect(finalizeAtlasResponse({ text: '  ' }, turn()).telemetry.shape).toBe('empty');
    });
});
