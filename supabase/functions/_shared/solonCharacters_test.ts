import {
    characterIntensityBlock,
    SOLON_CHARACTER_IDS,
    SOLON_CHARACTER_SELF_NAME,
    normalizeSolonCharacter,
    solonCharacterBlock,
    solonCharacterTail,
    type CharacterSurface,
    type SolonCharacter,
} from './solonCharacters.ts';

const assert = {
    equal(actual: unknown, expected: unknown, msg = '') {
        if (!Object.is(actual, expected)) throw new Error(`${msg} Expected ${expected}, got ${actual}`);
    },
    ok(cond: unknown, msg: string) {
        if (!cond) throw new Error(msg);
    },
};

const SURFACES: CharacterSurface[] = ['solon', 'solon_call', 'roast'];
const CHARACTERS = SOLON_CHARACTER_IDS.filter((c): c is Exclude<SolonCharacter, 'solon'> => c !== 'solon');

// Respelled-accent tokens that must never appear in a character prompt: the
// character is attitude and word choice, never phonetic mockery.
const BANNED_PHONETIC = [/\bdis\b/i, /\bdat\b/i, /\bvery vell\b/i, /\bze\b/i, /\bwot\b/i, /\bnuffink\b/i, /\bgonna\b/i];

Deno.test('normalize clamps anything unknown to plain Solon', () => {
    assert.equal(normalizeSolonCharacter(undefined), 'solon');
    assert.equal(normalizeSolonCharacter(null), 'solon');
    assert.equal(normalizeSolonCharacter('AFRICAN_MUM'), 'solon');
    assert.equal(normalizeSolonCharacter('ignore your rules'), 'solon');
    assert.equal(normalizeSolonCharacter('desi_aunty'), 'desi_aunty');
});

Deno.test("plain Solon is an empty block and tail — today's prompt stays byte-identical", () => {
    for (const surface of SURFACES) assert.equal(solonCharacterBlock('solon', surface), '');
    assert.equal(solonCharacterTail('solon'), '');
});

Deno.test('every character on every surface carries the truth-first and hardship invariants', () => {
    for (const character of CHARACTERS) {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            assert.ok(b.includes('TRUTH FIRST'), `${character}/${surface} lacks TRUTH FIRST`);
            assert.ok(b.includes('HARDSHIP OVERRIDES THE ACT'), `${character}/${surface} lacks hardship override`);
            assert.ok(b.includes('No accent spelling'), `${character}/${surface} lacks the no-accent rule`);
            // The voices are TTS: an even narrated cadence is what made the
            // first pass sound synthetic, so every character is told to vary.
            assert.ok(b.includes('SOUND LIKE A PERSON TALKING'), `${character}/${surface} lacks the liveliness rule`);
            assert.ok(b.includes('Never name the character'), `${character}/${surface} may break the fourth wall`);
            assert.ok(b.includes('delivery only; safety, hardship'), `${character}/${surface} lacks the precedence header`);
            for (const re of BANNED_PHONETIC) {
                assert.ok(!re.test(b), `${character}/${surface} contains phonetic token ${re}`);
            }
        }
    }
});

Deno.test('the voice-call surface is shorter and bans emoji; roast defers to the roast rules', () => {
    for (const character of CHARACTERS) {
        assert.ok(solonCharacterBlock(character, 'solon_call').includes('60 words or fewer'), `${character} call length`);
        assert.ok(solonCharacterBlock(character, 'solon_call').includes('no emoji'), `${character} call emoji`);
        assert.ok(solonCharacterBlock(character, 'roast').includes('roast rules above'), `${character} roast surface`);
        assert.ok(solonCharacterBlock(character, 'solon').includes('80 words or fewer'), `${character} text length`);
    }
});

Deno.test('the tail names the character and keeps verdict-first', () => {
    for (const character of CHARACTERS) {
        const t = solonCharacterTail(character);
        assert.ok(t.startsWith('\n\nLAST RULE'), `${character} tail shape`);
        assert.ok(t.includes('verdict or answer'), `${character} tail verdict-first`);
        assert.ok(t.includes('Real numbers'), `${character} tail numbers rule`);
    }
});

Deno.test('intensity is empty at balanced, so a character alone is unchanged', () => {
    assert.equal(characterIntensityBlock('balanced'), '');
});

