// Hardening phase C: a signed-up person ('sam' unless named) with set-up questions answered (or kept), and a say() that returns the
// texts Stash sent. Shared by the hardenC*.spec.ts files.
import { vi } from 'vitest';
import { createStore } from '../../src/store/store';
import { createClock, londonAt } from '../../src/clock';
import { createRecordingSender } from '../../src/transport/outbox';
import { FakeLlm } from '../../src/brain/llm';
import { handleInbound } from '../../src/brain/router';
import { refresh } from '../../src/brain/context';
import { signUp } from './signUp';
import type { Deps, LlmClient } from '../../src/types';

export const DEMO_SWITCHES = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SEARCH_ENABLED', 'MEDIA_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED',
  'RUNWAY_ENABLED', 'BASKETS_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'HOME_COUNTRY_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED'];

export async function chat(o: { persona?: string; keepQuestions?: boolean; env?: Record<string, string>; switches?: string[]; llm?: LlmClient | null } = {}) {
  vi.unstubAllEnvs();
  for (const f of o.switches ?? []) vi.stubEnv(f, '1');
  for (const [k, v] of Object.entries(o.env ?? {})) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = o.llm === undefined ? new FakeLlm({ classify: null, reply: null, structured: null }) : o.llm;
  const logs: string[] = [];
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: (l) => logs.push(l) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: (o.persona ?? 'sam') as never, consent: true });
  const st = store.require(userId);
  if (!o.keepQuestions) for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { store, clock, llm, logs, deps, userId, say, s: () => store.require(userId) };
}
