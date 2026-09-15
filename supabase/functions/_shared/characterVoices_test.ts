import {
    CHARACTER_TTS,
    ELEVEN_MODEL_CALL,
    ELEVEN_MODEL_READALOUD,
    ELEVEN_OUTPUT_FORMAT,
    VOICED_CHARACTERS,
} from './characterVoices.ts';
import { SOLON_CHARACTER_IDS } from './solonCharacters.ts';

const assert = {
    equal(actual: unknown, expected: unknown, msg = '') {
        if (!Object.is(actual, expected)) throw new Error(`${msg} Expected ${expected}, got ${actual}`);
    },
    ok(cond: unknown, msg: string) {
        if (!cond) throw new Error(msg);
    },
};

Deno.test('every character except plain Solon has a voice, and none has a spare one', () => {
    // A character with no entry falls back to the plain OpenAI voice — the
    // robotic delivery the ElevenLabs switch exists to remove — and it fails
    // silently, so the lockstep is pinned here rather than discovered live.
    for (const id of VOICED_CHARACTERS) {
        assert.ok(Object.hasOwn(CHARACTER_TTS, id), `${id} has no ElevenLabs voice`);
    }
    assert.equal(Object.keys(CHARACTER_TTS).length, VOICED_CHARACTERS.length, 'map size');
    for (const id of Object.keys(CHARACTER_TTS)) {
        assert.ok(
            (SOLON_CHARACTER_IDS as readonly string[]).includes(id),
            `${id} is not a real character id`,
        );
        assert.ok(id !== 'solon', 'plain Solon must stay on the OpenAI path');
    }
});

Deno.test('voice ids are distinct, well-formed ElevenLabs ids', () => {
    const seen = new Set<string>();
    for (const id of Object.keys(CHARACTER_TTS)) {
        const entry = CHARACTER_TTS[id];
        assert.equal(entry.provider, 'eleven', `${id} provider`);
        assert.ok(/^[A-Za-z0-9]{20}$/.test(entry.voiceId), `${id} voiceId shape: ${entry.voiceId}`);
        assert.ok(!seen.has(entry.voiceId), `${id} reuses a voice another character already has`);
        seen.add(entry.voiceId);
    }
});

Deno.test('voice settings stay in the expressive-but-clean band', () => {
    for (const id of Object.keys(CHARACTER_TTS)) {
        const entry = CHARACTER_TTS[id];
        const { stability, similarity_boost, style, use_speaker_boost } = entry.settings;
        // High stability reads monotone (the robot problem); style above ~0.7
        // introduces audible artefacts. Both bounds are deliberate.
        assert.ok(stability >= 0.2 && stability <= 0.6, `${id} stability ${stability} outside 0.2-0.6`);
        assert.ok(style >= 0.3 && style <= 0.7, `${id} style ${style} outside 0.3-0.7`);
        assert.ok(similarity_boost >= 0.5 && similarity_boost <= 1, `${id} similarity ${similarity_boost}`);
        assert.equal(use_speaker_boost, true, `${id} speaker boost`);
        // ElevenLabs rejects speed outside 0.7-1.2; a silent 422 mid-call is
        // the worst way to find that out.
        const speed = entry.settings.speed;
        if (speed !== undefined) {
            assert.ok(speed >= 0.7 && speed <= 1.2, `${id} speed ${speed} outside 0.7-1.2`);
        }
    }
});

Deno.test('the call model is the low-latency one and read-aloud is the natural one', () => {
    // A live call's first chunk is on the critical path; swapping these would
    // put a multi-second synthesis in front of every spoken turn.
    assert.equal(ELEVEN_MODEL_CALL, 'eleven_turbo_v2_5');
    assert.equal(ELEVEN_MODEL_READALOUD, 'eleven_multilingual_v2');
    // The client decodes mp3; any other container would play as silence.
    assert.ok(ELEVEN_OUTPUT_FORMAT.startsWith('mp3_'), 'output format must stay mp3');
});
