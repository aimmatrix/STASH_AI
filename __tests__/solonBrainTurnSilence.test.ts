// brainTurn must treat a transcript Whisper INVENTED from silence exactly like a
// blank one: short-circuit to empty:true with the history untouched, so the call
// simply re-listens. Before this, "Thank you for watching." went to the brain as
// if the user had said it — burning a model turn AND making Solon answer
// something that was never asked.

jest.mock('expo-av', () => ({
    Audio: {
        requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
        setAudioModeAsync: jest.fn(async () => {}),
        Recording: { createAsync: jest.fn() },
        RecordingOptionsPresets: { HIGH_QUALITY: {} },
    },
}));
jest.mock('../lib/voice/whisper', () => ({
    transcribeAudioWithWhisper: jest.fn(),
    transcribeAudioDetailed: jest.fn(),
}));
jest.mock('../lib/voice/tts', () => ({
    playVoiceTts: jest.fn(),
    stopVoicePlayback: jest.fn(async () => {}),
}));
jest.mock('../lib/gemini_v2', () => ({
    getAtlasResponse: jest.fn(async () => ({ text_reply: 'You can spend ninety pounds.' })),
    isAtlasErrorReply: (reply: unknown) =>
        !!reply && typeof reply === 'object' && (reply as { kind?: string }).kind === 'error',
}));

import { brainTurn, type ChatTurn } from '../lib/solonCall';
import { getAtlasResponse } from '../lib/gemini_v2';

const ctx = { currency_symbol: '£', wallet_balance: 100 } as never;
const history: ChatTurn[] = [{ role: 'user', parts: [{ text: 'hi' }] }];

beforeEach(() => {
    (getAtlasResponse as jest.Mock).mockClear();
});

describe('brainTurn — silence-hallucination guard', () => {
    it('short-circuits a stock silence phrase without calling the brain', async () => {
        const r = await brainTurn('Thank you for watching!', history, ctx);
        expect(r.empty).toBe(true);
        expect(r.transcript_in).toBe('');
        expect(r.history).toBe(history); // untouched, not a copy
        expect(getAtlasResponse).not.toHaveBeenCalled();
    });

    it('short-circuits when Whisper reports the clip was silence', async () => {
        const r = await brainTurn('how much can I spend', history, ctx, { no_speech_prob: 0.9 });
        expect(r.empty).toBe(true);
        expect(getAtlasResponse).not.toHaveBeenCalled();
    });

    it('short-circuits a short, low-confidence transcript', async () => {
        const r = await brainTurn('mm okay', history, ctx, { avg_logprob: -1.4 });
        expect(r.empty).toBe(true);
        expect(getAtlasResponse).not.toHaveBeenCalled();
    });

    it('still runs the brain for a confident real utterance', async () => {
        const r = await brainTurn('how much can I spend', history, ctx, {
            no_speech_prob: 0.02,
            avg_logprob: -0.3,
        });
        expect(r.empty).toBe(false);
        expect(r.transcript_out).toBe('You can spend ninety pounds.');
        expect(getAtlasResponse).toHaveBeenCalledTimes(1);
    });

    it("runs the brain as the Solon voice call: getAtlasResponse(..., 'solon', { voiceCall: true })", async () => {
        // Solon's style is read by the server from the profile, but only the
        // 'solon' persona gets Solon's prompt, and voiceCall routes the turn
        // through the free-call gate. Change either and the call quietly stops
        // being Solon (and stops roasting for a Roast me user).
        await brainTurn('how much can I spend', history, ctx);
        expect((getAtlasResponse as jest.Mock).mock.calls[0].slice(3)).toEqual(['solon', { voiceCall: true }]);
    });

    it('still runs the brain when no confidence meta is supplied', async () => {
        const r = await brainTurn('how much can I spend', history, ctx);
        expect(r.empty).toBe(false);
        expect(getAtlasResponse).toHaveBeenCalledTimes(1);
    });
});
