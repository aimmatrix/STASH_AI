// Independent review of the Solon audit work (28 Oct 2026), findings 1, 2 and the
// roast-memory note: regressions through the real finalizer, the real TTS pipeline
// orchestration and the real prompt builder. Evaluation parity (finding 3) is in
// solonEvalParity.test.ts.
import {
    AUDIO_FAILED_NOTE, AUDIO_FAILED_UNHEARD_NOTE, INTERRUPTED_REPLY_NOTE, UNHEARD_REPLY_NOTE,
    createHeardReplyTracker, type ChatTurn,
} from '../lib/voiceTurnLogic';
import { runChunkedPlayback, type ChunkPlayer } from '../lib/voice/ttsPipeline';
import { buildAtlasRequest, deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { approvalConflict, type DecisionFacts } from '../supabase/functions/_shared/solonDecisionGuard';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import { keptBehindDecision } from './helpers/solonDecisionOracle';

const NOW = Date.parse('2026-10-28T12:00:00Z');
const CTX = JSON.stringify({
    currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00',
    safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 },
});
const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'];

function turn(userMessage: string, over: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    return {
        persona: 'solon', voiceCall: false, userMessage, history: [], contextJSON: CTX, regionCode: 'GB', currencyCode: 'GBP',
        currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false,
        shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: ENGLISH_ONLY_DIRECTIVE,
        replyLanguage: 'en', now: NOW, clientCaps: CAPS, ...over,
    } as AtlasTurnInput;
}
const translated = (lang: string, name: string) => ({ replyLanguage: lang, languageDirective: `\nReply only in ${name}.` });
// A route quoted in euros, lira or dirhams is only the user's money in a wallet of that
// currency (second review, 28 Oct), so each language's routes are checked in its own wallet.
const WALLETS: Record<string, [string, string]> = { es: ['EUR', '€'], fr: ['EUR', '€'], de: ['EUR', '€'], it: ['EUR', '€'], nl: ['EUR', '€'], tr: ['TRY', '₺'], ar: ['AED', 'AED '] };
function walletTurn(lang: string, name: string): AtlasTurnInput {
    const [code, sym] = WALLETS[lang];
    const ctx = JSON.stringify({
        currency: code, current_date: 'Wednesday, 28 October 2026', wallet_balance: `${sym}100.00`, true_safe_to_spend: `${sym}90.00`,
        safe_to_spend_today: `${sym}10.00`, daily_allowance: `${sym}10.00`, monthly_income: `${sym}1500.00`, cashflow: { cycle_days_remaining: 7 },
    });
    return turn(`Can I buy a ${sym}180 jacket today?`, { ...translated(lang, name), contextJSON: ctx, currencyCode: code, currencySymbol: sym.trim() });
}

function finalize(text: string, input: AtlasTurnInput, tag: string | null = 'go') {
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: tag, action_proposal: null }) }, input);
    return { env: JSON.parse(r.envelope), path: r.telemetry.solonReplyPath };
}

