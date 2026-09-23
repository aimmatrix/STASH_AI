// The Solon call's completion check. A finished question is sent after
// ENDPOINT_EARLY_CHECK_MS of silence instead of the full 2.2 s / 3 s thinking
// hold; anything else still gets the whole hold, and speech after a pause is
// stitched onto the first clip rather than dropped.

import {
    ENDPOINT_EARLY_CHECK_MS,
    ENDPOINT_EARLY_MIN_UTTERANCE_MS,
    ENDPOINT_HOLD_LONG_MS,
    ENDPOINT_HOLD_SHORT_MS,
    ENDPOINT_MIN_MS,
    combineEarlyTurn,
    earlyContinuationWindowMs,
    joinTranscripts,
    looksLikeCompleteQuestion,
    shouldCheckEarly,
    shouldEndpoint,
} from '../lib/voiceTurnLogic';
import { startEarlyTurn, type ContinuationCallbacks, type ClipTranscript } from '../lib/voice/earlyTurn';

describe('shouldCheckEarly', () => {
    const base = { elapsedMs: 3000, hadSpeech: true, utteranceLenMs: 1400 };
    it('fires after the early-check silence, well before the full hold', () => {
        expect(shouldCheckEarly({ ...base, msSinceLastSpeech: ENDPOINT_EARLY_CHECK_MS - 1 })).toBe(false);
        expect(shouldCheckEarly({ ...base, msSinceLastSpeech: ENDPOINT_EARLY_CHECK_MS })).toBe(true);
        expect(ENDPOINT_EARLY_CHECK_MS).toBeLessThan(ENDPOINT_HOLD_SHORT_MS);
        // The full hold itself is untouched.
        expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_EARLY_CHECK_MS })).toBe(false);
    });
    it('never before speech, before the floor, or on too little speech to judge', () => {
        expect(shouldCheckEarly({ ...base, hadSpeech: false, msSinceLastSpeech: 5000 })).toBe(false);
        expect(shouldCheckEarly({ ...base, elapsedMs: ENDPOINT_MIN_MS - 1, msSinceLastSpeech: 5000 })).toBe(false);
        expect(shouldCheckEarly({
            ...base, utteranceLenMs: ENDPOINT_EARLY_MIN_UTTERANCE_MS - 1, msSinceLastSpeech: 5000,
        })).toBe(false);
    });
    it('the early check plus the reopened window never exceeds the original hold', () => {
        expect(ENDPOINT_EARLY_CHECK_MS + earlyContinuationWindowMs(900)).toBe(ENDPOINT_HOLD_SHORT_MS);
        expect(ENDPOINT_EARLY_CHECK_MS + earlyContinuationWindowMs(4000)).toBe(ENDPOINT_HOLD_LONG_MS);
    });
});

describe('looksLikeCompleteQuestion', () => {
    it.each([
        'Can I afford new shoes?',
        'How much can I spend today?',
        'Can I afford a 25k jacket this weekend?',
        'Is it okay to buy data?',
        '¿Puedo comprar esto hoy?',
        'Bugün ne kadar harcayabilirim?',
        'Can I afford it?"',
    ])('complete: %s', (t) => expect(looksLikeCompleteQuestion(t)).toBe(true));

    it.each([
        ['statement', 'I spent 5,000 naira at Shoprite.'],
        ['cut mid-phrase', 'Can I afford the?'],
        ['dangling conjunction', 'Should I buy it or?'],
        ['dangling preposition', 'Can I spend money on?'],
        ['filler', 'Can I afford um?'],
        ['trailing ellipsis', 'Can I afford...?'],
        ['too short to judge', 'Really?'],
        ['two words', 'How much?'],
        ['empty', ''],
        ['null', null],
    ])('not complete (%s)', (_label, t) => expect(looksLikeCompleteQuestion(t as string | null)).toBe(false));
});

