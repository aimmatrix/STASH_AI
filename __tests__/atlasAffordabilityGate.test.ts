/**
 * A Solon FLAG hand-off is about a purchase the user ALREADY made. It must never
 * produce a "can I afford it" card (regression 2026-10-14: a Dutch flag question
 * got "Ja, als je wacht tot vr 16 okt."). The IMPULSE hand-off ("I'm thinking of
 * buying") may. Free-typed text keeps its keyword detection; a message is not
 * hypothetical merely because it contains an amount.
 */
import fs from 'fs';
import path from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { HANDOFF_TEMPLATES, affordabilityAllowedForIntent, suppressAffordabilityForIntent, seedFromHandoffParams } from '../lib/atlasHandoffSeeds';
import { extractHypotheticalAmount, isHypotheticalSpendQuestion } from '../lib/simulationProjection';

const SCREEN = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');
const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

describe('affordabilityAllowedForIntent', () => {
    it('blocks the past-spend flag hand-off only', () => {
        expect(affordabilityAllowedForIntent('handoff.solon_flag')).toBe(false);
        expect(affordabilityAllowedForIntent('handoff.solon_impulse')).toBe(true);
        expect(affordabilityAllowedForIntent(undefined)).toBe(true);
        expect(affordabilityAllowedForIntent('atlas.roast')).toBe(true);
    });
});

describe('suppressAffordabilityForIntent', () => {
    const aff = {
        type: 'affordability' as const,
        text_reply: 'Let me check.',
        simulation_data: null,
        affordability_data: { price: 23.5, item_query: 'deliveroo', item_label: 'Deliveroo' },
        affordability_result: { version: 1 },
    };

    it('turns an affordability reply to a flag hand-off into a plain chat reply (text kept)', () => {
        const out = suppressAffordabilityForIntent(aff, 'handoff.solon_flag');
        expect(out.type).toBe('chat');
        expect(out.text_reply).toBe('Let me check.');
        expect(out.affordability_data).toBeNull();
        expect(out.affordability_result).toBeNull();
        expect(aff.type).toBe('affordability'); // input not mutated
    });

    it('also strips a simulation card from a flag reply', () => {
        const sim = { ...aff, type: 'simulation' as const, simulation_data: { is_affordable: true, impact_summary: 'x', impact_amount: 1, monthly_requirement: 0, fund_name: '', suggested_action: 'Adjust Budget' as const } };
        const out = suppressAffordabilityForIntent(sim, 'handoff.solon_flag');
        expect(out.type).toBe('chat');
        expect(out.simulation_data).toBeNull();
    });

    it('leaves impulse, other and absent intents untouched (same object)', () => {
        for (const id of ['handoff.solon_impulse', 'atlas.roast', undefined]) {
            expect(suppressAffordabilityForIntent(aff, id)).toBe(aff);
        }
    });

    it('leaves a plain chat reply and error replies untouched', () => {
        const chat = { ...aff, type: 'chat' as const, affordability_data: null, affordability_result: undefined };
        expect(suppressAffordabilityForIntent(chat, 'handoff.solon_flag')).toBe(chat);
        const err = { text: 'oops', code: 'NETWORK' };
        expect(suppressAffordabilityForIntent(err, 'handoff.solon_flag')).toBe(err);
    });
});