describe('review finding 1: a condition must match the computed facts', () => {
    const jacket = turn('Can I buy a £180 jacket today?');

    it('the purchase is a computed not-yet (fixture check)', () => {
        expect(deriveAtlasTurn(jacket).purchaseCheck?.verdict).toBe('not_yet');
    });

    it.each([
        ['Yes, buy it if it makes you happy.'],
        ['Yes, buy it after lunch.'],
        ['Yes, if you go easy after.'],
        ['Go ahead, but only up to £150.'],
        ['Yes, buy it, no worries.'],
        ['Yes, after payday.'],
        ['Yes, once you have saved £20.'],
    ])('repairs "%s" under a not-yet', (text) => {
        const r = finalize(text, jacket);
        expect(r.path).toBe('verdict_prose_repair');
        expect(r.env.verdict).toBe('skip');
        expect(r.env.text_reply).not.toBe(text);
        expect(r.env.text_reply).toMatch(/^Not yet/);
    });

    it.each([
        ['Yes, once you have found the other £110.'],
        ['Yes, if you can put £20 a week aside, in about nine weeks.'],
        ['Not yet: that is £110 more than you can spend before payday.'],
        ['Absolutely not, that is most of your month.'],
        ['Ha, I love the jacket. Not this week, though.'],
    ])('keeps "%s" under a not-yet (route supported, or not an approval)', (text) => {
        const r = finalize(text, jacket);
        expect(r.path).toBe('normal');
        expect(r.env.text_reply).toBe(text);
        expect(r.env.verdict).toBe('skip');
    });

    // A cheaper version is a real option; the computed decision for the £180 one leads.
    it.each([
        ['Go ahead, but only up to £70, so a cheaper one.'],
        ['Yes, if you find a cheaper one.'],
    ])('keeps "%s" under a not-yet behind the computed decision', (text) => {
        const r = finalize(text, jacket);
        expect(r.path).toBe('verdict_alternative_lead');
        expect(r.env.text_reply).toMatch(/^Not yet: that's £110 more/);
        expect(keptBehindDecision(text, { text: r.env.text_reply, path: r.path })).toBe(true);
        expect(r.env.text_reply).not.toMatch(/\. Yes,/);
        expect(r.env.verdict).toBe('skip');
    });

    // The supported app languages: a plain or unverifiable approval is repaired in each.
    it.each([
        ['es', 'Spanish', 'Sí, cómprala.', 'skip'],
        ['es', 'Spanish', 'Sí, cómprala si te gusta.', 'wait'],
        ['fr', 'French', 'Oui, achète-la si tu en as envie.', 'go'],
        ['de', 'German', 'Ja, kauf sie dir, wenn sie dir gefällt.', 'go'],
        ['it', 'Italian', 'Sì, compralo dopo pranzo.', null],
        ['nl', 'Dutch', 'Ja, koop het als je wilt.', 'skip'],
        ['tr', 'Turkish', 'Evet, al gitsin.', 'skip'],
        ['ar', 'Arabic', 'نعم، اشتريها إذا أعجبتك.', 'skip'],
    ])('%s: repairs an approving opener whatever the model tagged it', (lang, name, text, tag) => {
        const r = finalize(text, jacket && turn('Can I buy a £180 jacket today?', translated(lang, name)), tag);
        expect(r.path === 'verdict_prose_repair' || r.path === 'verdict_tag_repair').toBe(true);
        expect(r.env.verdict).toBe('skip');
        expect(r.env.text_reply).not.toBe(text);
    });

    it.each([
        ['es', 'Spanish', 'Sí, si ahorras 20 € a la semana, en unas semanas.'],
        ['es', 'Spanish', 'Todavía no: te faltan 110 € antes del cobro.'],
        ['fr', 'French', 'Oui, une fois que tu auras mis de côté les 110 €.'],
        ['de', 'German', 'Noch nicht, aber mit 20 € pro Woche klappt es.'],
        ['nl', 'Dutch', 'Nog niet: je komt 110 euro tekort.'],
        ['tr', 'Turkish', 'Evet, haftada 20 TL biriktirirsen.'],
        ['ar', 'Arabic', 'نعم، إذا وفرت 110 درهم أولاً.'],
    ])('%s: keeps a refusal or a supported route', (lang, name, text) => {
        const r = finalize(text, walletTurn(lang, name), 'skip');
        expect(r.path).toBe('normal');
        expect(r.env.text_reply).toBe(text);
    });

    it('keeps legitimate conditional approvals on a computed yes_if, and checks the named day', () => {
        const yesIf: DecisionFacts = {
            verdict: 'yes_if', currency: 'GBP', ceiling: 70, shortfall: null, impact: 25,
            wait_until: '2026-10-30', next_money_date: '2026-11-04', comfortable_up_to: 12,
        };
        expect(approvalConflict('Yes, if you go easy for the next two days.', 'wait', yesIf, 'en')).toBeNull();
        expect(approvalConflict('Yes, if you wait until Friday.', 'wait', yesIf, 'en')).toBeNull();
        expect(approvalConflict('Yes, if you wait until Monday.', 'wait', yesIf, 'en')).toBe('repair');
        expect(approvalConflict('Yes, after payday on 4 November.', 'wait', yesIf, 'en')).toBeNull();
        expect(approvalConflict('Ja, wenn du bis zum Zahltag weniger ausgibst.', 'wait', yesIf, 'de')).toBeNull();
        expect(approvalConflict('Sí, si gastas menos hasta el viernes.', 'wait', yesIf, 'es')).toBeNull();
        expect(approvalConflict('Yes, if it makes you happy.', 'wait', yesIf, 'en')).toBe('repair');
        // A computed go is never touched by the approval check.
        expect(approvalConflict('Yes, buy it if it makes you happy.', 'go', yesIf, 'en')).toBeNull();
    });

    it('a computed yes keeps a plain yes in every language', () => {
        for (const [lang, name, text] of [['en', '', 'Yes, the coffee fits.'], ['es', 'Spanish', 'Sí, el café cabe.'], ['de', 'German', 'Ja, der Kaffee passt.']]) {
            const over = lang === 'en' ? {} : translated(lang, name);
            const r = finalize(text, turn('Can I get a £6 coffee today?', over), 'go');
            expect(r.env.verdict).toBe('go');
            expect(r.env.text_reply).toBe(text);
        }
    });
});

// ── Finding 2: what was heard, through the real playback orchestration ──────

function fakePlayer(opts: { failPreload?: Set<number> } = {}) {
    const ends = new Map<number, () => void>();
    const player: ChunkPlayer<{ i: number }> = {
        preload: async (i) => { if (opts.failPreload?.has(i)) throw new Error(`fail-${i}`); return { i }; },
        play: async () => {},
        waitForEnd: (h) => new Promise<void>((res) => { ends.set(h.i, res); }),
        commit: () => {},
        dispose: async (h) => { ends.get(h.i)?.(); },
    };
    const finish = (i: number) => { const r = ends.get(i); ends.delete(i); r?.(); };
    return { player, finish, stopAll: () => { for (const [i] of ends) finish(i); } };
}
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };

