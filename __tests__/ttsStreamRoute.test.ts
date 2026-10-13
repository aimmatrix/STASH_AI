// tts-stream routing (supabase/functions/tts-stream/route.ts) against the exact
// request bodies every shipped client sends. Old builds cannot be updated, so
// the server must give plain Solon the fast voice using only what they already
// send: { text, voice: 'onyx', model: 'tts-1', voice_call: true } (2.2.3+),
// plus `character` for a picked character (2.2.5+OTA on).

import fs from 'fs';
import path from 'path';
import {
    parseSolonDefaultTts,
    resolveTtsRoute,
    type ElevenTtsTarget,
} from '../supabase/functions/tts-stream/route';
import {
    CHARACTER_TTS,
    ELEVEN_MODEL_CALL,
    ELEVEN_MODEL_READALOUD,
    ELEVEN_OUTPUT_FORMAT,
    ELEVEN_OUTPUT_FORMAT_CALL_LEAN,
    SOLON_ELEVEN_TTS,
    SOLON_OPENAI_VOICE,
} from '../supabase/functions/_shared/characterVoices';

const ELEVEN_ON = { solonDefaultTts: 'elevenlabs' as const, hasElevenKey: true };

// Verbatim request shapes from lib/voice/tts.ts at each shipped sha.
const G1_SOLON_CALL = { text: 'Hi.', voice: 'onyx', model: 'tts-1', voice_call: true }; // 683f2791, d9327a9c
const G1_ATLAS_READALOUD = { text: 'Hi.', voice: 'alloy', model: 'tts-1', voice_call: false };
const G2_CHARACTER_CALL = { ...G1_SOLON_CALL, character: 'african_mum' }; // 8cedb08b, ef0e13a0, a72fd34f
const G2_ROAST_READALOUD = { ...G1_ATLAS_READALOUD, character: 'posh_banker' };

describe('parseSolonDefaultTts', () => {
    it('defaults to ElevenLabs; only an explicit "openai" switches back', () => {
        expect(parseSolonDefaultTts(undefined)).toBe('elevenlabs');
        expect(parseSolonDefaultTts('')).toBe('elevenlabs');
        expect(parseSolonDefaultTts('elevenlabs')).toBe('elevenlabs');
        expect(parseSolonDefaultTts('garbage')).toBe('elevenlabs');
        expect(parseSolonDefaultTts('openai')).toBe('openai');
        expect(parseSolonDefaultTts(' OpenAI ')).toBe('openai');
    });
});

describe('resolveTtsRoute — plain Solon', () => {
    it('every shipped plain-Solon call turn goes to Solon’s ElevenLabs voice, lean mp3, turbo', () => {
        const route = resolveTtsRoute(G1_SOLON_CALL, ELEVEN_ON);
        expect(route.kind).toBe('solon');
        expect(route.character).toBe('solon');
        const [first, fallback] = route.attempts;
        expect(first).toEqual({
            provider: 'elevenlabs',
            voiceId: SOLON_ELEVEN_TTS.voiceId,
            model: ELEVEN_MODEL_CALL,
            outputFormat: ELEVEN_OUTPUT_FORMAT_CALL_LEAN,
            settings: SOLON_ELEVEN_TTS.settings,
        });
        // ElevenLabs failing before any audio still speaks the reply, in the old voice.
        expect(fallback).toEqual({ provider: 'openai', model: 'tts-1', voice: 'onyx' });
    });

    it('SOLON_DEFAULT_TTS=openai restores the old path exactly', () => {
        const route = resolveTtsRoute(G1_SOLON_CALL, { solonDefaultTts: 'openai', hasElevenKey: true });
        expect(route.attempts).toEqual([{ provider: 'openai', model: 'tts-1', voice: 'onyx' }]);
        expect(route.kind).toBe('solon');
    });

    it('no ElevenLabs key → the old OpenAI path, never an error', () => {
        const route = resolveTtsRoute(G1_SOLON_CALL, { solonDefaultTts: 'elevenlabs', hasElevenKey: false });
        expect(route.attempts).toEqual([{ provider: 'openai', model: 'tts-1', voice: 'onyx' }]);
    });

    it('an unknown or explicit "solon" character is still plain Solon', () => {
        for (const character of ['solon', 'hype_man', 'constructor', '__proto__', 'not_shipped_yet']) {
            const route = resolveTtsRoute({ ...G1_SOLON_CALL, character }, ELEVEN_ON);
            expect(route.kind).toBe('solon');
            expect(route.attempts[0].provider).toBe('elevenlabs');
            expect((route.attempts[0] as ElevenTtsTarget).voiceId).toBe(SOLON_ELEVEN_TTS.voiceId);
        }
    });

    it('a plain-Solon read-aloud (no voice_call) keeps full quality and the read-aloud model', () => {
        const route = resolveTtsRoute({ ...G1_SOLON_CALL, voice_call: false }, ELEVEN_ON);
        const first = route.attempts[0] as ElevenTtsTarget;
        expect(first.model).toBe(ELEVEN_MODEL_READALOUD);
        expect(first.outputFormat).toBe(ELEVEN_OUTPUT_FORMAT);
    });

    it('Solon’s marker voice is what every client sends for Solon', () => {
        expect(SOLON_OPENAI_VOICE).toBe('onyx');
        const tts = fs.readFileSync(path.join(process.cwd(), 'lib/voice/tts.ts'), 'utf8');
        expect(tts).toMatch(/solon:\s*'onyx'/);
    });
});

