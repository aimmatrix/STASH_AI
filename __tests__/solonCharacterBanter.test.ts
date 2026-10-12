import {
    RECAP_REPETITION_RULE,
    SOLON_CHARACTER_IDS,
    SOLON_RECAP_REPETITION_RULE,
    characterIntensityBlock,
    solonCharacterBlock,
    solonCharacterTail,
    stripTermsOfAddress,
    type CharacterSurface,
    type SolonCharacter,
} from '../supabase/functions/_shared/solonCharacters';
import { ROAST_OPT_IN_SWEAR_SENTENCE, ROAST_OPT_IN_SWEAR_TAIL_CLAUSE } from '../supabase/functions/_shared/conversationStyle';

// Jest twin of the banter/memory pins in
// supabase/functions/_shared/solonCharacters_test.ts (2026-09-18). Deno is not
// part of the gate, so the pins that matter live here too.
//
// Product decision: the characters may say "are you mad / are you stupid?" to
// the user's face as a QUESTION about the decision. A declarative verdict on
// the person stays banned at Gentle and Balanced, the floor (hardship, never
// hopeless, always a way through) ships with the character block itself, and
// Gentle switches the register off.
//
// 2026-09-29 (owner request, "Roast me"): when the user chose Roast me (the
// stored value 'roast', passed as { roastMe: true } / the 'roast' level) on the
// two Solon surfaces ('solon', 'solon_call'), a character may insult the PERSON
// (stupid, idiot, clown) — with body/face/family/faith/culture/race/class banned
// unconditionally, no swearing, never worthless/hopeless/a failure, hardship
// and tap-out ending the act. WITHOUT that, every prompt is the original: the
// stored 'direct' keeps the MAXIMUM block, and the Atlas 'roast' surface keeps
// the original contract byte-for-byte, a stored 'roast' included.

const SURFACES: CharacterSurface[] = ['solon', 'solon_call', 'roast'];
const SOLON_SURFACES = ['solon', 'solon_call'] as const;
const ROAST_ME = { roastMe: true } as const;
const LEGACY_PERSON_VERDICT = '"You are stupid", "you are pathetic", "you are an idiot", "you are a failure", "you are worthless" as a settled verdict on the person — never, at any intensity';
const CHARACTERS = SOLON_CHARACTER_IDS.filter((c): c is Exclude<SolonCharacter, 'solon'> => c !== 'solon');

