// Speech capture for Whisper: 16 kHz mono (a quarter of the old upload) with a
// safe fallback, identity from the local session on every STT turn, and the
// vocabulary hints the STT proxy prepends.

import fs from 'fs';
import path from 'path';

const mockCreateAsync = jest.fn();
jest.mock('expo-av', () => ({
    Audio: {
        RecordingOptionsPresets: {
            HIGH_QUALITY: {
                isMeteringEnabled: true,
                android: { extension: '.m4a', outputFormat: 2, audioEncoder: 3, sampleRate: 44100, numberOfChannels: 2, bitRate: 128000 },
                ios: { extension: '.m4a', outputFormat: 'aac ', audioQuality: 127, sampleRate: 44100, numberOfChannels: 2, bitRate: 128000 },
                web: { mimeType: 'audio/webm', bitsPerSecond: 128000 },
            },
        },
        Recording: { createAsync: (...a: unknown[]) => mockCreateAsync(...a) },
        requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
        setAudioModeAsync: jest.fn(async () => {}),
    },
}));
const mockGetSession = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: (...a: unknown[]) => mockGetSession(...a),
            getUser: jest.fn(() => { throw new Error('getUser must not be called per turn'); }),
        },
    },
}));
jest.mock('expo-file-system/legacy', () => ({
    EncodingType: { Base64: 'base64' },
    readAsStringAsync: jest.fn(async () => 'AAAA'),
}));
jest.mock('../lib/languageService', () => ({
    getCachedLanguage: () => ({ code: 'en' }),
    captureLanguageRequest: async () => ({ code: 'en', accountId: 'fixture', revision: 1 }),
    assertLanguageRequestCurrent: jest.fn(),
}));
jest.mock('../lib/voice/types', () => ({
    checkVoiceSttBudget: jest.fn(async () => ({ allowed: true })),
    commitVoiceSttUsage: jest.fn(async () => {}),
    VOICE_MAX_CLIP_MS: 180_000,
    sttTimeoutMs: () => 30_000,
}));

import {
    createSpeechRecording,
    FALLBACK_RECORDING_OPTIONS,
    resetSpeechRecordingPresetForTests,
    SPEECH_RECORDING_OPTIONS,
} from '../lib/voice/recordingOptions';
import { transcribeAudioDetailed } from '../lib/voice/whisper';
import { classifyVoiceError } from '../lib/voiceTurnLogic';

describe('speech recording preset', () => {
    beforeEach(() => {
        mockCreateAsync.mockReset();
        resetSpeechRecordingPresetForTests();
    });

    it('records 16 kHz mono at 32 kbps in the same AAC/.m4a container, metering on', () => {
        expect(SPEECH_RECORDING_OPTIONS.isMeteringEnabled).toBe(true);
        for (const platform of [SPEECH_RECORDING_OPTIONS.ios, SPEECH_RECORDING_OPTIONS.android]) {
            expect(platform).toMatchObject({ extension: '.m4a', sampleRate: 16000, numberOfChannels: 1, bitRate: 32000 });
        }
        // Encoder/format are inherited, not re-declared: the server's mime type stays right.
        expect(SPEECH_RECORDING_OPTIONS.ios.outputFormat).toBe('aac ');
        expect(SPEECH_RECORDING_OPTIONS.android.audioEncoder).toBe(3);
    });

    it('uses the speech preset when the device accepts it', async () => {
        mockCreateAsync.mockResolvedValue({ recording: 'rec', status: {} });
        await createSpeechRecording(null, 150);
        expect(mockCreateAsync).toHaveBeenCalledTimes(1);
        expect(mockCreateAsync.mock.calls[0]![0]).toBe(SPEECH_RECORDING_OPTIONS);
    });

    it('falls back to the old preset once, and remembers it only after the fallback works', async () => {
        mockCreateAsync
            .mockRejectedValueOnce(new Error('Prepare encountered an error: recorder not prepared.'))
            .mockResolvedValue({ recording: 'rec', status: {} });
        await createSpeechRecording(null, 150);
        expect(mockCreateAsync.mock.calls.map((c) => c[0])).toEqual([SPEECH_RECORDING_OPTIONS, FALLBACK_RECORDING_OPTIONS]);
        mockCreateAsync.mockClear();
        await createSpeechRecording(null, 150);
        expect(mockCreateAsync.mock.calls.map((c) => c[0])).toEqual([FALLBACK_RECORDING_OPTIONS]);
    });

    it('a failure unrelated to the format is rethrown and not remembered', async () => {
        const denied = new Error('Missing audio recording permission.');
        mockCreateAsync.mockRejectedValue(denied);
        await expect(createSpeechRecording(null, 150)).rejects.toBe(denied);
        mockCreateAsync.mockReset().mockResolvedValue({ recording: 'rec', status: {} });
        await createSpeechRecording(null, 150);
        expect(mockCreateAsync.mock.calls[0]![0]).toBe(SPEECH_RECORDING_OPTIONS);
    });

    it('both recorders use it (the call and push-to-talk)', () => {
        const solonCall = fs.readFileSync(path.join(process.cwd(), 'lib/solonCall.ts'), 'utf8');
        const whisper = fs.readFileSync(path.join(process.cwd(), 'lib/voice/whisper.ts'), 'utf8');
        expect(solonCall).toContain('createSpeechRecording(');
        expect(whisper).toContain('createSpeechRecording(');
        expect(solonCall).not.toContain('RecordingOptionsPresets.HIGH_QUALITY');
        expect(whisper).not.toContain('RecordingOptionsPresets.HIGH_QUALITY');
    });
});

