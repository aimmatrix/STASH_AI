// lib/voice/earlyTurn.ts
// The Solon call's completion check, as a small controller with its effects
// injected (no expo / supabase imports) so every interleaving is unit-tested.
// The rules live in lib/voiceTurnLogic.ts (shouldCheckEarly and friends).
//
// Timeline once the early check fires on clip A:
//   1. A is transcribed; at the same moment the mic reopens (the continuation)
//      for the rest of the original hold.
//   2. A reads as a complete question AND the user has not started talking
//      again → stop the continuation, the turn is A. (The fast path.)
//   3. Otherwise the continuation decides: silence for the rest of the hold →
//      the turn is A; more speech → it is transcribed and stitched onto A.
// `abandon()` (mute, backgrounding, hang-up) drops the turn: nothing resolves
// into the brain afterwards.

import {
    combineEarlyTurn,
    isBlankTranscript,
    looksLikeCompleteQuestion,
    looksLikeSilenceHallucination,
    type EarlyClipStt,
    type EarlyTurnOutcome,
    type WhisperConfidenceMeta,
} from '../voiceTurnLogic';

export type ClipTranscript = { text: string } & WhisperConfidenceMeta;

export interface ContinuationCallbacks {
    /** Speech latched on the reopened mic. */
    onSpeechStart(): void;
    /** The continuation ended after speech (normal endpoint or Send). */
    onClip(uri: string, durationMs: number): void;
    /** The rest of the hold passed with no speech. */
    onNoSpeech(): void;
    onError(err: unknown): void;
}

export interface EarlyTurnDeps {
    transcribe(uri: string, durationMs: number): Promise<ClipTranscript>;
    /** Reopen the mic for up to `windowMs` of silence. */
    startContinuation(callbacks: ContinuationCallbacks, windowMs: number): void;
    /** Stop the reopened mic without delivering its callbacks. */
    cancelContinuation(): Promise<void>;
}

export type EarlyTurnResult = EarlyTurnOutcome | { kind: 'abandoned' };

export interface EarlyTurn {
    readonly result: Promise<EarlyTurnResult>;
    abandon(): void;
}

function toStt(p: Promise<ClipTranscript>): Promise<EarlyClipStt> {
    return p.then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
    );
}

export function startEarlyTurn(args: {
    uri: string;
    durationMs: number;
    windowMs: number;
    deps: EarlyTurnDeps;
}): EarlyTurn {
    const { deps } = args;
    let settled = false;
    let abandoned = false;
    let continuationSpoke = false;
    let resolveResult!: (r: EarlyTurnResult) => void;
    const result = new Promise<EarlyTurnResult>((resolve) => { resolveResult = resolve; });

    const first = toStt(Promise.resolve().then(() => deps.transcribe(args.uri, args.durationMs)));

    const finish = async (secondClip: { uri: string; durationMs: number } | null, stopMic: boolean) => {
        if (settled) return;
        settled = true;
        if (stopMic) await deps.cancelContinuation().catch(() => {});
        const a = await first;
        // Only transcribe the continuation if the gate heard speech in it: a
        // clip of silence (Send tapped, or the cap) is where Whisper invents text.
        const b = secondClip && continuationSpoke
            ? await toStt(Promise.resolve().then(() => deps.transcribe(secondClip.uri, secondClip.durationMs)))
            : null;
        if (abandoned) return;
        resolveResult(combineEarlyTurn(a, b));
    };

    deps.startContinuation({
        onSpeechStart: () => { continuationSpoke = true; },
        onClip: (uri, durationMs) => { void finish({ uri, durationMs }, false); },
        onNoSpeech: () => { void finish(null, false); },
        // A continuation that could not start (recorder busy, interruption) must
        // not cost the words already captured: decide on the first clip alone.
        onError: () => { void finish(null, true); },
    }, args.windowMs);

    void first.then((a) => {
        if (settled || abandoned || continuationSpoke) return;
        if (!a.ok) return; // let the continuation window decide; the error surfaces then
        const text = a.value.text;
        if (isBlankTranscript(text) || looksLikeSilenceHallucination(text, a.value)) return;
        if (looksLikeCompleteQuestion(text)) void finish(null, true);
    });

    return {
        result,
        abandon: () => {
            if (abandoned) return;
            abandoned = true;
            settled = true;
            resolveResult({ kind: 'abandoned' });
        },
    };
}