describe('joinTranscripts', () => {
    it('drops the full stop Whisper puts on a cut clip when the thought carries on', () => {
        expect(joinTranscripts('I want to buy a phone.', 'for my sister.')).toBe('I want to buy a phone for my sister.');
        expect(joinTranscripts('I spent', '5k at Shoprite.')).toBe('I spent 5k at Shoprite.');
    });
    it('keeps sentence punctuation when the second part is a new sentence', () => {
        expect(joinTranscripts('Can I afford shoes?', 'They are 25k.')).toBe('Can I afford shoes? They are 25k.');
    });
    it('handles empty halves', () => {
        expect(joinTranscripts('', 'Hello.')).toBe('Hello.');
        expect(joinTranscripts('Hello.', '  ')).toBe('Hello.');
    });
});

describe('combineEarlyTurn', () => {
    const ok = (text: string, meta: Partial<ClipTranscript> = {}) =>
        ({ ok: true as const, value: { text, no_speech_prob: 0.01, avg_logprob: -0.2, ...meta } });
    const fail = (msg = 'Transcription timed out. Trying again.') => ({ ok: false as const, error: new Error(msg) });

    it('first clip alone', () => {
        expect(combineEarlyTurn(ok('Can I afford it?'), null)).toEqual({
            kind: 'transcript', transcript: ok('Can I afford it?').value,
        });
    });
    it('both clips are stitched with no confidence meta', () => {
        expect(combineEarlyTurn(ok('I want a new phone.'), ok('for my sister.'))).toEqual({
            kind: 'transcript',
            transcript: { text: 'I want a new phone for my sister.', no_speech_prob: null, avg_logprob: null },
        });
    });
    it('a hallucinated or blank half is ignored', () => {
        expect(combineEarlyTurn(ok('Can I afford it?'), ok('Thank you for watching.'))).toMatchObject({
            kind: 'transcript', transcript: { text: 'Can I afford it?' },
        });
        expect(combineEarlyTurn(ok('...'), ok('How much is left?'))).toMatchObject({
            kind: 'transcript', transcript: { text: 'How much is left?' },
        });
    });
    it('nothing usable: an STT failure surfaces as an error, silence as empty', () => {
        expect(combineEarlyTurn(fail(), null)).toMatchObject({ kind: 'error' });
        expect(combineEarlyTurn(ok(''), fail())).toMatchObject({ kind: 'error' });
        expect(combineEarlyTurn(ok(''), null)).toEqual({ kind: 'empty' });
    });
    it('a failed half does not cost the good one', () => {
        expect(combineEarlyTurn(fail(), ok('Can I afford it?'))).toMatchObject({ kind: 'transcript' });
        expect(combineEarlyTurn(ok('Can I afford it?'), fail())).toMatchObject({ kind: 'transcript' });
    });
});

// ── The controller, with fake effects ────────────────────────────────────────

function deferred<T>() {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}
const flush = async () => { for (let i = 0; i < 10; i += 1) await new Promise((r) => setImmediate(r)); };

function harness() {
    const stt = new Map<string, ReturnType<typeof deferred<ClipTranscript>>>();
    let cont: ContinuationCallbacks | null = null;
    let windowMs = -1;
    const deps = {
        transcribe: jest.fn((uri: string) => {
            const d = deferred<ClipTranscript>();
            stt.set(uri, d);
            return d.promise;
        }),
        startContinuation: jest.fn((cb: ContinuationCallbacks, ms: number) => { cont = cb; windowMs = ms; }),
        cancelContinuation: jest.fn(async () => {}),
    };
    const turn = startEarlyTurn({ uri: 'A', durationMs: 2000, windowMs: 1000, deps });
    let outcome: unknown = undefined;
    void turn.result.then((r) => { outcome = r; });
    return {
        deps, turn,
        cont: () => cont!,
        windowMs: () => windowMs,
        stt: (uri: string) => stt.get(uri)!,
        outcome: () => outcome,
    };
}
const text = (t: string): ClipTranscript => ({ text: t, no_speech_prob: 0.01, avg_logprob: -0.2 });

