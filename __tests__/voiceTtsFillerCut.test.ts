jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: 'en', accountId: null, revision: 0 }),
    assertLanguageRequestCurrent: jest.fn(),
}));
// The call no longer makes a ready reply wait behind the "give me a second"
// filler. That is only safe if cutting the filler can never leak into the
// reply: a stopped utterance must settle quietly and promptly (its in-flight
// synth is aborted), a filler that has not started must never claim the player
// (skipIf), and no stray end-signal may reach the reply's listener — that would
// reopen the mic while Solon is still talking.

const mockFetchCalls: { body: any; signal: AbortSignal; release: () => void }[] = [];
const mockSounds: { finish: () => void; stopAsync: jest.Mock }[] = [];

jest.mock('expo-av', () => ({
    Audio: {
        setAudioModeAsync: jest.fn(async () => {}),
        Sound: {
            createAsync: jest.fn(async (_src: unknown, _init: unknown, onStatus: (s: any) => void) => {
                const sound = {
                    playAsync: jest.fn(async () => {}),
                    stopAsync: jest.fn(async () => {}),
                    unloadAsync: jest.fn(async () => {}),
                };
                mockSounds.push({
                    finish: () => onStatus({ isLoaded: true, didJustFinish: true, durationMillis: 1000, positionMillis: 1000 }),
                    stopAsync: sound.stopAsync,
                });
                return { sound };
            }),
        },
    },
}));
jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'cache/',
    EncodingType: { Base64: 'base64' },
    writeAsStringAsync: jest.fn(async () => {}),
    deleteAsync: jest.fn(async () => {}),
    readDirectoryAsync: jest.fn(async () => []),
}));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: jest.fn() }));
jest.mock('../lib/voice/voiceSession', () => ({
    getVoiceIdentity: jest.fn(async () => ({ userId: 'user-1', headers: { Authorization: 'Bearer t' } })),
}));
jest.mock('../lib/voice/types', () => ({
    checkVoiceTtsBudget: jest.fn(async () => ({ allowed: true })),
    commitVoiceTtsUsage: jest.fn(async () => {}),
}));

import {
    isVoicePlaybackActive,
    playVoiceTtsChunked,
    stopVoicePlayback,
    subscribeVoicePlaybackEnd,
} from '../lib/voice/tts';

const flush = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

beforeAll(() => {
    (globalThis as any).fetch = jest.fn((_url: string, init: { body: string; signal: AbortSignal }) =>
        new Promise((resolve, reject) => {
            const entry = {
                body: JSON.parse(init.body),
                signal: init.signal,
                release: () => resolve({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }),
            };
            mockFetchCalls.push(entry);
            init.signal.addEventListener('abort', () => {
                reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
            });
        }));
});

afterAll(async () => {
    // Settle any utterance a test left "playing" so its backstop timer clears.
    await stopVoicePlayback();
    await flush();
});

beforeEach(async () => {
    await stopVoicePlayback();
    mockFetchCalls.length = 0;
    mockSounds.length = 0;
});

const FILLER = 'Give me a second.';
const REPLY = 'Yes, you can afford it.';

it('stopVoicePlayback aborts an in-flight synth; the utterance resolves quietly with one end-signal', async () => {
    const ends = jest.fn();
    const unsub = subscribeVoicePlaybackEnd(ends);
    const filler = playVoiceTtsChunked(FILLER, { keepRecordingMode: true, persona: 'solon' });
    await flush();
    expect(mockFetchCalls).toHaveLength(1);
    expect(isVoicePlaybackActive()).toBe(true);

    await stopVoicePlayback();
    expect(mockFetchCalls[0]!.signal.aborted).toBe(true);
    await expect(filler).resolves.toBeUndefined(); // NOT a rejection → no error path
    expect(ends).toHaveBeenCalledTimes(1);          // the one owed end-signal
    expect(mockSounds).toHaveLength(0);             // nothing was ever loaded
    expect(isVoicePlaybackActive()).toBe(false);
    unsub();
});

it('skipIf → returns without fetching, stopping anything, or owing an end-signal', async () => {
    const ends = jest.fn();
    const unsub = subscribeVoicePlaybackEnd(ends);
    await playVoiceTtsChunked(FILLER, { keepRecordingMode: true, skipIf: () => true });
    expect(mockFetchCalls).toHaveLength(0);
    expect(ends).not.toHaveBeenCalled();
    expect(isVoicePlaybackActive()).toBe(false);
    unsub();
});

