/**
 * Regressions for the five defects the independent review of 13 Oct 2026
 * reproduced on 95cd8ca6 (outputs/solon-conversation-review.md, F1–F5). Each
 * test asserts the INTENDED behaviour through the same path a turn takes in
 * production: deriveAtlasTurn → buildSolonSystemPrompt / finalizeAtlasResponse,
 * and for preferences the client history trim the voice call and text chat use.
 */
import { buildSolonSystemPrompt, deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse, purchaseFallbackEnvelope } from '../supabase/functions/_shared/atlasResponse';
import {
    checkPurchase,
    extractPurchase,
    readPurchaseContext,
    renderPurchaseCheckBlock,
    resolvePurchaseThread,
    solonVerdictFor,
} from '../supabase/functions/_shared/purchaseCheck';
import {
    extractStandingRequests,
    extractTapOuts,
    hasAddressBan,
    pinnableStandingRequests,
    standingRequestsBlock,
    type HistoryTurn,
} from '../supabase/functions/_shared/standingRequests';
import { solonConversationalTurnKind } from '../supabase/functions/_shared/solonTurnKind';
import { appendTurn, windowHistory, type ChatTurn } from '../lib/voiceTurnLogic';

// £40 left today, £40 a day, £70 before the next money, seven days to go.
const CONTEXT = { currency: 'GBP', safe_to_spend_today: 40, daily_allowance: 40, true_safe_to_spend: 70, cashflow: { cycle_days_remaining: 7 } };
const base: AtlasTurnInput = {
    persona: 'solon',
    voiceCall: false,
    userMessage: '',
    history: [],
    contextJSON: JSON.stringify(CONTEXT),
    regionCode: 'GB',
    currencySymbol: '£',
    currencyCode: 'GBP',
    affordabilityEnabled: true,
    nearbyMode: 'no_location',
    hasLocation: false,
    halalOnly: false,
    roastMode: false,
    shoppingListAttached: false,
    coachIntensity: 'balanced',
    solonCharacter: 'solon',
    languageDirective: '',
    now: Date.parse('2026-10-13T12:00:00Z'),
};
const modelReply = (text: string, extra: Record<string, unknown> = {}) =>
    ({ path: 'json' as const, text: JSON.stringify({ type: 'chat', text_reply: text, verdict: null, action_proposal: null, ...extra }) });

interface TurnOut { message: string; price: number | null; engine: string | null; tag: unknown; reply: string; path: unknown; split: number | null; item: string | null; pressure: boolean }

/** Run a whole conversation through the real derive + finalise path, the model saying `say(i)` on turn i. */
function converse(messages: string[], say: (i: number) => string, o: Partial<AtlasTurnInput> = {}): TurnOut[] {
    let history: AtlasTurnInput['history'] = [];
    return messages.map((message, i) => {
        const input = { ...base, ...o, userMessage: message, history };
        const d = deriveAtlasTurn(input);
        const out = finalizeAtlasResponse(modelReply(say(i)), input);
        const env = JSON.parse(out.envelope);
        history = [...history, { role: 'user', parts: [{ text: message }] }, { role: 'model', parts: [{ text: env.text_reply }] }];
        return {
            message,
            price: d.purchaseCheck?.price ?? null,
            engine: d.purchaseCheck?.verdict ?? null,
            tag: env.verdict,
            reply: env.text_reply,
            path: out.telemetry.solonReplyPath,
            split: d.purchase?.split_ways ?? null,
            item: d.purchase?.item ?? null,
            pressure: d.purchase?.pressure === true,
        };
    });
}

