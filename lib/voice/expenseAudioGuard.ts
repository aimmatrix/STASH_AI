/**
 * Expense dictation owns a native AVAudioSession. It must not start while an
 * existing Stash voice surface is still acquiring or using that shared session.
 * This deliberately tracks only in-app owners; it cannot detect another app's
 * audio session, which the native module handles with its activation retry.
 */
type AudioOwner = 'solon-call' | 'whisper-recording';

// Reference-counted: a double tap can mount two call screens, and the first
// unmount must not unlock dictation while the second still owns the mic.
const holds = new Map<AudioOwner, number>();
let playbackBusy: () => boolean = () => false;

function held(owner: AudioOwner): boolean {
    return (holds.get(owner) ?? 0) > 0;
}

// Playback registers its live state without making dictation import the TTS
// client (or introducing a cycle). Pending synthesis and stopping count too.
export function registerExpensePlaybackProbe(probe: () => boolean): void {
    playbackBusy = probe;
}

/** Level-triggered: for owners that recompute their whole state each time (whisper). */
export function setExpenseAudioActivity(owner: AudioOwner, active: boolean): void {
    holds.set(owner, active ? 1 : 0);
}

/**
 * Edge-triggered hold for owners with a lifetime (a mounted call screen).
 * Returns an idempotent release; the owner stays held until EVERY hold is released.
 */
export function acquireExpenseAudio(owner: AudioOwner): () => void {
    holds.set(owner, (holds.get(owner) ?? 0) + 1);
    let released = false;
    return () => {
        if (released) return;
        released = true;
        holds.set(owner, Math.max(0, (holds.get(owner) ?? 0) - 1));
    };
}

export function assertExpenseAudioAvailable(): void {
    if (held('solon-call')) {
        throw new Error('Finish your Solon call before starting expense dictation.');
    }
    if (held('whisper-recording')) {
        throw new Error('Finish your current voice recording before starting expense dictation.');
    }
    if (playbackBusy()) throw new Error('Wait for voice playback to finish before speaking an expense.');
}