it('skipIf leaves an utterance that is already playing alone', async () => {
    const reply = playVoiceTtsChunked(REPLY, { keepRecordingMode: true });
    await flush();
    mockFetchCalls[0]!.release();
    await reply; // resolves once chunk 0 is playing
    expect(isVoicePlaybackActive()).toBe(true);
    await playVoiceTtsChunked(FILLER, { keepRecordingMode: true, skipIf: () => true });
    expect(mockSounds[0]!.stopAsync).not.toHaveBeenCalled();
    expect(isVoicePlaybackActive()).toBe(true);
});

it('REGRESSION (filler cut): the reply’s listener never sees the cancelled filler’s end-signal', async () => {
    // Mirrors app/solon-call.tsx: the filler speaks with skipIf; the reply is
    // ready while the filler is still synthesizing.
    let fillerCancelled = false;
    const fillerEnd = jest.fn();
    let unsubFiller = subscribeVoicePlaybackEnd(fillerEnd);
    const filler = playVoiceTtsChunked(FILLER, { keepRecordingMode: true, skipIf: () => fillerCancelled });
    await flush();
    expect(mockFetchCalls).toHaveLength(1);

    // cutThinkingFiller(): flag first, then stop, then wait for the filler to unwind.
    fillerCancelled = true;
    await stopVoicePlayback();
    await filler;
    unsubFiller();
    unsubFiller = () => {};

    // The reply arms its own listener and starts.
    const replyEnd = jest.fn();
    const unsubReply = subscribeVoicePlaybackEnd(replyEnd);
    const reply = playVoiceTtsChunked(REPLY, { keepRecordingMode: true });
    await flush();
    expect(mockFetchCalls).toHaveLength(2);
    expect(mockFetchCalls[1]!.body.text).toBe(REPLY);
    mockFetchCalls[1]!.release();
    await reply;
    await flush();
    expect(replyEnd).not.toHaveBeenCalled(); // the mic stays closed while Solon talks
    expect(isVoicePlaybackActive()).toBe(true);

    // …and the reply still ends normally.
    mockSounds[mockSounds.length - 1]!.finish();
    await flush();
    expect(replyEnd).toHaveBeenCalledTimes(1);
    unsubReply();
});

it('a filler already speaking is cut by the stop (the reply does not wait for it)', async () => {
    const filler = playVoiceTtsChunked(FILLER, { keepRecordingMode: true });
    await flush();
    mockFetchCalls[0]!.release();
    await filler;
    expect(isVoicePlaybackActive()).toBe(true);
    await stopVoicePlayback();
    expect(mockSounds[0]!.stopAsync).toHaveBeenCalled();
    expect(isVoicePlaybackActive()).toBe(false);
});

it('the TTS request shape old servers and new servers both accept is unchanged', async () => {
    const reply = playVoiceTtsChunked(REPLY, { keepRecordingMode: true, persona: 'solon', character: 'solon' });
    await flush();
    expect(mockFetchCalls[0]!.body).toEqual({ text: REPLY, voice: 'onyx', model: 'tts-1', voice_call: true, language: 'en' });
    mockFetchCalls[0]!.release();
    await reply;
});

it('sends the reply language with every chunk, so the voice is pinned instead of guessing', async () => {
    const reply = playVoiceTtsChunked('Ha! No no no. Put it back, my friend.', {
        keepRecordingMode: true,
        persona: 'solon',
        character: 'wise_shifu',
        language: 'en',
    });
    await flush();
    expect(mockFetchCalls).toHaveLength(1);
    expect(mockFetchCalls[0]!.body).toMatchObject({ character: 'wise_shifu', voice_call: true, language: 'en' });
    mockFetchCalls[0]!.release();
    await reply;
});

it('uses the resolved UI language when the caller has no turn override', async () => {
    const reply = playVoiceTtsChunked(REPLY, { keepRecordingMode: true, persona: 'solon' });
    await flush();
    expect(mockFetchCalls[0]!.body.language).toBe('en');
    mockFetchCalls[0]!.release();
    await reply;
});