describe('startEarlyTurn', () => {
    it('transcribes clip A and reopens the mic at once, for the given window', async () => {
        const h = harness();
        await flush();
        expect(h.deps.transcribe).toHaveBeenCalledWith('A', 2000);
        expect(h.deps.startContinuation).toHaveBeenCalledTimes(1);
        expect(h.windowMs()).toBe(1000);
    });

    it('FAST PATH: a complete question with no new speech is sent immediately', async () => {
        const h = harness();
        await flush();
        h.stt('A').resolve(text('Can I afford new shoes?'));
        await flush();
        expect(h.deps.cancelContinuation).toHaveBeenCalledTimes(1);
        expect(h.outcome()).toEqual({ kind: 'transcript', transcript: text('Can I afford new shoes?') });
    });

    it('a statement waits for the rest of the hold, then sends A', async () => {
        const h = harness();
        await flush();
        h.stt('A').resolve(text('I spent 5k at Shoprite.'));
        await flush();
        expect(h.outcome()).toBeUndefined();
        expect(h.deps.cancelContinuation).not.toHaveBeenCalled();
        h.cont().onNoSpeech();
        await flush();
        expect(h.outcome()).toEqual({ kind: 'transcript', transcript: text('I spent 5k at Shoprite.') });
    });

    it('speech after the pause is stitched on, even when A looked like a question', async () => {
        const h = harness();
        await flush();
        h.cont().onSpeechStart(); // user carried on before A came back
        h.stt('A').resolve(text('Can I afford new shoes?'));
        await flush();
        expect(h.outcome()).toBeUndefined(); // did NOT fire the fast path
        h.cont().onClip('B', 1500);
        await flush();
        expect(h.deps.transcribe).toHaveBeenCalledWith('B', 1500);
        h.stt('B').resolve(text('They are 25k.'));
        await flush();
        expect(h.outcome()).toEqual({
            kind: 'transcript',
            transcript: { text: 'Can I afford new shoes? They are 25k.', no_speech_prob: null, avg_logprob: null },
        });
    });

    it('a continuation clip without latched speech (Send tapped) is not transcribed', async () => {
        const h = harness();
        await flush();
        h.stt('A').resolve(text('I want a new phone.'));
        h.cont().onClip('B', 900);
        await flush();
        expect(h.deps.transcribe).toHaveBeenCalledTimes(1);
        expect(h.outcome()).toMatchObject({ kind: 'transcript', transcript: { text: 'I want a new phone.' } });
    });

    it('an A failure waits for the continuation, then surfaces as an error', async () => {
        const h = harness();
        await flush();
        h.stt('A').reject(new Error('Transcription timed out. Trying again.'));
        await flush();
        expect(h.outcome()).toBeUndefined();
        h.cont().onNoSpeech();
        await flush();
        expect(h.outcome()).toMatchObject({ kind: 'error' });
    });

    it('a continuation that cannot start decides on A alone', async () => {
        const h = harness();
        await flush();
        h.cont().onError(new Error('Recording already in progress'));
        h.stt('A').resolve(text('I spent 5k.'));
        await flush();
        expect(h.deps.cancelContinuation).toHaveBeenCalled();
        expect(h.outcome()).toMatchObject({ kind: 'transcript', transcript: { text: 'I spent 5k.' } });
    });

    it('abandon (mute / background / hang-up) resolves once and nothing follows', async () => {
        const h = harness();
        await flush();
        h.turn.abandon();
        await flush();
        expect(h.outcome()).toEqual({ kind: 'abandoned' });
        h.stt('A').resolve(text('Can I afford new shoes?'));
        h.cont().onNoSpeech();
        await flush();
        expect(h.outcome()).toEqual({ kind: 'abandoned' });
        expect(h.deps.cancelContinuation).not.toHaveBeenCalled();
    });

    it('decides exactly once when callbacks race', async () => {
        const h = harness();
        await flush();
        h.stt('A').resolve(text('Can I afford new shoes?'));
        h.cont().onNoSpeech();
        h.cont().onClip('B', 800);
        await flush();
        expect(h.outcome()).toMatchObject({ kind: 'transcript', transcript: { text: 'Can I afford new shoes?' } });
        expect(h.deps.transcribe).toHaveBeenCalledTimes(1);
    });
});
