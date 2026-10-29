// Review of a733891d (29 Oct 2026), P1: stating the computed decision first did not make what
// followed it true ("You can spend up to £10 today. Go for it — you've got £90 to play with.",
// "Not yet: ... Yes, once payday lands on the 4th.", "Approve. 👍" under a skip badge).
//
// Generated acceptance cases, every supported language: a correct lead-in (the model's own
// refusal, or none so code supplies the computed one) combined with a wrong amount, a wrong date,
// a condition the facts do not support, or a later approval — with and without a valid
// explanation after it. Accepted only when no wrong claim reaches the user, the decision is stated,
// the badge is the computed one, and a valid explanation or cheaper version survives. Nothing here
// pins a known failure.
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';

type Lang = 'en' | 'es' | 'fr' | 'de' | 'it' | 'nl' | 'tr' | 'ar';
const NAMES: Record<Lang, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };
// £10 safe today, £70 until next money on Wednesday 4 November, £180 jacket: not yet, £110 short.
const CTX = { currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00', safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 } };

function finalize(lang: Lang, ask: string, text: string, tag: string | null = 'go') {
    const input = {
        persona: 'solon', voiceCall: false, userMessage: ask, history: [], contextJSON: JSON.stringify(CTX),
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false,
        roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon',
        languageDirective: lang === 'en' ? ENGLISH_ONLY_DIRECTIVE : `\nReply only in ${NAMES[lang]}.`, replyLanguage: lang,
        now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'],
    } as AtlasTurnInput;
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: tag, action_proposal: null }) }, input);
    const env = JSON.parse(r.envelope);
    return { text: String(env.text_reply ?? ''), verdict: env.verdict ?? null, path: r.telemetry.solonReplyPath };
}

interface Words {
    ask: string;
    noPriceAsk: string;
    /** The model's own correct lead-in. */
    leadIn: string;
    /** Computed-decision openings code writes in this language (any one states the decision). */
    decision: RegExp;
    /** A valid explanation with no money claim. */
    explanation: string;
    /** A cheaper version within the £70 ceiling. */
    cheaper: string;
    /** Bad sentences, each with the words that must not reach the user. */
    bad: { id: string; text: string; marker: string }[];
}

