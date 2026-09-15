// supabase/functions/_shared/characterVoices.ts
//
// Which ElevenLabs voice each Solon character speaks in. Lives here rather than
// inside tts-stream so it can be tested without booting the server, and so the
// lockstep with SOLON_CHARACTER_IDS is enforced by a test instead of by hope:
// a character with no entry here silently falls back to the plain OpenAI voice,
// which is the exact robotic delivery this feature exists to replace.

import { SOLON_CHARACTER_IDS, type SolonCharacter } from './solonCharacters.ts';

// ElevenLabs voice per character (library voices already added to the account
// that owns ELEVENLABS_API_KEY — the voice_id is only resolvable for THAT
// account, so rotating the key to a different account breaks these).
// Alternates auditioned in the same bake-off, kept here so a swap is one line:
//   african_mum   Pastie          Ua5BP6HttrPY2YPsyGBL
//   desi_aunty    AB              JSZ6mrlwqYAjKBo9OVaS
//   posh_banker   Blackwood       agL69Vji082CshT65Tcy
//   gen_z_bestie  Isabel          bnvLFzNEmofvmK6cPQtJ
//   wise_shifu    Wenchang        NxUQ5SgevJvRsX9HsM0O
//   wise_shifu    Haoran          pU9NaAwkoR3v0Mrg3uKz
// Clips + latency table: docs/verification/2026-09-14-character-voices/.
//
// stability 0.40 keeps the delivery expressive rather than flat (higher reads
// monotone, which is exactly the robot problem); style 0.55 leans into the
// character without the artefacts that creep in above ~0.7.
export type CharacterTts = {
  provider: 'eleven';
  voiceId: string;
  settings: {
    stability: number;
    similarity_boost: number;
    style: number;
    use_speaker_boost: boolean;
    /** 0.7-1.2, default 1.0. Above 1 speeds the read up without pitching it. */
    speed?: number;
  };
};
export const CHARACTER_SETTINGS = { stability: 0.40, similarity_boost: 0.80, style: 0.55, use_speaker_boost: true };
export // The Shifu is the liveliest of the five, not the most solemn: a slow, high-
// stability read made him sound like a ceremonial statue. Low stability keeps
// the delivery animated, high style keeps the character, and speed 1.12 stops
// a deep voice from dragging. Alternate, more unhinged still: stability 0.25 /
// style 0.70 / speed 1.15 (clips in docs/verification/2026-09-15-shifu-lively).
const SHIFU_SETTINGS = {
  stability: 0.35,
  similarity_boost: 0.80,
  style: 0.60,
  use_speaker_boost: true,
  speed: 1.12,
};
export const CHARACTER_TTS: Record<string, CharacterTts> = {
  african_mum: { provider: 'eleven', voiceId: 'reGkImJki7uJOve2F4A0', settings: CHARACTER_SETTINGS },
  desi_aunty: { provider: 'eleven', voiceId: 'gM97WcXnv5iYPHhVZJN8', settings: CHARACTER_SETTINGS },
  posh_banker: { provider: 'eleven', voiceId: 'y0SYydk17lMbUIUvSf3N', settings: CHARACTER_SETTINGS },
  gen_z_bestie: { provider: 'eleven', voiceId: '45Ax8wdajmGTaLOJAJwK', settings: CHARACTER_SETTINGS },
  wise_shifu: { provider: 'eleven', voiceId: 'NIkIuJZ8oQMuKZqwKtnm', settings: SHIFU_SETTINGS },
};

// Model by surface, not by character. A live call's first chunk is on the
// critical path, so it takes turbo (sub-second on a one-sentence chunk);
// read-aloud of a roast can afford multilingual_v2, which is the more natural
// of the two. Measured on 315-char scripts: turbo 0.4-2.6s to first byte,
// multilingual 2.7-5.9s — both inside the 20s header watchdog below.
export const ELEVEN_MODEL_CALL = 'eleven_turbo_v2_5';
export const ELEVEN_MODEL_READALOUD = 'eleven_multilingual_v2';
// 128kbps mp3: the client pipeline decodes mp3 already, so the ElevenLabs
// branch changes the bytes' origin and nothing about how they are played.
export const ELEVEN_OUTPUT_FORMAT = 'mp3_44100_128';

/** Characters that must have a voice — everything except plain Solon. */
export const VOICED_CHARACTERS = SOLON_CHARACTER_IDS.filter(
  (id): id is Exclude<SolonCharacter, 'solon'> => id !== 'solon',
);
