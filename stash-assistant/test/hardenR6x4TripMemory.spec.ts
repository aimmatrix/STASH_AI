// Hardening round 6 X item 4 (rig R5-T3 MEM-1): "I'm going to Dubai in March", then "what do you remember" answered "Nothing yet". A trip
// or plan stated with a time is saved by rule (never by the model) as something Stash remembers, and listed. Nothing more.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { captureMemories, type MemoryItem } from '../src/brain/memory';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const NOW = new Date('2026-11-10T12:00:00Z');
const saved = (text: string): string[] => {
  const mem: MemoryItem[] = [];
  captureMemories(mem, text, '2026-11-10', NOW);
  return mem.map((m) => m.label);
};

describe('round 6 X item 4: a trip or plan with a time is remembered', () => {
  it.each([
    ["I'm going to Dubai in March", 'Going to Dubai in March'],
    ["im going to dubai in march", 'Going to Dubai in March'],
    ["We're flying to New York next month", 'Going to New York next month'],
    ["off to spain in the summer", 'Going to Spain in the summer'],
    ['my wedding is in June', 'Wedding in June'],
    ["I'm moving house in May", 'Moving house in May'],
    ["we're getting married next year", 'Getting married next year'],
  ])('"%s" -> %s', (text, label) => {
    expect(saved(text)).toEqual([label]);
  });

  it.each([
    "I'm going to buy a car next month",
    "I'm going to be skint in March",
    "I'm going to the gym next week",
    'are you going to Dubai in March?',
    "I'm not going to Dubai in March anymore",
    "I went to Dubai in March",
    "my sister is going to Dubai in March",
    "I'm going to Dubai",
    "I'm going to save £50 next month",
  ])('"%s" saves nothing', (text) => {
    expect(saved(text)).toEqual([]);
  });

  it('a second date for the same trip replaces the first', () => {
    const mem: MemoryItem[] = [];
    captureMemories(mem, "I'm going to Dubai in March", '2026-11-10', NOW);
    captureMemories(mem, "I'm going to Dubai in April", '2026-11-10', NOW);
    expect(mem.map((m) => m.label)).toEqual(['Going to Dubai in April']);
  });

  it.each([true, false])('in the chat (knowledge %s, model on): the trip is listed by "what do you remember", and forgotten on request', async (knowledge) => {
    vi.stubEnv('OPEN_CHAT_ENABLED', '1');
    vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
    vi.stubEnv('BASKETS_ENABLED', knowledge ? '1' : '');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' }, reply: 'Nice one. Anything money-wise for the Dubai trip?' });
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    refresh(st, clock.now());
    store.put(st);
    clock.set(londonAt('2026-11-10', '12:00').toISOString());
    const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n');
    await say("I'm going to Dubai in March");
    const list = await say('what do you remember');
    expect(list).toContain('Going to Dubai in March');
    expect(list).not.toMatch(/Nothing yet/);
    await say('forget dubai');
    expect(await say('what do you remember')).not.toContain('Dubai');
  });
});
