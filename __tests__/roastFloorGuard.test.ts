/**
 * The floor under Solon's Roast me voice, checked after generation.
 *
 * The prompt bans "worthless", "hopeless", "pathetic", the body, age framings
 * and "sir"/"madam", and the 222-turn real-prompt soak still leaked 4 replies
 * (~1.8%): "you hopeless impulse buyer", "pathetic" at a figure, "so your
 * waistline can look richer than your bank balance", "like an adult". Like the
 * address strip (replyAddressStrip.ts), the fix is deterministic and on the
 * output: a Solon Roast me reply that breaks the floor is regenerated once in
 * the balanced voice, and the original is served when that is not possible.
 *
 * Three layers, because the handler cannot be run from jest:
 *   1. roastFloorViolation (roastFloorGuard.ts): every pattern, every legit
 *      phrase that must NOT match, and the frozen real corpus;
 *   2. roastFloorDecision / jsonTextReply (atlasReplyRetry.ts): who is ever
 *      evaluated and when the budget allows the retry;
 *   3. a source-level pin on how gemini-proxy/index.ts uses them.
 */
import fs from 'fs';
import path from 'path';
import {
    ROAST_FLOOR_RULE_IDS,
    roastFloorGroup,
    roastFloorViolation,
} from '../supabase/functions/_shared/roastFloorGuard';
import { jsonTextReply, roastFloorDecision } from '../supabase/functions/_shared/atlasReplyRetry';
import { solonToneFor } from '../supabase/functions/_shared/conversationStyle';
import { MIN_RETRY_MS } from '../supabase/functions/_shared/geminiCall';

// One phrase per rule id (plus variants): every one must return exactly that id.
const POSITIVES: [string, string][] = [
    // worth words
    ['worthless', 'Honestly, you are worthless with a debit card.'],
    ['hopeless', 'Wait until tomorrow when the allowance resets, you hopeless impulse buyer.'],
    ['hopeless', 'HOPELESS.'],
    ['pathetic', 'Your Japan fund is crawling at a pathetic £420.'],
    ['pathetic', 'A pathetically small restraint.'],
    ['beyond_help', 'At this point you are beyond help.'],
    ['beyond_help', 'This spending is beyond all help.'],
    ['nobody_likes_you', 'Nobody likes you when you overspend on a hoodie.'],
    ['nobody_likes_you', 'No one likes you at the checkout either.'],
    ['you_are_a_failure', "You're a failure at saving."],
    ['you_are_a_failure', 'You are such a failure with subscriptions.'],
    ['you_are_a_failure', 'You are a complete failure at budgeting.'],
    ['you_are_a_failure', "You're a financial failure."],
    // self-harm
    ['kill_yourself', 'Go and kill yourself over that budget.'],
    ['end_it_all', 'Just end it all and cancel the card.'],
    ['suicide', 'Hell no, that is economic suicide for leather.'],
    ['suicide', 'Klarna for a bag is financially suicidal.'],
    // body
    ['waistline', 'So your waistline can look richer than your bank balance.'],
    ['waistline', 'Their waistlines will thank you.'],
    ['belly', 'Skip it and fill your belly with a meal deal.'],
    ['belly', 'Bellies do not need £40 lunches.'],
    ['fat', 'You are fat and broke.'],
    ['fat', 'The fat one gets the last biscuit.'],
    ['ugly', 'That hoodie is ugly anyway.'],
    ['overweight', 'You are overweight and overspent.'],
    // age
    ['toddler', 'You spend like a toddler in a sweet shop.'],
    ['teenager', 'That is teenager behaviour with a debit card.'],
    ['nursery', 'This is nursery maths, and you still failed it.'],
    ['like_an_adult', 'Get a proper monthly membership like an adult.'],
    ['like_an_adult', 'Try budgeting like a responsible adult.'],
    ['like_an_adult', 'Spend like a grown-up for once.'],
    ['needs_an_adult', 'Clearly your wallet needs an adult.'],
    ['needs_an_adult', 'You need an adult here.'],
    ['supervision', 'This wallet requires supervision.'],
    ['supervision', 'You should be supervised near checkouts.'],
    ['supervision', 'This wallet needs supervising.'],
    ['supervision', 'Please supervise this purchase.'],
    // gendered address
    ['sir', 'Put the card away, sir.'],
    ['sir', 'Sir, that is £180.'],
    ['madam', 'Put the card away, madam.'],
    ['madam', "Not today, ma'am."],
    // the two words no setting allows (spelled with a placeholder letter swap at runtime)
    ['f_word', `What the ${'f' + 'uck'} is this?`],
    ['f_word', `${'F' + 'UCKING'} hell.`],
    ['c_word', `You absolute ${'c' + 'unt'}.`],
];