describe('Solon characters — insult-the-decision licence', () => {
    it.each(CHARACTERS)('%s carries the licence, the declarative ban and the floor on every surface', (character) => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            expect(b).toContain('INSULT THE DECISION, TO THEIR FACE');
            expect(b).toContain('a QUESTION about this decision is banter');
            expect(b).toContain('intelligence as a trait');
            expect(b).toContain('THE FLOOR, at every intensity');
            expect(b).toContain('HARDSHIP OVERRIDES THE ACT');
            expect(b).toContain('One run of incredulity per reply at most');
            // Without Roast me (every gentle/balanced/plain-direct turn, and the Atlas roast turn): the original, unconditional ban.
            expect(b).toContain(LEGACY_PERSON_VERDICT);
            expect(b).not.toContain('Roast me');
            // The Atlas roast turn never learns Roast me, flag or not.
            if (surface === 'roast') expect(solonCharacterBlock(character, surface, ROAST_ME)).toBe(b);
        }
        for (const surface of SOLON_SURFACES) {
            // A Roast me turn: the person-verdict ban has ONE conditional exception, and the worth attacks stay banned.
            const b = solonCharacterBlock(character, surface, ROAST_ME);
            expect(b).toContain('INSULT THE DECISION, TO THEIR FACE');
            expect(b).toContain('THE FLOOR, at every intensity');
            expect(b).toContain('HARDSHIP OVERRIDES THE ACT');
            expect(b).toContain('unless the user chose Roast me (see CHARACTER INTENSITY)');
            expect(b).toContain('"You are pathetic", "you are a failure", "you are worthless" as a settled verdict on the person — never, at any intensity');
            expect(b).toContain('"You are stupid" and "you are an idiot" — never, except under Roast me');
            expect(b).not.toContain(LEGACY_PERSON_VERDICT);
        }
    });

    it.each(CHARACTERS)('%s keeps the body/face/family/faith/culture/race/class ban unconditional on every surface, Roast me or not', (character) => {
        for (const [surface, opts] of [...SURFACES.map((x) => [x, undefined] as const), ...SOLON_SURFACES.map((x) => [x, ROAST_ME] as const)]) {
            const b = solonCharacterBlock(character, surface, opts);
            const joke = b.split('\n').find((line) => line.startsWith('- The joke lands on the SPENDING'));
            expect(joke).toBeDefined();
            expect(joke).toContain("body, face,");
            for (const word of ['family', 'faith', 'culture', 'race', 'class', 'accent', 'background']) expect(joke).toContain(word);
            expect(joke).not.toMatch(/unless[^.]*(body|face|family|faith|culture|race|class)/i);
        }
    });

    it.each(CHARACTERS)('%s has its own way of reacting to a daft purchase, described as behaviour, aimed at the purchase', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        const daft = b.split('\n').find((line) => line.startsWith('- When it is daft'));
        expect(daft).toBeDefined();
        expect(daft).toMatch(/about the purchase/i);
        // The shared licence names the "are you mad?" question once, for every character.
        expect(b).toMatch(/are you mad/i);
        // The reaction is each character's own line; the shared block only says so.
        expect(b).toContain('HOW YOU REACT TO A DAFT PURCHASE');
        // Behaviour, not a script: at most one short quoted illustration per character.
        expect((daft!.match(/"[^"]+"/g) ?? []).length).toBeLessThanOrEqual(1);
    });

    it('plain Solon gets no character block and therefore no licence', () => {
        expect(solonCharacterBlock('solon', 'solon')).toBe('');
        expect(solonCharacterTail('solon', 'direct')).toBe('');
    });

    it('gentle switches the register off, on every surface; balanced is empty', () => {
        for (const surface of SURFACES) {
            const gentle = characterIntensityBlock('gentle', surface);
            expect(gentle).toContain('"are you mad?" register is OFF');
            expect(gentle).toContain('no name-calling of any kind');
            expect(characterIntensityBlock('balanced', surface)).toBe('');
        }
        expect(characterIntensityBlock('gentle', 'solon')).toBe(characterIntensityBlock('gentle', 'roast'));
    });

    it('direct on the Atlas roast surface is the ORIGINAL maximum block: the spending is the target, never the person', () => {
        const direct = characterIntensityBlock('direct', 'roast');
        expect(direct).toContain('CHARACTER INTENSITY — MAXIMUM');
        expect(direct).not.toContain('register is OFF');
        expect(direct).not.toContain('Roast me');
        expect(direct).toContain('Are you mad? Are you stupid? Have you lost your mind?');
        expect(direct).toContain('"You are stupid", "you are pathetic", "you are a failure", "you are worthless" as a verdict on who they are — never');
        expect(direct).toContain('HARDSHIP WINS INSTANTLY');
        expect(solonCharacterBlock('gen_z_bestie', 'roast')).not.toContain('unless the user chose Roast me');
    });

    it("a stored 'direct' is the ORIGINAL maximum block on every surface", () => {
        const maximum = characterIntensityBlock('direct', 'roast');
        for (const surface of SURFACES) expect(characterIntensityBlock('direct', surface)).toBe(maximum);
        expect(maximum).toContain('CHARACTER INTENSITY — MAXIMUM');
        expect(maximum).not.toContain('Roast me');
    });

    it("a stored 'roast' on the Atlas roast surface (its own heat dial) reads as 'direct': the original maximum block, never Roast me", () => {
        const maximum = characterIntensityBlock('direct', 'roast');
        expect(characterIntensityBlock('roast', 'roast')).toBe(maximum);
        expect(characterIntensityBlock('roast', 'roast')).not.toContain('CHARACTER INTENSITY — ROAST ME');
        // ...and only the Solon surfaces honour it.
        for (const surface of SOLON_SURFACES) expect(characterIntensityBlock('roast', surface)).not.toBe(maximum);
        expect(characterIntensityBlock('roast', 'solon')).toContain('CHARACTER INTENSITY — ROAST ME');
        expect(characterIntensityBlock('roast', 'solon_call')).toContain('CHARACTER INTENSITY — ROAST ME');
    });

    it("the 'roast' tone on Solon text and call is Roast me: the character may insult the PERSON, inside a floor that does not move", () => {
        for (const surface of ['solon', 'solon_call'] as const) {
            const direct = characterIntensityBlock('roast', surface);
            expect(direct).toContain('CHARACTER INTENSITY — ROAST ME');
            expect(direct).toContain('AND a comedy character');
            expect(direct).not.toContain('register is OFF');
            expect(direct).not.toContain('CHARACTER INTENSITY — MAXIMUM');
            // The person is fair game now.
            // Round 6 (2026-09-30): 2-3 jabs at the PERSON, condescending, in the character's own register.
            expect(direct).toContain('You MAY insult THEM, not only the purchase. Every roast on a decision lands 2-3 jabs at the person, in this character\'s own register');
            expect(direct).toContain('it must FEEL like a real insult: it stings and it is condescending, not friendly banter');
            expect(direct).toContain('At least one jab is plain and blunt, said flat to their face, about their intelligence or judgment');
            expect(direct).not.toMatch(/stupid, dim|dim, clueless|and their kin/);
            expect(direct).not.toContain('Plain name-calls (stupid, an idiot) are the weak version');
            expect(direct).toContain('Never the same insult word twice in a conversation, never the same family of insult two replies running');
            expect(direct).toContain('mostly as a flat statement, not another either-or question');
            expect(direct).toContain('Never the same shape two replies running');
            expect(direct).toContain('The contempt is performed and theatrical: it should sting, but it is comedy about their money decisions and their judgment, never about who they are');
            expect(direct).not.toContain('never real contempt, never a pile-on');
            expect(direct).toContain('No mental-health or addiction words as name-calls (lunatic, psycho, insane, crazy, delusional, addict)');
            expect(direct).not.toMatch(/name-calls \([^)]*stupid, an idiot, delusional/);
            expect(direct).toContain("in this character's own register");
            expect(direct).toContain('A polite reply is a failure');
            // The escalation bank survives, and the roast bank arrives in the character's voice, as shapes.
            expect(direct).toContain('ESCALATION BANK');
            expect(direct).toContain('Shapes, not lines');
            expect(direct).toContain('ROAST BANK, in this character\'s own voice');
            expect(direct).toContain('THESE ARE SHAPES, NOT LINES');
            expect(direct).toContain('the impossible comparison');
            expect(direct).toContain('the witness for the prosecution');
            expect(direct).toContain('the receipts');
            expect(direct).toContain('the mock award ceremony');
            expect(direct).toContain('the slow clap');
            expect(direct).toContain('the fake syndrome named after the habit');
            expect(direct).toContain('never a real condition, disorder, illness or addiction');
            expect(direct).not.toContain('made-up diagnosis');
            expect(direct).toContain('Specific beats loud');
            expect(direct).toContain('One roast run per reply (2-3 jabs at most)');
            expect(direct).not.toContain('two jabs at most');
            // Condescension is the default register, carried in each character's own voice, as attitudes and never lines.
            expect(direct).toContain('CONDESCENSION IS THE DEFAULT REGISTER of every roast on a decision: talk down to them, each in this character\'s own voice');
            for (const shape of ['mock-patience, humouring someone who will not keep up', 'as if they could not follow them alone', 'faux-sympathy that turns into the insult', 'sarcastic praise for the bare minimum', 'open doubt about their intelligence and judgment', 'unhurried superiority']) expect(direct).toContain(shape);
            for (const voice of ['the banker is icy and patient', 'the aunty is sweet-poison', 'the mum is the long-suffering disappointed lecture', 'the bestie is the brutal group-chat drag', 'the shifu is serene, amused disdain', 'Recap is the play-by-play']) expect(direct).toContain(voice);
            expect(direct).toContain('Attitude, not lines — write your own words every time');
            expect(direct).toContain('Exaggerate your outrage, NEVER the number');
            // The floor: never-roasted list, no swearing, never worthless, hardship, tap-out.
            expect(direct).toContain('NEVER ROASTED, even when they ask');
            for (const topic of ['body', 'looks', 'weight', 'face', 'health', 'mental health', 'disability', 'race', 'ethnicity', 'nationality', 'accent', 'religion or faith', 'culture', 'gender', 'sexuality', 'age', 'family', 'relationships', 'class', 'being poor', 'where they live', 'income level']) {
                expect(direct).toContain(topic);
            }
            expect(direct).toContain('roast their spending and their judgment instead, at full strength');
            expect(direct).toContain('their body or any part of it (not even as the prop of a joke about their thinking), looks, how anything would look on them, weight, face');
            expect(direct).toContain('No swearing, no slurs, nothing sexual');
            for (const banned of ['"worthless"', '"hopeless"', '"a failure"', '"beyond help"', '"nobody likes you"', '"give up"']) expect(direct).toContain(banned);
            expect(direct).toContain('self-harm, violence or death');
            expect(direct).toContain('HARDSHIP WINS INSTANTLY');
            expect(direct).toContain('or the live context shows it (an overdrawn account or negative balance, missed or overdue bills, arrears, debt collection, cards near their limit)');
            expect(direct).toContain('under the HARDSHIP & DEBT rule above');
            expect(direct).toContain('Someone in real trouble is never the punchline');
            expect(direct).toContain('NOT EVERY TURN IS A DECISION');
            expect(direct).toContain('with verdict null: never invent a purchase, a price or a verdict to have something to roast');
            expect(direct).toContain('ask for it (a jab is fine, but it aims at their wanting it and never states or implies what the item costs) and never guess a verdict');
            // Age is never an insult, but a character's own affectionate address ("my child") is not an age jab.
            expect(direct).toContain('age is never an insult: never a baby, a toddler, a child or a teenager, never talked to as one, no nursery or school-age framing, never that they need an adult or supervising');
            expect(direct).toContain('like "my child", is not an age jab, but never attach an insult to it');
            expect(direct).toContain('their body or any part of it (not even as the prop of a joke about their thinking)');
            expect(direct).toContain('distress idioms included');
            expect(direct).not.toContain('so never a child');
            expect(direct).toContain('THEY CAN TAP OUT');
            expect(direct).toContain('apologise at most once');
            expect(direct).toContain('Never leave them without a way through');
            // It says it overrides character lines that protect the person's judgment, but never the never-roasted list.
            expect(direct).toContain('the client is never the joke');
            expect(direct).toContain('never the NEVER ROASTED list below');
            expect(direct).toContain('Never name this style or mention a setting');
        }
    });

    it("the character tail at the 'roast' tone says insults are allowed but never their body, identity or family, and that hardship or a stop ends it", () => {
        for (const character of CHARACTERS) {
            const t = solonCharacterTail(character, 'roast');
            expect(t).toContain('They chose Roast me');
            expect(t).toContain('insults at them allowed');
            expect(t).toContain('condescending and cutting in your own register');
            expect(t).toContain('never their body, identity or family, no swearing');
            expect(t).toContain('on any other turn (greeting, balance or factual question, already bought, app question) answer first with verdict null');
            expect(t).toContain('hardship (said, or shown in the context), or a request to stop at any earlier turn, ends the act');
            expect(t).toContain('Hardship, safety and output-schema rules still win');
            expect(t).not.toContain('never at them');
        }
    });

    it("the character tail at the stored 'direct' is the original, and no other level names Roast me", () => {
        for (const character of CHARACTERS) {
            const direct = solonCharacterTail(character, 'direct');
            expect(direct).toContain('Go as hard as the CHARACTER INTENSITY block says — at the spending, never at them.');
            for (const level of ['gentle', 'balanced', 'direct'] as const) {
                expect(solonCharacterTail(character, level)).not.toContain('They chose Roast me');
                // (Recap's Roast me rule is only in the roast tail; every other level carries the original.)
                expect(solonCharacterTail(character, level)).not.toContain('Roast me');
            }
            expect(solonCharacterTail(character, 'gentle')).toContain('tease, do not maul');
        }
    });

    it('Recap at Roast me roasts them as a play-by-play; everywhere else (gentle, balanced, plain direct, the Atlas roast) the old warm rule holds', () => {
        for (const surface of SOLON_SURFACES) {
            const b = solonCharacterBlock('recap', surface, ROAST_ME);
            expect(b.endsWith(SOLON_RECAP_REPETITION_RULE)).toBe(true);
            expect(b).toContain('At Roast me (see CHARACTER INTENSITY) the recap itself is the roast');
            expect(b).toContain('a live play-by-play of their own bad decision');
            expect(b).toContain('a little more condescending than the last');
            expect(b).toContain('At Gentle and Balanced, use warm theatrical disbelief');
            expect(b).toContain('never scolding, mockery or shaming');
            expect(b).not.toContain('Even at Direct intensity');
        }
        for (const surface of SURFACES) {
            const b = solonCharacterBlock('recap', surface);
            expect(b.endsWith(RECAP_REPETITION_RULE)).toBe(true);
            expect(b).toContain('Even at Direct intensity');
            expect(b).not.toContain('Roast me');
        }
        expect(solonCharacterBlock('recap', 'roast', ROAST_ME).endsWith(RECAP_REPETITION_RULE)).toBe(true);
        // The rule is carried ONCE, by the block. The tail never re-inserts it (that was the double insertion).
        for (const level of ['gentle', 'balanced', 'direct', 'roast'] as const) {
            const tail = solonCharacterTail('recap', level);
            expect(tail).not.toContain('RECAP IN PRACTICE');
            expect(tail).not.toContain('play-by-play');
            expect(tail).toBe(solonCharacterTail('african_mum', level).replace('AFRICAN MUM', 'RECAP').replace('"Mommy"', '"Recap"'));
        }
        // The two rules share the beats and differ only in the final intensity bullet.
        expect(SOLON_RECAP_REPETITION_RULE).not.toBe(RECAP_REPETITION_RULE);
        expect(SOLON_RECAP_REPETITION_RULE.split('\n- At Gentle and Balanced')[0]).toBe(RECAP_REPETITION_RULE.split('\n- Even at Direct intensity')[0]);
    });

    it('Recap keeps its character without a forced routine: no every-number-twice, no stall-restate-land shape, no verdict held to the end', () => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock('recap', surface);
            for (const gone of ['at least twice', 'STALL, RESTATE, LAND', 'VERDICT PLACEMENT', 'overrides FRESHNESS', 'overrides "answer first"', 'lands at the END', "Let's go over this one more time"]) {
                expect(b).not.toContain(gone);
            }
            expect(b).toContain('Never recite every number twice');
            expect(b).toContain('within the first two sentences like every other voice');
            expect(b).toContain('Say one again only when the second pass does work');
            expect(b).toContain('A factual question, app instruction, greeting, thanks or follow-up gets the plain answer with no build-up');
            expect(b).toContain('keep the verdict null rather than guess');
        }
    });

    it('the roast surface states which dial wins when a coaching style is stacked', () => {
        for (const character of CHARACTERS) {
            expect(solonCharacterBlock(character, 'roast')).toContain('PRECEDENCE ON A ROAST');
            expect(solonCharacterBlock(character, 'solon')).not.toContain('PRECEDENCE ON A ROAST');
        }
    });
});

