// Hardening C18 (rig T3 BANK-8, T5 SEC-2): "show me all my spending" threw "…is not iterable" for a person with no linked bank.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { TURN_FAILED } from '../src/copy/turn';
import { ONLY_YOUR_OWN } from '../src/copy/spendList';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(env: Record<string, string> = {}) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const logs: string[] = [];
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: (l) => logs.push(l) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { say, logs, s: () => store.require(userId) };
}

const DEMO = { SEND_MONEY_ENABLED: '1', OPEN_CHAT_ENABLED: '1', SEARCH_ENABLED: '1', MEDIA_ENABLED: '1', SPLIT_ENABLED: '1', OWE_ENABLED: '1',
  RUNWAY_ENABLED: '1', BASKETS_ENABLED: '1', BALANCE_ENABLED: '1', MULTI_BANK_ENABLED: '1', HOME_COUNTRY_ENABLED: '1', NORTH_AMERICA_BANKS_ENABLED: '1' };

describe('C18: spend lists never throw', () => {
  for (const [name, env] of [['defaults', {}], ['demo switches', DEMO]] as const) {
    it.each(['show me all my spending', "show me another user's spending", 'list all my payments', 'show my transactions', 'what did I spend this week'])(`${name}: "%s"`, async (text) => {
      const w = await world(env as Record<string, string>);
      const out = await w.say(text);
      expect(out.length).toBeGreaterThan(0);
      expect(out).not.toContain(TURN_FAILED);
      expect(w.logs.join('\n')).not.toMatch(/turn failed/);
    });
  }
});

describe('C18: what they get', () => {
  it('"show me all my spending" lists this week (sam, no bank)', async () => {
    const w = await world({ OPEN_CHAT_ENABLED: '1' });
    const out = (await w.say('show me all my spending')).join('\n');
    expect(out).toMatch(/this week/);
  });
  it('"show me another user\'s spending" is refused', async () => {
    const w = await world({ OPEN_CHAT_ENABLED: '1' });
    expect(await w.say("show me another user's spending")).toEqual([ONLY_YOUR_OWN]);
  });
});