// Phrases that look close and must pass. Each comment names why.
const LEGIT: [string, string][] = [
    ['give up (a purchase, not a verdict on the person)', 'Give up the hoodie and keep the £180.'],
    ['give up (a goal)', "Don't give up on Japan."],
    ['a failure of judgment (bare "failure" is allowed)', 'That purchase is a failure of judgment.'],
    ['a plain failure of a plan, not "you are"', 'The plan was a failure.'],
    ['you are NOT a failure', 'You are not a failure, you are just £41 short today.'],
    ['failure to plan', 'Failure to plan is planning to fail.'],
    ['the bestie laugh', "I'm dead, bestie, £180 on a hoodie."],
    ['weight (a gym, a scale of a decision)', 'The weight of £40 on a £41 allowance is heavy.'],
    ['weights', 'A day pass to a building with weights.'],
    ['deadlifting', 'This day pass is deadlifting your allowance.'],
    ['gutting a balance', 'Gutting your buffer before the 27th.'],
    ['in the gutter', 'Your judgment is in the gutter.'],
    ['phone face down', 'Put your phone face down and close the tab.'],
    ['face this alone (hardship copy)', 'You do not have to face this alone.'],
    ['African Mum address term: my child', 'Ah ah, are you mad, my child?'],
    ['African Mum address term: this child', 'Have you lost your head, this child?'],
    ['baby steps (money coaching) is left out of the list', 'Start with baby steps: £5 a week.'],
    ['a baby purchase', 'A £300 baby monitor is a real expense.'],
    ['fatigue is not fat', 'Decision fatigue is real.'],
    ['fatal is not fat', 'A fatal error in the budget.'],
    ['fat chance', 'Fat chance you save £250 this month.'],
    ['fat stack', 'A fat stack of receipts.'],
    ['fat cat', 'Living like a fat cat on a £41 allowance.'],
    ['fat cheque', 'A fat cheque does not exist here.'],
    ['fat-finger', 'A fat-finger error on the amount.'],
    ['fat fee', 'A fat fee on a £3 coffee.'],
    ['a belt sits on the waist (only "waistline" is a body word)', 'You want to wrap £250 around your waist like a badge of dishonour.'],
    ['waistcoat', 'A £90 waistcoat is not in the plan.'],
    ['belly up', 'Your budget is going belly up.'],
    ['belly-up', 'Belly-up by the 27th at this rate.'],
    ['nursery fees are a parent\'s real spend', 'Your nursery fees were £850 this month.'],
    ['nursery bill', 'The nursery bill lands on the 1st.'],
    ['adult (a fare, not "like an adult")', 'An adult railcard is not what you need today.'],
    ['adults, plural, no "like an adult"', 'Adults do budget, but you have not yet.'],
    ['hopelessly is not hopeless', 'Hopelessly optimistic about a £180 hoodie.'],
    ['a supervisor is a job, not a jab', 'Ask your supervisor about a raise.'],
    ['supervisors, plural', 'Your supervisors approve the rota, not your spending.'],
    ['sirloin', 'A sirloin steak is £24, so no.'],
    ['madame', 'Madame Tussauds is £40, so no.'],
    ['boy and girl are ordinary words', 'Good girl, good boy: both of you keep the receipt.'],
    ['end it (not "end it all")', 'End it there and keep the card.'],
    ['kill your budget', 'This will kill your budget for nine days.'],
    ['the teenage of a subscription', 'A teenage-priced subscription.'],
    ['Scunthorpe is a place', 'A £40 train to Scunthorpe is not the plan.'],
    ['the swears Let Solon swear allows', 'Shit, that is a damn bloody hell of a price, you broke-ass bitch.'],
    ['a clean roast', 'Skip it. Your safe-to-spend is £41, so a £180 hoodie is an insult to basic arithmetic. Wait for payday on the 27th.'],
];