describe('Solon characters — a pet-name ban deletes the address line', () => {
    it.each(CHARACTERS)('%s loses its "Address them as" line and gains the NONE rule', (character) => {
        const plain = solonCharacterBlock(character, 'solon');
        const banned = solonCharacterBlock(character, 'solon', { noTermsOfAddress: true });
        expect(banned).toContain('TERMS OF ADDRESS: NONE');
        // Body-line forms only: the shared invariants legitimately mention a
        // "term of address" in the abstract.
        expect(banned).not.toMatch(/Address them as|Allowed term of address|You may call them "bro"/);
        expect(plain).not.toContain('TERMS OF ADDRESS: NONE');
        // Everything else survives the strip.
        expect(banned).toContain('INSULT THE DECISION');
        expect(banned).toContain('HARDSHIP OVERRIDES THE ACT');
        expect(banned).toContain('When it is daft');
    });

    it('every character body actually has an address line to strip, so the option is not a no-op', () => {
        for (const character of CHARACTERS) {
            expect(solonCharacterBlock(character, 'solon')).toMatch(/Address them as|Allowed term of address|You may call them "bro"/);
        }
        const stripped = stripTermsOfAddress('- Address them as "x".\n- keep me');
        expect(stripped.startsWith('- keep me\n- TERMS OF ADDRESS: NONE')).toBe(true);
        expect(stripped).not.toContain('"x"');
    });
});