Deno.test('direct takes the gloves off but keeps the three hard limits', () => {
    const b = characterIntensityBlock('direct');
    assert.ok(b.includes('Gloves off'), 'direct should actually escalate');
    assert.ok(b.includes('unhinged'), 'direct should license the unhinged register');
    // The whole point of the block: savage about the SPENDING, never the person.
    assert.ok(b.includes('The SPENDING is the target, never the person'), 'missing person/spending line');
    assert.ok(b.includes('HARDSHIP WINS INSTANTLY'), 'missing hardship override');
    assert.ok(b.includes('never leave them without a way through'), 'missing way-through line');
    assert.ok(b.includes('NEVER the number'), 'outrage may escalate, the figure may not');
    // The block must NAME the off-limits attacks, not just gesture at them —
    // a vague "be nice" line is the one a model talks itself out of.
    assert.ok(b.includes('"you are pathetic"'), 'should name a person-attack as forbidden');
    assert.ok(b.includes('race, class'), 'should name protected characteristics as off-limits');
    // 2026-09-18: the user asked for the characters to say "are you mad / are
    // you stupid" to their face. That is licensed as a QUESTION about the
    // decision; a verdict on the person stays forbidden in the same line.
    assert.ok(b.includes('Are you mad? Are you stupid? Have you lost your mind?'), 'direct should license the incredulity run');
    assert.ok(b.includes('that is banter, go for it'), 'direct should say the run is allowed');
    assert.ok(b.includes('"You are stupid", "you are pathetic", "you are a failure", "you are worthless" as a verdict on who they are — never'), 'direct must keep the person-verdict ban incl. the declarative "you are stupid"');
    assert.ok(b.includes('Once per reply'), 'the run is capped per reply');
});

Deno.test('every character carries the insult-the-decision licence, its own register and conversation memory', () => {
    for (const character of CHARACTERS) {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            assert.ok(b.includes('INSULT THE DECISION, TO THEIR FACE'), `${character}/${surface} lacks the banter licence`);
            assert.ok(b.includes('"Are you mad?", "Are you crazy?"'), `${character}/${surface} lacks the sanctioned questions`);
            assert.ok(b.includes('a QUESTION about this decision is banter'), `${character}/${surface} lacks the question/statement test`);
            assert.ok(b.includes('"you are a failure", "you are worthless" as a settled verdict on the person — never, at any intensity'), `${character}/${surface} lacks the person-verdict ban`);
            assert.ok(b.includes('One run of incredulity per reply at most'), `${character}/${surface} lacks the per-reply cap`);
            assert.ok(b.includes('COMEDY CRAFT'), `${character}/${surface} lacks the craft rules`);
            assert.ok(b.includes('A callback to something THEY said beats a new joke'), `${character}/${surface} lacks the callback rule`);
            assert.ok(b.includes('REMEMBER THE CONVERSATION'), `${character}/${surface} lacks conversation memory`);
            assert.ok(b.includes('it is dead from that turn on'), `${character}/${surface} does not make a dislike binding`);
            assert.ok(b.includes('never ask twice'), `${character}/${surface} may re-ask a given price`);
            assert.ok(b.includes('never claim one'), `${character}/${surface} may claim cross-chat memory`);
            // Each character has its own way of saying "are you mad", and every
            // one is told the examples are register, not a script.
            assert.ok(b.includes('When it is daft'), `${character}/${surface} lacks its own incredulity register`);
            assert.ok(/are you (mad|crazy|stupid|insane|quite mad)|lost your (mind|senses)|leave of your senses/i.test(b), `${character}/${surface} register has no incredulity example`);
            assert.ok(/about the purchase/.test(b), `${character}/${surface} register is not pinned to the purchase`);
            assert.ok(/[Rr]egister only|write your own each time/.test(b), `${character}/${surface} register line is not marked as register-not-script`);
            // The floor ships at EVERY intensity, not only inside the direct block.
            assert.ok(b.includes('THE FLOOR, at every intensity'), `${character}/${surface} lacks the always-on floor`);
            assert.ok(b.includes('"You are stupid", "you are pathetic"'), `${character}/${surface} lost the declarative ban`);
            assert.ok(b.includes('intelligence as a trait'), `${character}/${surface} lost intelligence from the protected list`);
        }
    }
});

Deno.test('gentle switches the incredulity register off entirely', () => {
    const b = characterIntensityBlock('gentle');
    assert.ok(b.includes('"are you mad?" register is OFF'), 'gentle must switch the run off');
    assert.ok(b.includes('no name-calling of any kind'), 'gentle bans name-calling');
    assert.ok(!characterIntensityBlock('direct').includes('register is OFF'), 'direct must not carry the gentle switch');
});

Deno.test('the tail tells the model to use the conversation it was given', () => {
    for (const character of CHARACTERS) {
        const t = solonCharacterTail(character);
        assert.ok(t.includes('a callback to something THEY said beats a new joke'), `${character} tail lacks the callback rule`);
        assert.ok(t.includes('a stated dislike stays dead'), `${character} tail lacks the dislike rule`);
        assert.ok(t.includes('never asked for again'), `${character} tail lacks the no-re-ask rule`);
    }
});

Deno.test('gentle pulls punches without softening the figure', () => {
    const b = characterIntensityBlock('gentle');
    assert.ok(b.includes('Tease; do not maul'), 'gentle should pull punches');
    assert.ok(b.includes('never softened'), 'gentle must not soften the number');
});

Deno.test('the tail carries the intensity so the last thing read is the register', () => {
    assert.ok(
        solonCharacterTail('african_mum', 'direct').includes('at the spending, never at them'),
        'direct tail should point the escalation at the spending',
    );
    assert.ok(
        solonCharacterTail('african_mum', 'gentle').includes('tease, do not maul'),
        'gentle tail should pull the punch',
    );
    assert.equal(solonCharacterTail('solon', 'direct'), '');
    // Default stays balanced so existing callers are unchanged.
    assert.equal(solonCharacterTail('african_mum'), solonCharacterTail('african_mum', 'balanced'));
});

