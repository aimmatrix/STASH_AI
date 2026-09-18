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