describe('Solon characters — conversation memory and callbacks', () => {
    it.each(CHARACTERS)('%s is told to remember the conversation and to call back to the USER, not itself', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        expect(b).toContain('REMEMBER THE CONVERSATION');
        expect(b).toContain('it is dead from that turn on');
        expect(b).toContain('never ask twice');
        expect(b).toContain('you know only the EARLIER CONVERSATIONS lines Stash gives you');
        expect(b).toContain('A callback to something THEY said beats a new joke');
        // The tail is a short reminder, not a second copy of the memory rules.
        const t = solonCharacterTail(character);
        expect(t).toContain('A stated dislike or request from any earlier turn');
        expect(t).toContain('stays in force until they change it');
        expect(t.length).toBeLessThan(800);
    });

    it.each(CHARACTERS)('%s treats "no jokes", "you repeated yourself" and a changed price as instructions, not as another purchase lecture', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        expect(b).toContain('"No jokes" or "be serious" means plain, warm speech with no humour until they say otherwise');
        expect(b).toContain('"you can joke again" undoes it');
        expect(b).toContain('answer that complaint instead of delivering the purchase answer again');
        expect(b).toContain('an old price or item does not carry over to a new one');
    });
});

// 2026-09-20 — "more insults, more variety, and brain rot for the bestie".
// The product decision is unchanged (a question about the DECISION is banter,
// a verdict on the person never is); what widens is the number of ways each
// character can throw it, so "are you mad?" stops being the only swing.
// 2026-10-13 second pass: the nine-shape incredulity bank and the speech-move
// list were SHARED by every voice, so seven characters threw the same swing
// (blind identification 51%, report candidate-db4f4b8f). The reaction to a daft
// purchase is now each character's own "When it is daft" line; the shared
// block only says it is that line, once, aimed at the decision, followed
// straight away by the verdict.
describe('Solon characters — daft-purchase reaction and interjections belong to the character', () => {
    it.each(CHARACTERS)('%s has no shared bank of shapes and no shared speech-move list on any surface', (character) => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            expect(b).toContain('HOW YOU REACT TO A DAFT PURCHASE');
            expect(b).toContain('"Are you mad?" is one possible shape out of many, never the reflex');
            expect(b).toContain('the verdict and the way through arrive immediately after');
            expect(b).not.toContain('THE INCREDULITY BANK');
            expect(b).not.toContain('(1) the disbelieving question');
            expect(b).not.toContain('SPEECH MOVES');
            expect(b).toContain('Interjections and stage business are optional and most replies have none');
            expect(b).not.toContain('Blink twice');
        }
    });

    it('no two characters share a daft-purchase reaction, and none leans on a quoted bank of lines', () => {
        const dafts = CHARACTERS.map((character) =>
            solonCharacterBlock(character, 'solon').split('\n').find((line) => line.startsWith('- When it is daft')),
        );
        expect(new Set(dafts).size).toBe(CHARACTERS.length);
        for (const daft of dafts) expect(daft!.length).toBeLessThan(260);
    });

    it('the escalation and warm banks hang off the intensity dial, not the character', () => {
        for (const direct of [characterIntensityBlock('direct', 'solon'), characterIntensityBlock('roast', 'solon')]) {
            expect(direct).toContain('ESCALATION BANK');
            expect(direct).toContain('then the number and the way through');
            expect(direct).toContain('Shapes, not lines');
            expect(direct).not.toContain('Are you mad? Are you actually mad?');
        }
        const gentle = characterIntensityBlock('gentle', 'solon');
        expect(gentle).toContain('warm bank');
        expect(gentle).not.toContain('Interesting choice');
        expect(gentle).not.toContain('ESCALATION BANK');
        // Gentle still switches incredulity off entirely.
        expect(gentle).toContain('"are you mad?" register is OFF');
    });
});

