import fs from 'fs';
import path from 'path';
import { SOLON_CHARACTER_ORDER } from '../lib/solonCharacter';
import {
    SOLON_CHARACTER_IDS, SOLON_CHARACTER_SELF_NAME, normalizeSolonCharacter,
    solonCharacterBlock, solonCharacterTail, RECAP_REPETITION_RULE, SOLON_RECAP_REPETITION_RULE,
} from '../supabase/functions/_shared/solonCharacters';
import { CHARACTER_TTS } from '../supabase/functions/_shared/characterVoices';

it('keeps client, server, persistence constraint and voice choices in sync', () => {
    expect(SOLON_CHARACTER_ORDER).toEqual(SOLON_CHARACTER_IDS);
    expect(normalizeSolonCharacter('recap')).toBe('recap');
    // The rename migration is the one that now defines the allowed set.
    const migration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20260915175000_solon_character_hype_man_to_recap.sql'), 'utf8');
    for (const id of SOLON_CHARACTER_IDS) {
        expect(migration).toContain(`'${id}'`);
        if (id !== 'solon') expect(CHARACTER_TTS[id].voiceId).toMatch(/^[A-Za-z0-9]{20}$/);
    }
    const voices = Object.values(CHARACTER_TTS).map(v => v.voiceId);
    expect(new Set(voices).size).toBe(voices.length);
});

it('drops the retired hype_man id everywhere it would silently linger', () => {
    expect(normalizeSolonCharacter('hype_man')).toBe('solon');
    expect(SOLON_CHARACTER_IDS).not.toContain('hype_man');
    expect(CHARACTER_TTS.hype_man).toBeUndefined();
    const migration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20260915175000_solon_character_hype_man_to_recap.sql'), 'utf8');
    // Existing rows must move before the constraint that would reject them.
    // Comments mention both statements, so compare the SQL with them stripped.
    const sql = migration.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    expect(sql.indexOf('UPDATE public.profiles')).toBeLessThan(sql.indexOf('ADD CONSTRAINT'));
});

it('keeps every character inside the speed range ElevenLabs accepts', () => {
    // Outside 0.7-1.2 the API rejects the request and the voice silently falls
    // back to the robotic default — the exact failure this feature exists to fix.
    for (const v of Object.values(CHARACTER_TTS)) {
        const speed = v.settings.speed ?? 1;
        expect(speed).toBeGreaterThanOrEqual(0.7);
        expect(speed).toBeLessThanOrEqual(1.2);
    }
    expect(CHARACTER_TTS.recap.settings.speed).toBe(1.18);
});

it.each(['solon', 'solon_call', 'roast'] as const)('keeps Recap’s character and honest verdict on %s without a forced routine', surface => {
    const prompt = solonCharacterBlock('recap', surface);
    expect(SOLON_CHARACTER_SELF_NAME.recap).toBe('Recap');
    expect(prompt).toContain('You call yourself "Recap"');
    expect(prompt).toContain('keep the verdict null rather than guess');
    expect(prompt).toContain('TRUTH FIRST');
    expect(prompt).toContain('HARDSHIP OVERRIDES THE ACT');
    // Every turn keeps the original rule; only a Roast me turn on a Solon surface carries the Roast me version (2026-09-29).
    expect(prompt.endsWith(RECAP_REPETITION_RULE)).toBe(true);
    expect(solonCharacterBlock('recap', surface, { roastMe: true }).endsWith(surface === 'roast' ? RECAP_REPETITION_RULE : SOLON_RECAP_REPETITION_RULE)).toBe(true);
    expect(solonCharacterBlock('wise_shifu', surface)).not.toContain('RECAP IN PRACTICE');
});

it.each(['solon', 'solon_call', 'roast'] as const)('replaces the stall-restate-land routine with optional beats on %s', surface => {
    const prompt = solonCharacterBlock('recap', surface);
    expect(prompt).not.toContain('STALL, RESTATE, LAND');
    expect(prompt).not.toContain('VERDICT PLACEMENT');
    expect(prompt).not.toContain('at least twice');
    // A surprised beat is for a genuinely surprising number, in different words each time; "bro" is allowed but not a habit.
    expect(prompt).toContain('A surprised beat is for a genuinely surprising number: one beat, in different words each time, never a paragraph and not in most replies');
    expect(prompt).not.toContain('A run of "whoa"');
    expect(prompt).toContain('You may call them "bro" or "man" when the moment carries it, at most once in a reply and not in most replies');
    // The decision is never delayed past the opening of the reply, and a non-purchase turn gets a plain answer.
    expect(prompt).toContain('within the first two sentences like every other voice');
    expect(prompt).toContain('A factual question, app instruction, greeting, thanks or follow-up gets the plain answer with no build-up');
});

it.each(['gentle', 'balanced', 'direct', 'roast'] as const)('carries Recap’s rule once, in the block: the %s tail does not repeat it', level => {
    const tail = solonCharacterTail('recap', level);
    expect(tail).not.toContain('RECAP IN PRACTICE');
    expect(tail).not.toContain('play-by-play');
    expect(tail).not.toContain('Keep jokes and analogy subjects fresh across turns');
    if (level !== 'roast') expect(tail).not.toContain('Roast me');
});

it('keeps the warm rule off Roast me and the play-by-play only on a Roast me Solon turn', () => {
    expect(RECAP_REPETITION_RULE).toContain('never scolding, mockery or shaming');
    expect(RECAP_REPETITION_RULE).not.toContain('Roast me');
    expect(SOLON_RECAP_REPETITION_RULE).toContain('never scolding, mockery or shaming');
    expect(SOLON_RECAP_REPETITION_RULE).toContain('At Roast me (see CHARACTER INTENSITY) the recap itself is the roast');
});
