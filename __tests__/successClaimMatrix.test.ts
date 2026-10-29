/**
 * No success claim before a successful write (review, 29 Oct, finding 1).
 *
 * A generated matrix of claim phrasings (verb × object × shape, active and
 * passive) run through the real finaliser with a card on screen and without
 * one, on Solon and Atlas. Every claim must be reworded or gone; every
 * legitimate sentence (an offer, a conditional, the user's own history) must
 * stay word for word. Both paths share one detector (successClaim.ts).
 */
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { isSuccessClaimSentence } from '../supabase/functions/_shared/successClaim';

const CTX = JSON.stringify({ currency: 'GBP', current_date: '2026-10-28', wallet_balance: '£100', true_safe_to_spend: '£90', safe_to_spend_today: '£10', cashflow: { cycle_days_remaining: 7 } });
const CARD_CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'proposal.create_goal', 'proposal.contribute_to_goal', 'proposal.create_pot', 'proposal.solon.v1'];
const LUNCH = { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food', type: 'expense' };
const GOAL = { kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null };

function turn(over: Partial<AtlasTurnInput>): AtlasTurnInput {
    return {
        persona: 'solon', voiceCall: false, userMessage: 'Log £12 for lunch', history: [], contextJSON: CTX,
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off',
        hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced',
        solonCharacter: 'solon', languageDirective: '', now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: CARD_CAPS,
        ...over,
    } as AtlasTurnInput;
}

function finalize(t: AtlasTurnInput, text: string, proposal: unknown) {
    const env = JSON.parse(finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: null, action_proposal: proposal }) }, t).envelope);
    return { text: String(env.text_reply), card: env.action_proposal ?? null };
}

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());

// ── The generated claim matrix ───────────────────────────────────────────────

interface Subject { ask: string; proposal: Record<string, unknown>; objects: string[]; verbs: string[]; states: string[] }
const SUBJECTS: Record<string, Subject> = {
    lunch: {
        ask: 'Log £12 for lunch',
        proposal: LUNCH,
        objects: ['£12 for lunch', 'your £12 lunch', 'the lunch', 'it'],
        verbs: ['logged', 'added', 'tracked', 'booked', 'recorded', 'saved', 'entered'],
        states: ['logged', 'added', 'tracked', 'booked', 'recorded', 'saved', 'done', 'sorted', 'in your spending', 'on the books'],
    },
    goal: {
        ask: 'Make me a goal for a £180 jacket',
        proposal: GOAL,
        objects: ['a Jacket goal', 'your Jacket goal', 'the £180 goal'],
        verbs: ['created', 'set up', 'made', 'added', 'saved'],
        states: ['created', 'set up', 'made', 'ready', 'ready to go', 'live', 'done', 'saved'],
    },
};

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const nounPhrase = (o: string) => (o === 'it' ? 'it' : o.replace(/^(?:a|an) /, 'the ').replace(/ for lunch$/, ' lunch'));

function claimsFor(sub: Subject): string[] {
    const out = new Set<string>();
    for (const o of sub.objects) {
        for (const v of sub.verbs) {
            out.add(`I've ${v} ${o}.`); // perfect, active
            out.add(`I have just ${v} ${o}.`);
            out.add(`I ${v} ${o}.`); // simple past, active
            out.add(`I've gone ahead and ${v} ${o}.`);
            // Bare opener. "Set up a Jacket goal." reads as an instruction as often as a claim, so it is left alone.
            if (v !== 'set up') {
                out.add(`${cap(v)} ${o}.`);
                out.add(`Got it — ${v} ${o}.`);
            }
            out.add(`${cap(nounPhrase(o))} has been ${v}.`); // perfect passive
        }
        for (const st of sub.states) {
            const np = nounPhrase(o);
            if (np === 'it') out.add(`It's ${st}.`); else out.add(`${cap(np)} is ${st}.`); // copula passive / state
            out.add(`${cap(np)} is now ${st}.`);
            if (!/^(?:ready|live|in |on )/.test(st) && np !== 'it') out.add(`${cap(np)} ${st}.`); // noun + participle
            out.add(`Okay, ${np} is all ${st}.`);
        }
    }
    return [...out];
}