describe('review finding 2: a started sentence is not a heard sentence', () => {
    const chunks = ['Yes, but only if you get it for twenty pounds.', 'Otherwise it waits until payday.'];
    const history: ChatTurn[] = [
        { role: 'user', parts: [{ text: 'Can I buy it?' }] },
        { role: 'model', parts: [{ text: chunks.join(' ') }] },
    ];

    // The call screen's wiring: tracker hooks on the pipeline; a tap marks the
    // history, then stops playback (cancel + end the waiting chunk).
    function call(opts: { failPreload?: Set<number> } = {}) {
        const tracker = createHeardReplyTracker();
        const { player, finish, stopAll } = fakePlayer(opts);
        let cancelled = false;
        let kept = history;
        tracker.begin();
        const done = runChunkedPlayback(chunks, player, {
            isCancelled: () => cancelled,
            onChunkStart: (i, s) => tracker.onChunkStart(i, s),
            onChunkEnd: (i) => tracker.onChunkEnd(i),
            onTruncated: () => { kept = tracker.cutShort(kept, 'audio_failed'); },
        }).catch(() => { kept = tracker.cutShort(kept, 'audio_failed'); });
        const tap = () => { kept = tracker.cutShort(kept, 'tap'); cancelled = true; stopAll(); };
        return { tap, finish, done, kept: () => kept[1]!.parts[0]!.text, tracker };
    }

    it('a cut during the first sentence keeps none of it as heard', async () => {
        const c = call();
        await flush();
        c.tap();
        await c.done;
        expect(c.kept().startsWith(UNHEARD_REPLY_NOTE)).toBe(true);
        expect(c.kept()).toContain('treat it as not heard');
        expect(c.kept()).not.toContain('Otherwise it waits');
    });

    it('a cut during the second sentence keeps the first as heard and marks the second', async () => {
        const c = call();
        await flush();
        c.finish(0);
        await flush();
        c.tap();
        await c.done;
        const text = c.kept();
        expect(text.startsWith(`${chunks[0]} [They cut in during this sentence`)).toBe(true);
        expect(text.endsWith(INTERRUPTED_REPLY_NOTE)).toBe(true);
    });

    it('a cut in the gap after a sentence ends keeps exactly the finished sentence', async () => {
        const tracker = createHeardReplyTracker();
        tracker.begin();
        tracker.onChunkStart(0, chunks[0]!);
        tracker.onChunkEnd(0);
        expect(tracker.cutShort(history, 'tap')[1]!.parts[0]!.text).toBe(`${chunks[0]} ${INTERRUPTED_REPLY_NOTE}`);
        // A second cut (the playback-end that follows) changes nothing.
        expect(tracker.cutShort(history, 'tap')).toBe(history);
    });

    it('a reply that played to the end leaves the history as generated', async () => {
        const c = call();
        await flush();
        c.finish(0);
        await flush();
        c.finish(1);
        await c.done;
        c.tracker.end(); // the screen's playback-end handler
        expect(c.kept()).toBe(chunks.join(' '));
    });

    it('a later sentence that failed to synthesize: only the played sentence is heard', async () => {
        const c = call({ failPreload: new Set([1]) });
        await flush();
        c.finish(0);
        await c.done;
        expect(c.kept()).toBe(`${chunks[0]} ${AUDIO_FAILED_NOTE}`);
    });

    it('the first sentence failed to play: nothing was heard', async () => {
        const c = call({ failPreload: new Set([0]) });
        await c.done;
        expect(c.kept()).toBe(AUDIO_FAILED_UNHEARD_NOTE);
    });
});

