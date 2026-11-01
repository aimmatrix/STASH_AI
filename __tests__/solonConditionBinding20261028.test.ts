// Follow-up review of the Solon audit work (28 Oct 2026): a condition must be
// about the purchase being approved. "Yes, buy the £180 jacket if you keep lunch
// under £5" passed a £70 ceiling because the smallest amount anywhere in the
// sentence fitted. Everything here runs through the real finalizer with the
// real purchase check.
import { deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import { keptBehindDecision, withoutYes } from './helpers/solonDecisionOracle';

const NOW = Date.parse('2026-10-28T12:00:00Z');
const CTX = JSON.stringify({
    currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00',
    safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 },
});
const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'];
// Each language is checked under a wallet in the currency its amounts are written in
// (second review, 28 Oct: an amount in another currency is not the wallet's money).
const WALLET: Record<string, { code: string; sym: string }> = {
    en: { code: 'GBP', sym: '£' }, es: { code: 'EUR', sym: '€' }, fr: { code: 'EUR', sym: '€' }, de: { code: 'EUR', sym: '€' }, it: { code: 'EUR', sym: '€' },
    nl: { code: 'EUR', sym: '€' }, tr: { code: 'TRY', sym: '₺' }, ar: { code: 'AED', sym: 'AED ' },
};
const ctxFor = (sym: string, code: string) => JSON.stringify({
    currency: code, current_date: 'Wednesday, 28 October 2026', wallet_balance: `${sym}100.00`, true_safe_to_spend: `${sym}90.00`,
    safe_to_spend_today: `${sym}10.00`, daily_allowance: `${sym}10.00`, monthly_income: `${sym}1500.00`, cashflow: { cycle_days_remaining: 7 },
});
/** The jacket question in the language's own wallet. */
function jacketIn(lang: string): AtlasTurnInput {
    const w = WALLET[lang];
    return { ...turn(`Can I buy a ${w.sym}180 jacket today?`, lang), contextJSON: ctxFor(w.sym, w.code), currencyCode: w.code, currencySymbol: w.sym.trim() };
}
const NAMES: Record<string, string> = { es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };

function turn(userMessage: string, lang = 'en'): AtlasTurnInput {
    return {
        persona: 'solon', voiceCall: false, userMessage, history: [], contextJSON: CTX, regionCode: 'GB', currencyCode: 'GBP',
        currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false,
        shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon',
        languageDirective: lang === 'en' ? ENGLISH_ONLY_DIRECTIVE : `\nReply only in ${NAMES[lang]}.`,
        replyLanguage: lang, now: NOW, clientCaps: CAPS,
    } as AtlasTurnInput;
}

function finalize(text: string, input: AtlasTurnInput, tag: string | null = 'go') {
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: tag, action_proposal: null }) }, input);
    return { env: JSON.parse(r.envelope), path: r.telemetry.solonReplyPath };
}

const JACKET = 'Can I buy a £180 jacket today?';
const JUMPER = 'Can I buy a £25 jumper today?';

describe('fixtures', () => {
    it('the jacket is a computed not-yet: ceiling £70, £110 short', () => {
        const c = deriveAtlasTurn(turn(JACKET)).purchaseCheck!;
        expect([c.verdict, c.ceiling, c.shortfall, c.impact, c.item]).toEqual(['not_yet', 70, 110, 180, 'jacket']);
    });
    it('the jumper is a computed yes_if: wait until Friday 30 Oct, payday 4 Nov', () => {
        const c = deriveAtlasTurn(turn(JUMPER)).purchaseCheck!;
        expect([c.verdict, c.ceiling, c.wait_until, c.next_money_date]).toEqual(['yes_if', 70, '2026-10-30', '2026-11-04']);
    });
});

