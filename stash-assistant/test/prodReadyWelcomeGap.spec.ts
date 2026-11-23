// Production readiness, Builder F (R5-2, C's follow-up): the waitlist welcome broadcast spaces its iMessages by the same
// LOOPMESSAGE_COLD_GAP_MS setting as every other cold iMessage (transport/index.ts coldGapMs), not by the fixed two minutes.
import { describe, expect, it, vi } from 'vitest';

const gaps: number[] = [];
vi.mock('../src/transport/loopmessage', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/transport/loopmessage')>();
  return { ...real, createPacer: (gapMs: number, o?: Parameters<typeof real.createPacer>[1]) => { gaps.push(gapMs); return real.createPacer(gapMs, o); } };
});

const { runWelcome } = await import('../src/waitlist/holding');
const { createStore } = await import('../src/store/store');
const { createClock } = await import('../src/clock');
const { IMESSAGE_COLD_GAP_MS } = await import('../src/transport');

describe('R5-2: runWelcome honours LOOPMESSAGE_COLD_GAP_MS', () => {
  it('the setting when given, the default two minutes when not', async () => {
    const run = (env: Record<string, string>) => runWelcome({ buyers: [], store: createStore(), clock: createClock('2026-11-09T12:00:00Z'), env, send: false });
    gaps.length = 0;
    await run({ LOOPMESSAGE_COLD_GAP_MS: '30000' });
    await run({});
    expect(gaps).toEqual([30_000, IMESSAGE_COLD_GAP_MS]);
  });
});