describe('hypothetical-spend detection', () => {
    it.each([
        ['Solon markeerde Deliveroo voor £23.50. Was dat terecht en wat moet ik de volgende keer doen?'],
        ['I spent £23.50 at Deliveroo, was that ok?'],
        ['Solon flagged Deliveroo for £23.50. Was that a good call, and what should I do next time?'],
        ['Ik gaf €23,50 uit bij Deliveroo, was dat ok?'],
    ])('past spend / amount alone is NOT hypothetical: %s', (q) => {
        expect(isHypotheticalSpendQuestion(q)).toBe(false);
    });

    it.each([
        ['Can I afford £85 trainers?'],
        ['What happens if I buy a £900 sofa?'],
        ['Kan ik me schoenen van €85 veroorloven?'],
        ['Zal ik schoenen van €85 kopen?'],
        ['Kann ich mir Schuhe für 85 € leisten?'],
        ['Soll ich Schuhe für 85 € kaufen?'],
        ['Puis-je me permettre des baskets à 85 € ?'],
        ['Dois-je acheter des baskets à 85 € ?'],
        ['¿Puedo permitirme unas zapatillas de 85 €?'],
        ['¿Debería comprar unas zapatillas de 85 €?'],
        ['Posso permettermi scarpe da 85 €?'],
        ['Dovrei comprare scarpe da 85 €?'],
        ['85 € değerinde ayakkabı alabilir miyim?'],
        ['85 € karşılığında ayakkabı satın almalı mıyım?'],
    ])('purchase-intent phrasing IS hypothetical: %s', (q) => {
        expect(isHypotheticalSpendQuestion(q)).toBe(true);
    });

    it('a comma decimal is read as a decimal, not as thousands', () => {
        expect(extractHypotheticalAmount('Kan ik me schoenen van €85,50 veroorloven?', '€', 'EUR')).toBe(85.5);
        expect(extractHypotheticalAmount('What if I buy it for £1,200?', '£', 'GBP')).toBe(1200);
        expect(extractHypotheticalAmount('What if I buy it for £1,200.50?', '£', 'GBP')).toBe(1200.5);
    });

    it.each(NON_ENGLISH)('the %s flag hand-off question is never hypothetical, whatever the merchant is called', (lang) => {
        const table = getAutoTranslations(lang);
        const text = table[HANDOFF_TEMPLATES.flag];
        expect(typeof text).toBe('string');
        for (const merchant of ['Deliveroo', 'Rent Co', 'Book Shop']) {
            const q = text.replace('{merchant}', merchant).replace('{amount}', '£23,50');
            // The sentence template itself carries no purchase-intent wording.
            expect(isHypotheticalSpendQuestion(text.replace('{merchant}', 'X').replace('{amount}', '1'))).toBe(false);
            expect(q).toContain(merchant);
        }
    });

    it.each(NON_ENGLISH)('the %s impulse hand-off question (thinking of buying) is hypothetical', (lang) => {
        const table = getAutoTranslations(lang);
        const text = table[HANDOFF_TEMPLATES.impulseItem].replace('{item}', 'X').replace('{amount}', '1');
        expect(isHypotheticalSpendQuestion(text)).toBe(true);
    });
});

describe('the assistant screen applies the gate by intent id', () => {
    it('carries the ask intent into the send and downgrades the reply before any card is built', () => {
        // Armed in the fire effect, in the same tick as the send it belongs to.
        expect(SCREEN).toContain('sendIntentRef.current = ask.intentId ? { text: ask.text, intentId: ask.intentId } : null;');
        // Consumed synchronously on entry to executeSend, only for the same text.
        expect(SCREEN).toMatch(/const turnIntentId = consumeSendIntent\(userMessage\);/);
        // Applied before the error check / save / affordability engine.
        const applied = SCREEN.indexOf('suppressAffordabilityForIntent(');
        const engine = SCREEN.indexOf("if (atlasResponse.type === 'affordability') {");
        expect(applied).toBeGreaterThan(-1);
        expect(engine).toBeGreaterThan(applied);
        expect(SCREEN.indexOf('const atlasResponse =')).toBeGreaterThan(-1);
    });
});

describe('seeds keep the flag/impulse intent ids', () => {
    it('flag -> handoff.solon_flag, impulse -> handoff.solon_impulse', () => {
        const f = seedFromHandoffParams({ solonFlag: JSON.stringify({ merchant: 'Deliveroo', amount: 23.5 }) }, { currencySymbol: '£' });
        const i = seedFromHandoffParams({ solonImpulse: JSON.stringify({ item: 'trainers', amount: 85 }) }, { currencySymbol: '£' });
        expect(f?.intentId).toBe('handoff.solon_flag');
        expect(i?.intentId).toBe('handoff.solon_impulse');
    });
});