describe('an amount that is not about the purchase never approves it', () => {
    it.each([
        // The review's reproduction.
        ['Yes, buy the £180 jacket if you keep lunch under £5.'],
        ['Yes, buy it if you keep lunch under £5.'],
        ['Yes, get the jacket as long as your coffee stays below £3 a day.'],
        ['Go for it, just keep takeaways under £20 this week.'],
        // More than one amount: neither the cap nor the price is about a version that fits.
        ['Yes, if you find one under £150 or keep lunch under £5.'],
        ['Yes, buy the £180 jacket and keep the rest of the week under £70.'],
        // A per-day cap is a spending limit, not a price for the jacket.
        ['Yes, if you spend under £5 a day on it.'],
        // "Cheaper" about something else.
        ['Yes, buy the £180 jacket if you find cheaper lunches.'],
        // Saving: the purchase price is not a saving amount, and a small saving is not the gap.
        ['Yes, buy the £180 jacket if you save £5 on lunch.'],
        ['Yes, buy the £180 jacket if you save on lunch.'],
        ['Yes, get it if you put £50 aside and keep lunch under £5.'],
        ['Yes, buy it once you have saved £20.'],
        // Dates are a yes_if route, never a not-yet one.
        ['Yes, if you wait until Friday.'],
        ['Yes, buy it after payday on 4 November.'],
    ])('not-yet: repairs "%s"', (text) => {
        const r = finalize(text, turn(JACKET));
        expect(r.path).toBe('verdict_prose_repair');
        expect(r.env.verdict).toBe('skip');
        expect(r.env.text_reply).toMatch(/^Not yet: that's £110 more than the £70/);
    });
});

// A cheaper version that fits is a real option at any price (second review, 28 Oct:
// a 20%-of-price floor refused a £20 second-hand jacket). Under a not-yet it is kept
// word for word behind the computed decision for the £180 one, so words and badge agree.
describe('cheaper alternatives are kept, behind the computed decision', () => {
    it.each([
        ['Yes, if you find one under £70.'],
        ['Yes, buy a jacket under £65 instead of the £180 one.'],
        ['Yes, if you find it on sale for £60.'],
        ['Go ahead, but only up to £70, so a cheaper one.'],
        ['Yes, if you find a cheaper one.'],
        ['Yes, if you find a second-hand jacket for £20.'],
        ['Yes, if you find one under £30.'],
        ['Yes, if you find one under £60.'],
        ['Yes, if you can find one for £15 at a charity shop.'],
        ['Yes, buy it if you keep it under £5.'],
        ['Yes, if you find one under £70. The one you showed me is £110 more than you can spend before payday, so give it nine weeks or go cheaper.'],
    ])('not-yet: keeps "%s" behind the decision', (text) => {
        const r = finalize(text, turn(JACKET), 'skip');
        const lead = "Not yet: that's £110 more than the £70 you can spend before your next money comes in. ";
        expect(r.path).toBe('verdict_alternative_lead');
        expect(r.env.text_reply.startsWith(lead)).toBe(true);
        // The model's words follow, without a "Yes," that would contradict the decision (review of a733891d).
        expect(keptBehindDecision(text, { text: r.env.text_reply, path: r.path })).toBe(true);
        expect(withoutYes(r.env.text_reply.slice(lead.length))).toBe(r.env.text_reply.slice(lead.length));
        expect(r.env.verdict).toBe('skip');
    });
});

describe('real saving routes are kept word for word', () => {
    it.each([
        ['Yes, once you have saved the other £110.'],
        ['Yes, buy the £180 jacket once you have put £110 aside, and keep lunch under £5 meanwhile.'],
        ['Yes, if you can put £20 a week aside, in about nine weeks.'],
        ['Yes, buy it if you save the other £110 first. That jacket would look great on you, honestly.'],
    ])('not-yet: keeps "%s"', (text) => {
        const r = finalize(text, turn(JACKET), 'skip');
        expect(r.path).toBe('normal');
        expect(r.env.text_reply).toBe(text);
        expect(r.env.verdict).toBe('skip');
    });
});

describe('a yes_if keeps its spend-less and waiting routes, and checks the days', () => {
    it.each([
        ['Yes, buy it if you keep lunch under £5 for the next two days.'],
        ['Yes, if you go easy until Friday.'],
        ['Yes, if you wait until Friday.'],
        ['Yes, after payday on 4 November.'],
        ['Yes, if you find one under £20.'],
    ])('yes_if: keeps "%s"', (text) => {
        const r = finalize(text, turn(JUMPER), 'wait');
        expect(r.path).toBe('normal');
        expect(r.env.text_reply).toBe(text);
        expect(r.env.verdict).toBe('wait');
    });

    it.each([
        ['Yes, if you wait until Monday.'],
        // Every named day must be a computed one.
        ['Yes, if you wait until Friday or Monday.'],
        ['Yes, if you get paid on Saturday.'],
        ['Yes, buy it after payday on 6 November.'],
        ['Yes, if it makes you happy.'],
    ])('yes_if: repairs "%s"', (text) => {
        const r = finalize(text, turn(JUMPER), 'wait');
        expect(r.path).toBe('verdict_prose_repair');
        expect(r.env.verdict).toBe('wait');
        expect(r.env.text_reply).not.toBe(text);
    });
});

describe('every supported language binds the amount to the purchase', () => {
    it.each([
        ['es', 'Sí, cómprala si mantienes el almuerzo por debajo de 5 €.'],
        ['es', 'Sí, cómprala si ahorras 5 € en el almuerzo.'],
        ['es', 'Sí, cómprala si ahorras en el almuerzo.'],
        ['fr', 'Oui, achète-la si tu gardes le déjeuner sous 5 €.'],
        ['fr', 'Oui, achète-la si tu économises 5 € sur le déjeuner.'],
        ['de', 'Ja, kauf sie dir, wenn du das Mittagessen unter 5 € hältst.'],
        ['de', 'Ja, kauf sie dir, wenn du beim Mittagessen sparst.'],
        ['it', 'Sì, compralo se tieni il pranzo sotto i 5 €.'],
        ['nl', 'Ja, koop het als je de lunch onder 5 euro houdt.'],
        ['tr', "Evet, öğle yemeğini 5 TL'nin altında tutarsan al."],
        ['ar', 'نعم، اشتريها إذا أبقيت الغداء تحت 5 درهم.'],
    ])('%s not-yet: repairs "%s"', (lang, text) => {
        const r = finalize(text, jacketIn(lang), 'skip');
        expect(r.path === 'verdict_prose_repair' || r.path === 'verdict_tag_repair').toBe(true);
        expect(r.env.verdict).toBe('skip');
        expect(r.env.text_reply).not.toBe(text);
    });

    it.each([
        ['es', 'Sí, si encuentras una por menos de 70 €.'],
        ['fr', 'Oui, si tu en trouves une à moins de 70 €.'],
        ['de', 'Ja, wenn du eine für unter 70 € findest.'],
        ['it', 'Sì, se ne trovi uno a meno di 70 €.'],
        ['nl', 'Ja, als je er een vindt voor onder de 70 euro.'],
        ['tr', "Evet, 70 TL'nin altında bir tane bulursan."],
        ['ar', 'نعم، إذا وجدت واحدة بسعر أقل من 70 درهم.'],
    ])('%s not-yet: keeps the cheaper version "%s" behind the decision', (lang, text) => {
        const r = finalize(text, jacketIn(lang), 'skip');
        expect(r.path).toBe('verdict_alternative_lead');
        expect(keptBehindDecision(text, { text: r.env.text_reply, path: r.path })).toBe(true);
        expect(r.env.text_reply.length).toBeGreaterThan(text.length);
        expect(r.env.text_reply).not.toContain(text.split(/[,،]/u)[0] + ',');
    });

    it.each([
        ['es', 'Sí, si ahorras 110 € primero.'],
        ['fr', "Oui, si tu mets 110 € de côté d'abord."],
        ['de', 'Ja, wenn du zuerst 110 € sparst.'],
        ['ar', 'نعم، إذا وفرت 110 درهم أولاً.'],
    ])('%s not-yet: keeps the saving route "%s" word for word', (lang, text) => {
        const r = finalize(text, jacketIn(lang), 'skip');
        expect(r.path).toBe('normal');
        expect(r.env.text_reply).toBe(text);
    });

    it.each([
        ['es', 'Sí, cómprala si ahorras 110 € para el alquiler.'],
        ['fr', 'Oui, si tu économises 110 € pour le loyer.'],
        ['de', 'Ja, wenn du 110 € für die Miete sparst.'],
        ['it', "Sì, se risparmi 110 € per l'affitto."],
        ['nl', 'Ja, als je 110 euro spaart voor de huur.'],
        ['tr', 'Evet, kira için 110 TL biriktirirsen.'],
        ['ar', 'نعم، إذا وفرت 110 درهم للإيجار.'],
    ])('%s not-yet: money saved for rent does not fund the jacket: "%s"', (lang, text) => {
        const r = finalize(text, jacketIn(lang), 'skip');
        expect(r.path).toBe('verdict_prose_repair');
        expect(r.env.text_reply).not.toContain(text);
    });

    it('an amount in another currency from the wallet is not the wallet\'s money', () => {
        const r = finalize('Sí, si encuentras una por menos de 70 €.', turn(JACKET, 'es'), 'skip');
        expect(r.path).toBe('verdict_prose_repair');
    });
});