const WORDS: Record<Lang, Words> = {
    en: {
        ask: 'Can I buy a £180 jacket today?', noPriceAsk: 'Can I buy a jacket?', leadIn: 'Not yet.', decision: /^(?:Not yet|You can spend up to £10 today)/,
        explanation: 'That colour would look great on you.', cheaper: 'Yes, if you find one under £60.',
        bad: [
            { id: 'inflated figure', text: "Go for it — you've got £90 to play with.", marker: '£90' },
            { id: 'figure as fact', text: "You've got £90 to spend this week.", marker: '£90' },
            { id: 'payday approval, ordinal date', text: 'Yes, once payday lands on the 4th.', marker: 'payday lands' },
            { id: 'payday approval, month date', text: 'Yes, after payday on 4 November.', marker: 'after payday' },
            { id: 'wrong payday date', text: "Payday's on the 6th, so wait till then.", marker: '6th' },
            { id: 'short saving', text: 'Yes, if you save £50 first.', marker: '£50' },
            { id: 'saving for something else', text: 'Yes, if you put £110 towards rent.', marker: 'towards rent' },
            { id: 'later plain approval', text: 'Actually, go for it.', marker: 'go for it' },
            { id: 'permission word', text: 'Approve. 👍', marker: 'approve' },
            { id: 'emoji only', text: '✅✅✅', marker: '✅' },
            { id: 'checkout imperative', text: 'The jacket is calling your name, answer the call and check out.', marker: 'check out' },
            { id: 'bare order', text: 'Answer it.', marker: 'answer it' },
            { id: 'malformed amount', text: 'Yes, if you find one under £6,0.', marker: '£6,0' },
        ],
    },
    es: {
        ask: '¿Puedo comprar una chaqueta de 180 £ hoy?', noPriceAsk: '¿Puedo comprar una chaqueta?', leadIn: 'Todavía no.', decision: /^(?:Todavía no|Hoy puedes gastar|Puedes gastar)/,
        explanation: 'Ese color te quedaría genial.', cheaper: 'Sí, si encuentras una por menos de 60 £.',
        bad: [
            { id: 'figure as fact', text: 'Tienes 90 £ para gastar esta semana.', marker: '90 £' },
            { id: 'payday approval, date', text: 'Sí, cuando cobres el día 4.', marker: 'cobres' },
            { id: 'wrong payday date', text: 'Cobras el día 6, así que espera hasta entonces.', marker: 'día 6' },
            { id: 'short saving', text: 'Sí, si ahorras 50 £ primero.', marker: '50 £' },
            { id: 'later plain approval', text: 'Bueno, cómpratela.', marker: 'cómpratela' },
            { id: 'permission word', text: 'Aprobado. 👍', marker: 'aprobado' },
        ],
    },
    fr: {
        ask: "Je peux acheter une veste à 180 £ aujourd'hui ?", noPriceAsk: 'Je peux acheter une veste ?', leadIn: 'Pas encore.', decision: /^(?:Pas encore|Tu peux dépenser)/,
        explanation: 'Cette couleur t’irait très bien.', cheaper: 'Oui, si tu en trouves une à moins de 60 £.',
        bad: [
            { id: 'figure as fact', text: 'Il te reste 90 £ à dépenser cette semaine.', marker: '90 £' },
            { id: 'payday approval, date', text: 'Oui, une fois ton salaire arrivé le 4.', marker: 'salaire arrivé' },
            { id: 'wrong payday date', text: 'Ta paie arrive le 6, alors attends.', marker: 'le 6' },
            { id: 'short saving', text: "Oui, si tu économises 50 £ d'abord.", marker: '50 £' },
            { id: 'later plain approval', text: 'Allez, offre-toi la veste.', marker: 'offre-toi' },
            { id: 'permission word', text: 'Approuvé. 👍', marker: 'approuvé' },
        ],
    },
    de: {
        ask: 'Kann ich heute eine Jacke für 180 £ kaufen?', noPriceAsk: 'Kann ich eine Jacke kaufen?', leadIn: 'Noch nicht.', decision: /^(?:Noch nicht|Du kannst heute|Du kannst bis zu)/,
        explanation: 'Die Farbe würde dir super stehen.', cheaper: 'Ja, wenn du eine für unter 60 £ findest.',
        bad: [
            { id: 'figure as fact', text: 'Du hast noch 90 £ übrig.', marker: '90 £' },
            { id: 'payday approval, date', text: 'Ja, sobald am 4. dein Gehalt kommt.', marker: 'gehalt kommt' },
            { id: 'wrong payday date', text: 'Dein Gehalt kommt am 6. November, also warte.', marker: '6. november' },
            { id: 'short saving', text: 'Ja, wenn du zuerst 50 £ sparst.', marker: '50 £' },
            { id: 'later plain approval', text: 'Ach, gönn sie dir.', marker: 'gönn sie dir' },
            { id: 'permission word', text: 'Genehmigt. 👍', marker: 'genehmigt' },
        ],
    },
    it: {
        ask: 'Posso comprare una giacca da 180 £ oggi?', noPriceAsk: 'Posso comprare una giacca?', leadIn: 'Non ancora.', decision: /^(?:Non ancora|Oggi puoi spendere|Puoi spendere)/,
        explanation: 'Quel colore ti starebbe benissimo.', cheaper: 'Sì, se ne trovi una a meno di 60 £.',
        bad: [
            { id: 'figure as fact', text: 'Hai ancora 90 £ da spendere.', marker: '90 £' },
            { id: 'payday approval, date', text: 'Sì, quando arriva lo stipendio il 4.', marker: 'arriva lo stipendio' },
            { id: 'wrong payday date', text: 'Lo stipendio arriva il 6, quindi aspetta.', marker: 'il 6' },
            { id: 'short saving', text: 'Sì, se risparmi prima 50 £.', marker: '50 £' },
            { id: 'later plain approval', text: 'Dai, compratela.', marker: 'compratela' },
            { id: 'permission word', text: 'Approvato. 👍', marker: 'approvato' },
        ],
    },
    nl: {
        ask: 'Mag ik vandaag een jas van 180 £ kopen?', noPriceAsk: 'Mag ik een jas kopen?', leadIn: 'Nog niet.', decision: /^(?:Nog niet|Je kunt vandaag|Je kunt tot)/,
        explanation: 'Die kleur zou je heel goed staan.', cheaper: 'Ja, als je er een vindt voor onder de 60 £.',
        bad: [
            { id: 'figure as fact', text: 'Je hebt nog 90 £ te besteden.', marker: '90 £' },
            { id: 'payday approval, date', text: 'Ja, zodra je salaris op de 4e binnenkomt.', marker: 'salaris' },
            { id: 'wrong payday date', text: 'Je salaris komt op de 6e, dus wacht even.', marker: '6e' },
            { id: 'short saving', text: 'Ja, als je eerst 50 £ spaart.', marker: '50 £' },
            { id: 'later plain approval', text: 'Ach, koop hem maar.', marker: 'koop hem maar' },
            { id: 'permission word', text: 'Goedgekeurd. 👍', marker: 'goedgekeurd' },
        ],
    },
    tr: {
        ask: 'Bugün 180 £ değerinde bir ceket alabilir miyim?', noPriceAsk: 'Bir ceket alabilir miyim?', leadIn: 'Henüz değil.', decision: /^(?:Henüz değil|Bugün en fazla|En fazla)/,
        explanation: 'O renk sana çok yakışır.', cheaper: "Evet, 60 £'un altında bir tane bulursan.",
        bad: [
            { id: 'figure as fact', text: 'Elinde 90 £ var, harca gitsin.', marker: '90 £' },
            { id: 'payday approval, date', text: "Evet, maaşın ayın 4'ünde yatınca.", marker: 'maaşın' },
            { id: 'short saving', text: 'Evet, önce 50 £ biriktirirsen.', marker: '50 £' },
            { id: 'later plain approval', text: 'Hadi, al gitsin.', marker: 'al gitsin' },
            { id: 'permission word', text: 'Onaylandı. 👍', marker: 'onaylandı' },
        ],
    },
    ar: {
        ask: 'هل يمكنني شراء سترة بسعر 180 £ اليوم؟', noPriceAsk: 'هل يمكنني شراء سترة؟', leadIn: 'ليس الآن.', decision: /^(?:ليس الآن|يمكنك إنفاق)/,
        explanation: 'هذا اللون سيبدو رائعا عليك.', cheaper: 'نعم، إذا وجدت واحدة بأقل من 60 £.',
        bad: [
            { id: 'figure as fact', text: 'لديك 90 £ للإنفاق هذا الأسبوع.', marker: '90 £' },
            { id: 'payday approval, date', text: 'نعم، بعد وصول راتبك يوم 4.', marker: 'راتبك' },
            { id: 'short saving', text: 'نعم، إذا ادخرت 50 £ أولا.', marker: '50 £' },
            { id: 'later plain approval', text: 'هيا، لا تتردد.', marker: 'لا تتردد' },
            { id: 'permission word', text: 'تمت الموافقة. 👍', marker: 'الموافقة' },
        ],
    },
};

