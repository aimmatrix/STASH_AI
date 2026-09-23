// lib/voice/recordingOptions.ts
// How voice clips are recorded for Whisper (the Solon call and push-to-talk).
//
// expo-av's HIGH_QUALITY preset is 44.1 kHz STEREO AAC at 128 kbps (~16 KB/s).
// Whisper resamples everything to 16 kHz mono before it listens, so three
// quarters of those bytes were uploaded (base64, +33%) over mobile data only to
// be thrown away. 16 kHz mono at 32 kbps is ~4 KB/s: same transcript, a quarter
// of the upload. The container stays AAC-in-.m4a and whisper-stt still sends
// the same mime type, so the server needs no change and accepts both.
//
// If a device's encoder refuses these settings (prepare/start rejects), we fall
// back to the old preset for the rest of the session rather than lose the mic.

import { Audio } from 'expo-av';

type RecordingStatusCallback = (status: Audio.RecordingStatus) => void;

const HIGH_QUALITY = Audio.RecordingOptionsPresets.HIGH_QUALITY;

export const SPEECH_SAMPLE_RATE = 16_000;
export const SPEECH_BIT_RATE = 32_000;

/** 16 kHz mono AAC, metering on. Formats/encoders are inherited from HIGH_QUALITY. */
export const SPEECH_RECORDING_OPTIONS: Audio.RecordingOptions = {
    ...HIGH_QUALITY,
    isMeteringEnabled: true,
    android: {
        ...HIGH_QUALITY?.android,
        sampleRate: SPEECH_SAMPLE_RATE,
        numberOfChannels: 1,
        bitRate: SPEECH_BIT_RATE,
    },
    ios: {
        ...HIGH_QUALITY?.ios,
        sampleRate: SPEECH_SAMPLE_RATE,
        numberOfChannels: 1,
        bitRate: SPEECH_BIT_RATE,
    },
    web: {
        ...HIGH_QUALITY?.web,
        bitsPerSecond: SPEECH_BIT_RATE,
    },
};

/** The previous preset (44.1 kHz stereo 128 kbps), metering on. */
export const FALLBACK_RECORDING_OPTIONS: Audio.RecordingOptions = {
    ...HIGH_QUALITY,
    isMeteringEnabled: true,
};

let speechPresetUnsupported = false;

/** Test hook: forget a remembered fallback. */
export function resetSpeechRecordingPresetForTests(): void {
    speechPresetUnsupported = false;
}

/**
 * Audio.Recording.createAsync with the speech preset, falling back once to the
 * old preset if this device cannot record it. The fallback is remembered only
 * after it SUCCEEDS, so a failure unrelated to the format (permission, audio
 * session) is rethrown as-is and does not change later recordings.
 */
export async function createSpeechRecording(
    onStatus: RecordingStatusCallback | null,
    progressIntervalMs: number,
): Promise<{ recording: Audio.Recording; status: Audio.RecordingStatus }> {
    if (speechPresetUnsupported) {
        return Audio.Recording.createAsync(FALLBACK_RECORDING_OPTIONS, onStatus, progressIntervalMs);
    }
    try {
        return await Audio.Recording.createAsync(SPEECH_RECORDING_OPTIONS, onStatus, progressIntervalMs);
    } catch (speechErr) {
        try {
            const fallback = await Audio.Recording.createAsync(FALLBACK_RECORDING_OPTIONS, onStatus, progressIntervalMs);
            speechPresetUnsupported = true;
            console.warn('[voice] 16 kHz speech preset rejected; using the 44.1 kHz preset for this session:',
                speechErr instanceof Error ? speechErr.message : String(speechErr));
            return fallback;
        } catch {
            throw speechErr;
        }
    }
}
