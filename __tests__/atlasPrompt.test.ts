/**
 * The atlas_chat request, built by the pure _shared/atlasPrompt.ts.
 *
 * The snapshots pin the exact system instruction and model config prod sends
 * for the four eval personas on text (Atlas) and voice (Solon). They were
 * recorded from a build proven byte-identical to the ce17c926 handler, so a
 * snapshot diff is a prompt change: make it on purpose, never as a refactor
 * side effect.
 */
import fs from 'fs';
import path from 'path';
import {
    buildAtlasRequest,
    buildAtlasSystemPrompt,
    buildAtlasTurnSystemPrompt,
    buildSolonSystemPrompt,
    deriveAtlasTurn,
    toGeminiRestBody,
    type AtlasTurnInput,
} from '../supabase/functions/_shared/atlasPrompt';

type Persona = {
    id: string;
    server_profile: { region_code: string; currency_code: string; currency_symbol: string; coach_intensity: string | null; dietary_halal: boolean | null };
    context: Record<string, unknown>;
};
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/atlasPersonas.json'), 'utf8')) as {
    now_utc: string;
    voice: { context_overrides: Record<string, unknown>; context_omit: string[] };
    personas: Persona[];
};
const NOW = Date.parse(fixtures.now_utc);

/** The payload a shipped client sends, after the handler's I/O (see eval-harness-notes §3.2). */
function turnFor(p: Persona, channel: 'text' | 'voice', overrides: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    const ctx: Record<string, unknown> = { ...p.context };
    if (channel === 'voice') {
        Object.assign(ctx, fixtures.voice.context_overrides);
        for (const key of fixtures.voice.context_omit) delete ctx[key];
    }
    const voice = channel === 'voice';
    return {
        persona: voice ? 'solon' : 'atlas',
        voiceCall: voice,
        userMessage: 'Can I afford a new phone case this week?',
        history: [],
        contextJSON: JSON.stringify(ctx, null, 2),
        exchangeRateNote: null,
        regionCode: p.server_profile.region_code,
        currencySymbol: p.server_profile.currency_symbol,
        currencyCode: p.server_profile.currency_code,
        affordabilityEnabled: !voice,
        // Text clients send nearby_supported without coordinates; Solon is always off.
        nearbyMode: voice ? 'off' : 'no_location',
        hasLocation: false,
        halalOnly: p.server_profile.dietary_halal === true,
        roastMode: false,
        roastLevel: undefined,
        shoppingListAttached: false,
        shoppingContext: null,
        coachIntensity: 'balanced',
        solonCharacter: 'solon',
        languageDirective: '',
        now: NOW,
        ...overrides,
    };
}

const toolNames = (req: ReturnType<typeof buildAtlasRequest>) =>
    (req.tools?.[0].functionDeclarations ?? []).map((f) => (f as { name: string }).name);

describe('atlas_chat request snapshots (4 personas x text/voice)', () => {
    for (const persona of fixtures.personas) {
        for (const channel of ['text', 'voice'] as const) {
            it(`${persona.id} / ${channel}`, () => {
                const req = buildAtlasRequest(turnFor(persona, channel), { model: 'gemini-2.5-flash' });
                expect({
                    path: req.path,
                    tools: toolNames(req),
                    toolConfig: req.toolConfig ?? null,
                    requiredFirstTool: req.requiredFirstTool,
                    generationConfig: req.generationConfig,
                    strictGenerationConfig: req.strictGenerationConfig,
                    contents: req.contents,
                }).toMatchSnapshot('request');
                expect(req.systemInstruction).toMatchSnapshot('systemInstruction');
            });
        }
    }
});