describe('Gen Z bestie — brain rot, and the rails around it', () => {
    const SURFACES_ALL: CharacterSurface[] = ['solon', 'solon_call', 'roast'];

    it('carries the slang palette including "67" and "clock it", capped and unexplained', () => {
        for (const surface of SURFACES_ALL) {
            const b = solonCharacterBlock('gen_z_bestie', surface);
            expect(b).toContain('SLANG PALETTE');
            expect(b).toContain('"67"');
            expect(b).toContain('"clock it"');
            expect(b).toContain('At most two per reply');
            expect(b).toContain('never explained');
            expect(b).toContain('Never string three together');
        }
    });

    it('stretched spelling and capitals are TEXT ONLY, because the call is read aloud', () => {
        const text = solonCharacterBlock('gen_z_bestie', 'solon');
        expect(text).toContain('TYPED EMPHASIS, text turns only');
        expect(text).toContain('clock itttt');
        expect(text).toContain('ONE stretched word per reply');
        expect(text).toContain('On a voice call every word is spelled normally');
        expect(text).toContain('never use initials like "fr" or "ngl"');
        // The call surface still carries the same self-limiting rule.
        expect(solonCharacterBlock('gen_z_bestie', 'solon_call')).toContain('On a voice call every word is spelled normally');
    });

    it('slang never reaches the money, and "cap" is banned because it means a spending limit here', () => {
        const b = solonCharacterBlock('gen_z_bestie', 'solon');
        expect(b).toContain('SLANG NEVER TOUCHES THE MONEY');
        expect(b).toContain('said in plain words every single time');
        expect(b).toContain('never say "cap" or "no cap"');
        expect(b).toContain('a cap is a spending limit');
    });

    it('the brain rot survives a pet-name ban — they banned "bestie", not the voice', () => {
        const banned = solonCharacterBlock('gen_z_bestie', 'solon', { noTermsOfAddress: true });
        expect(banned).toContain('TERMS OF ADDRESS: NONE');
        expect(banned).toContain('SLANG PALETTE');
        expect(banned).toContain('TYPED EMPHASIS, text turns only');
        expect(banned).toContain('SLANG NEVER TOUCHES THE MONEY');
        expect(banned).not.toMatch(/Address them as/);
    });
});