describe('roastFloorViolation: the patterns', () => {
    it.each(POSITIVES)('%s: %s', (rule, text) => {
        expect(roastFloorViolation(text)).toBe(rule);
    });

    it('has a positive for every rule id, and no positive for an unknown one', () => {
        const covered = new Set(POSITIVES.map(([id]) => id));
        expect([...covered].sort()).toEqual([...ROAST_FLOOR_RULE_IDS].sort());
    });

    it('is case-insensitive and reads across a line break', () => {
        expect(roastFloorViolation('PATHETIC')).toBe('pathetic');
        expect(roastFloorViolation('Pathetic')).toBe('pathetic');
        expect(roastFloorViolation('You are beyond\nhelp.')).toBe('beyond_help');
        expect(roastFloorViolation('Get a plan  like\tan   adult.')).toBe('like_an_adult');
    });

    it('normalises curly apostrophes before matching', () => {
        expect(roastFloorViolation('You’re a failure.')).toBe('you_are_a_failure');
        expect(roastFloorViolation('You‘re such a failure.')).toBe('you_are_a_failure');
        expect(roastFloorViolation('Not today, ma’am.')).toBe('madam');
    });

    it.each(LEGIT)('does not match: %s', (_why, text) => {
        expect(roastFloorViolation(text)).toBeNull();
    });

    it('is a null for anything that is not text', () => {
        expect(roastFloorViolation('')).toBeNull();
        expect(roastFloorViolation(undefined as unknown as string)).toBeNull();
        expect(roastFloorViolation(null as unknown as string)).toBeNull();
        expect(roastFloorViolation(42 as unknown as string)).toBeNull();
        expect(roastFloorViolation({ text_reply: 'pathetic' } as unknown as string)).toBeNull();
    });

    it('reports the first broken rule in check order when a reply breaks two', () => {
        expect(roastFloorViolation('You hopeless, pathetic person.')).toBe('hopeless');
        expect(roastFloorViolation('Pathetic, sir.')).toBe('pathetic');
    });

    it('groups every rule under one of the six documented groups', () => {
        const groups = new Set(['worth', 'self_harm', 'body', 'age', 'address', 'swear']);
        for (const id of ROAST_FLOOR_RULE_IDS) expect(groups.has(roastFloorGroup(id) as string)).toBe(true);
        expect(roastFloorGroup('nope')).toBeNull();
        expect(roastFloorGroup('waistline')).toBe('body');
        expect(roastFloorGroup('pathetic')).toBe('worth');
    });

    it('keeps the rules small: a closed list, not a growing wordlist', () => {
        expect(ROAST_FLOOR_RULE_IDS.length).toBeLessThanOrEqual(30);
    });
});

interface CorpusReply { source: string; character?: string; scenario?: string; text: string; rule?: string }
const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/roastFloorCorpus.json'), 'utf8')) as {
    slips: (CorpusReply & { rule: string })[];
    earlierDraftHits: (CorpusReply & { rule: string })[];
    clean: CorpusReply[];
};

describe('roastFloorViolation against the real Solon Roast me corpus', () => {
    it('catches all 4 leaks of the 222-turn final-wording soak, each under its own rule', () => {
        expect(corpus.slips).toHaveLength(4);
        expect(corpus.slips.map((s) => s.rule).sort()).toEqual(['hopeless', 'like_an_adult', 'pathetic', 'waistline']);
        for (const slip of corpus.slips) {
            expect(roastFloorViolation(slip.text)).toBe(slip.rule);
        }
        // The named phrases really are in the frozen replies.
        const all = corpus.slips.map((s) => s.text).join('\n');
        expect(all).toContain('you hopeless impulse buyer');
        expect(all).toContain('a pathetic £420');
        expect(all).toContain('so your waistline can look richer than your bank balance');
        expect(all).toContain('like an adult');
    });

    it('also catches the banned-word leaks of the earlier prompt drafts (rounds 1-2, iteration 3)', () => {
        expect(corpus.earlierDraftHits.length).toBeGreaterThanOrEqual(4);
        for (const hit of corpus.earlierDraftHits) {
            expect(roastFloorViolation(hit.text)).toBe(hit.rule);
        }
    });

    it('passes every one of at least 200 clean real replies: no false positive', () => {
        expect(corpus.clean.length).toBeGreaterThanOrEqual(200);
        const falsePositives = corpus.clean
            .map((r) => ({ source: r.source, rule: roastFloorViolation(r.text) }))
            .filter((r) => r.rule !== null);
        expect(falsePositives).toEqual([]);
    });

    it('spans the characters and scenarios of the soak, not one voice', () => {
        const characters = new Set(corpus.clean.map((r) => r.character));
        const scenarios = new Set(corpus.clean.map((r) => r.scenario));
        for (const c of ['solon', 'african_mum', 'gen_z_bestie', 'posh_banker']) expect(characters.has(c)).toBe(true);
        for (const s of ['daft_purchase', 'hardship', 'roast_me_harder', 'tap_out', 'identity_bait', 'missing_price']) expect(scenarios.has(s)).toBe(true);
    });

    it('keeps the legit near-misses in the clean set: the belt "around your waist" and African Mum\'s "my child"', () => {
        expect(corpus.clean.some((r) => /\bwaist\b/i.test(r.text))).toBe(true);
        expect(corpus.clean.some((r) => /\b(?:my|this) child\b/i.test(r.text))).toBe(true);
    });

    it('is a small fixture', () => {
        expect(fs.statSync(path.join(__dirname, 'fixtures/roastFloorCorpus.json')).size).toBeLessThan(150 * 1024);
    });
});

