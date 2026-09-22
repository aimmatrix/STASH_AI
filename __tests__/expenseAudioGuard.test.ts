import { acquireExpenseAudio, assertExpenseAudioAvailable, registerExpensePlaybackProbe, setExpenseAudioActivity } from '../lib/voice/expenseAudioGuard';

afterEach(() => {
    setExpenseAudioActivity('solon-call', false);
    setExpenseAudioActivity('whisper-recording', false);
    registerExpensePlaybackProbe(() => false);
});

describe('expense dictation audio guard', () => {
    it('blocks pending or playing standalone TTS until its probe reports completion', () => {
        let busy = true;
        registerExpensePlaybackProbe(() => busy);
        expect(() => assertExpenseAudioAvailable()).toThrow('Wait for voice playback');
        busy = false;
        expect(() => assertExpenseAudioAvailable()).not.toThrow();
    });
    it('allows dictation when no Stash voice surface owns audio', () => {
        expect(() => assertExpenseAudioAvailable()).not.toThrow();
    });

    it.each([
        ['solon-call', 'Finish your Solon call'],
        ['whisper-recording', 'Finish your current voice recording'],
    ] as const)('blocks dictation while %s owns or is acquiring audio', (owner, message) => {
        setExpenseAudioActivity(owner, true);
        expect(() => assertExpenseAudioAvailable()).toThrow(message);
    });

    it('REGRESSION: two mounted call screens keep dictation blocked until BOTH release', () => {
        const releaseA = acquireExpenseAudio('solon-call');
        const releaseB = acquireExpenseAudio('solon-call');
        releaseA();
        expect(() => assertExpenseAudioAvailable()).toThrow('Finish your Solon call');
        releaseB();
        expect(() => assertExpenseAudioAvailable()).not.toThrow();
    });

    it('a release is idempotent — a double release cannot unlock a sibling hold', () => {
        const releaseA = acquireExpenseAudio('solon-call');
        acquireExpenseAudio('solon-call');
        releaseA(); releaseA();
        expect(() => assertExpenseAudioAvailable()).toThrow('Finish your Solon call');
    });
});
