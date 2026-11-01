// Code review, 1 Nov (P2), lib/voice/tts.ts side: the caller's promise resolves when the first
// sentence starts, so a pipeline failure AFTER that can no longer reach the caller as a rejection.
// It must instead stop the utterance, report the cut-short reply, and give the one owed
// playback-end signal (which restarts listening). The real pipeline now reports its own known
// failures through onTruncated; this drives the wrapper's fallback for any later rejection.
jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: 'en', accountId: null, revision: 0 }),
    assertLanguageRequestCurrent: jest.fn(),
}));
// The pipeline is faked below, so no sound is ever created.
jest.mock('expo-av', () => ({ Audio: { setAudioModeAsync: jest.fn(async () => {}), Sound: { createAsync: jest.fn() } } }));
jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    writeAsStringAsync: jest.fn(async () => {}),
    deleteAsync: jest.fn(async () => {}),
    readDirectoryAsync: jest.fn(async () => []),
}));
jest.mock('../lib/voice/ttsPipeline', () => ({
    ...jest.requireActual('../lib/voice/ttsPipeline'),
    runChunkedPlayback: jest.fn(async (chunks: string[], _player: unknown, hooks: any) => {
        hooks.onFirstPlaying();
        hooks.onChunkStart(0, chunks[0]);
        hooks.onChunkEnd(0);
        await Promise.resolve();
        throw new Error('unexpected late failure');
    }),
}));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: jest.fn() }));
jest.mock('../lib/voice/voiceSession', () => ({
    getVoiceIdentity: jest.fn(async () => ({ userId: 'user-1', headers: { Authorization: 'Bearer t' } })),
}));
jest.mock('../lib/voice/types', () => ({
    checkVoiceTtsBudget: jest.fn(async () => ({ allowed: true })),
    commitVoiceTtsUsage: jest.fn(async () => {}),
}));

import { isVoicePlaybackActive, playVoiceTtsChunked, stopVoicePlayback, subscribeVoicePlaybackEnd } from '../lib/voice/tts';

const flush = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

it('a failure after the first sentence played: caller resolved once, truncation reported once, playback ends once', async () => {
    const ended = jest.fn();
    const truncated = jest.fn();
    const unsub = subscribeVoicePlaybackEnd(ended);
    const reply = 'Not yet, that is too much before payday. If you can spare twenty pounds a week, you would have it in nine weeks.';
    await expect(playVoiceTtsChunked(reply, { keepRecordingMode: true, persona: 'solon', onTruncated: truncated })).resolves.toBeUndefined();
    await flush();
    expect(truncated).toHaveBeenCalledTimes(1);
    expect(truncated).toHaveBeenCalledWith({ truncated: true, spokenChunks: 1, totalChunks: 2 });
    expect(ended).toHaveBeenCalledTimes(1);
    expect(isVoicePlaybackActive()).toBe(false);
    // A later stop owes nothing more.
    await stopVoicePlayback();
    await flush();
    expect(ended).toHaveBeenCalledTimes(1);
    unsub();
});
