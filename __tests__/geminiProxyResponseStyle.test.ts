import fs from 'fs';
import path from 'path';

import {
    AI_WHISPER_RESPONSE_STYLE,
    ATLAS_BREVITY_TAIL,
    ATLAS_RESPONSE_STYLE,
    CONVERSATION_MEMORY,
    GROUP_CHAT_RESPONSE_STYLE,
    CONVERSATION_FRESHNESS,
    SOLON_FRESHNESS,
    SOLON_RESPONSE_STYLE,
    TAX_RESPONSE_STYLE,
    normalizeCoachIntensity,
    solonResponseStyleFor,
} from '../supabase/functions/_shared/conversationStyle';
import {
    buildAtlasSystemPrompt,
    buildSolonSystemPrompt,
    type AtlasTurnInput,
} from '../supabase/functions/_shared/atlasPrompt';

/** A minimal text turn: enough for the pure prompt builders to run. */
function atlasTurn(overrides: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    return {
        persona: 'atlas',
        voiceCall: false,
        userMessage: 'Can I afford a new phone case this week?',
        history: [],
        contextJSON: JSON.stringify({ wallet_balance: 420, safe_to_spend_today: 18, monthly_income: 900 }),
        exchangeRateNote: null,
        regionCode: 'GB',
        currencySymbol: '£',
        currencyCode: 'GBP',
        affordabilityEnabled: true,
        nearbyMode: 'no_location',
        hasLocation: false,
        halalOnly: false,
        roastMode: false,
        roastLevel: undefined,
        shoppingListAttached: false,
        shoppingContext: null,
        coachIntensity: 'balanced',
        solonCharacter: 'solon',
        languageDirective: '',
        now: Date.parse('2026-09-15T12:00:00Z'),
        ...overrides,
    };
}

const proxySource = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'),
    'utf8',
);
// atlas_chat's prompt and reply finalisation are pure modules the proxy calls.
const atlasPromptSource = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/_shared/atlasPrompt.ts'),
    'utf8',
);
const atlasResponseSource = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/_shared/atlasResponse.ts'),
    'utf8',
);
const chatPromptSource = `${proxySource}\n${atlasPromptSource}`;
const assistantSource = fs.readFileSync(
    path.join(process.cwd(), 'app/assistant/[id].tsx'),
    'utf8',
);
// Persona intro + thinking-ticker copy lives in its own pure module.
const personaMetaSource = fs.readFileSync(
    path.join(process.cwd(), 'constants/personaMeta.ts'),
    'utf8',
);
// The AI Whisper prompts moved out of the component into lib/aiWhisperPrompt.ts.
const whisperSource = fs.readFileSync(
    path.join(process.cwd(), 'lib/aiWhisperPrompt.ts'),
    'utf8',
);