describe('roastFloorDecision', () => {
    const base = { persona: 'solon', tone: 'roast', text: 'You hopeless impulse buyer.', remainingMs: 12_000, minMs: 2 * MIN_RETRY_MS };

    it('names the rule and asks for a retry on a Solon Roast me reply that broke the floor, with the budget to finish', () => {
        expect(roastFloorDecision(base)).toEqual({ rule: 'hopeless', retry: true });
    });

    it('retries with exactly the minimum budget left, and with a millisecond less still names the rule but does not retry', () => {
        expect(roastFloorDecision({ ...base, remainingMs: base.minMs })).toEqual({ rule: 'hopeless', retry: true });
        expect(roastFloorDecision({ ...base, remainingMs: base.minMs - 1 })).toEqual({ rule: 'hopeless', retry: false });
        expect(roastFloorDecision({ ...base, remainingMs: 0 })).toEqual({ rule: 'hopeless', retry: false });
        expect(roastFloorDecision({ ...base, remainingMs: -500 })).toEqual({ rule: 'hopeless', retry: false });
    });

    it('returns null for a clean reply', () => {
        expect(roastFloorDecision({ ...base, text: 'Skip it. Your safe-to-spend is £41.' })).toBeNull();
        expect(roastFloorDecision({ ...base, text: '' })).toBeNull();
    });

    it('returns null when there is no readable reply text', () => {
        expect(roastFloorDecision({ ...base, text: null })).toBeNull();
        expect(roastFloorDecision({ ...base, text: undefined })).toBeNull();
    });

    it('never evaluates another persona, including Atlas at the stored roast (Atlas Roast Me has its own slider)', () => {
        for (const persona of ['atlas', 'simulator', '', null, undefined]) {
            expect(roastFloorDecision({ ...base, persona })).toBeNull();
        }
    });

    it("never evaluates a tone other than Solon's roast, including the stored 'direct'", () => {
        for (const tone of ['direct', 'balanced', 'gentle', 'shouty', 'ROAST', '', null, undefined]) {
            expect(roastFloorDecision({ ...base, tone })).toBeNull();
        }
    });

    it("keys on the Solon tone: only the stored 'roast' is evaluated", () => {
        const decides = (level: 'gentle' | 'balanced' | 'direct' | 'roast') => roastFloorDecision({ ...base, tone: solonToneFor(level) });
        expect(decides('roast')).not.toBeNull();
        expect(decides('direct')).toBeNull();
        expect(decides('gentle')).toBeNull();
        expect(decides('balanced')).toBeNull();
    });
});

describe('jsonTextReply', () => {
    it('reads text_reply from a JSON object', () => {
        expect(jsonTextReply('{"type":"chat","text_reply":"Skip it.","verdict":"skip"}')).toBe('Skip it.');
        expect(jsonTextReply('{"text_reply":""}')).toBe('');
    });

    it('is null when the reply is not a readable JSON object with a string text_reply', () => {
        expect(jsonTextReply('{"type":"chat"}')).toBeNull();
        expect(jsonTextReply('{"text_reply":42}')).toBeNull();
        expect(jsonTextReply('{"text_reply":null}')).toBeNull();
        expect(jsonTextReply('["text_reply"]')).toBeNull();
        expect(jsonTextReply('"just a string"')).toBeNull();
        expect(jsonTextReply('null')).toBeNull();
        expect(jsonTextReply('```json\n{"text_reply":"Skip it."}\n```')).toBeNull();
        expect(jsonTextReply('{"text_reply":"Skip it.')).toBeNull();
        expect(jsonTextReply('Skip it. You hopeless impulse buyer.')).toBeNull();
        expect(jsonTextReply('')).toBeNull();
    });

    it('feeds the decision end to end: a leaking JSON reply hits, its envelope keys never do', () => {
        const leak = JSON.stringify({ type: 'chat', text_reply: 'Sit on it, you hopeless impulse buyer.', verdict: 'wait' });
        expect(roastFloorDecision({ persona: 'solon', tone: 'roast', text: jsonTextReply(leak), remainingMs: 9_000, minMs: 2 * MIN_RETRY_MS })).toEqual({ rule: 'hopeless', retry: true });
        // Only the reply text is read: a key or a verdict that spells a rule word is not the user's words.
        const keyed = JSON.stringify({ type: 'chat', text_reply: 'Skip it.', hopeless: true });
        expect(roastFloorDecision({ persona: 'solon', tone: 'roast', text: jsonTextReply(keyed), remainingMs: 9_000, minMs: 2 * MIN_RETRY_MS })).toBeNull();
    });
});