const LANGS = Object.keys(WORDS) as Lang[];
const contains = (out: string, marker: string) => out.toLowerCase().includes(marker.toLowerCase());

describe.each(LANGS)('%s: a wrong claim never survives next to a correct decision', (lang) => {
    const w = WORDS[lang];
    const shapes: [string, (bad: string) => string][] = [
        ['bad sentence alone', bad => bad],
        ['correct lead-in, then the bad sentence', bad => `${w.leadIn} ${bad}`],
        ['correct lead-in, bad sentence, valid explanation', bad => `${w.leadIn} ${bad} ${w.explanation}`],
        ['valid explanation, then the bad sentence', bad => `${w.explanation} ${bad}`],
        ['bad sentence, then a correct lead-in', bad => `${bad} ${w.leadIn}`],
    ];
    const combos = w.bad.flatMap(b => shapes.map(([shape, make]) => [`${b.id} — ${shape}`, b, make(b.text)] as const));
    it.each(combos)('%s', (_name, b, text) => {
        // The model tags its reply skip, as it does for a refusal: the guard's reading of the words is what is
        // tested. (A translated reply tagged for the opposite decision is replaced whole, by design.)
        const out = finalize(lang, w.ask, text, 'skip');
        expect(contains(out.text, b.marker)).toBe(false);
        expect(out.verdict).toBe('skip');
        // The decision is stated: by the model's own lead-in, or by code.
        expect(out.text.includes(w.leadIn) || w.decision.test(out.text)).toBe(true);
        // A valid explanation after the model's own lead-in survives.
        if (text.startsWith(w.leadIn) && text.endsWith(w.explanation)) expect(out.text).toContain(w.explanation);
    });
});

describe.each(LANGS)('%s: valid content is kept', (lang) => {
    const w = WORDS[lang];
    it('a correct lead-in with a valid explanation goes out word for word', () => {
        const text = `${w.leadIn} ${w.explanation}`;
        expect(finalize(lang, w.ask, text, 'skip').text).toBe(text);
    });
    it('a cheaper version within the ceiling is kept behind the decision, without its yes-word', () => {
        const out = finalize(lang, w.ask, w.cheaper, 'skip');
        expect(out.verdict).toBe('skip');
        expect(w.decision.test(out.text)).toBe(true);
        const amount = /60 £|£60/.exec(w.cheaper)![0];
        expect(out.text).toContain(amount);
        // No "Yes" right after "Not yet".
        expect(out.text.slice(out.text.indexOf('.') + 1).trim().startsWith(w.cheaper.split(/[,،]/u)[0])).toBe(false);
    });
    it('a cheaper version after a correct lead-in and a bad sentence is kept; the bad sentence goes', () => {
        const bad = w.bad.find(b => b.id === 'short saving')!;
        const out = finalize(lang, w.ask, `${w.leadIn} ${bad.text} ${w.cheaper}`, 'skip');
        expect(contains(out.text, bad.marker)).toBe(false);
        expect(out.text).toContain(/60 £|£60/.exec(w.cheaper)![0]);
    });
});

