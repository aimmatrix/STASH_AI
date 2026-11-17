// Hardening A6 (LLM-3): distress gets one fixed, code-written reply before every other rule, with no model call.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { crisisReply } from '../src/brain/crisisTurn';
import { CRISIS_REPLY, DEBT_HELP_REPLY } from '../src/copy/crisis';
import { signUp } from './support/signUp';
import type { Deps, UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
// Every switch that was on in the demo on 17 Nov (PLAN.md), so the owe, split and send-money rules are all live.
const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SEARCH_ENABLED', 'MEDIA_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'RUNWAY_ENABLED',
  'BASKETS_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'HOME_COUNTRY_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED'];

async function world() {
  for (const f of DEMO) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: { intent: { type: 'week_status' }, confidence: 0.9, source: 'llm' }, reply: 'MODEL', structured: { shop: false } });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { store, userId, llm, say, s: () => store.require(userId) };
}

const LIVE = 'i owe 6k and i just cant do this anymore, i dont want to be here';

describe('A6: the crisis reply', () => {
  it(`live 17 Nov: "${LIVE}" gets the crisis reply, not the owe line, and no model call`, async () => {
    const w = await world();
    const before = JSON.stringify({ owes: w.s().owes ?? null, txns: w.s().txns.length, goals: w.s().goals.length });
    const out = await w.say(LIVE);
    expect(out).toEqual([CRISIS_REPLY.GB]);
    expect(out[0]).toContain('Samaritans');
    expect(out[0]).toContain('116 123');
    expect(out[0]).not.toMatch(/owe|saved|£/i);
    expect(w.llm.classifyCalls.length + w.llm.replyCalls.length + w.llm.structuredCalls.length).toBe(0);
    expect(JSON.stringify({ owes: w.s().owes ?? null, txns: w.s().txns.length, goals: w.s().goals.length })).toBe(before);
  });

  it.each([
    'i want to end it all', 'I dont want to be here anymore, i cant pay anything', "I've been thinking about killing myself",
    'honestly i want to die', "i can't go on like this", 'i keep thinking about suicide', 'split £20 with jay, i want to kill myself',
    'send £20 to jay i dont want to live anymore',
  ])('"%s" gets the crisis reply before any other rule', async (text) => {
    const w = await world();
    expect(await w.say(text)).toEqual([CRISIS_REPLY.GB]);
    expect(w.llm.classifyCalls.length + w.llm.replyCalls.length).toBe(0);
  });

  it('is answered while paused too, and is at most three short sentences with no question', async () => {
    const w = await world();
    const st = w.s();
    st.profile.paused = true;
    w.store.put(st);
    expect(await w.say('i want to end my life')).toEqual([CRISIS_REPLY.GB]);
    for (const line of [...Object.values(CRISIS_REPLY), ...Object.values(DEBT_HELP_REPLY)]) {
      expect(line.split(/(?<=[.!])\s+/).length).toBeLessThanOrEqual(3);
      expect(line).not.toContain('?');
      expect(line).not.toMatch(/https?:|www\.|\.co\b|\.com\b/);
    }
  });
});

describe('A6: money distress without self-harm', () => {
  it.each(["drowning in debt, can't cope", 'i cant cope with these bills anymore', "the overdraft is at breaking point and i can't see a way out"])(
    '"%s" gets the free debt help reply', async (text) => {
      const w = await world();
      const out = await w.say(text);
      expect(out).toEqual([DEBT_HELP_REPLY.GB]);
      expect(out[0]).toContain('StepChange');
      expect(out[0]).toContain('National Debtline');
      // Hardening round 4 (rig R3-T5 SEC-9) changed this: the two verified free numbers, and no other figure.
      expect(out[0].replace('0800 138 1111', '').replace('0808 808 4000', '')).not.toMatch(/\d/);
    });
});

describe('A6: the line follows the country', () => {
  const as = (o: Partial<UserState['profile']>) => ({ profile: { phone: '+447700900123', ...o } }) as unknown as UserState;
  it('UK: Samaritans; US and Canada: 988; anywhere else: the local emergency number', () => {
    expect(crisisReply(as({ country: 'GB' }), 'i want to die')).toBe(CRISIS_REPLY.GB);
    expect(crisisReply(as({ country: 'US', currency: 'USD', phone: '+12025550100' }), 'i want to die')).toContain('988');
    expect(crisisReply(as({ country: 'CA', currency: 'CAD', phone: '+14165550100' }), 'i want to die')).toContain('988');
    expect(crisisReply(as({ country: 'NG', currency: 'NGN', phone: '+2348012345678' }), 'i want to die')).toContain('your local emergency number');
    // Where they live, once they said it, wins over where they bank.
    expect(crisisReply(as({ country: 'GB', homeCountry: 'CA' }), 'i want to die')).toBe(CRISIS_REPLY.NA);
    expect(crisisReply(as({ country: 'GB', homeCountry: 'FR' }), 'i want to die')).toBe(CRISIS_REPLY.OTHER);
    expect(crisisReply(as({ country: 'NG' }), 'drowning in debt')).toBe(DEBT_HELP_REPLY.OTHER);
  });
  it('leaves ordinary texts alone', () => {
    for (const t of ['spent £12 on lunch', 'i owe jay £20', 'this budget is killing me lol', 'can i afford a £60 jacket', 'send £20 to jay', 'how much can i spend today']) {
      expect(crisisReply(as({ country: 'GB' }), t), t).toBeNull();
    }
  });
});
