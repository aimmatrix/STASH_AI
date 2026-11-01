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
const mockSounds: { finish: () => void; stopAsync: jest.Mock; playAsync: jest.Mock; unloadAsync: jest.Mock }[] = [];
/** Positions (in creation order) whose native playAsync rejects. */
const mockFailPlay = new Set<number>();

jest.mock('expo-av', () => ({
    Audio: {
        setAudioModeAsync: jest.fn(async () => {}),
        Sound: {
            createAsync: jest.fn(async (_src: unknown, _init: unknown, onStatus: (s: any) => void) => {
                const at = mockSounds.length;
                const sound = {
                    playAsync: jest.fn(async () => { if (mockFailPlay.has(at)) throw new Error('native playAsync failed'); }),
                    stopAsync: jest.fn(async () => {}),
                    unloadAsync: jest.fn(async () => {}),
                };
                mockSounds.push({
                    finish: () => onStatus({ isLoaded: true, didJustFinish: true, durationMillis: 1000, positionMillis: 1000 }),
                    stopAsync: sound.stopAsync,
                    playAsync: sound.playAsync,
                    unloadAsync: sound.unloadAsync,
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

import { isVoicePlaybackActive, playVoiceTtsChunked, stopVoicePlayback, subscribeVoicePlaybackEnd } from '../lib/voice/tts';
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
    mockFailPlay.clear();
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
    const chunkStarts: number[] = [];
    const truncated = jest.fn();
    let errored: unknown = null;
    let erroredAt: number | null = null;
    // speakText: one playback-end listener per utterance; it ends the heard record.
    const unsub = subscribeVoicePlaybackEnd(() => { tracker.end(); ended(); });
    tracker.begin(); // speakReply, before speakText
    const speaking = playVoiceTtsChunked(REPLY, {
        keepRecordingMode: true,
        persona: 'solon',
        onChunkStart: (i, s) => { chunkStarts.push(i); tracker.onChunkStart(i, s); },
        onChunkEnd: (i) => tracker.onChunkEnd(i),
        onTruncated: () => { truncated(); history = tracker.cutShort(history, 'audio_failed'); },
    }).catch((e) => {
        // speakText's catch: the first sentence never played.
        history = tracker.cutShort(history, 'audio_failed');
        errored = e;
        erroredAt = Date.now();
    });
    return {
        speaking,
        ended,
        errored: () => errored,
        erroredAt: () => erroredAt,
        chunkStarts,
        truncated,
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
    await c.speaking;
    await flush();
    expect(c.errored()).toBeTruthy();
    expect(c.kept()).toBe(AUDIO_FAILED_UNHEARD_NOTE);
    c.unsub();
});

// Code review, 1 Nov (P2): the native player itself rejects playAsync.
describe('native playback fails (playAsync rejects)', () => {
    it('on the first sentence: nothing was heard, the screen gets the error, and everything is released', async () => {
        mockFailPlay.add(0);
        const c = callReply();
        await flush();
        mockFetchCalls[0]!.release();
        await c.speaking;
        await flush();
        expect(c.errored()).toBeTruthy();
        expect(c.kept()).toBe(AUDIO_FAILED_UNHEARD_NOTE);
        expect(c.chunkStarts).toEqual([]);
        expect(mockSounds[0]!.unloadAsync).toHaveBeenCalled();
        // The second sentence's request is cut, and can never play later.
        expect(mockFetchCalls[1]!.signal.aborted).toBe(true);
        expect(isVoicePlaybackActive()).toBe(false);
        // A failed first sentence owes no end-signal; a later stop adds none.
        await stopVoicePlayback();
        await flush();
        expect(c.ended).not.toHaveBeenCalled();
        expect(c.truncated).not.toHaveBeenCalled();
        c.unsub();
    });

    it('on the second sentence: only the first is heard, the call is told, and playback ends exactly once', async () => {
        mockFailPlay.add(1);
        const c = callReply();
        await flush();
        mockFetchCalls[0]!.release();
        await c.speaking; // resolved when the first sentence started
        await flush();
        mockFetchCalls[1]!.release();
        await flush();
        mockSounds[0]!.finish();
        await flush();
        expect(c.errored()).toBeNull();
        expect(c.chunkStarts).toEqual([0]);
        expect(c.truncated).toHaveBeenCalledTimes(1);
        expect(c.kept()).toBe(`${S1} ${AUDIO_FAILED_NOTE}`);
        expect(c.ended).toHaveBeenCalledTimes(1);
        expect(mockSounds[0]!.unloadAsync).toHaveBeenCalled();
        expect(mockSounds[1]!.unloadAsync).toHaveBeenCalled();
        expect(isVoicePlaybackActive()).toBe(false);
        // A later stop (the screen re-listening) owes nothing more.
        await stopVoicePlayback();
        await flush();
        expect(c.ended).toHaveBeenCalledTimes(1);
        expect(c.truncated).toHaveBeenCalledTimes(1);
        c.unsub();
    });
});

it('a throwing chunk listener never stops playback or its end-signal', async () => {
    const ended = jest.fn();
    const unsub = subscribeVoicePlaybackEnd(ended);
    const speaking = playVoiceTtsChunked(REPLY, {
        keepRecordingMode: true,
        persona: 'solon',
        onChunkStart: () => { throw new Error('listener start'); },
        onChunkEnd: () => { throw new Error('listener end'); },
    });
    await flush();
    mockFetchCalls[0]!.release();
    await speaking;
    await flush();
    mockFetchCalls[1]!.release();
    await flush();
    mockSounds[0]!.finish();
    await flush();
    expect(mockSounds[1]!.playAsync).toHaveBeenCalled();
    mockSounds[1]!.finish();
    await flush();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(mockSounds.every((m) => m.unloadAsync.mock.calls.length > 0)).toBe(true);
    expect(isVoicePlaybackActive()).toBe(false);
    unsub();
});

// DEVICE-CHECKLIST item 13 / RESPONSE.md §2: the first sentence failed while the
// second was still synthesizing, and the error waited for the second request to
// return or time out (VOICE_HTTP_TIMEOUT_MS, 30 s) — a silent call. Fake timers
// make the 30 s timeout a fake clock, so "prompt" is measured, not assumed.
describe('a first-sentence failure while the second is still synthesizing', () => {
    beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    });
    afterEach(async () => {
        await stopVoicePlayback();
        await flush();
        jest.useRealTimers();
    });

    it('surfaces the error at once and aborts the second request', async () => {
        const c = callReply();
        await flush();
        expect(mockFetchCalls).toHaveLength(2);
        const failedAt = Date.now();
        mockFetchCalls[0]!.fail(); // chunk 1 is left hanging
        await flush();
        // No fake time has passed: the error is out well inside a second.
        expect(c.errored()).toBeTruthy();
        expect(c.erroredAt()! - failedAt).toBeLessThan(1000);
        expect(mockFetchCalls[1]!.signal.aborted).toBe(true);
        expect(c.kept()).toBe(AUDIO_FAILED_UNHEARD_NOTE);
        // The hung request can never start audio later, even past its timeout.
        mockFetchCalls[1]!.release();
        jest.advanceTimersByTime(60_000);
        await flush();
        expect(mockSounds).toHaveLength(0);
        expect(c.chunkStarts).toEqual([]);
        // A failed first sentence owes no end-signal; a later stop adds none.
        await stopVoicePlayback();
        await flush();
        expect(c.ended).not.toHaveBeenCalled();
        expect(c.truncated).not.toHaveBeenCalled();
        c.unsub();
    });

    it('a second sentence that already loaded is unloaded, never played', async () => {
        const c = callReply();
        await flush();
        mockFetchCalls[1]!.release(); // chunk 1 is ready first
        await flush();
        expect(mockSounds).toHaveLength(1);
        mockFetchCalls[0]!.fail();
        await flush();
        expect(c.errored()).toBeTruthy();
        expect(mockSounds[0]!.playAsync).not.toHaveBeenCalled();
        expect(mockSounds[0]!.unloadAsync).toHaveBeenCalled();
        mockSounds[0]!.finish(); // a stray late status callback changes nothing
        await stopVoicePlayback();
        await flush();
        expect(c.chunkStarts).toEqual([]);
        expect(c.ended).not.toHaveBeenCalled();
        c.unsub();
    });

    it('the call recovers to listening, and the next turn plays normally with no stale chunk', async () => {
        // speakText's catch → scheduleReListen(RETRY_BACKOFF_MS = 800) →
        // beginListening, modelled here as the screen's state transitions.
        let state: 'speaking' | 'error' | 'listening' = 'speaking';
        const first = callReply();
        const recovered = first.speaking.then(() => {
            if (!first.errored()) return;
            state = 'error';
            setTimeout(() => { state = 'listening'; }, 800);
        });
        await flush();
        mockFetchCalls[0]!.fail();
        await flush();
        await recovered;
        expect(state).toBe('error');
        jest.advanceTimersByTime(800);
        expect(state).toBe('listening');
        first.unsub(); // speakText's catch clears the reply's end listener

        // Second turn: the user speaks again and Solon answers in full.
        const staleFetch = mockFetchCalls[1]!;
        mockFetchCalls.length = 0;
        const second = callReply();
        await flush();
        expect(mockFetchCalls).toHaveLength(2);
        staleFetch.release(); // the old request returning late must not play
        mockFetchCalls[0]!.release();
        await second.speaking;
        await flush();
        mockFetchCalls[1]!.release();
        await flush();
        expect(mockSounds).toHaveLength(2); // only this turn's two sentences
        mockSounds[0]!.finish();
        await flush();
        mockSounds[1]!.finish();
        await flush();
        expect(second.errored()).toBeNull();
        expect(second.chunkStarts).toEqual([0, 1]);
        expect(second.ended).toHaveBeenCalledTimes(1);
        expect(second.kept()).toBe(REPLY);
        // The failed turn saw no callbacks from either turn.
        expect(first.chunkStarts).toEqual([]);
        expect(first.ended).not.toHaveBeenCalled();
        expect(first.kept()).toBe(AUDIO_FAILED_UNHEARD_NOTE);
        second.unsub();
    });
});

// The same hold could hit a later sentence: chunk 2 fails while chunk 3 hangs.
// The truncation must be reported as soon as chunk 1 ends, not when chunk 3
// times out.
it('a cut-short reply is reported when the last good sentence ends, not after a hanging later request', async () => {
    // Long enough that the chunker (600-char chunks) gives a third chunk.
    const S3 = Array.from({ length: 25 }, () => 'That keeps your rent safe.').join(' ');
    const tracker = createHeardReplyTracker();
    let history: ChatTurn[] = [HISTORY[0]!, { role: 'model', parts: [{ text: `${REPLY} ${S3}` }] }];
    const ended = jest.fn();
    const unsub = subscribeVoicePlaybackEnd(() => { tracker.end(); ended(); });
    tracker.begin();
    const speaking = playVoiceTtsChunked(`${REPLY} ${S3}`, {
        keepRecordingMode: true,
        persona: 'solon',
        onChunkStart: (i, s) => tracker.onChunkStart(i, s),
        onChunkEnd: (i) => tracker.onChunkEnd(i),
        onTruncated: () => { history = tracker.cutShort(history, 'audio_failed'); },
    });
    await flush();
    expect(mockFetchCalls).toHaveLength(3);
    mockFetchCalls[0]!.release();
    await speaking;
    await flush();
    mockFetchCalls[1]!.fail(); // chunk 3 stays in flight
    await flush();
    mockSounds[0]!.finish();
    await flush();
    expect(history[1]!.parts[0]!.text).toBe(`${S1} ${AUDIO_FAILED_NOTE}`);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(mockFetchCalls[2]!.signal.aborted).toBe(true);
    mockFetchCalls[2]!.release();
    await flush();
    expect(mockSounds).toHaveLength(1);
    unsub();
});