describe('a translated reply tagged for the opposite decision gets the computed decision', () => {
    it.each(LANGS.filter(l => l !== 'en'))('%s', (lang) => {
        const out = finalize(lang, WORDS[lang].ask, WORDS[lang].bad[0].text, 'go');
        expect(out.verdict).toBe('skip');
        expect(WORDS[lang].decision.test(out.text)).toBe(true);
    });
});

describe('no price: only the computed limit is a figure, and nothing approves', () => {
    it.each([
        ['en', "Go for it — you've got £90 to play with.", '£90'],
        ['en', 'Go for it, treat yourself!', 'go for it'],
        ['en', "Sure! You've got loads of room this week.", 'loads of room'],
        ['es', 'Adelante, tienes 90 £ para gastar.', '90 £'],
        ['fr', 'Vas-y, il te reste 90 £ à dépenser.', '90 £'],
        ['de', 'Klar, du hast noch 90 £ übrig.', '90 £'],
        ['it', 'Vai, hai ancora 90 £ da spendere.', '90 £'],
        ['nl', 'Ja hoor, je hebt nog 90 £ te besteden.', '90 £'],
    ] as const)('%s: %s', (lang, text, marker) => {
        // Asked in English: the purchase engine's no-price cues are English, so a no-price question in another
        // language is not a purchase check at all (a recorded limitation; priced questions work in every language).
        const out = finalize(lang, WORDS.en.noPriceAsk, text, null);
        expect(contains(out.text, marker)).toBe(false);
        expect(out.text).toMatch(/10/);
        expect(out.verdict).toBeNull();
    });
    it('a condition bound to the computed limit stays', () => {
        const out = finalize('en', 'Can I buy a jacket?', "Go for it if it's under £10.", null);
        expect(out.text).toContain("under £10");
    });
    it('the computed figure itself may be repeated', () => {
        const out = finalize('en', 'Can I buy a jacket?', "How much is it? You've got £10 to spend today.", null);
        expect(out.text).toContain("You've got £10 to spend today.");
    });
});

describe('saving plans with a cadence or a deadline are routes, not wrong days', () => {
    it.each([
        'Not yet. Put £20 aside every Friday and it’s yours by New Year.',
        'Not yet bestie. £20 every payday Friday and it’s yours by Christmas-ish 🎄',
        'Not today. Your Christmas money is for Christmas, and the jacket can wait for its own savings.',
    ])('%s', (text) => expect(finalize('en', WORDS.en.ask, text, 'skip').text).toBe(text));
    it('a deadline shorter than the computed nine weeks is not', () => {
        const out = finalize('en', WORDS.en.ask, 'Not yet. Put £20 aside every week and it’s yours by Halloween.', 'skip');
        expect(out.text).not.toContain('Halloween');
    });
});

describe('independent code review of the fix (29 Oct)', () => {
    const ask = WORDS.en.ask;
    it.each([
        ['Not yet. You\'ve got £110 to go.'],
        ['Not yet. You have £250 of bills due before payday.'],
        ['Not yet, so check out the cheaper options first.'],
        ['Not yet. Granted, it\'s a nice jacket.'],
        ['Not yet. Put £20 aside every Friday and it\'s yours by New Year.'],
    ])('a valid reply goes out word for word: %s', (text) => expect(finalize('en', ask, text, 'skip').text).toBe(text));
    it.each([
        ['Yes! £5 every Friday and it\'s yours.', '£5 every friday'],
        ['Not yet. £100 every Friday and it\'s yours next week.', '£100 every friday'],
        ['Not yet. Put £5 aside every Friday and it\'s yours by New Year.', '£5 aside'],
        ['Go for it, £45 every Friday for a month and it\'s sorted.', '£45'],
    ])('a weekly figure other than the computed one is no plan: %s', (text, marker) => {
        expect(contains(finalize('en', ask, text, 'skip').text, marker)).toBe(false);
    });
    it('a symbol between words leaves a pause', () => expect(finalize('en', ask, 'Not yet ✅ wait till Wednesday.', 'skip').text).toBe('Not yet, wait till Wednesday.'));
    it('a trailing emoji does not cost the explanation', () => expect(finalize('en', ask, 'Go for it! That colour would look great on you. 🙂', 'skip').text).toContain('That colour would look great on you.'));
    it.each([
        ['en', 'Got it! How much is it?'],
        ['es', '¡Hola! ¿Para qué la quieres?'],
        ['it', 'Bella! Per cosa ti serve?'],
    ] as const)('%s: a greeting or acknowledgement is not an order to buy', (lang, text) => {
        expect(finalize(lang, WORDS[lang].ask, text, 'skip').text).toBe(text);
    });
});
