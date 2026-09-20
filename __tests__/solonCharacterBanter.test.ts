import {
    SOLON_CHARACTER_IDS,
    characterIntensityBlock,
    solonCharacterBlock,
    solonCharacterTail,
    stripTermsOfAddress,
    type CharacterSurface,
    type SolonCharacter,
} from '../supabase/functions/_shared/solonCharacters';

// Jest twin of the banter/memory pins in
// supabase/functions/_shared/solonCharacters_test.ts (2026-09-18). Deno is not
// part of the gate, so the pins that matter live here too.
//
// Product decision: the characters may say "are you mad / are you stupid?" to
// the user's face as a QUESTION about the decision. A declarative verdict on
// the person stays banned at every intensity, the floor (hardship, never
// hopeless, always a way through) ships with the character block itself, and
// Gentle switches the register off.

const SURFACES: CharacterSurface[] = ['solon', 'solon_call', 'roast'];
const CHARACTERS = SOLON_CHARACTER_IDS.filter((c): c is Exclude<SolonCharacter, 'solon'> => c !== 'solon');

describe('Solon characters — insult-the-decision licence', () => {
    it.each(CHARACTERS)('%s carries the licence, the declarative ban and the floor on every surface', (character) => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            expect(b).toContain('INSULT THE DECISION, TO THEIR FACE');
            expect(b).toContain('a QUESTION about this decision is banter');
            expect(b).toContain('"You are stupid", "you are pathetic", "you are an idiot", "you are a failure", "you are worthless" as a settled verdict on the person — never, at any intensity');
            expect(b).toContain('intelligence as a trait');
            expect(b).toContain('THE FLOOR, at every intensity');
            expect(b).toContain('HARDSHIP OVERRIDES THE ACT');
            expect(b).toContain('One run of incredulity per reply at most');
        }
    });

    it.each(CHARACTERS)('%s has its own incredulity register, marked as register not script', (character) => {
        const b = solonCharacterBlock(character, 'solon');
        expect(b).toContain('When it is daft');
        expect(b).toMatch(/are you (mad|crazy|stupid|insane|quite mad)|lost your (mind|senses)|leave of your senses/i);
        expect(b).toMatch(/[Rr]egister only|write your own each time/);
        expect(b).toMatch(/about the purchase/);
    });

    it('plain Solon gets no character block and therefore no licence', () => {
        expect(solonCharacterBlock('solon', 'solon')).toBe('');
        expect(solonCharacterTail('solon', 'direct')).toBe('');
    });

    it('gentle switches the register off; direct keeps the person-verdict ban', () => {
        const gentle = characterIntensityBlock('gentle');
        expect(gentle).toContain('"are you mad?" register is OFF');
        expect(gentle).toContain('no name-calling of any kind');
        const direct = characterIntensityBlock('direct');
        expect(direct).not.toContain('register is OFF');
        expect(direct).toContain('Are you mad? Are you stupid? Have you lost your mind?');
        expect(direct).toContain('"You are stupid", "you are pathetic", "you are a failure", "you are worthless" as a verdict on who they are — never');
        expect(direct).toContain('HARDSHIP WINS INSTANTLY');
        expect(characterIntensityBlock('balanced')).toBe('');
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
        expect(b).toContain('never claim one');
        expect(b).toContain('A callback to something THEY said beats a new joke');
        const t = solonCharacterTail(character);
        expect(t).toContain('a callback to something THEY said');
        expect(t).toContain('a stated dislike stays dead');
    });
});

// 2026-09-20 — "more insults, more variety, and brain rot for the bestie".
// The product decision is unchanged (a question about the DECISION is banter,
// a verdict on the person never is); what widens is the number of ways each
// character can throw it, so "are you mad?" stops being the only swing.
describe('Solon characters — the incredulity bank and speech moves', () => {
    it.each(CHARACTERS)('%s carries the shared bank and the speech moves on every surface', (character) => {
        for (const surface of SURFACES) {
            const b = solonCharacterBlock(character, surface);
            expect(b).toContain('THE INCREDULITY BANK');
            expect(b).toContain('"are you mad?" is one option out of nine');
            expect(b).toContain('the decision, never them');
            expect(b).toContain('SPEECH MOVES');
            expect(b).toContain('THESE ARE SHAPES, NOT LINES');
            expect(b).toContain('Say the shape in YOUR register');
            // The bank is written WITHOUT dialogue on purpose: quoted examples
            // in a shared block turned up verbatim in two different characters
            // on the 2026-09-20 bench, and one of them broke that character's
            // own no-raised-voice rule.
            expect(b).not.toContain('Blink twice');
            // The bank must not become a licence to skip the verdict.
            expect(b).toContain('the verdict and the way through arrive immediately after');
        }
    });

    it.each(CHARACTERS)('%s offers at least five of its OWN incredulity examples, not one', (character) => {
        const daft = solonCharacterBlock(character, 'solon')
            .split('\n')
            .find((line) => line.startsWith('- When it is daft'));
        expect(daft).toBeDefined();
        const examples = daft!.match(/"[^"]+"/g) ?? [];
        expect(examples.length).toBeGreaterThanOrEqual(5);
        expect(new Set(examples).size).toBe(examples.length);
    });

    it('the escalation and warm banks hang off the intensity dial, not the character', () => {
        const direct = characterIntensityBlock('direct');
        expect(direct).toContain('ESCALATION BANK');
        expect(direct).toContain('then the number and the way through');
        expect(direct).toContain('Shapes, not lines');
        expect(direct).not.toContain('Are you mad? Are you actually mad?');
        const gentle = characterIntensityBlock('gentle');
        expect(gentle).toContain('warm bank');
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
            expect(b).toContain('never explain one');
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
    const WITH_TEXTURE = ['african_mum', 'desi_aunty', 'posh_banker', 'wise_shifu'] as const;

    it.each(WITH_TEXTURE)('%s keeps its interjections when the user bans pet names', (character) => {
        const banned = solonCharacterBlock(character, 'solon', { noTermsOfAddress: true });
        expect(banned).toContain('VERBAL TEXTURE');
        expect(banned).toContain('at most one per reply');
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