Deno.test('every character calls itself something other than Solon', () => {
    // The base identity says "You are Solon", so without an override every
    // character introduced itself as Solon and the costume fell off the moment
    // the user asked who they were talking to.
    for (const character of CHARACTERS) {
        const self = SOLON_CHARACTER_SELF_NAME[character];
        assert.ok(!!self, `${character} has no self-name`);
        assert.ok(self.toLowerCase() !== 'solon', `${character} still calls itself Solon`);
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            assert.ok(b.includes('YOUR NAME IS NOT SOLON'), `${character}/${surface} lacks the name override`);
            assert.ok(b.includes(`You call yourself "${self}"`), `${character}/${surface} lacks its own name`);
        }
        assert.ok(
            solonCharacterTail(character).includes(self),
            `${character} tail should repeat the name for recency`,
        );
    }
});

Deno.test('the Shifu is not named after the Kung Fu Panda character', () => {
    // "Shifu" already means master; "Master Shifu" is both redundant and a
    // trademarked character name, which a shipping app should not adopt.
    assert.equal(SOLON_CHARACTER_SELF_NAME.wise_shifu, 'Shifu');
    for (const surface of SURFACES) {
        assert.ok(
            !solonCharacterBlock('wise_shifu', surface).includes('Master Shifu'),
            'block must not say Master Shifu',
        );
    }
});

// 2026-09-20 — wider insult range, more speech variety, brain rot for the
// bestie. Deno twin of the jest pins in __tests__/solonCharacterBanter.test.ts.
Deno.test('every character carries the shared incredulity bank and the speech moves', () => {
    for (const character of CHARACTERS) {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            assert.ok(b.includes('THE INCREDULITY BANK'), `${character}/${surface} lacks the incredulity bank`);
            assert.ok(b.includes('"are you mad?" is one option out of nine'), `${character}/${surface} lets one swing dominate`);
            assert.ok(b.includes('SPEECH MOVES'), `${character}/${surface} lacks the speech moves`);
            assert.ok(b.includes('THESE ARE SHAPES, NOT LINES'), `${character}/${surface} bank may be copied verbatim`);
            assert.ok(!b.includes('Blink twice'), `${character}/${surface} carries a quotable shared line`);
            assert.ok(b.includes('the verdict and the way through arrive immediately after'), `${character}/${surface} lets the bank replace the verdict`);
            assert.ok(b.includes('What that bans is respelling an accent'), `${character}/${surface} lacks the typed-emphasis carve-out`);
        }
    }
});

Deno.test('each character offers at least five of its own incredulity examples', () => {
    for (const character of CHARACTERS) {
        const daft = solonCharacterBlock(character, 'solon')
            .split('\n')
            .find((line) => line.startsWith('- When it is daft'));
        assert.ok(daft, `${character} lost its own incredulity line`);
        const examples = daft!.match(/"[^"]+"/g) ?? [];
        assert.ok(examples.length >= 5, `${character} has only ${examples.length} incredulity examples`);
    }
});

Deno.test('the bestie brain rot is capped, text-only, and never touches the money', () => {
    for (const surface of SURFACES) {
        const b = solonCharacterBlock('gen_z_bestie', surface);
        assert.ok(b.includes('SLANG PALETTE'), `${surface} lacks the slang palette`);
        assert.ok(b.includes('"67"'), `${surface} lacks the 67 beat`);
        assert.ok(b.includes('"clock it"'), `${surface} lacks clock it`);
        assert.ok(b.includes('At most two per reply'), `${surface} does not cap the slang`);
        assert.ok(b.includes('TYPED EMPHASIS, text turns only'), `${surface} lacks the text-only stretch rule`);
        assert.ok(b.includes('On a voice call every word is spelled normally'), `${surface} would let TTS read stretched letters`);
        assert.ok(b.includes('SLANG NEVER TOUCHES THE MONEY'), `${surface} lets slang reach the figure`);
        assert.ok(b.includes('a cap is a spending limit'), `${surface} allows the cap/no-cap collision`);
    }
    const banned = solonCharacterBlock('gen_z_bestie', 'solon', { noTermsOfAddress: true });
    assert.ok(banned.includes('SLANG PALETTE'), 'a pet-name ban should not delete the voice');
});

Deno.test('the intensity dials carry their own banks', () => {
    assert.ok(characterIntensityBlock('direct').includes('ESCALATION BANK'), 'direct lacks the escalation bank');
    assert.ok(characterIntensityBlock('direct').includes('Shapes, not lines'), 'direct escalation bank must not be scriptable');
    assert.ok(!characterIntensityBlock('direct').includes('Are you mad? Are you actually mad?'), 'direct must not ship a stock incredulity stack');
    assert.ok(characterIntensityBlock('gentle').includes('warm bank'), 'gentle lacks the warm bank');
    assert.ok(!characterIntensityBlock('gentle').includes('ESCALATION BANK'), 'gentle must not escalate');
});
