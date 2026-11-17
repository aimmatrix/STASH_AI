// Hardening D8 (OPS-10): a breaker per model provider. Five failures in a row and the provider is skipped at once for 60 s (the next
// provider, or the rules, answers); then one test call decides whether it is back.
import { beforeEach, describe, expect, it } from 'vitest';
import { BREAKER_FAILURES, BREAKER_OPEN_MS, breakerLlm } from '../src/brain/llmUsage';
import { chainLlm, createLlm } from '../src/brain/llm';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import type { LlmClient } from '../src/types';

beforeEach(() => { resetOpsCounts(); });

const CTX = {} as never;

function provider(answer: () => Promise<string | null>) {
  let calls = 0;
  const c: LlmClient = { classify: async () => null, reply: async () => { calls += 1; return answer(); } };
  return { c, calls: () => calls };
}

describe('D8 (OPS-10): the breaker', () => {
  it('a provider that keeps failing is skipped at once after five failures, and the next provider answers', async () => {
    expect(BREAKER_FAILURES).toBe(5);
    expect(BREAKER_OPEN_MS).toBe(60_000);
    let t = 0;
    const slow = provider(async () => { await new Promise((r) => setTimeout(r, 30)); return null; }); // a timeout, shortened
    const good = provider(async () => 'from the second provider');
    const lines: string[] = [];
    const llm = chainLlm([breakerLlm(slow.c, { name: 'openai', now: () => t, log: (l) => lines.push(l) }), breakerLlm(good.c, { name: 'gemini', now: () => t })]);
    for (let i = 0; i < 5; i++) expect(await llm.reply('x', CTX)).toBe('from the second provider');
    expect(slow.calls()).toBe(5);
    const started = Date.now();
    expect(await llm.reply('x', CTX)).toBe('from the second provider');
    expect(Date.now() - started).toBeLessThan(10);
    expect(slow.calls()).toBe(5); // not asked: skipped
    expect(opsCounts().modelBreakerSkips).toBe(1);
    expect(lines).toEqual(['model openai: 5 failures in a row, skipped for 60 s']);
  });

  it('after 60 s one test call goes through: an answer closes it, a failure opens it for another 60 s', async () => {
    let t = 0;
    let up = false;
    const p = provider(async () => (up ? 'back' : null));
    const lines: string[] = [];
    const llm = breakerLlm(p.c, { name: 'xai', now: () => t, log: (l) => lines.push(l) });
    for (let i = 0; i < 5; i++) await llm.reply('x', CTX);
    t = 59_999;
    expect(await llm.reply('x', CTX)).toBeNull();
    expect(p.calls()).toBe(5);
    t = 60_000;
    expect(await llm.reply('x', CTX)).toBeNull(); // the test call fails
    expect(p.calls()).toBe(6);
    t = 100_000;
    expect(await llm.reply('x', CTX)).toBeNull(); // open again until 120 s
    expect(p.calls()).toBe(6);
    t = 120_000;
    up = true;
    expect(await llm.reply('x', CTX)).toBe('back');
    expect(await llm.reply('x', CTX)).toBe('back');
    expect(p.calls()).toBe(8);
    expect(lines).toEqual([
      'model xai: 5 failures in a row, skipped for 60 s', 'model xai: 5 failures in a row, skipped for 60 s', 'model xai: answering again, breaker closed',
    ]);
  });

  it('an answer resets the count: failures must be in a row', async () => {
    let n = 0;
    const p = provider(async () => { n += 1; return n % 4 === 0 ? 'ok' : null; });
    const llm = breakerLlm(p.c, { now: () => 0 });
    for (let i = 0; i < 12; i++) await llm.reply('x', CTX);
    expect(p.calls()).toBe(12);
    expect(opsCounts().modelBreakerSkips).toBe(0);
  });

  it('a throw counts as a failure, and while one test call is out a second call is skipped, not sent', async () => {
    let t = 0;
    let release: (v: string) => void = () => {};
    let mode: 'throw' | 'hold' = 'throw';
    const p = provider(async () => { if (mode === 'throw') throw new Error('down'); return new Promise<string>((r) => { release = r; }); });
    const llm = breakerLlm(p.c, { now: () => t });
    for (let i = 0; i < 5; i++) await expect(llm.reply('x', CTX)).rejects.toThrow('down');
    t = 60_000;
    mode = 'hold';
    const probe = llm.reply('x', CTX);
    expect(await llm.reply('x', CTX)).toBeNull();
    release('ok');
    expect(await probe).toBe('ok');
    expect(p.calls()).toBe(6);
  });

  it('createLlm puts a breaker on each provider: a dead OpenAI key stops being called after five failures', async () => {
    let fetches = 0;
    const fetchImpl = (async () => { fetches += 1; return new Response('{"error":{"message":"bad key"}}', { status: 401 }); }) as unknown as typeof fetch;
    const llm = createLlm({ OPENAI_API_KEY: 'sk-test' }, fetchImpl, () => {})!;
    for (let i = 0; i < 5; i++) expect(await llm.structured!('Answer in JSON.', 'hello')).toBeNull();
    const before = fetches;
    expect(before).toBeGreaterThanOrEqual(5);
    expect(await llm.structured!('Answer in JSON.', 'hello')).toBeNull();
    expect(fetches).toBe(before);
  });
});