describe('resolveTtsRoute — everything else is unchanged', () => {
    it('Atlas read-aloud stays on OpenAI alloy', () => {
        const route = resolveTtsRoute(G1_ATLAS_READALOUD, ELEVEN_ON);
        expect(route.kind).toBe('openai_voice');
        expect(route.attempts).toEqual([{ provider: 'openai', model: 'tts-1', voice: 'alloy' }]);
    });

    it('invalid voice/model fall back to the shipped defaults instead of failing', () => {
        const route = resolveTtsRoute({ voice: 'gpt-voice-9', model: 'gpt-4o-mini-tts', voice_call: false }, ELEVEN_ON);
        expect(route.attempts).toEqual([{ provider: 'openai', model: 'tts-1', voice: 'alloy' }]);
    });

    it('a character call keeps its voice, settings and 128 kbps, with an OpenAI fallback', () => {
        const route = resolveTtsRoute(G2_CHARACTER_CALL, ELEVEN_ON);
        expect(route.kind).toBe('character');
        expect(route.character).toBe('african_mum');
        expect(route.attempts[0]).toEqual({
            provider: 'elevenlabs',
            voiceId: CHARACTER_TTS.african_mum!.voiceId,
            model: ELEVEN_MODEL_CALL,
            outputFormat: ELEVEN_OUTPUT_FORMAT,
            settings: CHARACTER_TTS.african_mum!.settings,
        });
        expect(route.attempts[1]).toEqual({ provider: 'openai', model: 'tts-1', voice: 'onyx' });
    });

    it('a character is unaffected by SOLON_DEFAULT_TTS', () => {
        const route = resolveTtsRoute(G2_CHARACTER_CALL, { solonDefaultTts: 'openai', hasElevenKey: true });
        expect(route.attempts[0].provider).toBe('elevenlabs');
    });

    it('Roast Me read-aloud with a character uses the read-aloud model', () => {
        const route = resolveTtsRoute(G2_ROAST_READALOUD, ELEVEN_ON);
        expect((route.attempts[0] as ElevenTtsTarget).model).toBe(ELEVEN_MODEL_READALOUD);
        expect(route.attempts[1]).toEqual({ provider: 'openai', model: 'tts-1', voice: 'alloy' });
    });

    it('a character without a key falls back to OpenAI and says so', () => {
        const route = resolveTtsRoute(G2_CHARACTER_CALL, { solonDefaultTts: 'elevenlabs', hasElevenKey: false });
        expect(route.characterWithoutKey).toBe(true);
        expect(route.attempts).toEqual([{ provider: 'openai', model: 'tts-1', voice: 'onyx' }]);
    });
});