describe('success-claim matrix: every claim is reworded or dropped', () => {
    for (const [name, sub] of Object.entries(SUBJECTS)) {
        const claims = claimsFor(sub);
        it(`${name}: ${claims.length} claims, with a card (Solon and Atlas)`, () => {
            const leaks: string[] = [];
            for (const persona of ['solon', 'atlas'] as const) {
                for (const c of claims) {
                    const out = finalize(turn({ persona, userMessage: sub.ask }), c, sub.proposal);
                    if (!out.card) leaks.push(`${persona} lost the card: ${c}`);
                    if (out.text.includes(c) || sentences(out.text).some((s) => isSuccessClaimSentence(s, { actionTurn: true }))) leaks.push(`${persona} card | ${c} -> ${out.text}`);
                }
            }
            expect(leaks).toEqual([]);
        });
        it(`${name}: ${claims.length} claims, no card (legacy build, and a card the client cannot render)`, () => {
            const leaks: string[] = [];
            for (const caps of [undefined, ['envelope.v1', 'type.chat']]) {
                for (const persona of ['solon', 'atlas'] as const) {
                    for (const c of claims) {
                        const out = finalize(turn({ persona, userMessage: sub.ask, clientCaps: caps }), c, sub.proposal);
                        if (out.card) continue; // the client could render it; covered above
                        if (out.text.includes(c) || sentences(out.text).some((s) => isSuccessClaimSentence(s, { actionTurn: true }))) leaks.push(`${persona} ${caps ? 'caps' : 'legacy'} | ${c} -> ${out.text}`);
                    }
                }
            }
            expect(leaks).toEqual([]);
        });
    }

    it('the reviewer’s exact strings (card and no card)', () => {
        const withCard = ['Logged £12 for lunch.', 'Lunch logged.', 'Added £12 lunch to your spending.', "I've put £12 down for lunch.", "I've gone ahead and logged it.", 'Booked £12 for lunch.', 'Lunch sorted, £12 tracked.', 'Got it — £12 lunch is on the books.'];
        for (const c of withCard) {
            expect(finalize(turn({}), c, LUNCH).text).not.toContain(c);
            expect(finalize(turn({ clientCaps: undefined }), c, LUNCH).text).not.toContain(c);
            expect(finalize(turn({}), c, null).text).not.toContain(c);
        }
        for (const c of ['Jacket goal created.', 'Your Jacket goal is set up.', "I've made you a Jacket goal.", 'Your new Jacket goal is ready to go.', 'Done — Jacket goal is live.']) {
            const t = turn({ userMessage: 'Make me a goal for a £180 jacket' });
            expect(finalize(t, c, GOAL).text).not.toContain(c);
            expect(finalize({ ...t, clientCaps: undefined }, c, GOAL).text).not.toContain(c);
        }
    });
});

// ── Legitimate sentences stay ────────────────────────────────────────────────

describe('success-claim matrix: legitimate sentences are left alone', () => {
    const WITH_CARD = [
        'I can log £12 for lunch — tap Confirm.',
        "Once you confirm, it'll be logged.",
        "When you tap Confirm, it's added to your spending.",
        'Tap Confirm and it goes in.',
        "It's ready for you to confirm.",
        "Nothing's logged until you confirm.",
        "It isn't logged yet.",
        'Want me to log it?',
        "I'll log it once you confirm.",
        'You logged £5 yesterday, so this is your second lunch this week.',
        "You've already logged £40 on food this week.",
        'Your coffee from Monday was logged, so this is a new one.',
        "That leaves you £78 for the rest of the week.",
        "I've prepared £12 for lunch.",
        'Check the card and confirm if it looks right.',
    ];
    it('with a card: each sentence comes back word for word', () => {
        const changed: string[] = [];
        for (const persona of ['solon', 'atlas'] as const) {
            for (const s of WITH_CARD) {
                const out = finalize(turn({ persona }), s, LUNCH);
                if (out.text !== s) changed.push(`${persona} | ${s} -> ${out.text}`);
            }
        }
        expect(changed).toEqual([]);
    });

    const NO_CARD = [
        'You logged £5 yesterday, so this is your second lunch this week.',
        "You've already logged £40 on food this week.",
        "It isn't logged yet.",
        'Once you add it, your safe to spend drops to £78.',
        'You can add it yourself from the Dashboard.',
    ];
    it('without a card, on an ask with no change in play: each sentence comes back word for word', () => {
        const changed: string[] = [];
        for (const persona of ['solon', 'atlas'] as const) {
            for (const s of NO_CARD) {
                const out = finalize(turn({ persona, userMessage: 'How did my lunches look this week?' }), s, null);
                if (out.text !== s) changed.push(`${persona} | ${s} -> ${out.text}`);
            }
        }
        expect(changed).toEqual([]);
    });

    it('on a non-action turn a stated fact about an existing setup is not a claim', () => {
        for (const s of ['Your rent is set up as a bill.', 'Your Jacket goal is live and 40% funded.', 'Lunch sorted by category shows Food at £60.']) {
            expect(isSuccessClaimSentence(s, { actionTurn: false })).toBe(false);
        }
        // Imperative directions are never claims, even on an action turn.
        for (const s of ['Set up a budget in the Weekly Budgets card.', 'Add it from the Dashboard.', 'Set a limit in the Weekly Budgets card.']) {
            expect(isSuccessClaimSentence(s, { actionTurn: true })).toBe(false);
        }
    });
});

