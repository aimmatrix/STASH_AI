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
