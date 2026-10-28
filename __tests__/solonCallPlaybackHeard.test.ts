// Interruption through the real playback path (follow-up review, 28 Oct 2026).
// solonReviewFixes20261028 drives runChunkedPlayback with a fake player; here the
// real playVoiceTtsChunked / stopVoicePlayback / playback-end signal run, with
// only expo-av, the file system and the TTS request faked at their edges. The
// callbacks are app/solon-call.tsx's own wiring (speakReply, speakText,
// handleTapInterrupt), so what the history keeps is what the next turn sends.
jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: 'en', accountId: null, revision: 0 }),
    assertLanguageRequestCurrent: jest.fn(),
}));
const mockFetchCalls: { body: any; signal: AbortSignal; release: () => void; fail: () => void }[] = [];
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

import { playVoiceTtsChunked, stopVoicePlayback, subscribeVoicePlaybackEnd } from '../lib/voice/tts';
import {
    AUDIO_FAILED_NOTE, AUDIO_FAILED_UNHEARD_NOTE, INTERRUPTED_REPLY_NOTE, UNHEARD_REPLY_NOTE, createHeardReplyTracker, type ChatTurn,
} from '../lib/voiceTurnLogic';

const flush = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

beforeAll(() => {
    (globalThis as any).fetch = jest.fn((_url: string, init: { body: string; signal: AbortSignal }) =>
        new Promise((resolve, reject) => {
            mockFetchCalls.push({
                body: JSON.parse(init.body),
                signal: init.signal,
                release: () => resolve({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }),
                fail: () => resolve({ ok: false, status: 503, text: async () => 'tts unavailable', json: async () => ({ error: 'tts unavailable' }) }),
            });
            init.signal.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
        }));
});
afterAll(async () => { await stopVoicePlayback(); await flush(); });
beforeEach(async () => {
    await stopVoicePlayback();
    await flush();
    mockFetchCalls.length = 0;
    mockSounds.length = 0;
});

const S1 = 'Not yet, that is too much before payday.';
const S2 = 'If you can spare twenty pounds a week, you would have it in nine weeks.';
const REPLY = `${S1} ${S2}`;
const HISTORY: ChatTurn[] = [
    { role: 'user', parts: [{ text: 'Can I buy the jacket?' }] },
    { role: 'model', parts: [{ text: REPLY }] },
];

/** One reply on the call, wired exactly as app/solon-call.tsx wires a brain reply. */
function callReply() {
    const tracker = createHeardReplyTracker(); // replyHeardRef
    let history = HISTORY;                      // historyRef
    const ended = jest.fn();
    let errored: unknown = null;
    // speakText: one playback-end listener per utterance; it ends the heard record.
    const unsub = subscribeVoicePlaybackEnd(() => { tracker.end(); ended(); });
    tracker.begin(); // speakReply, before speakText
    const speaking = playVoiceTtsChunked(REPLY, {
        keepRecordingMode: true,
        persona: 'solon',
        onChunkStart: (i, s) => tracker.onChunkStart(i, s),
        onChunkEnd: (i) => tracker.onChunkEnd(i),
        onTruncated: () => { history = tracker.cutShort(history, 'audio_failed'); },
    }).catch((e) => {
        // speakText's catch: the first sentence never played.
        history = tracker.cutShort(history, 'audio_failed');
        errored = e;
    });
    return {
        speaking,
        ended,
        errored: () => errored,
        // handleTapInterrupt: mark the history BEFORE stopping playback.
        tap: async () => { history = tracker.cutShort(history, 'tap'); await stopVoicePlayback(); },
        kept: () => history[1]!.parts[0]!.text,
        unsub,
    };
}

it('splits this reply into two spoken chunks (fixture check)', async () => {
    const c = callReply();
    await flush();
    mockFetchCalls[0]!.release();
    await c.speaking;
    await flush();
    expect(mockFetchCalls.map((f) => f.body.text ?? f.body.input)).toEqual([S1, S2]);
    await stopVoicePlayback();
    c.unsub();
});

it('a tap while the first sentence plays: none of the reply counts as heard', async () => {
    const c = callReply();
    await flush();
    mockFetchCalls[0]!.release();
    await c.speaking; // chunk 0 audible
    await c.tap();
    await flush();
    expect(c.kept().startsWith(UNHEARD_REPLY_NOTE)).toBe(true);
    expect(c.kept()).not.toContain('nine weeks');
    expect(c.ended).toHaveBeenCalledTimes(1);
    c.unsub();
});

it('a tap during the second sentence keeps the first as heard and marks the second as cut', async () => {
    const c = callReply();
    await flush();
    mockFetchCalls[0]!.release();
    await c.speaking;
    await flush();
    mockFetchCalls[1]!.release();
    await flush();
    mockSounds[0]!.finish(); // sentence one played to its end
    await flush();
    await c.tap();
    await flush();
    expect(c.kept().startsWith(`${S1} [They cut in during this sentence`)).toBe(true);
    expect(c.kept().endsWith(INTERRUPTED_REPLY_NOTE)).toBe(true);
    expect(c.ended).toHaveBeenCalledTimes(1);
    c.unsub();
});

it('a reply that plays to the end leaves the history as generated', async () => {
    const c = callReply();
    await flush();
    mockFetchCalls[0]!.release();
    await c.speaking;
    await flush();
    mockFetchCalls[1]!.release();
    await flush();
    mockSounds[0]!.finish();
    await flush();
    mockSounds[1]!.finish();
    await flush();
    expect(c.ended).toHaveBeenCalledTimes(1);
    await c.tap(); // a late tap after the end changes nothing
    expect(c.kept()).toBe(REPLY);
    c.unsub();
});

it('the second sentence fails to synthesize: only the first is heard, and the call is told', async () => {
    const c = callReply();
    await flush();
    mockFetchCalls[0]!.release();
    await c.speaking;
    await flush();
    mockFetchCalls[1]!.fail();
    await flush();
    mockSounds[0]!.finish();
    await flush();
    expect(c.kept()).toBe(`${S1} ${AUDIO_FAILED_NOTE}`);
    expect(c.ended).toHaveBeenCalledTimes(1);
    c.unsub();
});

it('the first sentence fails to synthesize: nothing was heard and the screen gets the error', async () => {
    const c = callReply();
    await flush();
    mockFetchCalls[0]!.fail();
    await flush();
    // Found here: the error waits for the second sentence's synthesis to settle
    // (runChunkedPlayback drains the prefetches before rethrowing), so the call
    // stays silent until that request returns or times out.
    expect(c.errored()).toBeNull();
    mockFetchCalls[1]!.release();
    await c.speaking;
    await flush();
    expect(c.errored()).toBeTruthy();
    expect(c.kept()).toBe(AUDIO_FAILED_UNHEARD_NOTE);
    c.unsub();
});