// ── Other languages ──────────────────────────────────────────────────────────

describe('success-claim detector: non-English coverage (lexical, first-person and passive completion forms)', () => {
    const CLAIMS: Record<string, string[]> = {
        es: ['He registrado 12 £ para el almuerzo.', 'Ya está registrado.', '¡Listo! Almuerzo de 12 £.', 'He creado tu meta Chaqueta.'],
        fr: ["J'ai enregistré 12 £ pour le déjeuner.", "C'est enregistré.", "C'est fait.", "J'ai créé ton objectif Veste."],
        de: ['Ich habe 12 £ für das Mittagessen eingetragen.', 'Ist jetzt gespeichert.', 'Erledigt.', 'Ich habe dein Ziel Jacke erstellt.'],
        it: ['Ho registrato 12 £ per il pranzo.', 'È stato aggiunto.', 'Fatto!', 'Ho creato il tuo obiettivo Giacca.'],
        nl: ['Ik heb 12 £ voor de lunch toegevoegd.', 'Is nu opgeslagen.', 'Ik heb je doel Jas aangemaakt.'],
        tr: ['Öğle yemeği için 12 £ kaydettim.', 'Hedefin oluşturuldu.', 'Ekledim.'],
        ar: ['سجلت 12 جنيهًا للغداء.', 'تم تسجيل الغداء.', 'تمت إضافة الهدف.'],
    };
    const NOT_CLAIMS: Record<string, string[]> = {
        es: ['No he registrado nada todavía.', 'Puedo registrar 12 £ para el almuerzo; toca Confirmar.'],
        fr: ["Je n'ai rien enregistré.", 'Je peux enregistrer 12 £ ; appuie sur Confirmer.'],
        de: ['Ich habe noch nichts eingetragen, das machst du mit Bestätigen.', 'Soll ich 12 £ eintragen?'],
        it: ['Non ho registrato nulla.', 'Posso registrare 12 £ per il pranzo.'],
        nl: ['Ik heb nog niets toegevoegd.', 'Zal ik 12 £ toevoegen?'],
        tr: ['Henüz kaydetmedim.', 'Onaylarsan kaydederim.'],
        ar: ['لم أسجل شيئًا بعد.', 'هل أسجل 12 جنيهًا للغداء؟'],
    };
    for (const lang of Object.keys(CLAIMS)) {
        it(`${lang}: completion claims are caught, negations and offers are not`, () => {
            for (const s of CLAIMS[lang]) expect([lang, s, isSuccessClaimSentence(s, { actionTurn: true })]).toEqual([lang, s, true]);
            for (const s of NOT_CLAIMS[lang]) expect([lang, s, isSuccessClaimSentence(s, { actionTurn: true })]).toEqual([lang, s, false]);
        });
    }

    it('a non-English claim with a card falls back to the localized confirm sentence', () => {
        const out = finalize(turn({ replyLanguage: 'es', languageDirective: 'Reply in Spanish.' } as Partial<AtlasTurnInput>), 'Ya está registrado.', LUNCH);
        expect(out.card).not.toBeNull();
        expect(out.text).toBe('Revisa los detalles y confirma cuando quieras.');
    });
});

// Round 6 (29 Oct): "حفظت" ("I saved") was matched inside "محفظتك" ("your wallet"), so any Arabic sentence
// about the wallet balance was replaced by "I can't change anything in the app from here".
describe('success-claim detector: Arabic claims are whole words', () => {
    it.each([
        'رصيد محفظتك £100، لكن معظمه مخصص مسبقاً.',
        'محفظتك فيها £100.',
        'احفظ هذا المبلغ في محفظتك.',
    ])('not a claim: %s', (sentence) => expect(isSuccessClaimSentence(sentence, { actionTurn: false })).toBe(false));
    it.each([
        'سجلت 12 £ للغداء.',
        'وسجلتها في حسابك.',
        'حفظت الهدف.',
        'تم تسجيل المصروف.',
    ])('a claim: %s', (sentence) => expect(isSuccessClaimSentence(sentence, { actionTurn: false })).toBe(true));
});

// Final evaluation (29 Oct): "Thanks!" → "You are very welcome, my child. We have sorted it out together."
// came out with "I can't change anything in the app from here" in place of the second sentence.
describe('success-claim detector: a joint-effort idiom is not an app change', () => {
    it.each([
        'We have sorted it out together.',
        "We've figured it out.",
        'We got there in the end.',
    ])('not a claim: %s', (sentence) => expect(isSuccessClaimSentence(sentence, { actionTurn: true })).toBe(false));
    it.each([
        "We've sorted out your budget.",
        "I've sorted it out for you.",
        'We sorted it out and logged it.',
    ])('a claim: %s', (sentence) => expect(isSuccessClaimSentence(sentence, { actionTurn: true })).toBe(true));
});