describe('Solon’s ElevenLabs voice', () => {
    it('is a well-formed voice id, distinct from every character, with legal settings', () => {
        expect(SOLON_ELEVEN_TTS.voiceId).toMatch(/^[A-Za-z0-9]{20}$/);
        expect(Object.values(CHARACTER_TTS).map((v) => v.voiceId)).not.toContain(SOLON_ELEVEN_TTS.voiceId);
        const speed = SOLON_ELEVEN_TTS.settings.speed ?? 1;
        expect(speed).toBeGreaterThanOrEqual(0.7);
        expect(speed).toBeLessThanOrEqual(1.2);
    });
});

describe('resolveTtsRoute — language pinning (the Shifu spoke Mandarin)', () => {
    // eleven_turbo_v2_5 guesses the language from each chunk; an accented
    // character voice reading "Ha!" can be guessed as Chinese. language_code stops that.
    const pinned = (route: ReturnType<typeof resolveTtsRoute>) => (route.attempts[0] as ElevenTtsTarget).languageCode;

    it('pins a character call turn to the reply language', () => {
        const route = resolveTtsRoute({ ...G2_CHARACTER_CALL, character: 'wise_shifu', language: 'en' }, ELEVEN_ON);
        expect(pinned(route)).toBe('en');
        expect((route.attempts[0] as ElevenTtsTarget).model).toBe(ELEVEN_MODEL_CALL);
    });

    it('pins plain Solon call turns too, and normalises the tag', () => {
        expect(pinned(resolveTtsRoute({ ...G1_SOLON_CALL, language: 'fr' }, ELEVEN_ON))).toBe('fr');
        expect(pinned(resolveTtsRoute({ ...G1_SOLON_CALL, language: 'TR-tr' }, ELEVEN_ON))).toBe('tr');
    });

    it('never sends language_code to multilingual_v2 (it answers a 4xx), so read-aloud is unpinned', () => {
        const route = resolveTtsRoute({ ...G2_ROAST_READALOUD, language: 'en' }, ELEVEN_ON);
        expect((route.attempts[0] as ElevenTtsTarget).model).toBe(ELEVEN_MODEL_READALOUD);
        expect(pinned(route)).toBeUndefined();
    });

    it('leaves the request exactly as before when there is no usable language', () => {
        for (const language of [undefined, '', 'xx', 42]) {
            expect(pinned(resolveTtsRoute({ ...G1_SOLON_CALL, language }, ELEVEN_ON))).toBeUndefined();
        }
        expect('languageCode' in (resolveTtsRoute(G1_SOLON_CALL, ELEVEN_ON).attempts[0] as object)).toBe(false);
    });

    it('pins every language the app ships', () => {
        for (const language of ['en', 'ar', 'de', 'fr', 'es', 'it', 'nl', 'tr']) {
            expect(pinned(resolveTtsRoute({ ...G1_SOLON_CALL, language }, ELEVEN_ON))).toBe(language);
        }
    });
});

describe('tts-stream handler wiring (source-level; the handler is Deno-only)', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/tts-stream/index.ts'), 'utf8');
    it('routes through resolveTtsRoute with the SOLON_DEFAULT_TTS switch', () => {
        expect(src).toContain("parseSolonDefaultTts(Deno.env.get('SOLON_DEFAULT_TTS'))");
        expect(src).toContain('resolveTtsRoute({ ...body, language }');
    });
    it('tries each attempt in order and only fails after the last one', () => {
        expect(src).toMatch(/for \(let i = 0; i < route\.attempts\.length; i \+= 1\)/);
        expect(src).toContain("return jsonErr(lastFailure?.clientMessage ?? 'TTS provider unavailable', 502, req);");
    });
    it('keeps the response contract every client parses: streamed audio/mpeg, JSON errors', () => {
        expect(src).toContain("'Content-Type': 'audio/mpeg'");
        expect(src).toContain("JSON.stringify({ error: message })");
    });
    it('resolves the language (request, then profile, then English) and drops CJK before speaking', () => {
        expect(src).toContain("normalizeLanguageCode(await makeProfileLanguageGetter(authCtx.serviceClient, authCtx.user.id)()) || 'en'");
        expect(src).toContain('usesCjkScript(language) ? body.text : stripCjk(body.text)');
        expect(src).toContain('...(target.languageCode ? { language_code: target.languageCode } : {})');
    });
    it('still releases the reservation when nothing was streamed', () => {
        expect(src).toContain('if (!keepReservation)');
        expect(src).toContain('releaseIfSilent');
    });
});
