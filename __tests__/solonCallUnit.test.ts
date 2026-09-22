// Unit tests for the native-coupled half of lib/solonCall.ts:
//   • P3 — recorder generation guard (a stale tick from a superseded listen is
//          ignored; starting a new listen disposes the previous recorder).
//   • P4 — wall-clock backstop finalizes even when metering ticks never arrive.
//   • P10 — runVoiceTurn split into transcribeTurn + brainTurn (brain can retry
//           on the SAME transcript without a second STT call/commit).
//
// expo-av and the sibling I/O modules are mocked so this runs in node.

const recorders: any[] = [];
(globalThis as any).__fakeRecorders = recorders;

jest.mock('expo-av', () => ({
  Audio: {
    RecordingOptionsPresets: { HIGH_QUALITY: {} },
    requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
    setAudioModeAsync: jest.fn(async () => {}),
    Recording: {
      createAsync: jest.fn(async (_preset: any, cb: any) => {
        const rec = {
          cb,
          getURI: () => 'file://clip.m4a',
          stopAndUnloadAsync: jest.fn(async () => {}),
        };
        (globalThis as any).__fakeRecorders.push(rec);
        return { recording: rec };
      }),
    },
  },
}));

jest.mock('../lib/voice/whisper', () => {
  // solonCall's transcribeTurn now goes through transcribeAudioDetailed (it needs
  // Whisper's no_speech_prob / avg_logprob for the silence-hallucination filter).
  // Delegate so the existing transcribeAudioWithWhisper call-count assertions and
  // per-test mockResolvedValue overrides keep working unchanged.
  const transcribeAudioWithWhisper = jest.fn(async () => 'how much can I spend');
  return {
    transcribeAudioWithWhisper,
    transcribeAudioDetailed: jest.fn(async (...args: unknown[]) => ({
      text: await (transcribeAudioWithWhisper as unknown as (...a: unknown[]) => Promise<string>)(...args),
      no_speech_prob: null,
      avg_logprob: null,
    })),
  };
});
jest.mock('../lib/gemini_v2', () => ({
  getAtlasResponse: jest.fn(async () => ({ text_reply: 'You can spend ninety pounds.' })),
  isAtlasErrorReply: (reply: any) => !!reply && 'kind' in reply && reply.kind === 'error',
}));
jest.mock('../lib/voice/tts', () => ({
  playVoiceTts: jest.fn(),
  stopVoicePlayback: jest.fn(async () => {}),
}));

import {
  startListening,
  cancelListening,
  transcribeTurn,
  brainTurn,
  runVoiceTurn,
} from '../lib/solonCall';
import { transcribeAudioWithWhisper } from '../lib/voice/whisper';
import { getAtlasResponse } from '../lib/gemini_v2';

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const ctx = { currency_symbol: '£', wallet_balance: 100 } as any;

beforeEach(() => {
  recorders.length = 0;
  (transcribeAudioWithWhisper as jest.Mock).mockClear().mockResolvedValue('how much can I spend');
  (getAtlasResponse as jest.Mock).mockClear().mockResolvedValue({ text_reply: 'You can spend ninety pounds.' });
});

describe('P3 — recorder generation isolation', () => {
  afterEach(async () => { await cancelListening(); });

  it('ignores metering ticks from a listen that was superseded by a newer one', async () => {
    const aLevel = jest.fn();
    await startListening({ onSilence: jest.fn(), onNoSpeech: jest.fn(), onError: jest.fn(), onLevel: aLevel });
    const recA = recorders[0];

    // A fresh tick on the current recorder is delivered.
    recA.cb({ isRecording: true, metering: -20 });
    expect(aLevel).toHaveBeenCalledTimes(1);

    // Start a NEW listen → bumps the generation and disposes recA.
    await startListening({ onSilence: jest.fn(), onNoSpeech: jest.fn(), onError: jest.fn(), onLevel: jest.fn() });
    expect(recA.stopAndUnloadAsync).toHaveBeenCalled(); // previous recorder torn down

    // A now-STALE tick on recA must be ignored (guarded by the generation check).
    aLevel.mockClear();
    recA.cb({ isRecording: true, metering: -10 });
    expect(aLevel).not.toHaveBeenCalled();
  });
});