describe('conversational AI response style', () => {
    it('gives normal Atlas chat an answer-first, adaptive brevity contract', () => {
        expect(ATLAS_RESPONSE_STYLE).toContain('Answer first');
        expect(ATLAS_RESPONSE_STYLE).toContain('exactly one natural sentence, under 20 words');
        expect(ATLAS_RESPONSE_STYLE).toContain('1-2 short sentences, 40 words or fewer');
        expect(ATLAS_RESPONSE_STYLE).toContain('give only that one number');
        expect(ATLAS_RESPONSE_STYLE).toContain('Explicit request for a breakdown, plan, comparison, or deep analysis');
        expect(ATLAS_RESPONSE_STYLE).toContain('at most 4 short sentences');
        expect(ATLAS_RESPONSE_STYLE).toContain('80 words or fewer');
        expect(ATLAS_RESPONSE_STYLE).toContain('at most 4 short numbered lines');
        expect(ATLAS_RESPONSE_STYLE).toContain('Say the most useful thing and stop');
        expect(ATLAS_RESPONSE_STYLE).toContain('Do not pre-empt follow-up questions or cover every angle');
        expect(ATLAS_RESPONSE_STYLE).toContain('Never tell them they can ask for more');
        // The old loose limits and the "go longer" escape hatch are gone.
        for (const stale of ['1-3 short sentences', '70 words', '130 words', 'up to 5 short sentences', 'Go longer only when', 'under 25 words']) {
            expect(ATLAS_RESPONSE_STYLE).not.toContain(stale);
        }
        expect(ATLAS_RESPONSE_STYLE).toContain('Ask at most one short question');
        expect(ATLAS_RESPONSE_STYLE).toContain('Never add a follow-up question merely to keep the conversation alive');
        expect(ATLAS_RESPONSE_STYLE).toContain("Match the current message's energy and brevity");
    });

    it('ends the Atlas text prompt with a one-line length reminder, never on roast or Solon', () => {
        expect(ATLAS_BREVITY_TAIL).toContain('LAST RULE — LENGTH');
        expect(ATLAS_BREVITY_TAIL).toContain('1-2 short sentences');
        expect(ATLAS_BREVITY_TAIL).toContain('4 short sentences at most');
        expect(ATLAS_BREVITY_TAIL).toContain('Safety and output-schema rules still win');
        expect(ATLAS_BREVITY_TAIL.trim().split(/\s+/).length).toBeLessThanOrEqual(50);
        // Wired into the source, roast-gated.
        expect(atlasPromptSource).toContain('${roastMode ? \'\' : coachIntensityTail(coachIntensity) + ATLAS_BREVITY_TAIL}`;');
        // Behaviour: last thing in the prompt for balanced and non-balanced users.
        for (const coach of [null, 'balanced', 'gentle', 'direct']) {
            const atlas = buildAtlasSystemPrompt(atlasTurn({ coachIntensity: normalizeCoachIntensity(coach) }));
            expect(atlas.endsWith(ATLAS_BREVITY_TAIL)).toBe(true);
            expect(atlas.split(ATLAS_BREVITY_TAIL)).toHaveLength(2);
            const solon = buildSolonSystemPrompt(atlasTurn({ coachIntensity: normalizeCoachIntensity(coach) }));
            expect(solon).not.toContain('LAST RULE — LENGTH');
        }
        const roast = buildAtlasSystemPrompt(atlasTurn({ roastMode: true }));
        expect(roast).not.toContain('LAST RULE — LENGTH');
        expect(roast).not.toContain('CONVERSATION STYLE FOR NORMAL CHAT');
        // The other surfaces never get it.
        for (const style of [SOLON_RESPONSE_STYLE, GROUP_CHAT_RESPONSE_STYLE, TAX_RESPONSE_STYLE, AI_WHISPER_RESPONSE_STYLE]) {
            expect(style).not.toContain('LAST RULE — LENGTH');
        }
    });

    it('keeps the friend tone concrete instead of performative', () => {
        expect(ATLAS_RESPONSE_STYLE).toContain('sharp, caring friend');
        expect(ATLAS_RESPONSE_STYLE).toContain('never force slang, pet names, or fake banter');
        expect(ATLAS_RESPONSE_STYLE).toContain('Do not warm up, restate their question');
        expect(ATLAS_RESPONSE_STYLE).toContain('Avoid stock AI openings');
        expect(ATLAS_RESPONSE_STYLE).toContain('Great question');
        expect(ATLAS_RESPONSE_STYLE).toContain('Do not tack on generic offers');
    });

    it('keeps Solon short, with the length numbers, without weakening honesty or safety exceptions', () => {
        expect(SOLON_RESPONSE_STYLE).toContain('one or two relevant figures');
        expect(SOLON_RESPONSE_STYLE).toContain('2-4 short spoken sentences');
        expect(SOLON_RESPONSE_STYLE).toContain('80 words or fewer');
        expect(SOLON_RESPONSE_STYLE).toContain('Do not force a next move, closing question or wrap-up');
        expect(SOLON_RESPONSE_STYLE).toContain('Any figure you do quote stays exact');
        expect(SOLON_RESPONSE_STYLE).toContain('complex or sensitive money question');
    });

    it('describes Solon as a voice and leaves reply shape to HOW TO ANSWER: no verdict-first script, no quoted openers, no forced next move', () => {
        for (const gone of ['lead with the verdict', 'first sentence of a verdict', '"Skip it."', '"Go for it."', 'cap it at 20', 'Sit on it till', 'then give one concrete next move', 'A "no" always comes with a way through']) {
            expect(SOLON_RESPONSE_STYLE).not.toContain(gone);
        }
        // It still says when to answer the turn as itself, how to take a complaint, and not to re-ask a known fact.
        expect(SOLON_RESPONSE_STYLE).toContain('Answer the turn they actually sent');
        expect(SOLON_RESPONSE_STYLE).toContain('answer that and change how you answer');
        expect(SOLON_RESPONSE_STYLE).toContain('never ask for something the user already told you earlier in this conversation');
        // A way through only when the facts support one; never invented.
        expect(SOLON_RESPONSE_STYLE).toContain('only when the facts support one');
        expect(SOLON_RESPONSE_STYLE).toContain('never invent one');
        // The sibling voice is candid and dry, a sensible yes is a real yes, and humour is optional.
        expect(SOLON_RESPONSE_STYLE).toContain('grounded older sibling');
        expect(SOLON_RESPONSE_STYLE).toContain('many replies need none');
    });

    // 2026-10-12 second pass: a costume must not read the Solon voice, and no Solon voice reads the shared comic toolkit.
    describe('Solon style per character', () => {
        const COSTUMES = ['african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'];

        it('plain Solon, an old row, a null or an unknown value get exactly SOLON_RESPONSE_STYLE', () => {
            for (const c of ['solon', null, undefined, '', 'hype_man', 'SOLON']) expect(solonResponseStyleFor(c)).toBe(SOLON_RESPONSE_STYLE);
        });

        it.each(COSTUMES)('%s reads the same rules as Solon but not the Solon older-sibling voice', (c) => {
            const style = solonResponseStyleFor(c);
            expect(style).not.toBe(SOLON_RESPONSE_STYLE);
            expect(style).not.toContain('older sibling');
            expect(style).not.toContain('dry warmth');
            expect(style).toContain('belong to the CHARACTER block below');
            // Everything that is not the voice is identical: length, answer-the-turn, freshness, memory.
            for (const keep of ['80 words or fewer', 'Answer the turn they actually sent', 'only when the facts support one', 'FRESHNESS (', 'CONVERSATION MEMORY (']) {
                expect(style).toContain(keep);
            }
            expect(style.length).toBeLessThan(SOLON_RESPONSE_STYLE.length);
        });

        it('Solon reads its own FRESHNESS without the shared comic-technique list; Atlas and group chat keep the shared one unchanged', () => {
            expect(SOLON_RESPONSE_STYLE).toContain(SOLON_FRESHNESS);
            expect(SOLON_RESPONSE_STYLE).not.toContain(CONVERSATION_FRESHNESS);
            for (const toolkit of ['tiny imaginary scene', 'a literal twist', 'Vary the comic technique']) {
                expect(SOLON_FRESHNESS).not.toContain(toolkit);
                for (const c of COSTUMES) expect(solonResponseStyleFor(c)).not.toContain(toolkit);
            }
            // Repetition-avoidance and distress handling survive; humour is the character's own.
            expect(SOLON_FRESHNESS).toContain('do not open two replies the same way');
            expect(SOLON_FRESHNESS).toContain('a joke that is not in your voice is left out');
            expect(SOLON_FRESHNESS).toContain('Never make hardship or identity the punchline');
            // Other surfaces are byte-for-byte the shared text.
            expect(CONVERSATION_FRESHNESS).toContain('Vary the comic technique');
            expect(ATLAS_RESPONSE_STYLE.endsWith(CONVERSATION_FRESHNESS)).toBe(true);
            expect(GROUP_CHAT_RESPONSE_STYLE.endsWith(CONVERSATION_FRESHNESS)).toBe(true);
        });
    });

    it('gives Solon a decision playbook and a machine-readable verdict', () => {
        const solonBlock = buildSolonSystemPrompt(atlasTurn({ persona: 'solon' }));

        expect(solonBlock).toContain('READ THE THREAD FIRST');
        expect(solonBlock).toContain('HOW TO ANSWER');
        expect(solonBlock).toContain('DECISION PLAYBOOK');
        for (const branch of ['GO (verdict "go")', 'YES ONLY WITH A CONDITION OR CAP', 'WAIT (verdict "wait")', 'SKIP (verdict "skip")', 'ALREADY BOUGHT', 'RECURRING', 'NO DAILY NUMBER', 'NOT A PURCHASE']) {
            expect(solonBlock).toContain(branch);
        }
        // Post-purchase: recovery, never a scolding.
        expect(solonBlock).toContain('never scold');
        // Subscriptions are judged on the yearly figure.
        expect(solonBlock).toContain('judge the yearly cost (12x)');
        // Stretch / no-income profiles are not told they have no money.
        expect(solonBlock).toContain("don't pretend they have no money");
        // Envelope carries the tag and the tag must agree with the prose.
        expect(solonBlock).toContain('"verdict": "go" | "wait" | "skip" | null');
        expect(solonBlock).toContain('leave the reader with the same decision as the tag');
        // The computed check carries facts (decision, conditions, numbers), never a sentence to write,
        // and the prompt must not describe a default prose line or seed a literal opener.
        expect(solonBlock).toContain('facts to carry, not a sentence to write');
        expect(solonBlock).not.toContain('"meaning" line');
        expect(solonBlock).not.toContain('"Only if...');
        expect(solonBlock).toContain('own the rhythm, the order and the emotional stance');
        // A tone-only complaint gets an acknowledgement and a changed approach, never a verdict.
        expect(solonBlock).toContain('is about HOW you answer, not about the purchase');
        // Missing price: ask, do not scold or recite the allowance.
        expect(solonBlock).toContain('Do not warn, scold or recite their allowance first');
        // An AI character must not claim a human life.
        expect(solonBlock).toContain('You are an AI inside the Stash AI app, not a person');
    });

    it('clamps the verdict server-side and strips it from Atlas turns', () => {
        expect(atlasResponseSource).toContain("export const SOLON_VERDICTS = ['go', 'wait', 'skip'] as const;");
        expect(atlasResponseSource).toContain('function sanitizeSolonVerdict(raw: unknown)');
        expect(proxySource).toContain('const finalized = finalizeAtlasResponse(');
        expect(proxySource).toContain('result = finalized.envelope;');
        // The atlas_chat finaliser clamps Solon's verdict (the purchase check's
        // tag wins when there is one) and strips Atlas's.
        expect(atlasResponseSource).toContain("const modelTag = sanitizeSolonVerdict(env.verdict);");
        expect(atlasResponseSource).toContain("env.verdict = forced ?? modelTag;");
        expect(atlasResponseSource).toContain("    } else {\n        delete env.verdict;\n    }");
        const validator = atlasResponseSource.slice(
            atlasResponseSource.indexOf('function withValidatedProposal('),
            atlasResponseSource.indexOf('function sliceJsonEnvelope('),
        );
        expect(validator).toContain("if (persona === 'solon') {");
        expect(validator).toContain('env.verdict = sanitizeSolonVerdict(env.verdict);');
        expect(validator).toContain('delete env.verdict;');
    });

    it('tells Solon which surface it is on so text and voice format differently', () => {
        expect(atlasPromptSource).toContain('MODE: You are on a live VOICE CALL right now (not text chat).');
        expect(atlasPromptSource).toContain('MODE: This is TEXT chat. Plain sentences only');
    });

    it('uses compact variants for every other conversational surface', () => {
        expect(AI_WHISPER_RESPONSE_STYLE).toContain('1-2 short sentences');
        expect(AI_WHISPER_RESPONSE_STYLE).toContain('45 words or fewer');
        expect(GROUP_CHAT_RESPONSE_STYLE).toContain('60 words or fewer');
        expect(TAX_RESPONSE_STYLE).toContain('2-3 short sentences');
        expect(TAX_RESPONSE_STYLE).toContain('accuracy, scope, disclaimer, and citation rules still win');
    });

    it('actually injects the shared contracts into production prompts', () => {
        for (const contract of [
            'AI_WHISPER_RESPONSE_STYLE',
            'ATLAS_RESPONSE_STYLE',
            'GROUP_CHAT_RESPONSE_STYLE',
            'solonResponseStyleFor',
            'TAX_RESPONSE_STYLE',
        ]) {
            expect(chatPromptSource).toContain(contract);
        }

        expect(atlasPromptSource).toContain("roastMode ? '' : `${ATLAS_RESPONSE_STYLE}${coachIntensityBlock(coachIntensity, 'atlas')}`");
        expect(atlasPromptSource).toContain('${solonResponseStyleFor(solonCharacter)}');
        expect(proxySource).toContain('${TAX_RESPONSE_STYLE}');
    });

    it('removes the old rules that mechanically made replies long', () => {
        expect(chatPromptSource).not.toContain('Aim for 4-7 spoken sentences');
        expect(chatPromptSource).not.toContain('End with a short follow-up question that keeps the conversation alive');
        expect(chatPromptSource).not.toContain('Keep replies concise (3-5 sentences max for advice)');
        expect(chatPromptSource).not.toContain('Keep it under 80 words');
    });

    it('keeps structured and exceptional replies intact', () => {
        expect(atlasPromptSource).toContain('150 words TOTAL maximum');
        // Atlas chat's token budget, pinned at each call site so an 8192 that
        // belongs to some other action can't satisfy this guard. 8192 exists
        // because of a real truncation bug: at temp 0.9 the roast envelope was
        // still hitting MAX_TOKENS at 4096 (sim-verified twice, 2026-08-08) and
        // the client's bug-191 salvage then renders a mid-word text_reply.
        // Normal chat now carries the same budget instead of the old 1024
        // ceiling: detailed spending-review answers hit MAX_TOKENS the same way,
        // and brevity is enforced by ATLAS_RESPONSE_STYLE, not by a ceiling that
        // truncates mid-word. Dropping either call back to 1024 reopens the bug.
        const atlasToolLoopConfig = atlasPromptSource.slice(
            atlasPromptSource.lastIndexOf("toolConfig: { functionCallingConfig: { mode: 'AUTO' } },"),
            atlasPromptSource.indexOf('requiredFirstTool: d.requiredFirstTool,'),
        );
        const atlasStrictJsonConfig = atlasPromptSource.slice(
            atlasPromptSource.indexOf('temperature: d.roastMode ? 0.9 : 0.4,'),
            atlasPromptSource.indexOf("responseMimeType: 'application/json',"),
        );
        // The proxy sends those configs untouched.
        expect(proxySource).toContain('generationConfig: atlasRequest.generationConfig,');
        expect(proxySource).toContain('atlasStrictModelOpts(atlasRequest),');
        expect(atlasToolLoopConfig).toContain('maxOutputTokens: 8192,');
        expect(atlasToolLoopConfig).not.toContain('maxOutputTokens: 1024');
        expect(atlasStrictJsonConfig).toContain('maxOutputTokens: 8192,');
        expect(atlasStrictJsonConfig).not.toContain('maxOutputTokens: 1024');
        expect(ATLAS_RESPONSE_STYLE).toContain('safety, numeric-integrity, tool, and output-schema rules still win');
        expect(ATLAS_RESPONSE_STYLE).toContain('simulation, cascade, affordability, nearby places, complaint');
    });

    it('opens a new chat with one useful line instead of a financial report', () => {
        const openerBlock = assistantSource.slice(
            assistantSource.indexOf('// One useful line is enough.'),
            assistantSource.indexOf('const openerMsg: Message'),
        );

        expect(openerBlock).toContain("const opener = persona === 'solon'");
        expect(openerBlock).toContain('safe-to-spend today');
        expect(openerBlock).not.toContain('monthlyIncome');
        expect(openerBlock).not.toContain("You're working with {amount}/month.");
        expect(openerBlock).not.toContain("I'm Atlas, your AI financial coach");
    });

    it('keeps read-aloud beside normal replies instead of making every bubble taller', () => {
        const normalReplyBlock = assistantSource.slice(
            assistantSource.indexOf("parsed?.type === 'simulation'"),
            assistantSource.indexOf('Atlas Nearby — renders EXCLUSIVELY'),
        );

        expect(normalReplyBlock).toContain('styles.atlasReplyRow');
        expect(normalReplyBlock).not.toContain('styles.atlasBubbleFooter');
        expect(assistantSource).not.toContain('atlasBubbleFooter:');
    });

    it('keeps specialist openers short too', () => {
        // The first-impression Whisper prompt (and its "35 words max" line) was
        // deleted: it could never run (see lib/aiWhisperPrompt.ts history).
        expect(whisperSource).toContain('A little wit is fine only when it comes naturally');
        expect(whisperSource).not.toContain('End with a motivating emoji');
        expect(whisperSource).not.toContain('exactly ONE witty sentence');

        // The tax chat screen (app/region-tax-chat.tsx) was removed with the tax feature.
        expect(fs.existsSync(path.join(process.cwd(), 'app/region-tax-chat.tsx'))).toBe(false);
    });

    it('gives a fresh Solon thread one-tap ways to run a spend past him', () => {
        // The starters are a quiet list in the thread body (same slot for both
        // personas), shown only on a fresh thread with nothing in flight or
        // typed. A deep-linked ?ask= question counts as in flight while it waits
        // for context to load (`queuedAsk`) — it is already rendered as a pending
        // user row — so the starters stay hidden rather than appearing above a
        // question the user has effectively already asked.
        expect(assistantSource).toContain("const showStarters = !queuedAsk && messages.length <= 1 && !sending && !threadPending;");
        expect(assistantSource).toContain("testID={persona === 'solon' ? 'solon-prompt-strip' : 'atlas-prompt-strip'}");
        // Starters hand over the keyboard mid-sentence; questions auto-send.
        // The rows now live in lib/atlasStarters.ts under stable ids.
        const { startersFor } = require('../lib/atlasStarters') as typeof import('../lib/atlasStarters');
        const solon = startersFor('solon');
        const byId = (id: string) => solon.find((s) => s.id === id);
        expect(byId('solon.should_i_buy')).toMatchObject({ kind: 'prefill', labelEn: 'Should I buy…', textEn: 'Should I buy ' });
        expect(byId('solon.just_spent')).toMatchObject({ kind: 'prefill', labelEn: 'I just spent…', textEn: 'I just spent ' });
        expect(byId('solon.how_am_i_doing')).toMatchObject({
            kind: 'send',
            labelEn: 'How am I doing this month?',
            textEn: 'How am I doing this month?',
        });
        // The prefill branch still hands the user the keyboard.
        expect(assistantSource).toContain('requestAnimationFrame(() => composerRef.current?.focus());');
    });

    it('renders the Solon verdict tag from the validated envelope field only', () => {
        expect(assistantSource).toContain("persona === 'solon' && parsed?.verdict ? (");
        expect(assistantSource).toContain('<SolonVerdictBadge verdict={parsed.verdict} />');
    });

    it('lets a failed turn be retried without duplicating the question', () => {
        expect(assistantSource).toContain('const handleRetryTurn = useCallback(');
        expect(assistantSource).toContain("supabase.from('chat_history').delete().eq('id', retry.userMessageId)");
        expect(assistantSource).toContain('retry: { userMessageId: savedUserMsg.id, text: userMessage }');
        // Non-transient failures (Pro gate, dead session) are NOT retryable.
        expect(assistantSource).toContain("atlasResponse.code === 'RATE_LIMIT'");
        expect(assistantSource).not.toContain("atlasResponse.code === 'PRO_REQUIRED'\n                    ||");
    });

    it('brands failure copy by the persona that failed', () => {
        expect(assistantSource).toContain("'Solon is taking too long to respond. Please check your connection and try again.'");
        expect(assistantSource).toContain("'Solon couldn\\'t process that right now. Please try again in a moment.'");
        expect(assistantSource).toContain("persona === 'solon' ? 'Type a message to Solon' : 'Type a message to Atlas'");
    });

    it('uses calm waiting copy instead of turning every pause into a gimmick', () => {
        expect(personaMetaSource).toContain('Atlas is checking your numbers…');
        expect(personaMetaSource).toContain('Solon is weighing it up…');
        for (const src of [assistantSource, personaMetaSource]) {
            expect(src).not.toContain('discombobulating your data');
            expect(src).not.toContain('loading the lecture');
            expect(src).not.toContain('summoning the regret oracle');
        }
        // The ticker phrase is an English source key; it must go through i18n.
        expect(assistantSource).toContain("translateUiString(stalled ? 'Still working…' : phrase)");
    });
});

