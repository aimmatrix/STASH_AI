// supabase/functions/_shared/characterVoices.ts
//
// Which ElevenLabs voice each Solon character speaks in. Lives here rather than
// inside tts-stream so it can be tested without booting the server, and so the
// lockstep with SOLON_CHARACTER_IDS is enforced by a test instead of by hope:
// a character with no entry here silently falls back to plain Solon's voice,
// which loses the character this feature exists for. Plain Solon's own voice
// (SOLON_ELEVEN_TTS) lives here too; tts-stream/route.ts decides who speaks.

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
//   recap         Liam            TX3LPaxmHKxFdv7VOQHJ  (energetic, american)
//   recap         Charlie         IKne3meq5aSn9XLyUdCD  (australian, "hyped")
//   recap         Adam            pNInz6obpgDQGcFmaJgB  (bright, cuts through)
// Clips + latency table: docs/verification/2026-09-14-character-voices/.
//
// Settings are per character, because the pace is part of the joke and they do
// not share one. Two rules hold across all six:
//   - LOW stability (0.30-0.38). High stability reads flat and synthetic, which
//     is the robot problem the ElevenLabs switch exists to fix. Low stability
//     lets the read vary like a person's does.
//   - style 0.60-0.65 keeps the character without the artefacts above ~0.7.
// `speed` is then tuned per character: the chaotic one runs fast, the deadpan
// one needs room, and a deep voice drags without a nudge.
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

type Tuning = CharacterTts['settings'];

// Dramatic, but a mother telling you off lands on the pauses ("Eleven!").
const MUM: Tuning = { stability: 0.35, similarity_boost: 0.80, style: 0.60, use_speaker_boost: true, speed: 1.10 };
// Brisk, gossipy, barely draws breath between the number and the comparison.
const AUNTY: Tuning = { stability: 0.35, similarity_boost: 0.80, style: 0.62, use_speaker_boost: true, speed: 1.12 };
// Deadpan is his whole joke, so he gets the smallest nudge — expressive from
// the low stability, never hurried. Rushing him kills the timing.
const BANKER: Tuning = { stability: 0.38, similarity_boost: 0.80, style: 0.60, use_speaker_boost: true, speed: 1.04 };
// Chaotic, over-caffeinated, gasping — joint-fastest with Recap by design.
const BESTIE: Tuning = { stability: 0.30, similarity_boost: 0.78, style: 0.65, use_speaker_boost: true, speed: 1.18 };
// A deep voice drags at 1.0; 1.12 keeps the elder animated rather than
// ceremonial. Alternate, more unhinged: stability 0.25 / style 0.70 / speed 1.15
// (clips in docs/verification/2026-09-15-shifu-lively).
const SHIFU: Tuning = { stability: 0.35, similarity_boost: 0.80, style: 0.60, use_speaker_boost: true, speed: 1.12 };

// Harry is animated and charges at a line, so he carries the hype himself and
// the pace only has to keep up — 1.20 ran the repeated figures together, and
// the recap only lands if they stay clear. Picked at 1.18 off the 1.18/1.14/1.10
// clips. Was Blackwood (the posh_banker alternate), a calm aristocratic drawl
// that took twice the audio for one line.
// Clips: docs/verification/2026-09-15-recap-voice/.
const RECAP: Tuning = { stability: 0.30, similarity_boost: 0.78, style: 0.65, use_speaker_boost: true, speed: 1.18 };

export const CHARACTER_TTS: Record<string, CharacterTts> = {
  african_mum: { provider: 'eleven', voiceId: 'reGkImJki7uJOve2F4A0', settings: MUM },
  desi_aunty: { provider: 'eleven', voiceId: 'gM97WcXnv5iYPHhVZJN8', settings: AUNTY },
  posh_banker: { provider: 'eleven', voiceId: 'y0SYydk17lMbUIUvSf3N', settings: BANKER },
  gen_z_bestie: { provider: 'eleven', voiceId: '45Ax8wdajmGTaLOJAJwK', settings: BESTIE },
  recap: { provider: 'eleven', voiceId: 'SOYHLrjzK2X1ezoPC6cr', settings: RECAP },
  wise_shifu: { provider: 'eleven', voiceId: 'NIkIuJZ8oQMuKZqwKtnm', settings: SHIFU },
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
// Plain Solon's CALL turns: 22.05 kHz mono mp3 at 32 kbps, a quarter of the
// bytes. Every shipped client downloads each chunk whole before it plays
// (lib/voice/tts.ts `res.arrayBuffer()`), so on a slow mobile link the body is
// part of the wait. Measured 2026-09-23 on one 104-char line: 27 KB vs 87 KB,
// same time to first byte. It is still audio/mpeg (MPEG-2 layer III), which
// expo-av plays on iOS and Android. Characters keep 128 kbps: their voices are
// screen-recorded for social posts, where fidelity is the point.
export const ELEVEN_OUTPUT_FORMAT_CALL_LEAN = 'mp3_22050_32';

// ── Plain Solon (no character) ──────────────────────────────────────────────
// Every shipped client (2.2.3 → HEAD) asks for OpenAI voice 'onyx' for plain
// Solon (lib/voice/tts.ts PERSONA_VOICES.solon). tts-stream treats that voice
// as "plain Solon" and, unless SOLON_DEFAULT_TTS=openai, speaks it here instead:
// OpenAI tts-1 measured p50 1.8-2.25 s to first byte in prod (ai_calls), against
// 0.2-0.36 s for ElevenLabs turbo, and 'onyx' was the most robotic voice in the
// app for the users who never picked a character (most of them).
export const SOLON_OPENAI_VOICE = 'onyx';

// Brian — ElevenLabs PREMADE voice ("Deep, Resonant and Comforting", middle
// aged, American). Calm, deep, clear, and the closest in register to the 'onyx'
// voice existing users know, so the change reads as "Solon sounds better", not
// "Solon is someone else". Premade voices resolve for ANY ElevenLabs account, so
// unlike the library voices above a key rotation cannot silently break it.
// Alternates (premade, same property), kept so a swap is one line:
//   Daniel  onwK4e9ZLuTAKqWW03F9  (British, steady broadcaster; more formal)
//   George  JBFqnCBsd6RMkjVDRZzb  (British, warm storyteller)
//   Eric    cjVigY5qzO86Huf0OWal  (American, smooth, "conversational")
// Settings: steadier than the characters (Solon is the calm one) but below the
// flat, synthetic range; a touch of speed because a deep voice drags at 1.0.
export const SOLON_ELEVEN_TTS: CharacterTts = {
  provider: 'eleven',
  voiceId: 'nPczCjzI2devNBz1zQrb',
  settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: 1.06 },
};

/** Characters that must have a voice — everything except plain Solon. */
export const VOICED_CHARACTERS = SOLON_CHARACTER_IDS.filter(
  (id): id is Exclude<SolonCharacter, 'solon'> => id !== 'solon',
);