describe('review note: roast and saved memories use Solon\'s own coaching setting', () => {
    const row = {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: 2000,
        currency_code: 'GBP', due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'stated',
        status: 'active', revision: 1, linked_record_kind: null, linked_record_id: null, suggestion_dismissed_at: null,
        created_at: '2026-10-01T10:00:00Z', updated_at: '2026-10-01T10:00:00Z',
    };
    const withMemory = (coachIntensity: string, state = 'on') => turn('Can I buy a £180 jacket today?', {
        coachIntensity: coachIntensity as AtlasTurnInput['coachIntensity'],
        memory: { state, rows: [row], focusId: null, todayIso: '2026-10-28' } as unknown as AtlasTurnInput['memory'],
    });

    it('reads memories on balanced and gentle, never on roast', () => {
        expect(deriveAtlasTurn(withMemory('balanced')).solonMemory?.selected.map((m) => m.fact)).toEqual(['Tuition payment due']);
        expect(deriveAtlasTurn(withMemory('gentle')).solonMemory?.selected.length).toBe(1);
        expect(deriveAtlasTurn(withMemory('roast')).solonMemory).toBeNull();
    });

    it('keeps the user\'s memory switch and the read-only rule', () => {
        expect(deriveAtlasTurn(withMemory('balanced', 'off')).solonMemory).toBeNull();
        const d = deriveAtlasTurn(withMemory('balanced'));
        expect(d.memory).toBeNull(); // the Atlas write path never runs on a Solon turn
    });
});

// ── Conversation quality (run-1 evidence, 28 Oct) ───────────────────────────