describe('Solon conversation memory (2026-09-18)', () => {
    // The model already gets the history; this block makes it USE it. A stated
    // dislike is binding for the rest of the chat, nothing given is re-asked,
    // and cross-conversation memory is never claimed.
    it('is part of the Solon style and only the Solon style', () => {
        expect(SOLON_RESPONSE_STYLE).toContain(CONVERSATION_MEMORY);
        expect(SOLON_RESPONSE_STYLE.indexOf('CONVERSATION MEMORY')).toBeGreaterThan(SOLON_RESPONSE_STYLE.indexOf('FRESHNESS'));
        for (const style of [ATLAS_RESPONSE_STYLE, GROUP_CHAT_RESPONSE_STYLE, TAX_RESPONSE_STYLE, AI_WHISPER_RESPONSE_STYLE]) {
            expect(style).not.toContain('CONVERSATION MEMORY');
        }
    });

    it('makes a stated dislike binding, bans re-asking, rewards callbacks, forbids fake memory', () => {
        expect(CONVERSATION_MEMORY).toContain('A stated dislike is binding from that turn on');
        expect(CONVERSATION_MEMORY).toContain('never apologise for it twice');
        expect(CONVERSATION_MEMORY).toContain('a callback to their own words');
        expect(CONVERSATION_MEMORY).toContain('Never claim to remember another conversation');
        expect(CONVERSATION_MEMORY).toContain('safety rules still win');
    });
});
