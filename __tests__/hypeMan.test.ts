import fs from 'fs';
import path from 'path';
import { SOLON_CHARACTER_ORDER } from '../lib/solonCharacter';
import {
    SOLON_CHARACTER_IDS, SOLON_CHARACTER_SELF_NAME, normalizeSolonCharacter,
    solonCharacterBlock, solonCharacterTail, HYPE_MAN_RECAP_RULE,
} from '../supabase/functions/_shared/solonCharacters';
import { CHARACTER_TTS } from '../supabase/functions/_shared/characterVoices';

it('keeps client, server, persistence constraint and voice choices in sync', () => {
    expect(SOLON_CHARACTER_ORDER).toEqual(SOLON_CHARACTER_IDS);
    expect(normalizeSolonCharacter('hype_man')).toBe('hype_man');
    const migration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20260915160000_profiles_solon_character_hype_man.sql'), 'utf8');
    for (const id of SOLON_CHARACTER_IDS) {
        expect(migration).toContain(`'${id}'`);
        if (id !== 'solon') expect(CHARACTER_TTS[id].voiceId).toMatch(/^[A-Za-z0-9]{20}$/);
    }
    const voices = Object.values(CHARACTER_TTS).map(v => v.voiceId);
    expect(new Set(voices).size).toBe(voices.length);
});

it.each(['solon', 'solon_call', 'roast'] as const)('keeps Recap’s intentional repetition and honest verdict on %s', surface => {
    const prompt = solonCharacterBlock('hype_man', surface);
    expect(SOLON_CHARACTER_SELF_NAME.hype_man).toBe('Recap');
    expect(prompt).toContain('You call yourself "Recap"');
    expect(prompt).toContain('at least twice in different wording');
    expect(prompt).toContain('keep verdict null');
    expect(prompt).toContain('TRUTH FIRST');
    expect(prompt).toContain('HARDSHIP OVERRIDES THE ACT');
    expect(prompt.endsWith(HYPE_MAN_RECAP_RULE)).toBe(true);
    expect(solonCharacterBlock('wise_shifu', surface)).not.toContain('RECAP EXCEPTION');
});

it.each(['gentle', 'balanced', 'direct'] as const)('preserves Recap’s warm recap after the %s intensity override', level => {
    const tail = solonCharacterTail('hype_man', level);
    expect(tail.endsWith(HYPE_MAN_RECAP_RULE)).toBe(true);
    expect(tail).toContain('never scolding, mockery or shaming');
    expect(tail).toContain('Keep jokes and analogy subjects fresh across turns');
});
