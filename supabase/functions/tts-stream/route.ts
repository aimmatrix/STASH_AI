// supabase/functions/tts-stream/route.ts
//
// PURE: who speaks one tts-stream request, decided from the request body and
// two environment facts. No Deno globals and no remote imports, so jest tests
// it directly (__tests__/ttsStreamRoute.test.ts).
//
// What every shipped client sends (2.2.3 → HEAD, lib/voice/tts.ts):
//   { text, voice, model: 'tts-1', voice_call, character? }
//   - Solon call turn:      voice 'onyx', voice_call true, character only when
//                           a non-default character is picked (2.2.5+OTA on).
//   - Atlas read-aloud:     voice 'alloy', voice_call false.
//   - Roast Me read-aloud:  voice 'alloy', voice_call false, character.
// So 'onyx' without a character means plain Solon on every version, and the
// server can change Solon's voice for old builds without a client release.

import {
  CHARACTER_TTS,
  type CharacterTts,
  ELEVEN_MODEL_CALL,
  ELEVEN_MODEL_READALOUD,
  ELEVEN_OUTPUT_FORMAT,
  ELEVEN_OUTPUT_FORMAT_CALL_LEAN,
  SOLON_ELEVEN_TTS,
  SOLON_OPENAI_VOICE,
} from '../_shared/characterVoices.ts';
import { elevenLanguageCode } from '../_shared/language.ts';

// The OpenAI TTS voice list. An unrecognised voice is NOT an error — it falls
// back to OPENAI_DEFAULT_VOICE, so a client shipping a new persona ahead of a
// redeploy still speaks (in the old voice) instead of failing the turn.
export const OPENAI_VOICES: ReadonlySet<string> = new Set(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
// gpt-4o-mini-tts is not a client choice: the spend reservation is per-char,
// so a pricier model must not be selectable from the request.
export const OPENAI_MODELS: ReadonlySet<string> = new Set(['tts-1', 'tts-1-hd']);
export const OPENAI_DEFAULT_VOICE = 'alloy';
export const OPENAI_DEFAULT_MODEL = 'tts-1';

/** SOLON_DEFAULT_TTS: who speaks plain Solon. Anything but 'openai' means ElevenLabs. */
export type SolonDefaultTts = 'elevenlabs' | 'openai';

export function parseSolonDefaultTts(raw: string | null | undefined): SolonDefaultTts {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'openai' ? 'openai' : 'elevenlabs';
}

export interface OpenAiTtsTarget {
  provider: 'openai';
  model: string;
  voice: string;
}

export interface ElevenTtsTarget {
  provider: 'elevenlabs';
  voiceId: string;
  model: string;
  outputFormat: string;
  settings: CharacterTts['settings'];
  /**
   * ISO 639-1 language to enforce. Only Turbo/Flash v2.5 accept it (multilingual_v2
   * answers any `language_code` with a 4xx), so it is set for call turns only.
   * Without it Turbo guesses the language from each chunk, and a short English
   * chunk read by an accented character voice can come out in Mandarin.
   */
  languageCode?: string;
}

export interface TtsRoute {
  /** Tried in order. Only the first can be ElevenLabs; the last is always OpenAI. */
  attempts: [ElevenTtsTarget, OpenAiTtsTarget] | [OpenAiTtsTarget];
  /** Telemetry label: the character id, or 'solon' for everything else (as before). */
  character: string;
  /** 'character' | 'solon' (plain Solon) | 'openai_voice' (Atlas read-aloud etc.). */
  kind: 'character' | 'solon' | 'openai_voice';
  /** A character was asked for but there is no ElevenLabs key to speak it. */
  characterWithoutKey: boolean;
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Decide the provider chain for one request.
 *
 * - A known character → its ElevenLabs voice, then the request's OpenAI voice
 *   if ElevenLabs fails before any audio (the user hears words, not an error).
 * - Plain Solon ('onyx', no known character) → Solon's ElevenLabs voice unless
 *   SOLON_DEFAULT_TTS=openai, with the same OpenAI fallback. Call turns use the
 *   lean mp3 (a quarter of the bytes); read-aloud keeps 128 kbps.
 * - Anything else (Atlas read-aloud) → OpenAI, exactly as before.
 * - No ElevenLabs key → OpenAI for everyone, exactly as before.
 */
export function resolveTtsRoute(
  body: { voice?: unknown; model?: unknown; character?: unknown; voice_call?: unknown; language?: unknown },
  env: { solonDefaultTts: SolonDefaultTts; hasElevenKey: boolean },
): TtsRoute {
  const openai: OpenAiTtsTarget = {
    provider: 'openai',
    model: typeof body.model === 'string' && OPENAI_MODELS.has(body.model) ? body.model : OPENAI_DEFAULT_MODEL,
    voice: typeof body.voice === 'string' && OPENAI_VOICES.has(body.voice) ? body.voice : OPENAI_DEFAULT_VOICE,
  };
  const isCall = body.voice_call === true;
  const elevenModel = isCall ? ELEVEN_MODEL_CALL : ELEVEN_MODEL_READALOUD;
  const languageCode = isCall && typeof body.language === 'string'
    ? elevenLanguageCode(body.language)
    : undefined;
  const pin = languageCode ? { languageCode } : {};

  const characterId = typeof body.character === 'string' && hasOwn(CHARACTER_TTS, body.character)
    ? body.character
    : null;
  if (characterId) {
    const tts = CHARACTER_TTS[characterId]!;
    if (!env.hasElevenKey) {
      return { attempts: [openai], character: characterId, kind: 'character', characterWithoutKey: true };
    }
    return {
      attempts: [
        {
          provider: 'elevenlabs',
          voiceId: tts.voiceId,
          model: elevenModel,
          outputFormat: ELEVEN_OUTPUT_FORMAT,
          settings: tts.settings,
          ...pin,
        },
        openai,
      ],
      character: characterId,
      kind: 'character',
      characterWithoutKey: false,
    };
  }

  const plainSolon = openai.voice === SOLON_OPENAI_VOICE;
  if (plainSolon && env.solonDefaultTts === 'elevenlabs' && env.hasElevenKey) {
    return {
      attempts: [
        {
          provider: 'elevenlabs',
          voiceId: SOLON_ELEVEN_TTS.voiceId,
          model: elevenModel,
          outputFormat: isCall ? ELEVEN_OUTPUT_FORMAT_CALL_LEAN : ELEVEN_OUTPUT_FORMAT,
          settings: SOLON_ELEVEN_TTS.settings,
          ...pin,
        },
        openai,
      ],
      character: 'solon',
      kind: 'solon',
      characterWithoutKey: false,
    };
  }

  return {
    attempts: [openai],
    character: 'solon',
    kind: plainSolon ? 'solon' : 'openai_voice',
    characterWithoutKey: false,
  };
}