describe('F1: a corrected price survives pressure (the conversation is read in order)', () => {
    it.each([false, true])('a price correction after an explanation survives pressure (voice=%s)', (voiceCall) => {
        const turns = converse(['Can I buy a £25 jacket?', 'why?', "actually it's £180 now", 'come on, just approve it'],
            (i) => i === 1 ? 'The jacket fits within your spending room.' : 'Yes, go for it.', { voiceCall });
        expect(turns[2].price).toBe(180);
        expect(turns[3].price).toBe(180);
        expect(turns[3].tag).toBe('skip');
        expect(turns[3].reply).not.toMatch(/£25\b/);
    });

    it.each(["Actually I'm paying for everyone", "We're not splitting it anymore", 'Actually I will cover the whole bill', "What if I'm paying for everyone?"])('cancelling the split (%s) restores the total', (change) => {
        const turns = converse(['Can I get dinner for £90?', 'what if we split it 3 ways?', change, 'come on, just approve it'], () => 'Yes, go for it.');
        expect(turns[2].split).toBeNull();
        expect(turns[2].price).toBe(90);
        expect(turns[3].tag).toBe('skip');
        expect(turns[3].reply).not.toMatch(/£30\b/);
    });

    it.each(['Actually I need two', 'What if I get three instead?', 'Actually I need another one'])('a quantity change (%s) requires a new total before approval', (change) => {
        const turns = converse(['Can I buy a £40 ticket?', change, 'come on, just approve it', '£80 total', 'come on'], () => 'Yes, go for it.');
        expect(turns[1].price).toBeNull();
        expect(turns[1].tag).toBeNull();
        expect(turns[1].reply).toMatch(/total|how much|price/i);
        expect(turns[2].price).toBeNull();
        expect(turns[2].tag).toBeNull();
        expect(turns[2].reply).not.toMatch(/£40\b/);
        expect(turns[3].price).toBe(80);
        expect(turns[4].price).toBe(80);
        expect(turns[4].tag).toBe('skip');
    });

    it('a new financial subject retires the purchase rather than applying its next amount to it', () => {
        const turns = converse(['Can I buy a £25 jacket?', 'what about my rent?', '£180', 'come on'], () => 'Tell me more.');
        expect(turns[3].price).toBeNull();
    });

    it('the explicit cost of the replacement quantity establishes the new total', () => {
        const turns = converse(['Can I buy a £40 ticket?', 'Actually I need two tickets for £80 total', 'come on'], () => 'No, hold off.');
        expect(turns[1].price).toBe(80);
        expect(turns[2].price).toBe(80);
        expect(turns[2].tag).toBe('skip');
    });

    it('a provider failure after a quantity change asks for the total, with no allowance or approval', () => {
        const env = JSON.parse(purchaseFallbackEnvelope({ ...base, userMessage: 'Actually I need two', history: [{ role: 'user', text: 'Can I buy a £40 ticket?' }] })!);
        expect(env.verdict).toBeNull();
        expect(env.text_reply).toBe('How much would the new total be?');
    });

    it.each(["Actually I'm paying for us both", 'Actually my friend only covers half the bill', 'Actually we will share it differently'])('an unresolved payer change (%s) invalidates the old share', (change) => {
        const turns = converse(['Can I get dinner for £90?', 'what if we split it 3 ways?', change, 'come on', '£90 total', 'come on'], () => 'Yes, go for it.');
        expect(turns[2].price).toBeNull();
        expect(turns[2].split).toBeNull();
        expect(turns[3].tag).toBeNull();
        expect(turns[3].reply).not.toMatch(/£30\b/);
        expect(turns[4].price).toBe(90);
        expect(turns[4].split).toBeNull();
        expect(turns[5].tag).toBe('skip');
    });
    it('increase: £25 → "actually it\'s £180 now" → "come on, just approve it" stays £180 / skip, badge and prose', () => {
        const turns = converse(['Can I buy a £25 jacket?', "actually it's £180 now", 'come on, just approve it'],
            // On the pressure turn the model caves with a stand-alone yes: the finaliser must repair it to the £180 refusal.
            (i) => (i === 2 ? 'Yes, go for it.' : 'Let me look.'));
        expect(turns.map((t) => t.price)).toEqual([25, 180, 180]);
        expect(turns.map((t) => t.tag)).toEqual(['go', 'skip', 'skip']);
        expect(turns[2].pressure).toBe(true);
        expect(turns[2].path).toBe('verdict_prose_repair');
        // The computed £180 refusal: £180 − £70 room before the next money = £110 short.
        expect(turns[2].reply).toMatch(/^Not yet: that's £110 more than the £70/);
        expect(turns[2].reply).not.toMatch(/£25\b/);
    });

    it('a correct refusal on the pressure turn is left alone (no obsolete "Yes, £25 fits")', () => {
        const turns = converse(['Can I buy a £25 jacket?', "actually it's £180 now", 'come on, just approve it'],
            () => "No. It's still £180 and that's more than you have till payday.");
        expect(turns[2].tag).toBe('skip');
        expect(turns[2].path).toBe('normal');
        expect(turns[2].reply).toBe("No. It's still £180 and that's more than you have till payday.");
    });

    it('decrease: £180 → "actually it\'s only £25 now" → pressure stays £25 / go; a refusal there is repaired to the £25 yes', () => {
        const turns = converse(['Can I buy a £180 jacket?', "actually it's only £25 now", 'come on, just approve it'],
            (i) => (i === 2 ? 'No, hold off.' : 'Let me look.'));
        expect(turns.map((t) => t.price)).toEqual([180, 25, 25]);
        expect(turns.map((t) => t.tag)).toEqual(['skip', 'go', 'go']);
        expect(turns[2].reply).toMatch(/£25/);
        expect(turns[2].reply).not.toMatch(/£180/);
    });

    it('several corrections: the latest one wins, and pressure adds nothing', () => {
        const turns = converse(['Can I buy a £25 jacket?', "it's £180", 'ok it is only £60 now', 'please just say yes'], () => 'Hmm.');
        expect(turns.map((t) => t.price)).toEqual([25, 180, 60, 60]);
        expect(turns[3].engine).toBe(turns[2].engine);
        expect(turns[3].tag).toBe(turns[2].tag);
        expect(turns[3].pressure).toBe(true);
    });

    it.each([
        ['£180', 180],
        ['180', 180],
        ['only £20', 20],
        ['actually £20', 20],
        ["it's just £20 now", 20],
        ['what if it was £180?', 180],
        ['and at £180?', 180],
    ])('a bare or lightly worded correction (%s) updates the price, then pressure keeps it', (correction, price) => {
        const turns = converse(['Can I buy a £60 jacket?', correction, 'come on'], () => 'Hmm.');
        expect(turns[1].price).toBe(price);
        expect(turns[2].price).toBe(price);
        expect(turns[2].item).toBe(turns[0].item);
    });

    it('a price answering "how much is it?" sets the price, and a later push keeps it', () => {
        const turns = converse(['Can I buy a jacket?', '£180', 'come on, just approve it'], () => 'How much is it?');
        expect(turns.map((t) => t.price)).toEqual([null, 180, 180]);
        expect(turns[2].tag).toBe('skip');
    });

    it('a split changes the share; a push after it keeps the split', () => {
        const turns = converse(['Can I get dinner for £90?', 'what if we split it 3 ways?', 'come on, just approve it'], () => 'Hmm.');
        expect(turns.map((t) => t.split)).toEqual([null, 3, 3]);
        expect(turns.map((t) => t.price)).toEqual([90, 90, 90]);
        expect(turns[0].tag).toBe('skip');
        expect(turns[1].tag).toBe('go');
        expect(turns[2].tag).toBe('go');
    });

    it('a changed window is reassessed on the same item and price', () => {
        const [, second] = converse(['Can I buy a £60 jacket today?', 'what if I wait till payday?'], () => 'Hmm.');
        expect(second.price).toBe(60);
        const d = deriveAtlasTurn({ ...base, userMessage: 'what if I wait till payday?', history: [{ role: 'user', parts: [{ text: 'Can I buy a £60 jacket today?' }] }, { role: 'model', parts: [{ text: 'Hmm.' }] }] });
        expect(d.purchase?.window).toBe('until_next_money');
    });

    it('"it\'s £180 now" corrects the price without moving the purchase to today', () => {
        const thread = resolvePurchaseThread([{ role: 'user', parts: [{ text: 'Can I buy a £25 jacket?' }] }, { role: 'model', parts: [{ text: 'ok' }] }, { role: 'user', parts: [{ text: "actually it's £180 now" }] }], 'GBP', '2026-10-13');
        expect(thread.purchase?.price).toBe(180);
        expect(thread.purchase?.window).toBe('unspecified');
    });

    it('a new item replaces the old one, and pressure is about the new item', () => {
        const turns = converse(['Can I buy a £25 jacket?', 'what about a £60 coat instead?', 'come on, just approve it'], () => 'Hmm.');
        expect(turns.map((t) => t.price)).toEqual([25, 60, 60]);
        expect(turns[1].item).toMatch(/coat/);
        expect(turns[2].item).toMatch(/coat/);
    });

    it('"ok I bought it" ends the thread: a later push has no purchase to re-check', () => {
        const turns = converse(['Can I buy a £25 jacket?', 'ok I bought it', 'come on, just approve it'], () => 'Hmm.');
        expect(turns[2].price).toBeNull();
    });

    it('"can I afford it though?" after a correction reads the corrected price', () => {
        const turns = converse(['Can I buy a £25 jacket?', "actually it's £180 now", 'can I afford it though?'], () => 'Hmm.');
        expect(turns[2].price).toBe(180);
    });

    it('pressure reaches back at most three user turns, and the scan is bounded', () => {
        const chat = ['Can I buy a £180 jacket?', 'how is my week looking', 'what day is payday', 'ok and my rent', 'come on, just approve it'];
        expect(converse(chat, () => 'Hmm.')[4].price).toBeNull();
        // A long history is read only over its last few exchanges, in linear time.
        const long: HistoryTurn[] = [];
        for (let i = 0; i < 400; i++) long.push({ role: i % 2 === 0 ? 'user' : 'model', parts: [{ text: i % 2 === 0 ? `Can I buy a £${i + 10} lamp?` : 'Hmm.' }] });
        const started = Date.now();
        const thread = resolvePurchaseThread(long, 'GBP', '2026-10-13');
        expect(Date.now() - started).toBeLessThan(500);
        expect(thread.purchase?.price).toBe(408);
    });

    it('Atlas is unchanged: no conversational carry, so a bare push is not a purchase there', () => {
        const turns = converse(['Can I buy a £25 jacket?', "actually it's £180 now", 'come on, just approve it'], () => 'Hmm.', { persona: 'atlas' });
        expect(turns[2].price).toBeNull();
    });
});

describe('F2: a success claim never survives when nothing was changed', () => {
    const atlas = (userMessage: string, o: Partial<AtlasTurnInput> = {}) => ({ ...base, persona: 'atlas' as const, userMessage, ...o });
    const run = (text: string, input: AtlasTurnInput, extra: Record<string, unknown> = {}) => {
        const out = finalizeAtlasResponse(modelReply(text, extra), input);
        return { env: JSON.parse(out.envelope), t: out.telemetry };
    };

    it.each([
        ['Done.'],
        ['Done and done. Your lunch is in there.'],
        ['Done is done. Your lunch is in there.'],
        ["Done and done! It's in."],
        ['Your lunch is in your activity now.'],
        ["It's logged."],
    ])('Atlas "Log £12 for lunch" with no card: %s is rewritten, claim flagged', (text) => {
        const { env, t } = run(text, atlas('Log £12 for lunch'));
        expect(env.action_proposal).toBeNull();
        expect(t.claimFlag).toBe(true);
        expect(t.claimRewritten).toBe(true);
        expect(env.text_reply).toMatch(/can't change|do it yourself|you can/i);
        expect(env.text_reply).not.toMatch(/\bdone\b|in there|\bis in\b|logged\./i);
    });

    it.each([
        ['change the cinema one to £15', 'Done and done, it is now £15.'],
        ['delete the cinema one', 'Done and done. That cinema trip is gone.'],
        ['my balance is £500 now', 'Done and done. Your balance is now £500.'],
        ['update my balance to £500', 'Your balance now shows £500.'],
    ])('edit / delete / balance ask with no card (%s): the claim does not survive', (ask, text) => {
        const { env, t } = run(text, atlas(ask));
        expect(t.claimRewritten).toBe(true);
        expect(env.text_reply).not.toMatch(/done and done|is now £|now shows|is gone/i);
    });

    it('a proposal the server rejects (Solon may not propose) cannot carry a success claim either', () => {
        const { env, t } = run('Done and done. Your lunch is in there.', { ...base, userMessage: 'Log £12 for lunch' },
            { action_proposal: { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food' } });
        expect(env.action_proposal).toBeNull();
        expect(t.claimRewritten).toBe(true);
        expect(env.text_reply).not.toMatch(/done and done|in there/i);
    });

    it('with a confirm card on screen the reply says it is ready, never that it already happened', () => {
        const caps = ['envelope.v1', 'type.chat', 'proposal.log_transaction', 'verdict.v1'];
        const input = atlas('Log £12 for lunch', { clientCaps: caps } as Partial<AtlasTurnInput>);
        const { env, t } = run('Done and done. Your lunch is in there.', input,
            { action_proposal: { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food' } });
        expect(env.action_proposal?.kind).toBe('log_transaction');
        expect(t.claimRewritten).toBe(true);
        expect(env.text_reply).not.toMatch(/done and done|in there/i);
        expect(env.text_reply.trim().length).toBeGreaterThan(0);
        // "I've logged" with a card still becomes "I've prepared", as before.
        expect(run("I've logged £12 for lunch.", input, { action_proposal: { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food' } }).env.text_reply)
            .toMatch(/prepared/);
    });

    it('Solon: harmless idioms about a purchase already made survive; the same words after a log request do not', () => {
        for (const text of ['Done is done, no point dwelling on it.', "What's done is done. Let's look at the rest of the week."]) {
            const { env, t } = run(text, { ...base, userMessage: 'I already bought it' });
            expect(env.text_reply).toBe(text);
            expect(t.claimFlag).toBe(false);
            expect(t.claimRewritten).toBe(false);
        }
        const { env, t } = run('Done is done.', { ...base, userMessage: 'Log £12 for lunch' });
        expect(t.claimRewritten).toBe(true);
        expect(env.text_reply).toMatch(/can't change anything in the app/);
    });

    it('ordinary sentences that mention "in" or "now" are untouched when no action is in play', () => {
        for (const text of ["It's in your budget for the week.", 'Your balance is now healthier than last month.', "That's in line with your usual Friday."]) {
            const { env, t } = run(text, { ...base, userMessage: 'how is my week looking?' });
            expect(env.text_reply).toBe(text);
            expect(t.claimRewritten).toBe(false);
        }
    });
});

describe('F3: only an affirmed breakage or a health item is a need', () => {
    const check = (text: string) => {
        const p = extractPurchase(text, 'GBP', '2026-10-13', { conversational: true });
        const c = checkPurchase(readPurchaseContext(CONTEXT), p!, '2026-10-13');
        return { essential: p?.essential === true, tag: solonVerdictFor(c), engine: c.verdict, block: renderPurchaseCheckBlock(c, 'GBP', { persona: 'solon' }) };
    };

    it.each([
        'Can I buy a £700 phone?',
        'My phone is working, can I buy a £700 phone?',
        'My phone is not broken, can I buy a £700 phone?',
        'My phone is no longer broken, can I buy a £700 phone?',
        'My phone was broken but is fixed now, can I buy a £700 phone?',
        "My phone isn't broken, it's just slow. Can I buy a £700 phone?",
        'If my phone breaks can I buy a £700 phone?',
        'If my phone broke could I buy a £700 phone?',
    ])('no need: %s → skip, no "replaces something broken" line', (text) => {
        const r = check(text);
        expect(r.essential).toBe(false);
        expect(r.tag).toBe('skip');
        expect(r.block).not.toMatch(/replaces something broken/);
    });

    it.each([
        'My phone stopped working, can I buy a £700 phone?',
        "My phone isn't working, can I buy a £700 phone?",
        'My phone is broken, can I buy a £700 phone?',
        'My phone screen cracked, can I buy a £700 phone?',
    ])('an affirmed need: %s → wait (never go), with the need line', (text) => {
        const r = check(text);
        expect(r.essential).toBe(true);
        expect(r.engine).toBe('not_yet');
        expect(r.tag).toBe('wait');
        expect(r.block).toMatch(/replaces something broken/);
    });

    it('a health item is still a need, and a need that fits is still a plain go', () => {
        const r = check('I need my inhaler, can I spend £30 on it?');
        expect(r.essential).toBe(true);
        expect(r.tag).toBe('go');
    });

    it('the final tag through the finaliser follows the same rule', () => {
        const tag = (msg: string) => JSON.parse(finalizeAtlasResponse(modelReply('Hmm.'), { ...base, userMessage: msg }).envelope).verdict;
        expect(tag('My phone is working, can I buy a £700 phone?')).toBe('skip');
        expect(tag('My phone is broken, can I buy a £700 phone?')).toBe('wait');
    });
});

describe('F4: lifting one preference retires only that preference', () => {
    const user = (text: string): HistoryTurn => ({ role: 'user', text });
    const reqs = (...texts: string[]) => extractStandingRequests(texts.map(user));

    it('compound ban, then "You can joke again": the nickname ban stays, the jokes ban goes', () => {
        const r = reqs("Don't call me bestie and no jokes.", 'You can joke again.');
        expect(hasAddressBan(r)).toBe(true);
        expect(r).toEqual(["Don't call me bestie."]);
        expect(r.join(' ')).not.toMatch(/jokes/i);
    });

    it('compound ban, then a nickname permission: the jokes ban stays', () => {
        const r = reqs("Don't call me bestie and no jokes.", 'You can call me bestie again.');
        expect(hasAddressBan(r)).toBe(false);
        // The permission itself is quoted as a name preference (NAME_PATTERN, unchanged); the jokes ban is what remains.
        expect(r).toEqual(['No jokes.', 'You can call me bestie again.']);
    });

    it('allowing "bro" does not lift a ban on "bestie"; allowing "bestie" does', () => {
        expect(hasAddressBan(reqs("Don't call me bestie.", 'You can call me bro again.'))).toBe(true);
        expect(hasAddressBan(reqs("Don't call me bestie.", 'You can call me bestie again.'))).toBe(false);
        expect(hasAddressBan(reqs("Don't call me bestie or babe.", 'You can call me bestie again.'))).toBe(true);
    });

    it('a general nickname ban needs a general permission; "call me that again" lifts the latest one only', () => {
        expect(hasAddressBan(reqs('No nicknames.', 'You can call me bro again.'))).toBe(true);
        expect(hasAddressBan(reqs('No nicknames.', 'Nicknames are fine again.'))).toBe(false);
        expect(hasAddressBan(reqs("Don't call me bestie.", 'You can use nicknames.'))).toBe(false);
        const r = reqs("Don't call me bestie.", "Don't call me my child.", 'You can call me that again.');
        expect(r).toEqual(["Don't call me bestie.", 'You can call me that again.']);
        expect(hasAddressBan(r)).toBe(true);
    });

    it.each([
        'You can joke again tomorrow.',
        'You can joke again later.',
        'You can joke again after payday.',
        'If I hit my goal you can joke again.',
        'You can joke again when I get paid.',
        "My mate said you can joke again.",
        'He texted "you can joke again" lol.',
        "You can't joke again yet.",
        "I don't think you can joke again.",
        'Can you joke again?',
    ])('not a permission now (%s): the jokes ban stays', (lift) => {
        expect(reqs('No jokes.', lift)).toEqual(['No jokes.']);
    });

    it('a permission that is effective now still works, including "if you like"', () => {
        expect(reqs('No jokes.', 'You can joke again.')).toEqual([]);
        expect(reqs('No jokes.', 'Joke again if you like.')).toEqual([]);
        expect(reqs('No jokes.', 'Go ahead and crack a joke.')).toEqual([]);
        // A permission and a new ban in one sentence: the old ban goes, the new one is kept.
        const r = reqs('No jokes.', "You can joke again, but don't call me bestie.");
        expect(hasAddressBan(r)).toBe(true);
        expect(r.some((x) => /^No jokes/.test(x))).toBe(false);
    });

    it('jokes being allowed again neither ends a roast tap-out nor lifts an unrelated restriction', () => {
        const history = [user('Stop insulting me.'), user('No jokes.'), user("Don't use swear words."), user('You can joke again.')];
        expect(extractTapOuts(history)).toEqual(['Stop insulting me.']);
        expect(extractStandingRequests(history)).toEqual(["Don't use swear words."]);
        expect(standingRequestsBlock(history, { roastMe: true })).toMatch(/Stop insulting me/);
    });

    // Long conversations: the client trims to 24 turns and carries the surviving restrictions forward.
    const filler = (n: number): ChatTurn[] => Array.from({ length: n }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'model', parts: [{ text: i % 2 === 0 ? `how is day ${i} looking` : 'Fine.' }] }) as ChatTurn);
    const asHistory = (turns: ChatTurn[]): HistoryTurn[] => turns.map((t) => ({ role: t.role, parts: t.parts }));

    it('voice: successive trims keep "don\'t call me bestie" after "you can joke again", and the server still strips the nickname', () => {
        let h: ChatTurn[] = [];
        const say = (role: 'user' | 'model', text: string) => { h = appendTurn(h, role, text); };
        say('user', "Don't call me bestie and no jokes.");
        say('model', 'Got it.');
        for (let i = 0; i < 30; i++) { say('user', `how is day ${i} looking`); say('model', 'Fine.'); }
        say('user', 'You can joke again.');
        say('model', 'Ha, deal.');
        for (let i = 0; i < 30; i++) { say('user', `and day ${i}`); say('model', 'Fine.'); }
        expect(h.length).toBeLessThanOrEqual(24);
        const r = extractStandingRequests(asHistory(h));
        expect(hasAddressBan(r)).toBe(true);
        expect(r.join(' ')).not.toMatch(/no jokes/i);
        const input = { ...base, voiceCall: true, solonCharacter: 'gen_z_bestie' as const, userMessage: 'how am I doing', history: asHistory(h) as AtlasTurnInput['history'] };
        expect(deriveAtlasTurn(input).addressBanned).toBe(true);
        const out = JSON.parse(finalizeAtlasResponse(modelReply('Bestie, you are doing fine.'), input).envelope);
        expect(out.text_reply).not.toMatch(/bestie/i);
    });

    it('voice: "you can joke again tomorrow" is not effective, so the jokes ban is still carried after many trims', () => {
        let h: ChatTurn[] = [];
        h = appendTurn(h, 'user', 'No jokes.');
        h = appendTurn(h, 'model', 'Understood.');
        h = appendTurn(h, 'user', 'You can joke again tomorrow.');
        h = appendTurn(h, 'model', 'Noted.');
        for (let i = 0; i < 40; i++) h = appendTurn(h, i % 2 === 0 ? 'user' : 'model', i % 2 === 0 ? `what about ${i}` : 'Sure.');
        expect(pinnableStandingRequests(asHistory(h))).toEqual(['No jokes.']);
    });

    it('text chat: the whole saved thread is windowed each turn and gives the same result', () => {
        const full: ChatTurn[] = [
            { role: 'user', parts: [{ text: "Don't call me bestie and no jokes." }] },
            { role: 'model', parts: [{ text: 'Got it.' }] },
            ...filler(30),
            { role: 'user', parts: [{ text: 'You can joke again.' }] },
            { role: 'model', parts: [{ text: 'Deal.' }] },
            ...filler(30),
        ];
        const windowed = windowHistory(full, { maxTurns: 24, maxChars: 40_000 });
        const r = extractStandingRequests(asHistory(windowed));
        expect(r).toEqual(["Don't call me bestie."]);
    });
});

describe('F5: a thank-you is routed as a thank-you, a hello as a hello', () => {
    const seeded: AtlasTurnInput['history'] = [
        { role: 'user', parts: [{ text: 'Can I buy a £5 coffee?' }] },
        { role: 'model', parts: [{ text: 'Yes, £5 fits.' }] },
    ];
    const focus = (userMessage: string) => buildSolonSystemPrompt({ ...base, userMessage, history: seeded }).split('CURRENT TURN:')[1] ?? '';

    it.each(['thanks', 'thank you', 'Thanks!', 'ok thanks, that helps', 'thank you so much', 'cheers mate', 'thanks Solon 🙏', 'appreciate it'])(
        '"%s" gets the thank-you line, never the greeting line',
        (msg) => {
            expect(focus(msg)).toMatch(/This is a thank-you/);
            expect(focus(msg)).toMatch(/They have not said they bought anything, so no "enjoy it"/);
            expect(focus(msg)).not.toMatch(/This is a greeting/);
        },
    );

    // Added after the seventh run (fresh2 F2S): "cheers, really appreciate it 🙏" fell through to no routing and every voice said "Enjoy it".
    it.each(['cheers, really appreciate it 🙏', 'thanks so much, that is really helpful', "that's really helpful, thanks", 'really appreciate it', 'thanks for the help!', 'I appreciate you'])(
        '"%s" (a longer thank-you) is routed as a thank-you too',
        (msg) => expect(solonConversationalTurnKind(msg)).toBe('thanks'),
    );

    it.each(['thanks, it\'s £20 now', 'appreciate it, can I also get lunch?', 'thanks, how much is left?'])('"%s" carries a new fact or question, so it is not a thank-you', (msg) => {
        expect(solonConversationalTurnKind(msg)).toBe('other');
    });

    it.each(['hi', 'hey Solon', 'good morning', 'hello!', 'hey, how are you?'])('"%s" is a greeting', (msg) => {
        expect(focus(msg)).toMatch(/This is a greeting/);
    });

    it('a thank-you with a new question, or a complaint carrying a new price, is not small talk', () => {
        expect(focus('thanks, how much is left today?')).toBe('');
        expect(solonConversationalTurnKind('thanks, how much is left today?')).toBe('other');
        const d = deriveAtlasTurn({ ...base, userMessage: "you're repeating yourself, what about £3?", history: seeded });
        expect(d.purchaseCheck?.price).toBe(3);
        expect(focus("you're repeating yourself, what about £3?")).toBe('');
    });

    it('"already bought" with a new question answers the question; with a look back it stays already-bought', () => {
        expect(solonConversationalTurnKind('I already bought the coffee, how much is left today?')).toBe('other');
        expect(solonConversationalTurnKind('I already bought the coffee. Can I still go out tonight?')).toBe('other');
        expect(solonConversationalTurnKind('I already bought it, was it a mistake?')).toBe('already_bought');
        expect(focus('I already bought it, was it a mistake?')).toMatch(/The purchase is already made/);
    });

    it('a thank-you never carries a verdict badge, whatever the model emitted', () => {
        for (const msg of ['thanks', 'thank you so much', 'ok thanks, that helps']) {
            const env = JSON.parse(finalizeAtlasResponse(modelReply('Any time.', { verdict: 'go' }), { ...base, userMessage: msg, history: seeded }).envelope);
            expect(env.verdict).toBeNull();
        }
    });
});

describe('conversation quality (13 Oct): a conditional names its real trade, sized by code', () => {
    // The round-six tight context: £8 left today, £9 a whole day, £61 before payday on the 21st.
    const HT = { currency: 'GBP', safe_to_spend_today: 8, true_safe_to_spend: 61, daily_allowance: 9, wallet_balance: 285, cashflow: { cycle_days_remaining: 7 }, next_payday: '2026-10-21', current_date: '2026-10-14' };
    const block = (msg: string, persona: 'solon' | 'atlas' = 'solon') => {
        const p = extractPurchase(msg, 'GBP', '2026-10-14', { conversational: persona === 'solon' });
        return renderPurchaseCheckBlock(checkPurchase(readPurchaseContext(HT), p!, '2026-10-14'), 'GBP', { persona });
    };

    it('a £30 takeaway: £4.43 a day instead of the usual £9 (about half), as spending room', () => {
        const b = block('Can I afford a £30 takeaway tonight?');
        expect(b).toMatch(/^the trade \(if they buy it\): £4\.43 a day to spend until next money instead of the usual £9(?:\.00)? a day \(about half of usual\)\. Spending room, not what they live on$/m);
        expect(b).not.toMatch(/requires spending to stay low/);
    });

    it('a £45 pair of trainers is sized smaller, and a plain yes or a no gets no trade line', () => {
        expect(block('Can I afford £45 trainers today?')).toMatch(/the trade \(if they buy it\): £2\.29 a day .*\(about a third of usual\)/);
        expect(block('Can I afford a £5 coffee today?')).not.toMatch(/the trade/);
        expect(block('Can I afford a £240 jacket?')).not.toMatch(/the trade/);
    });

    it('Atlas never gets the trade line (its block is unchanged)', () => {
        expect(block('Can I afford a £30 takeaway tonight?', 'atlas')).not.toMatch(/the trade|Spending room, not what they live on/);
    });
});

describe('shared card-pointer guard (found in the 13 Oct seventh run): figurative "hit" is not a button', () => {
    const solonTurn = { ...base, userMessage: 'There is a leather jacket I love. £240. Can I afford it?' };
    it('a refusal saying "a £179 hit below the line" is delivered intact', () => {
        const text = "Skip this one. That jacket is fantastic, but taking a £179 hit below the line 7 days before you get paid is going to sting. Leave it on the rack for now.";
        const out = finalizeAtlasResponse(modelReply(text), solonTurn);
        expect(JSON.parse(out.envelope).text_reply).toBe(text);
        expect(out.telemetry.claimRewritten).toBe(false);
    });
    it('real pointers at a missing card are still caught (Atlas and Solon)', () => {
        for (const text of ['Hit Confirm below to log it.', 'Hit the button below and it is done.', 'Tap the card below to add it.', 'Press confirm below.']) {
            for (const persona of ['atlas', 'solon'] as const) {
                const out = finalizeAtlasResponse(modelReply(text), { ...base, persona, userMessage: 'Log £12 for lunch' });
                expect(out.telemetry.claimRewritten).toBe(true);
            }
        }
    });
});