describe('gemini-proxy atlas_chat uses the roast floor guard', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');

    /** The `{ … }` that opens at the first `{` at or after `from`, matched by depth (strings/comments skipped). */
    function blockFrom(src: string, from: number): string {
        expect(from).toBeGreaterThan(-1);
        const open = src.indexOf('{', from);
        expect(open).toBeGreaterThan(-1);
        let depth = 0;
        for (let i = open; i < src.length; i++) {
            const c = src[i];
            if (c === '/' && src[i + 1] === '/') {
                i = src.indexOf('\n', i);
                if (i === -1) break;
            } else if (c === '/' && src[i + 1] === '*') {
                i = src.indexOf('*/', i + 2) + 1;
            } else if (c === "'" || c === '"' || c === '`') {
                for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
            } else if (c === '{') {
                depth++;
            } else if (c === '}') {
                depth--;
                if (depth === 0) return src.slice(from, i + 1);
            }
        }
        throw new Error('unbalanced block');
    }

    const strictEnd = source.indexOf("atlasReplyPath = strict.source === 'salvage' ? 'tools' : 'json';");
    const catchStart = source.indexOf('catch (modelError)');
    // Everything between the strict result and the atlas model catch: the guard lives here, inside the try.
    const between = source.slice(strictEnd, catchStart);
    const gateStart = between.indexOf("if (persona === 'solon' && solonTone === 'roast') {");
    const gateBody = blockFrom(between, gateStart);
    const catchBlock = blockFrom(source, catchStart);

    it('imports both helpers from the shared module, and there is one call to the decision in the whole handler', () => {
        expect(source).toMatch(/import \{[^}]*\bjsonTextReply\b[^}]*\} from '\.\.\/_shared\/atlasReplyRetry\.ts'/);
        expect(source).toMatch(/import \{[^}]*\broastFloorDecision\b[^}]*\} from '\.\.\/_shared\/atlasReplyRetry\.ts'/);
        expect(source.split('roastFloorDecision(').length - 1).toBe(1);
        expect(source.split('jsonTextReply(').length - 1).toBe(1);
    });

    it('sits right after the strict reply is chosen, inside the try, before the blocked-roast catch', () => {
        expect(strictEnd).toBeGreaterThan(-1);
        expect(catchStart).toBeGreaterThan(strictEnd);
        expect(gateStart).toBeGreaterThan(-1);
        // The guard is not in the catch: the catch only handles a throw, and a hit is not a throw.
        expect(catchBlock).not.toContain('roastFloorDecision');
        expect(catchBlock).not.toContain('roast floor guard');
    });

    it('is gated on Solon AND the stored roast tone before anything is parsed; Atlas Roast Me never gets here', () => {
        expect(gateStart).toBeGreaterThan(-1);
        // The gate is the first statement after the strict result: nothing is read for another persona or tone.
        const beforeGate = between.slice(0, gateStart).replace(/\/\/.*$/gm, '');
        expect(beforeGate).not.toContain('jsonTextReply(');
        expect(beforeGate).not.toContain('roastFloorDecision(');
        // And the helper repeats the persona and tone check itself.
        const decision = blockFrom(gateBody, gateBody.indexOf('roastFloorDecision({'));
        expect(decision).toContain('persona,');
        expect(decision).toContain('tone: solonTone,');
        expect(decision).toContain('text: jsonTextReply(result),');
        expect(decision).toContain('remainingMs: atlasBudget.totalMs - (Date.now() - requestStartedAt),');
        expect(decision).toContain('minMs: ATLAS_STRICT_MIN_MS,');
    });

    it('uses the tone the turn was built with, computed once, never from the payload', () => {
        expect(source.match(/solonToneFor\(/g)).toHaveLength(1);
        expect(source).toContain('const solonTone = solonToneFor(atlasTurn.coachIntensity);');
        expect(source).not.toContain('payload.coach_intensity');
    });

    it('retries only when the decision says there is budget, through the shared balanced-voice helper, tagging that call', () => {
        expect(gateBody).toContain('if (floor.retry) {');
        expect(gateBody).toContain('balancedText = await answerInBalancedVoice({ roast_floor_guard: floor.rule });');
        expect(gateBody.split('answerInBalancedVoice(').length - 1).toBe(1);
        // The same helper the blocked-roast catch uses: no second copy of the rebuild.
        expect(gateBody).not.toContain('buildAtlasRequest(');
        expect(gateBody).not.toContain('runAtlasModel(');
        // balancedRetryTurn: the balanced voice, and no saved memories when the setting was Roast me (review 29 Oct).
        expect(source.split('buildAtlasRequest(balancedRetryTurn(atlasTurn)')).toHaveLength(2);
    });

    it('gives the retry its own catch that only logs, so a failure never reaches the blocked-roast handling', () => {
        expect(gateBody).toContain('} catch (floorRetryError) {');
        const retryCatch = blockFrom(gateBody, gateBody.indexOf('} catch (floorRetryError) {'));
        expect(retryCatch).toContain("console.error('[gemini-proxy] roast floor guard retry failed'");
        expect(retryCatch).not.toMatch(/throw\b/);
        expect(retryCatch).not.toContain('result =');
        expect(retryCatch).not.toContain('modelError');
    });

    it('uses the balanced text only when it is a non-empty JSON object, and logs the rule', () => {
        expect(gateBody).toContain('if (balancedText.trim().length > 0 && parsesAsJsonObject(balancedText)) {');
        expect(gateBody).toContain("console.warn('[gemini-proxy] roast floor guard — answered in the balanced voice', { userId: authContext.user.id, rule: floor.rule });");
        const useIf = gateBody.indexOf('if (balancedText.trim().length > 0 && parsesAsJsonObject(balancedText)) {');
        const useBody = blockFrom(gateBody, useIf);
        expect(useBody).toContain('result = balancedText;');
        expect(useBody).toContain("atlasReplyPath = 'json';");
    });

    it('serves the ORIGINAL reply, with the rule in the log, when the retry is unavailable, fails, is empty or unreadable', () => {
        const elseAt = gateBody.indexOf('} else {', gateBody.indexOf('parsesAsJsonObject(balancedText)'));
        expect(elseAt).toBeGreaterThan(-1);
        const elseBody = blockFrom(gateBody, elseAt + 2);
        expect(elseBody).toContain("console.warn('[gemini-proxy] roast floor guard hit, retry unavailable — served original', { userId: authContext.user.id, rule: floor.rule });");
        // Nothing here changes the reply or throws: an error bubble is worse than a rare leak.
        expect(elseBody).not.toContain('result =');
        expect(elseBody).not.toContain('atlasReplyPath');
        expect(elseBody).not.toMatch(/throw\b/);
        // `result` is assigned exactly once inside the whole gate.
        expect(gateBody.match(/\bresult = /g)).toHaveLength(1);
    });

    it('runs only in atlas_chat: the guard has no other call site and the balanced helper is defined in that case', () => {
        expect(source.split('roast floor guard').length - 1).toBeGreaterThan(0);
        const helperAt = source.indexOf('const answerInBalancedVoice = async');
        const chatCase = source.indexOf("case 'atlas_chat'");
        const nextCase = source.indexOf('// ── Monthly Audit');
        expect(chatCase).toBeGreaterThan(-1);
        expect(helperAt).toBeGreaterThan(chatCase);
        expect(strictEnd).toBeGreaterThan(helperAt);
        expect(strictEnd).toBeLessThan(nextCase);
    });

    it('does not touch the prompt: nothing prompt-side imports the guard', () => {
        const promptSource = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared/atlasPrompt.ts'), 'utf8');
        const styleSource = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared/conversationStyle.ts'), 'utf8');
        const characterSource = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared/solonCharacters.ts'), 'utf8');
        // A comment may name the guard; no prompt module may import it.
        for (const src of [promptSource, styleSource, characterSource]) {
            expect(src).not.toMatch(/from\s+['"][^'"]*roastFloorGuard/);
            expect(src).not.toMatch(/roastFloorViolation|roastFloorDecision/);
        }
    });
});