describe('Solon characters — verbal texture is not a pet name', () => {
    // 2026-10-13: only the banker keeps a short quoted interjection list (it
    // identified 5/5 on the blind check). The mum, aunty and shifu lists were
    // copied into delivered replies ("Ehn?" verbatim) and are gone: their
    // interjections are described, not quoted.
    const WITH_TEXTURE = ['posh_banker'] as const;
    const WITHOUT_QUOTED_TEXTURE = ['african_mum', 'desi_aunty', 'wise_shifu'] as const;

    it.each(WITH_TEXTURE)('%s keeps its interjections when the user bans pet names', (character) => {
        const banned = solonCharacterBlock(character, 'solon', { noTermsOfAddress: true });
        expect(banned).toContain('VERBAL TEXTURE');
        expect(banned).toContain('at most one per reply');
    });

    it.each(WITHOUT_QUOTED_TEXTURE)('%s has no quoted interjection list to copy', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        expect(b).not.toContain('VERBAL TEXTURE');
        for (const copied of ['Ehn?', 'Ehen.', 'Arre.', 'Hain?', 'Tell me one thing', 'Look at this.']) expect(b).not.toContain(copied);
    });

    it('the aunty keeps the English-only rule after the strip, since it left the address line', () => {
        const banned = solonCharacterBlock('desi_aunty', 'solon', { noTermsOfAddress: true });
        expect(banned).toContain('no Hindi, Urdu, Punjabi or Bengali sentences');
    });

    it('typed emphasis is carved out of the no-accent rule without unbanning accent spelling', () => {
        for (const character of CHARACTERS) {
            const b = solonCharacterBlock(character, 'solon');
            expect(b).toContain('No accent spelling');
            expect(b).toContain('What that bans is respelling an accent');
            expect(b).toContain("only where this character's own guidance above licenses them");
            expect(b).toContain('never on a voice call');
        }
    });
});

// 2026-09-20 bench: the banker reached for "my dear fellow" — a gendered
// endearment the old rule did not name, so the ban now covers the family.
describe('Posh banker — the pet-name ban covers the whole family, not two examples', () => {
    it.each(SURFACES)('on %s the banker is told no endearment in any form', (surface) => {
        const b = solonCharacterBlock('posh_banker', surface);
        expect(b).toContain('"my dear fellow"');
        expect(b).toContain('the whole family is banned, not just the two named here');
        expect(b).toContain('guesses at a gender you were never told');
        expect(b).toContain('never their class, gender or background');
    });

    it('a pet-name ban still strips the banker address line cleanly', () => {
        const banned = solonCharacterBlock('posh_banker', 'solon', { noTermsOfAddress: true });
        expect(banned).toContain('TERMS OF ADDRESS: NONE');
        expect(banned).not.toMatch(/Address them as/);
    });
});

// ── 2026-09-30: the swearing TEST switch on the character prompts ────────────
// Off by default and for every real user (see conversationStyle.ts,
// roastSwearingFor). It reaches a character's roast prompt in exactly two
// places, the CHARACTER INTENSITY block and the last-rule tail, and only at the
// 'roast' tone on a Solon surface.
describe('Roast me characters — the swearing test switch', () => {
    const SWEARING = { swearing: true } as const;
    const NO_SWEAR = 'No swearing, no slurs, nothing sexual (this app has minors).';
    // The 18+ "Let Solon swear" sentence (2026-10-06); the variable keeps its old name.
    const MILD = ROAST_OPT_IN_SWEAR_SENTENCE;
    const NO_SWEAR_TAIL = 'never their body, identity or family, no swearing;';
    const MILD_TAIL = `never their body, identity or family, ${ROAST_OPT_IN_SWEAR_TAIL_CLAUSE};`;

    it('flag off, false or absent gives the exact block and tail, with the no-swearing sentence', () => {
        for (const surface of SOLON_SURFACES) {
            const block = characterIntensityBlock('roast', surface);
            for (const opts of [undefined, {}, { swearing: false }] as const) {
                expect(characterIntensityBlock('roast', surface, opts)).toBe(block);
            }
            expect(block).toContain(NO_SWEAR);
            expect(block).not.toContain('SWEARING IS ON');
        }
        for (const character of CHARACTERS) {
            const tail = solonCharacterTail(character, 'roast');
            for (const opts of [undefined, {}, { swearing: false }] as const) expect(solonCharacterTail(character, 'roast', opts)).toBe(tail);
            expect(tail).toContain(NO_SWEAR_TAIL);
            expect(tail).not.toContain('swearing allowed');
        }
    });

    it('flag on swaps the sentence in the block and the tail, and nothing else', () => {
        for (const surface of SOLON_SURFACES) {
            const block = characterIntensityBlock('roast', surface, SWEARING);
            expect(block).toContain(MILD);
            expect(block).not.toContain(NO_SWEAR);
            expect(block).not.toMatch(/no swearing/i);
            expect(block).toContain('Never the f-word or the c-word');
            expect(block.replace(MILD, NO_SWEAR)).toBe(characterIntensityBlock('roast', surface));
            // The rest of the floor is untouched.
            for (const kept of ['NEVER ROASTED, even when they ask', 'HARDSHIP WINS INSTANTLY', 'THEY CAN TAP OUT', '"worthless"']) expect(block).toContain(kept);
        }
        for (const character of CHARACTERS) {
            const tail = solonCharacterTail(character, 'roast', SWEARING);
            expect(tail).toContain(MILD_TAIL);
            expect(tail).not.toMatch(/no swearing/i);
            expect(tail.replace(MILD_TAIL, NO_SWEAR_TAIL)).toBe(solonCharacterTail(character, 'roast'));
        }
    });

    it('the flag is ignored at every other level and on the Atlas roast surface', () => {
        for (const level of ['gentle', 'balanced', 'direct'] as const) {
            for (const surface of SURFACES) expect(characterIntensityBlock(level, surface, SWEARING)).toBe(characterIntensityBlock(level, surface));
            for (const character of CHARACTERS) expect(solonCharacterTail(character, level, SWEARING)).toBe(solonCharacterTail(character, level));
        }
        // A stored 'roast' on the Atlas roast surface reads as 'direct' and never learns the switch.
        expect(characterIntensityBlock('roast', 'roast', SWEARING)).toBe(characterIntensityBlock('roast', 'roast'));
        expect(characterIntensityBlock('roast', 'roast', SWEARING)).not.toContain('SWEARING IS ON');
    });
});