describe('P4 — wall-clock finalize backstop', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.runOnlyPendingTimers(); jest.useRealTimers(); });

  it('keeps recording a continuous explanation beyond the old 45-second cap', async () => {
    const onSilence = jest.fn();
    const onNoSpeech = jest.fn();
    await startListening({ onSilence, onNoSpeech, onError: jest.fn() });
    for (let i = 0; i < 400; i++) {
      jest.advanceTimersByTime(150);
      recorders[0].cb({ isRecording: true, metering: -30 });
    }
    await flush();
    expect(onSilence).not.toHaveBeenCalled();
    expect(onNoSpeech).not.toHaveBeenCalled();
    await cancelListening();
  });

  it('finalizes (no-speech) even when no metering tick ever arrives', async () => {
    const onSilence = jest.fn();
    const onNoSpeech = jest.fn();
    await startListening({ onSilence, onNoSpeech, onError: jest.fn() });

    // No ticks delivered at all. Pre-fix this hung in "listening" forever.
    jest.advanceTimersByTime(11_001); // no-speech timeout + 1s backstop margin
    await flush();

    expect(onNoSpeech).toHaveBeenCalledTimes(1);
    expect(onSilence).not.toHaveBeenCalled();
  });
});

describe('live microphone feedback', () => {
  afterEach(async () => { await cancelListening(); });

  it('reports speech only after the sustained-speech gate latches', async () => {
    const onSpeechStart = jest.fn();
    await startListening({
      onSilence: jest.fn(),
      onNoSpeech: jest.fn(),
      onError: jest.fn(),
      onSpeechStart,
    });
    const rec = recorders[0];

    rec.cb({ isRecording: true, metering: -30 });
    expect(onSpeechStart).not.toHaveBeenCalled();
    rec.cb({ isRecording: true, metering: -30 });
    expect(onSpeechStart).toHaveBeenCalledTimes(1);
    rec.cb({ isRecording: true, metering: -30 });
    expect(onSpeechStart).toHaveBeenCalledTimes(1);
  });
});

describe('P10 — transcribeTurn / brainTurn split', () => {
  it('runVoiceTurn composes transcribe + brain', async () => {
    const r = await runVoiceTurn('file://clip.m4a', 1200, [], ctx);
    expect(r.empty).toBe(false);
    expect(r.transcript_in).toBe('how much can I spend');
    expect(r.transcript_out).toBe('You can spend ninety pounds.');
    expect(transcribeAudioWithWhisper).toHaveBeenCalledTimes(1);
  });

  it('a brain retry reuses the transcript — STT is NOT called again', async () => {
    const transcript = await transcribeTurn('file://clip.m4a', 1200);
    expect(transcribeAudioWithWhisper).toHaveBeenCalledTimes(1);

    // First brain attempt fails transiently…
    (getAtlasResponse as jest.Mock).mockRejectedValueOnce(new Error('RATE_LIMIT'));
    await expect(brainTurn(transcript, [], ctx)).rejects.toThrow('RATE_LIMIT');

    // …retry with the SAME transcript succeeds, with no second transcription.
    const r = await brainTurn(transcript, [], ctx);
    expect(r.transcript_out).toBe('You can spend ninety pounds.');
    expect(transcribeAudioWithWhisper).toHaveBeenCalledTimes(1);
  });

  it('blank transcript short-circuits to empty without calling the brain', async () => {
    const r = await brainTurn('   ...  ', [], ctx);
    expect(r.empty).toBe(true);
    expect(getAtlasResponse).not.toHaveBeenCalled();
  });

  it('a swallowed brain fallback sentence is re-thrown as its sentinel', async () => {
    (getAtlasResponse as jest.Mock).mockResolvedValueOnce({
      text_reply: 'Your session has expired. Please sign out and sign back in.',
    });
    await expect(brainTurn('hi there', [], ctx)).rejects.toThrow('AUTH_ERROR');
  });
});
