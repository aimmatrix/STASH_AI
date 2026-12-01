// Live iMessage test, 1 Dec 2026 (owner: "make the assistant smarter, recognise what's going on in the conversation"). Each block is a
// miss seen live on the demo, through the real router.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { explainsTheWeek, HOW_ARE_YOU } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { recapReply } from '../src/brain/replyStyle';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'CORE_THREE_ENABLED',
  'CONVO_TOPIC_ENABLED', 'DATA_VIEW_ENABLED', 'REQUESTS_ENABLED', 'GROUP_REQUEST_ENABLED'];

async function sam() {
  for (const f of DEMO) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => {
    clock.set(new Date(clock.now().getTime() + 20_000).toISOString());
    return (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  };
  return { say, s: () => store.require(userId) };
}

describe('a new amount at an open split read-back changes it', () => {
  it.each(['wait sorry it was £75', 'make it £75', 'actually it was £75', 'yes but make it £75', 'no it was £75', 'nah, £75 instead', 'yes but £75'])('"%s"', async (text) => {
    const w = await sam();
    expect(await w.say('split £60 dinner with jay')).toEqual(['Split £60 for dinner: £30 each for you and Jay. Shall I save it?']);
    const splitsBefore = (w.s().splits ?? []).length;
    expect(await w.say(text)).toEqual(['Split £75 for dinner: £37.50 each for you and Jay. Shall I save it?']);
    expect((w.s().splits ?? []).length).toBe(splitsBefore);
    expect(w.s().flow?.type).toBe('split');
    // ...and "cancel that" then closes it, never asks it again.
    expect(await w.say('cancel that')).toEqual(["OK, I haven't split it. Nothing's saved."]);
    expect(w.s().flow).toBeUndefined();
  });

  it('the yes saves the new amount', async () => {
    const w = await sam();
    await w.say('split £60 dinner with jay');
    await w.say('make it £75');
    const out = await w.say('yes');
    expect(out.join('\n')).toMatch(/Dinner, £37\.50\. Pay me here/);
  });

  it('an owe of one person\'s whole amount becomes the new amount', async () => {
    const w = await sam();
    await w.say('jay owes me £20 for petrol');
    expect(await w.say('actually it was £25')).toEqual(['Jay owes you £25 for petrol. Shall I save it?']);
  });
});

describe('a new amount straight after a request or group link changes that link', () => {
  async function withDetails() {
    const w = await sam();
    await w.say('Add my pay back details');
    await w.say('Account name is Sam Rivers 121342 and 12463857');
    await w.say('yes');
    return w;
  }
  it('request: "make it £30"', async () => {
    const w = await withDetails();
    await w.say('request £20 from jay');
    const token = w.s().requests!.at(-1)!.token;
    const out = await w.say('make it £30');
    expect(out[0]).toMatch(/^Changed it\. Here's your £30 request:\n.*\/r\//);
    expect(out[0]).toContain(token);
    expect(w.s().requests!.at(-1)!.amountMinor).toBe(3000);
  });
  it('group link: "actually make it £6 each"', async () => {
    const w = await withDetails();
    await w.say('request £5 each for football');
    const out = await w.say('actually make it £6 each');
    expect(out[0]).toMatch(/^Changed it\. Here's your £6 each link for football:/);
  });
  it('not after something else was said in between', async () => {
    const w = await withDetails();
    await w.say('request £20 from jay');
    await w.say('whats my balance');
    await w.say('make it £30');
    expect(w.s().requests!.at(-1)!.amountMinor).toBe(2000);
  });
});

describe('small talk and loose ends', () => {
  it.each(['how are you doing today', 'how are you', 'hey stash how r u', 'you alright?', 'whats up'])('"%s" is answered like a person', async (text) => {
    const w = await sam();
    expect(await w.say(text)).toEqual(['All good here, Sam, thanks for asking 😊 Anything I can help with today?']);
  });
  it('asked twice, never the same words twice', async () => {
    const w = await sam();
    await w.say('how are you');
    expect(await w.say('how are you')).toEqual(['Still good 😊 What can I do for you?']);
  });
  it('"how\'s it going" stays the week (owner\'s earlier reading)', () => {
    expect(HOW_ARE_YOU.test("how's it going")).toBe(false);
  });
  it('a bare "cancel" with nothing open, never subscribed: the plain line, never "you haven\'t subscribed"', async () => {
    const w = await sam();
    expect(await w.say('cancel')).toEqual(["There's nothing open to cancel right now."]);
  });
});

describe('"why" follows the last answer', () => {
  it('is about the week when the text or the last message says so', () => {
    expect(explainsTheWeek('why is my budget so low', 'You spent £30 at Costco yesterday.')).toBe(true);
    expect(explainsTheWeek('why', '£38 to spend today. £230 left this week.')).toBe(true);
    expect(explainsTheWeek('why so much', 'You spent £30 at Costco yesterday.')).toBe(false);
  });
});

describe('the recap lists requests, not follow-ups', () => {
  it('drops thanks, corrections and follow-ups', () => {
    const day = '2026-12-01';
    const turns = ['what did I spend at tesco this month', 'and last month?', 'is that a lot?', 'send £15 to sam', 'actually make it £20',
      'hmm no leave it', 'split £60 dinner with jay', 'wait sorry it was £75', 'cancel that', 'why so much', "thanks that's helpful"].map((text) => ({ text, day }));
    const out = recapReply('what did I ask you about earlier', turns, day, (d) => d)!;
    expect(out).toContain('• split £60 dinner with jay');
    expect(out).toContain('• send £15 to sam');
    expect(out).toContain('• what did I spend at tesco this month');
    expect(out).not.toMatch(/thanks|why so much|cancel that|wait sorry|and last month|is that a lot|make it £20|leave it/);
  });
});