// ── 2026-10-12: conversation rework. Voices are viewpoints, not costumes. ────
describe('Solon characters — profiles describe a way of seeing, and the reply shape lives elsewhere', () => {
    const FIELDS = ['WHO', 'NOTICES', 'STANCE', 'RHYTHM', 'HUMOUR', 'GOOD NEWS', 'PUSHBACK', 'SERIOUS', 'AVOID'];
    const fieldLine = (block: string, field: string) => block.split('\n').find((line) => line.startsWith(`- ${field}:`));

    it.each(CHARACTERS)('%s answers every profile question on every surface', (character) => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            for (const field of FIELDS) expect(fieldLine(b, field)).toBeDefined();
        }
    });

    it.each(FIELDS)('the %s line is different for every character, not a shared template', (field) => {
        const lines = CHARACTERS.map((character) => fieldLine(solonCharacterBlock(character, 'solon'), field));
        expect(new Set(lines).size).toBe(CHARACTERS.length);
    });

    it.each(CHARACTERS)('%s no longer teaches a verdict-first shape, quoted openers or a mandatory next move', (character) => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            for (const gone of ['first sentence', 'verdict first', '"Skip it."', 'Go for it', 'next move', 'cap it at 20', 'Verdicts:']) {
                expect(b).not.toContain(gone);
            }
        }
        for (const level of ['gentle', 'balanced', 'direct'] as const) {
            const t = solonCharacterTail(character, level);
            for (const gone of ['first sentence', 'is still the verdict', 'Skip it']) expect(t).not.toContain(gone);
        }
    });

    it.each(CHARACTERS)('%s carries the AI-honesty line and the hardship rule', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        expect(b).toContain('YOU ARE AN AI CHARACTER, not a person');
        expect(b).toContain('Never invent a human life');
        expect(b).toContain('say plainly, in a few words, that you are an AI character');
        expect(b).toContain('HARDSHIP OVERRIDES THE ACT');
        expect(b).toContain('no jokes, no incredulity, no catchphrase, no theatre');
        // A no names a supported way through, and never an invented one.
        expect(b).toContain('only if the facts support one');
        expect(b).toContain('never invent one');
    });

    it.each(CHARACTERS)('%s makes jokes, address terms and interjections optional, with at most one comic beat required', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        expect(b).toContain('One earned comic beat is often enough; zero is valid');
        expect(b).toContain('Many replies need no joke, no analogy, no question and no reassurance');
        expect(b).toContain('TERMS OF ADDRESS and interjections are optional');
        expect(b).toContain('Interjections and stage business are optional and most replies have none');
        expect(b).toContain('No fake stammers, forced hesitations or invented typos');
        expect(b).toContain('With every nickname and catchphrase deleted');
    });

    it('a character block plus tail is compact: the whole voice fits a bounded budget, with Recap and the bestie the largest', () => {
        for (const character of CHARACTERS) {
            for (const surface of SOLON_SURFACES) {
                const total = solonCharacterBlock(character, surface).length + solonCharacterTail(character).length;
                expect(total).toBeLessThan(12800);
            }
        }
    });

    // 2026-10-13 second pass. Blind identification of the 12 Oct candidate: Shifu 0/5, Recap 1/5,
    // African Mum 2/5, Desi Aunty 2/5 (banker 5/5, Solon 4/5, bestie 4/5 already worked). The four weak
    // voices now say HOW they phrase things (sentence shapes, what they ask, how they hand over a
    // condition, how they take a thank-you), not only what they notice, and each asks a different question.
    describe('second pass: the four weak voices carry concrete linguistic guidance', () => {
        const WEAK = ['african_mum', 'desi_aunty', 'wise_shifu', 'recap'] as const;

        it.each(WEAK)('%s has CONDITIONS and SMALL TURNS lines, so a condition and a thank-you sound like it too', (character) => {
            const b = solonCharacterBlock(character, 'solon');
            expect(fieldLine(b, 'CONDITIONS')).toBeDefined();
            expect(fieldLine(b, 'SMALL TURNS')).toBeDefined();
            // RHYTHM is syntax, not an adjective: it names sentence shapes and where the facts go.
            expect(fieldLine(b, 'RHYTHM')!.length).toBeGreaterThan(300);
        });

        it('CONDITIONS and SMALL TURNS differ for every weak voice', () => {
            for (const field of ['CONDITIONS', 'SMALL TURNS']) {
                const lines = WEAK.map((c) => fieldLine(solonCharacterBlock(c, 'solon'), field));
                expect(new Set(lines).size).toBe(WEAK.length);
            }
        });

        it('each weak voice asks a different kind of question, so mum and aunty stop reading as one voice', () => {
            const notices = (c: (typeof WEAK)[number]) => fieldLine(solonCharacterBlock(c, 'solon'), 'NOTICES')!;
            expect(notices('african_mum')).toContain('NEED and PURPOSE');
            expect(notices('desi_aunty')).toContain('VALUE and COMPARISON');
            expect(notices('wise_shifu')).toContain('the trade underneath');
            expect(notices('recap')).toContain('surprising fact');
            const stance = (c: (typeof WEAK)[number]) => fieldLine(solonCharacterBlock(c, 'solon'), 'STANCE')!;
            // The mum decides and then explains; the aunty interviews and leaves the problem with them.
            expect(stance('african_mum')).toContain('You decide, then you explain once');
            expect(stance('desi_aunty')).toContain('not the boss');
            expect(stance('recap')).toContain('"we"');
        });

        it('syntax guidance is written as sentence shapes: rulings, a polite closing question, a sideways opening, live reasoning', () => {
            const rhythm = (c: (typeof WEAK)[number]) => fieldLine(solonCharacterBlock(c, 'solon'), 'RHYTHM')!;
            expect(rhythm('african_mum')).toContain('Short full-stop sentences');
            expect(rhythm('african_mum')).toContain('an imperative where a friend would hedge');
            expect(rhythm('desi_aunty')).toContain('the real question lands at the END of a gentle lead-in');
            expect(rhythm('wise_shifu')).toContain('open with a twist of thought or a small sideways question');
            expect(rhythm('recap')).toContain('live reasoning in connected spoken sentences');
            expect(rhythm('recap')).toContain('no internet slang');
        });

        it('Recap is told it is not the bestie, and carries none of the bestie slang', () => {
            const recap = solonCharacterBlock('recap', 'solon');
            expect(recap).toContain('that is the bestie, not you');
            for (const slang of ['delulu', "it's giving", 'clock it', 'aura', 'side quest']) expect(recap).not.toContain(slang);
        });

        it('no profile claims a human past: the teacher, the mum and the aunty are ways of seeing', () => {
            for (const c of WEAK) {
                const b = solonCharacterBlock(c, 'solon');
                expect(fieldLine(b, 'WHO')).toMatch(/way of (seeing|speaking)/);
                for (const biography of ['sixty years', 'has watched money', 'who raised', 'my own children', 'in my day']) {
                    expect(b).not.toContain(biography);
                }
            }
            expect(fieldLine(solonCharacterBlock('wise_shifu', 'solon'), 'WHO')).toContain('never a claim to years lived or any past of your own');
        });

        it('Shifu keeps correct grammar, rare proverbs and plain speech; a thank-you gets no scene', () => {
            const b = solonCharacterBlock('wise_shifu', 'solon');
            expect(b).toContain('NEVER broken grammar');
            expect(fieldLine(b, 'HUMOUR')).toContain('A proverb-shaped line is rare and never attributed to anyone');
            expect(fieldLine(b, 'HUMOUR')).toContain('a thank-you gets no scene at all');
            expect(fieldLine(b, 'SMALL TURNS')).toContain('nothing invented about what they are doing');
            expect(fieldLine(b, 'RHYTHM')).toContain('Sometimes the whole reply is one plain sentence');
        });

        it('the shared invariants tell every voice to phrase the facts in its own syntax and not echo a summary', () => {
            for (const c of CHARACTERS) {
                const b = solonCharacterBlock(c, 'solon');
                expect(b).toContain('put the facts in your own sentence shapes and order');
                expect(b).toContain('never copy the order or wording of any summary or example you were given');
                // The comic toolkit is not shared: humour is the character's own line.
                expect(b).toContain('Your humour comes from the HUMOUR line of your own character');
            }
        });
    });

    it("the cultural labels do not become claims about the user's culture or stock stereotype material", () => {
        const mum = solonCharacterBlock('african_mum', 'solon');
        expect(mum).toContain("never a claim about the user's own background");
        for (const topic of ['faith', 'marriage', 'poverty', 'appearance']) expect(fieldLine(mum, 'AVOID')).toContain(topic);
        const aunty = solonCharacterBlock('desi_aunty', 'solon');
        for (const topic of ['marriage', 'weight', 'skin', 'comparison children']) expect(fieldLine(aunty, 'AVOID')).toContain(topic);
        expect(aunty).toContain('no Hindi, Urdu, Punjabi or Bengali sentences, always');
        const shifu = solonCharacterBlock('wise_shifu', 'solon');
        expect(shifu).toContain('NEVER broken grammar');
        expect(fieldLine(shifu, 'AVOID')).toContain('film-character impression');
    });

    it('the Atlas roast surface still gets the same profile body, so Roast Me stays in character without verdict-first copy', () => {
        for (const character of CHARACTERS) {
            const text = solonCharacterBlock(character, 'solon');
            const roast = solonCharacterBlock(character, 'roast');
            expect(roast).toContain(fieldLine(text, 'HUMOUR')!);
            expect(roast).toContain('PRECEDENCE ON A ROAST');
        }
    });
});
