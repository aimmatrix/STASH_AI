// Hardening C11 (UX-18): with searching switched off, a shopping request says "yet", never "try again later", and logs nothing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

describe('C11', () => {
  it('"find me cheap trainers under £50" with search off', async () => {
    const w = await chat();
    const n = w.s().txns.length;
    const out = await w.say('find me cheap trainers under £50');
    expect(out).toEqual(["I can't search shops yet, so I haven't logged that as spending."]);
    expect(w.s().txns.length).toBe(n);
  });
});
