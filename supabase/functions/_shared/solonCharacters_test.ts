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
    assert.ok(b.includes('"You are pathetic"'), 'should name a person-attack as forbidden');
    assert.ok(b.includes('race, class'), 'should name protected characteristics as off-limits');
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
