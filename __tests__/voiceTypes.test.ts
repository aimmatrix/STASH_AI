jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store[k] = v;
      }),
      removeItem: jest.fn(async (k: string) => {
        delete store[k];
      }),
    },
  };
});

import {
  VOICE_PRO_STT_MS_PER_DAY,
  VOICE_PRO_TTS_CHARS_PER_DAY,
  localCalendarDateKey,
  parseStoredInt,
} from '../lib/voice/types';

describe('localCalendarDateKey', () => {
  it('uses local Y-M-D', () => {
    const d = new Date(2026, 4, 10); // May 10 2026 local
    expect(localCalendarDateKey(d)).toBe('2026-05-10');
  });
});

describe('parseStoredInt', () => {
  it('accepts non-negative integers', () => {
    expect(parseStoredInt('0')).toBe(0);
    expect(parseStoredInt('42')).toBe(42);
  });
  it('rejects invalid strings', () => {
    expect(parseStoredInt(null)).toBe(0);
    expect(parseStoredInt('x')).toBe(0);
    expect(parseStoredInt('-3')).toBe(0);
  });
});

describe('voice quotas', () => {
  it('uses expected Pro defaults', () => {
    expect(VOICE_PRO_STT_MS_PER_DAY).toBe(45 * 60 * 1000);
    expect(VOICE_PRO_TTS_CHARS_PER_DAY).toBe(25_000);
  });
});

describe('sttTimeoutMs — transcription deadline scales with the clip', () => {
  const { sttTimeoutMs, VOICE_STT_TIMEOUT_BASE_MS, VOICE_STT_TIMEOUT_MAX_MS } = jest.requireActual('../lib/voice/types');
  it('keeps the historic 30s floor for tiny clips', () => {
    expect(sttTimeoutMs(0)).toBe(VOICE_STT_TIMEOUT_BASE_MS);
    expect(sttTimeoutMs(2_000)).toBe(VOICE_STT_TIMEOUT_BASE_MS + 1_000);
  });
  it('REGRESSION: a 3-minute clip (the recording cap) gets far more than 30s', () => {
    expect(sttTimeoutMs(180_000)).toBe(VOICE_STT_TIMEOUT_MAX_MS);
    expect(sttTimeoutMs(45_000)).toBe(52_500);
  });
  it('is bounded and tolerant of garbage', () => {
    expect(sttTimeoutMs(60 * 60 * 1000)).toBe(VOICE_STT_TIMEOUT_MAX_MS);
    expect(sttTimeoutMs(-5)).toBe(VOICE_STT_TIMEOUT_BASE_MS);
    expect(sttTimeoutMs(Number.NaN)).toBe(VOICE_STT_TIMEOUT_BASE_MS);
  });
});