describe('STT turn identity', () => {
    const session = { access_token: 'tok', user: { id: 'u1' }, expires_at: 9_999_999_999 };
    let fetchMock: jest.Mock;
    beforeEach(() => {
        mockGetSession.mockReset();
        fetchMock = jest.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ text: 'hello', no_speech_prob: 0.01, avg_logprob: -0.1 }) }));
        (globalThis as any).fetch = fetchMock;
    });

    it('reads the local session (no getUser) and sends the same request shape as every shipped build', async () => {
        mockGetSession.mockResolvedValue({ data: { session }, error: null });
        const out = await transcribeAudioDetailed('file://a.m4a', 2000, true, { language: 'en', vocabularyHints: ['Shoprite'] });
        expect(out.text).toBe('hello');
        const [, init] = fetchMock.mock.calls[0]!;
        expect(init.headers.Authorization).toBe('Bearer tok');
        expect(JSON.parse(init.body)).toEqual({
            audio_base64: 'AAAA',
            mime_type: 'audio/mp4',
            duration_ms: 2000,
            voice_call: true,
            language: 'en',
            prompt: 'Shoprite.',
        });
    });

    it('REGRESSION: a network blip on the session read retries the turn instead of hanging up', async () => {
        mockGetSession.mockResolvedValue({
            data: { session: null },
            error: Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0, __isAuthError: true }),
        });
        const err = await transcribeAudioDetailed('file://a.m4a', 2000, true).catch((e) => e);
        expect(classifyVoiceError(err)).toMatchObject({ fatal: false, kind: 'transient' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('a device with no session still hangs up cleanly', async () => {
        mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
        const err = await transcribeAudioDetailed('file://a.m4a', 2000, true).catch((e) => e);
        expect(classifyVoiceError(err)).toMatchObject({ fatal: true, kind: 'auth' });
    });

    it('no voice module calls getUser() per turn any more', () => {
        for (const f of ['lib/voice/whisper.ts', 'lib/voice/tts.ts']) {
            const src = fs.readFileSync(path.join(process.cwd(), f), 'utf8');
            expect(src).not.toMatch(/auth\.getUser\(/);
        }
    });
});

describe('whisper-stt vocabulary hints', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/whisper-stt/index.ts'), 'utf8');
    const match = src.match(/const VOCAB_PREFIX = ([\s\S]*?);\n/);
    const prefix: string = match ? new Function(`return ${match[1]}`)() : '';

    it('keeps the existing Stash hints', () => {
        expect(prefix.startsWith('Stash, Solon, Atlas, safe to spend, pot, goal.')).toBe(true);
    });
    it.each(['Naira', '5k', 'Shoprite', 'Chicken Republic', 'Bolt', 'keke', 'MTN', 'Airtel', 'data', 'airtime'])(
        'adds the Nigerian money/merchant word %s',
        (word) => expect(prefix).toContain(word),
    );
    it('fits comfortably inside Whisper’s 224-token prompt with the client’s 400-char merchant hint', () => {
        // ~4 chars per token for this kind of text: prefix + 1 + 400 ≈ 130 tokens.
        expect(prefix.length + 1 + 400).toBeLessThan(224 * 4 * 0.75);
    });
});
