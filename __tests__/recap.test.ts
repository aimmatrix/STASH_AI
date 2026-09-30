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

it.each(['solon', 'solon_call', 'roast'] as const)('keeps Recap’s intentional repetition and honest verdict on %s', surface => {
    const prompt = solonCharacterBlock('recap', surface);
    expect(SOLON_CHARACTER_SELF_NAME.recap).toBe('Recap');
    expect(prompt).toContain('You call yourself "Recap"');
    expect(prompt).toContain('at least twice in different wording');
    expect(prompt).toContain('keep verdict null');
    expect(prompt).toContain('TRUTH FIRST');
    expect(prompt).toContain('HARDSHIP OVERRIDES THE ACT');
    // Every turn keeps the original rule; only a Roast me turn on a Solon surface carries the Roast me version (2026-09-29).
    expect(prompt.endsWith(RECAP_REPETITION_RULE)).toBe(true);
    expect(solonCharacterBlock('recap', surface, { roastMe: true }).endsWith(surface === 'roast' ? RECAP_REPETITION_RULE : SOLON_RECAP_REPETITION_RULE)).toBe(true);
    expect(solonCharacterBlock('wise_shifu', surface)).not.toContain('RECAP EXCEPTION');
});

it.each(['solon', 'solon_call', 'roast'] as const)('teaches the stall-restate-land shape on %s', surface => {
    const prompt = solonCharacterBlock('recap', surface);
    expect(prompt).toContain('STALL, RESTATE, LAND');
    // The shape only overrides answer-first for a purchase decision; an app
    // question answered with a comedy build-up is just a slow answer.
    expect(prompt).toContain('EVERY OTHER KIND OF TURN still answers FIRST');
    // The stacked interjection and "bro" both contradict CHARACTER_INVARIANTS,
    // so the exception has to say so explicitly or the invariants win.
    expect(prompt).toContain('counts as ONE interjection');
    expect(prompt).toContain('"bro"/"man" is his sanctioned term of address');
    // Delaying the verdict must not soften it, or the character costs a decision.
    expect(prompt).toContain('never to leave it vague');
    expect(prompt).toContain('keep verdict null');
});

it.each(['gentle', 'balanced', 'direct'] as const)('preserves Recap’s warm recap after the %s intensity override', level => {
    const tail = solonCharacterTail('recap', level);
    // Without Roast me the tail carries the original rule, whatever the stored level.
    expect(tail.endsWith(RECAP_REPETITION_RULE)).toBe(true);
    expect(tail).toContain('never scolding, mockery or shaming');
    expect(tail).not.toContain('Roast me');
    expect(tail).toContain('Keep jokes and analogy subjects fresh across turns');
});

it('carries the Roast me recap rule in the tail only for the roast tone', () => {
    const tail = solonCharacterTail('recap', 'roast');
    expect(tail.endsWith(SOLON_RECAP_REPETITION_RULE)).toBe(true);
    expect(tail).toContain('never scolding, mockery or shaming');
    expect(tail).toContain('At Roast me (see CHARACTER INTENSITY) the recap itself is the roast');
    expect(tail).toContain('Keep jokes and analogy subjects fresh across turns');
});
