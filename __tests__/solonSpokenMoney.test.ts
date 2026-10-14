import fs from 'fs';
import path from 'path';
import { spokenCurrencyUnits, spokenMoneyRule } from '../supabase/functions/_shared/spokenMoney';
import { personaCore, spokenReplyRule } from '../supabase/functions/_shared/personaCore';
import { buildAtlasSystemPrompt, buildSolonSystemPrompt, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';

const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/atlasPersonas.json'), 'utf8')) as {
    now_utc: string;
    voice: { context_overrides: Record<string, unknown>; context_omit: string[] };
    personas: { server_profile: { region_code: string; currency_code: string; currency_symbol: string }; context: Record<string, unknown> }[];
};
const p = fixtures.personas[0];

function turn(currencyCode: string | null, currencySymbol: string, voice: boolean, over: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    const ctx: Record<string, unknown> = { ...p.context };
    if (voice) {
        Object.assign(ctx, fixtures.voice.context_overrides);
        for (const k of fixtures.voice.context_omit) delete ctx[k];
    }
    return {
        persona: voice ? 'solon' : 'atlas', voiceCall: voice, userMessage: 'How much is left this week?', history: [],
        contextJSON: JSON.stringify(ctx), exchangeRateNote: null, regionCode: 'GB', currencySymbol, currencyCode,
        affordabilityEnabled: !voice, nearbyMode: voice ? 'off' : 'no_location', hasLocation: false, halalOnly: false,
        roastMode: false, roastLevel: undefined, shoppingListAttached: false, shoppingContext: null,
        coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: '', now: Date.parse(fixtures.now_utc), ...over,
    } as AtlasTurnInput;
}

describe('spokenMoneyRule', () => {
    it('GBP names pounds/pence, no other family', () => {
        const r = spokenMoneyRule('GBP');
        expect(r).toContain('GBP');
        expect(r).toContain('pounds');
        expect(r).toContain('pence');
        expect(r).not.toMatch(/dollar|euro|cents/i);
    });
    it('EUR names euros/cents, never pounds or dollars', () => {
        const r = spokenMoneyRule('eur');
        expect(r).toContain('EUR');
        expect(r).toContain('euros');
        expect(r).toContain('cents');
        expect(r).toContain('€5.99');
        expect(r).not.toMatch(/pound|dollar|pence/i);
    });
    it('USD names dollars/cents', () => {
        const r = spokenMoneyRule('USD');
        expect(r).toContain('dollars');
        expect(r).toContain('cents');
        expect(r).not.toMatch(/pound|euro/i);
    });
    it('OMR says 1000 baisa to a rial, with a 3-decimal example', () => {
        const r = spokenMoneyRule('OMR');
        expect(r).toContain('1000 baisa to one Omani rial');
        expect(r).toContain('"OMR 1.250"');
        expect(r).not.toMatch(/pound|dollar|euro/i);
    });
    it('NGN names naira and kobo', () => {
        const r = spokenMoneyRule('NGN');
        expect(r).toContain('naira');
        expect(r).toContain('kobo');
        expect(r).not.toMatch(/pound|dollar|euro/i);
    });
    it('unknown codes name no currency and ask', () => {
        for (const c of [null, undefined, '', 'XYZ']) {
            const r = spokenMoneyRule(c);
            expect(r).toContain('not known');
            expect(r).toContain('ask which currency');
            expect(spokenCurrencyUnits(c)).toBeNull();
        }
    });
    it('covers every supported currency with correct minor digits', () => {
        for (const c of ['GBP', 'EUR', 'USD', 'CAD', 'AUD', 'NGN', 'AED', 'TRY', 'OMR', 'EGP', 'GMD']) {
            expect(spokenCurrencyUnits(c)?.perMajor).toBe(c === 'OMR' ? 1000 : 100);
        }
    });
    it('stays compact', () => {
        expect(spokenMoneyRule('EUR').split('\n').length).toBeLessThanOrEqual(9);
    });
});

describe('buildSolonSystemPrompt money rule', () => {
    it('EUR voice call has the EUR rule and no hard-coded pounds example', () => {
        const prompt = buildSolonSystemPrompt(turn('EUR', '€', true));
        expect(prompt).toContain(spokenMoneyRule('EUR'));
        expect(prompt).not.toContain('twelve pounds fifty');
    });
    it('GBP voice call has pounds/pence', () => {
        const prompt = buildSolonSystemPrompt(turn('GBP', '£', true));
        expect(prompt).toContain(spokenMoneyRule('GBP'));
    });
    it('reply language does not change the currency', () => {
        const nl = '\n\nLANGUAGE: Reply in Dutch.';
        expect(buildSolonSystemPrompt(turn('GBP', '£', true, { languageDirective: nl }))).toContain(spokenMoneyRule('GBP'));
        expect(buildSolonSystemPrompt(turn('EUR', '€', true, { languageDirective: '\n\nLANGUAGE: Reply in English.' }))).toContain(spokenMoneyRule('EUR'));
    });
    it('exchange line asks for both currencies on a call only', () => {
        const v = buildSolonSystemPrompt(turn('EUR', '€', true, { exchangeRateNote: 'rate', userMessage: 'what is that in dollars, exchange rate?' }));
        expect(v).toContain('never the bare rate');
        const t = buildSolonSystemPrompt(turn('EUR', '€', false, { persona: 'solon', exchangeRateNote: 'rate' }));
        expect(t).not.toContain('never the bare rate');
    });
    it('text-chat Solon is untouched', () => {
        const t = buildSolonSystemPrompt(turn('EUR', '€', false, { persona: 'solon' }));
        expect(t).not.toContain('MONEY ON THIS CALL');
        expect(t).not.toContain('SPOKEN REPLY');
    });
    it('Atlas prompts are unaffected', () => {
        const a = buildAtlasSystemPrompt(turn('EUR', '€', false));
        expect(a).not.toContain('MONEY ON THIS CALL');
        expect(a).not.toContain('SPOKEN REPLY');
    });
});

describe('personaCore spoken rule', () => {
    const base = { persona: 'solon' as const, regionCode: 'GB' };
    it('spoken rule no longer hard-codes a currency', () => {
        expect(spokenReplyRule()).not.toMatch(/pounds|dollars|euros/);
        expect(personaCore({ ...base, spoken: true })).toContain('SPOKEN REPLY');
    });
});

describe('spokenMoneyRule slang', () => {
    it('bans another currency\'s slang but keeps the user\'s own', () => {
        expect(spokenMoneyRule('EUR')).toMatch(/"tenner"/);
        expect(spokenMoneyRule('EUR')).toMatch(/"bucks"/);
        expect(spokenMoneyRule('GBP')).not.toMatch(/"tenner"/);
        expect(spokenMoneyRule('GBP')).toMatch(/"bucks"/);
        expect(spokenMoneyRule('USD')).not.toMatch(/"bucks"/);
    });
});