describe('the GB tool path and JSON-mode rules', () => {
    const uk = fixtures.personas.find((p) => p.id === 'uk_loan')!;
    const ng = fixtures.personas.find((p) => p.id === 'ng_rich')!;

    it('declares plan_budget_meals on a UK Atlas text turn and drops JSON mode', () => {
        const req = buildAtlasRequest(turnFor(uk, 'text'));
        expect(req.path).toBe('tools');
        expect(toolNames(req)).toEqual(['plan_budget_meals']);
        expect(req.generationConfig).toEqual({ temperature: 0.4, maxOutputTokens: 8192 });
        expect(req.generationConfig).not.toHaveProperty('responseMimeType');
        expect(req.toolConfig).toEqual({ functionCallingConfig: { mode: 'AUTO' } });
        expect(req.strictGenerationConfig).toEqual({ temperature: 0.4, maxOutputTokens: 8192, responseMimeType: 'application/json' });
    });

    it('keeps strict JSON mode everywhere else', () => {
        for (const turn of [
            turnFor(ng, 'text'),
            turnFor(uk, 'voice'),
            turnFor(uk, 'text', { roastMode: true }),
            turnFor(uk, 'text', { currencyCode: 'NGN' }),
            turnFor(uk, 'text', { halalOnly: null }),
        ]) {
            const req = buildAtlasRequest(turn);
            expect(req.path).toBe('json');
            expect(req.tools).toBeUndefined();
            expect(req.generationConfig.responseMimeType).toBe('application/json');
        }
    });

    it('gives a roast turn room to be funny', () => {
        expect(buildAtlasRequest(turnFor(uk, 'text', { roastMode: true })).generationConfig.temperature).toBe(0.9);
        // Solon never roasts, even if the flag arrives.
        expect(deriveAtlasTurn(turnFor(uk, 'voice', { roastMode: true })).roastMode).toBe(false);
    });

    it('says why budget meals is off when the food preference could not be read', () => {
        const prompt = buildAtlasSystemPrompt(turnFor(uk, 'text', { halalOnly: null }));
        expect(prompt).toContain('BUDGET MEALS: The saved dietary preference could not be checked');
        expect(prompt).not.toContain('BUDGET MEALS TOOL:');
    });

    it('declares find_nearby_food with a live pin and forces it for a food search', () => {
        const turn = turnFor(uk, 'text', { nearbyMode: 'on', hasLocation: true, userMessage: 'cheap lunch near me' });
        const req = buildAtlasRequest(turn);
        expect(toolNames(req)).toEqual(['plan_budget_meals', 'find_nearby_food']);
        expect(req.requiredFirstTool).toBe('find_nearby_food');
        expect(toGeminiRestBody(req).toolConfig).toEqual({
            functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['find_nearby_food'] },
        });
        // Non-GB with a pin: nearby only.
        expect(toolNames(buildAtlasRequest({ ...turn, regionCode: 'NG', currencyCode: 'NGN' }))).toEqual(['find_nearby_food']);
    });

    it('forces plan_budget_meals only for a budget-meals request with no shopping list', () => {
        const ask = { userMessage: 'what can I cook with £20 this week' };
        expect(buildAtlasRequest(turnFor(uk, 'text', ask)).requiredFirstTool).toBe('plan_budget_meals');
        expect(buildAtlasRequest(turnFor(uk, 'text', { ...ask, shoppingListAttached: true })).requiredFirstTool).toBeNull();
    });

    it('serialises the REST body as the SDK does', () => {
        const req = buildAtlasRequest(turnFor(ng, 'text'), { model: 'gemini-2.5-flash', thinkingConfig: { thinkingBudget: 0 } });
        const body = toGeminiRestBody(req);
        expect(body.systemInstruction).toEqual({ role: 'system', parts: [{ text: req.systemInstruction }] });
        expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'Can I afford a new phone case this week?' }] }]);
        expect(body.generationConfig).toEqual({
            temperature: 0.4, maxOutputTokens: 8192, responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 },
        });
        expect(body).not.toHaveProperty('tools');
    });
});

describe('turn inputs that change the prompt', () => {
    const ng = fixtures.personas.find((p) => p.id === 'ng_thin')!;

    it('dates the all-Pro promo line from `now`, not the clock', () => {
        const line = 'LIMITED-TIME PROMO (until 30 September 2026)';
        expect(buildAtlasSystemPrompt(turnFor(ng, 'text'))).toContain(line);
        expect(buildAtlasSystemPrompt(turnFor(ng, 'text', { now: Date.parse('2026-10-01T00:00:00Z') }))).not.toContain(line);
    });

    it('injects a fetched exchange rate into the context', () => {
        const turn = turnFor(ng, 'text', { exchangeRateNote: '1 USD = 1550 NGN' });
        expect(deriveAtlasTurn(turn).enrichedContextJSON).toContain('"LIVE_EXCHANGE_RATE": "1 USD = 1550 NGN"');
        expect(buildAtlasSystemPrompt(turn)).toContain('A live exchange rate has been fetched for this query.');
    });

    it('honours a pet-name ban on the turn it is said, for Solon and for the reply strip', () => {
        const turn = turnFor(ng, 'voice', { solonCharacter: 'gen_z_bestie', userMessage: "don't call me bestie. should I buy it?" });
        expect(deriveAtlasTurn(turn).addressBanned).toBe(true);
        expect(buildSolonSystemPrompt(turn)).toContain("don't call me bestie");
    });

    it('proposals are Atlas-only and never on a roast', () => {
        expect(deriveAtlasTurn(turnFor(ng, 'text')).allowActionProposal).toBe(true);
        expect(deriveAtlasTurn(turnFor(ng, 'text', { roastMode: true })).allowActionProposal).toBe(false);
        expect(deriveAtlasTurn(turnFor(ng, 'voice')).allowActionProposal).toBe(false);
    });

    it('appends the language directive last and picks the builder by persona', () => {
        const turn = turnFor(ng, 'voice', { languageDirective: '\n\nLANGUAGE: Reply in French.' });
        expect(buildAtlasTurnSystemPrompt(turn).endsWith('LANGUAGE: Reply in French.')).toBe(true);
        expect(buildAtlasTurnSystemPrompt(turn)).toBe(buildSolonSystemPrompt(turn));
        expect(buildAtlasTurnSystemPrompt({ ...turn, persona: 'atlas' })).toBe(buildAtlasSystemPrompt(turn));
    });
});

describe('purity (rule 6: importable by Jest and Node type-stripping)', () => {
    it.each(['atlasPrompt.ts', 'atlasResponse.ts'])('%s has no Deno globals or remote imports', (file) => {
        const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/_shared', file), 'utf8');
        expect(src).not.toMatch(/\bDeno\./);
        expect(src).not.toMatch(/from ['"](?:npm:|https?:|jsr:)/);
        expect(src).not.toMatch(/\bDate\.now\(\)/);
        expect(src).not.toMatch(/^\s*(?:export\s+)?(?:const\s+)?enum\s/m);
    });
});
