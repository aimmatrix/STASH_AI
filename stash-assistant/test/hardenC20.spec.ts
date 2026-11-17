// Hardening C20 (rig T3 HOME-3): "I live in Narnia" is answered by rule; the model never acknowledges a country.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeLlm } from '../src/brain/llm';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

describe('C20', () => {
  it.each([[['HOME_COUNTRY_ENABLED'], /^I haven't changed where you live\./], [[], /^I haven't changed where you live\./]])('switches %j', async (switches, line) => {
    const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' }, reply: 'Got it, Narnia it is. What else?' });
    const w = await chat({ switches: [...switches, 'OPEN_CHAT_ENABLED'], llm });
    const country = w.s().profile.country;
    const out = await w.say('I live in Narnia');
    expect(out).toEqual([expect.stringMatching(line)]);
    expect(w.s().profile.country).toBe(country);
    expect(llm.replyCalls).toHaveLength(0);
  });
  it('a country it knows still works', async () => {
    const w = await chat({ switches: ['HOME_COUNTRY_ENABLED'] });
    expect((await w.say('I live in Canada'))[0]).toMatch(/^Got it, you live in Canada/);
  });
});