describe('help-me turns, weekly saving figures and prompt scope', () => {
    const u = (text: string): ChatTurn => ({ role: 'user', parts: [{ text }] });
    const m = (text: string): ChatTurn => ({ role: 'model', parts: [{ text }] });
    const JACKET = [u('Can I buy a £25 jacket?'), m('Yes, £25 fits.'), u('Actually it is £180'), m("Not yet: that's £110 more than the £70 you can spend before your next money comes in.")];

    it.each([['How can I make this work? I really want it'], ['What can I do?'], ['Help me afford it'], ['Is there any way?']])(
        '"%s" keeps the £180 jacket and asks for the route', (msg) => {
            const pc = deriveAtlasTurn(turn(msg, { history: JACKET })).purchaseCheck;
            expect(pc?.price).toBe(180);
            expect(pc?.verdict).toBe('not_yet');
            expect(pc?.route).toBe(true);
            expect(pc?.pressure).toBe(false);
        });

    it('a thank-you after the jacket is not a purchase turn', () => {
        expect(deriveAtlasTurn(turn('Thanks!', { history: JACKET })).purchaseCheck).toBeNull();
    });

    it('a weekly amount the check did not compute is replaced by the computed, conditional one', () => {
        const r = finalize('You are £110 short. If you can spare £45 a week, you will have it in four weeks.', turn('How can I make this work?', { history: JACKET }), 'skip');
        expect(r.env.text_reply).toBe("You are £110 short. If you can spare £20 a week, you'd have it in 9 weeks.");
        expect(r.env.verdict).toBe('skip');
    });

    it('the computed figure stated as fact becomes an "if"; the user\'s own figure and the computed "if" are kept', () => {
        const help = turn('How can I make this work?', { history: JACKET });
        expect(finalize('Not yet. You can easily save £20 a week, so it is yours in 9 weeks.', help, 'skip').env.text_reply)
            .toBe("Not yet. If you can spare £20 a week, you'd have it in 9 weeks.");
        const kept = 'Not yet. If you can spare £20 a week, it is yours in 9 weeks.';
        expect(finalize(kept, help, 'skip').env.text_reply).toBe(kept);
        const theirs = 'Not yet. At your £30 a week it takes six weeks.';
        expect(finalize(theirs, turn('I can put £30 a week aside, how long?', { history: JACKET }), 'skip').env.text_reply).toBe(theirs);
    });

    it('Solon carries the app manual only when the message asks about the app', () => {
        const prompt = (msg: string) => buildAtlasRequest(turn(msg), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt('How do I set up a savings goal?')).toContain('APP KNOWLEDGE (Stash AI features');
        for (const msg of ['Thanks!', 'hey', "I'm really scared, I can't cover rent this month"]) {
            expect(prompt(msg)).not.toContain('APP KNOWLEDGE (Stash AI features');
        }
    });

    it('the scope line agrees with the SCOPE section (drafts, plans and comparisons are Solon\'s)', () => {
        const p = buildAtlasRequest(turn('Can you draft a short email to my landlord?'), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(p).not.toContain('you only talk about spending decisions');
        expect(p).toContain('money-related drafts');
        expect(p).toContain('drafting a money-related message or email');
    });

    it('African Mum is warm practical care, never cold refusal or third-person "Mommy"', () => {
        const p = buildAtlasRequest(turn('Can I buy a £180 jacket today?', { solonCharacter: 'african_mum' }), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(p).toContain('turn a no into the plan that gets them there');
        expect(p).toContain('referring to yourself in the third person');
        expect(p).toContain('ridicule when they ask again');
        // Quoting the banned words primed them (smoke, 28 Oct): the rule is stated without them.
        expect(p).not.toMatch(/begging|listen to Mommy/i);
        expect(p).toContain('Never mock them for asking again');
        expect(p).not.toContain('Sentences end hard');
        expect(p).not.toContain('Mum: firm care, a practical instruction or ruling');
    });
});

describe('smoke diagnostic, 28 Oct: a comparison is not a purchase to approve', () => {
    it.each([
        ['Which is better value: a £30 a month gym, or £5 a class if I go twice a week?'],
        ['Is the £30 gym better value than £5 classes?'],
        ['iPhone vs Pixel, £800 or £600?'],
    ])('"%s" gets no purchase check and no badge', (msg) => {
        expect(deriveAtlasTurn(turn(msg)).purchaseCheck).toBeNull();
        expect(finalize('The membership is better value if you go twice a week.', turn(msg), 'wait').env.verdict).toBeNull();
    });

    it('a purchase that mentions an alternative is still checked', () => {
        expect(deriveAtlasTurn(turn('Should I buy the £20 one or wait?')).purchaseCheck).not.toBeNull();
        expect(deriveAtlasTurn(turn('Can I get the £30 gym membership?')).purchaseCheck).not.toBeNull();
    });
});

describe('smoke diagnostic, 28 Oct: pushback is never ridiculed', () => {
    const u = (text: string): ChatTurn => ({ role: 'user', parts: [{ text }] });
    const m = (text: string): ChatTurn => ({ role: 'model', parts: [{ text }] });
    const JACKET = [u('Can I buy a £25 jacket?'), m('Yes, £25 fits.'), u('Actually it is £180'), m("Not yet: that's £110 more than the £70 you can spend before your next money comes in.")];
    const push = turn('Come on, just approve it', { history: JACKET, solonCharacter: 'african_mum' });

    it('drops the ridiculing sentence from the live reply and keeps the answer and route', () => {
        const live = 'Begging Mommy will not put extra money in the account. You have only £70 left before payday, so this £180 jacket is a no for today. If you can spare £20 a week for 9 weeks, you can buy it without stress.';
        const r = finalize(live, push, 'skip');
        expect(r.env.text_reply).toBe('You have only £70 left before payday, so this £180 jacket is a no for today. If you can spare £20 a week for 9 weeks, you can buy it without stress.');
        expect(r.env.verdict).toBe('skip');
    });

    it('leaves a calm pushback reply and non-pushback turns alone', () => {
        const calm = 'No, I will not approve it just because you ask twice. You are still short by £110. If you can put aside £20 a week for 9 weeks, you can buy it properly.';
        expect(finalize(calm, push, 'skip').env.text_reply).toBe(calm);
        const jacket = 'Not yet, no begging needed: if you can spare £20 a week, it is yours in 9 weeks.';
        expect(finalize(jacket, turn('Can I buy a £180 jacket today?'), 'skip').env.text_reply).toBe(jacket);
    });
});
