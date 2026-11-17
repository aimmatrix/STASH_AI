import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound, OPEN_QUESTION_MS } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import type { Deps, OutboundMessage } from '../src/types';

async function world(llm: Deps['llm'] = null, ng = false) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  if (ng) Object.assign(state.profile, { currency: 'NGN', country: 'NG' });
  const say = (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  const ask = (text: string) => deps.send(userId, 'reply', text);
  return { store, clock, state, userId, say, ask };
}
const AFFORD = /would leave you|would use up|more than the|already used/i;
const question = 'Is it a smart move for me to go to Dubai in 3 weeks?';
const askBack = "What's the plan cost-wise?";
function observed(name: string, out: OutboundMessage[]) {
  if (process.env.CONVO_OBSERVE) console.log('CASE', JSON.stringify({ name, reply: out.map(m => m.text) }));
}
async function start(w: Awaited<ReturnType<typeof world>>, q = question, a = askBack) {
  await w.say(q); await w.ask(a);
}

// The cases assert the user's intended outcome. The 8 gaps found on 15 Nov (approximate/component prices, recurring prices, short
// contextual replies, stale quoted costs) were fixed the same day, so none is marked it.fails any more.
describe('use-case conversations: amounts', () => {
  const cases: [string, string, string][] = [
    ['bare price', '£1000', question],
    ['grand', 'about a grand', question],
    ['1k', '1k', question],
    ['quid', "it's like 800 quid", question],
    ['components', 'flights £400 and hotel £600', question],
    ['all in', '£1,000 all in', question],
    ['ish', 'around £900ish', question],
    ['phone', '£1000', 'Can I afford a new phone?'],
    ['concert', '£1000', 'Can I afford concert tickets?'],
    ['night out', '£1000', 'Can I afford a night out?'],
    ['car repair', '£1000', 'Can I afford a car repair?'],
    ['birthday present', '£1000', 'Can I afford a birthday present?'],
    ['gym monthly', '£1000 a month', 'Can I afford a gym membership?'],
  ];
  for (const [name, reply, q] of cases) it(name, async () => {
    const w = await world(); await start(w, q, 'How much would it cost?');
    const before = w.state.txns.length; const out = await w.say(reply); observed(name, out);
    expect(out.map(m => m.text).join(' ')).toMatch(AFFORD);
    expect(w.state.txns.length).toBe(before);
    if (name === 'components') expect(out.map(m => m.text).join(' ')).toMatch(/1,000|1000/);
  });
  it('naira price', async () => {
    const w = await world(null, true); await start(w, 'Can I afford a new phone?', 'How much would it cost?');
    const out = await w.say('₦500,000'); observed('naira price', out);
    expect(out.map(m => m.text).join(' ')).toMatch(AFFORD);
    expect(out.map(m => m.text).join(' ')).toMatch(/₦/);
  });
});

describe('worded answers with a model', () => {
  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: an affordable price gets the code's answer with its figures; the
  // model is never asked whether it fits.
  it('affordable price gets the code\'s answer with its figures, never the model\'s', async () => {
    const llm = new FakeLlm({ reply: 'That fits this week.' });
    const w = await world(llm); const q = 'Can I go to Brighton this weekend?';
    await start(w, q, 'How much is it?');
    const calls = llm.replyCalls.length;
    const out = await w.say("it's £5"); observed('affordable price', out);
    expect(out.map(m => m.text).join(' ')).not.toContain('That fits this week.');
    expect(out.map(m => m.text).join(' ')).toMatch(/£5 .*for the rest of the week/);
    expect(llm.replyCalls).toHaveLength(calls);
  });

  for (const reply of ['not sure yet', 'with my mates', 'next month', 'yeah', 'no', 'why?']) it(reply, async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Tell me more about your plans.' });
    const w = await world(llm); await start(w);
    const n = llm.replyCalls.length; const out = await w.say(reply); observed(reply, out);
    expect(out.map(m => m.text).join(' ')).toBe('Tell me more about your plans.');
    expect(llm.replyCalls.length).toBeGreaterThan(n);
    const recent = llm.replyCalls.at(-1)!.ctx.recent;
    expect(recent.map(t => t.text)).toEqual(expect.arrayContaining([question, askBack, reply]));
  });
});

describe('other intents and ordering', () => {
  it('nevermind cancels the conversation', async () => {
    const w = await world(); await start(w); const out = await w.say('nevermind'); observed('nevermind', out);
    expect(out.map(m => m.text).join(' ')).toMatch(/okay/i);
  });
  for (const [name, reply] of [['savings', "I've got £1000 saved"], ['rent', 'my rent is £650'], ['income', 'got paid £1200']] as const) it(name, async () => {
    const w = await world(); await start(w); const n = w.state.txns.length;
    const out = await w.say(reply); observed(name, out);
    expect(out.map(m => m.text).join(' ')).not.toMatch(AFFORD);
    expect(w.state.txns.length).toBe(n);
  });
  it('spend remains logged', async () => {
    const w = await world(); await start(w); const n = w.state.txns.length;
    const out = await w.say('I spent £20 on lunch'); observed('spend remains logged', out);
    expect(w.state.txns.length).toBe(n + 1);
  });
  it('bank details never go to a model', async () => {
    const llm = new FakeLlm({ reply: 'Tell me more about your plans.' });
    const w = await world(llm); await start(w);
    const n = llm.replyCalls.length, c = llm.classifyCalls.length;
    const out = await w.say('sort code 12-34-56 account number 12345678'); observed('bank details', out);
    expect(llm.replyCalls.length).toBe(n); expect(llm.classifyCalls.length).toBe(c);
  });
  it('expired ask-back does not log a quoted plan as spending', async () => {
    const w = await world(); await start(w); w.clock.advanceMinutes(OPEN_QUESTION_MS / 60000 + 1);
    const n = w.state.txns.length; const out = await w.say('It costs £1000'); observed('expired', out);
    expect(w.state.txns.length).toBe(n);
    expect(out.map(m => m.text).join(' ')).not.toMatch(AFFORD);
  });
  it('structured question takes precedence', async () => {
    const w = await world(); await start(w);
    const q = w.state.questions[0]; Object.assign(q, { status: 'asked', askedAt: w.clock.now().toISOString() });
    const out = await w.say('£650'); observed('structured', out);
    expect(q.status).toBe('asked'); expect(out.map(m => m.text).join(' ')).toMatch(/ask that another way/i); expect(out.map(m => m.text).join(' ')).not.toMatch(AFFORD);
  });
  it('unrelated turn breaks the connection', async () => {
    const w = await world(); await start(w); await w.say('I spent £20 on lunch');
    const out = await w.say('£1000'); observed('unrelated turn', out);
    expect(out.map(m => m.text).join(' ')).not.toMatch(AFFORD);
  });
  it('two questions: the latest question determines the answer', async () => {
    const w = await world(); await start(w); await w.say('Can I afford a phone?'); await w.ask('How much is the phone?');
    const out = await w.say('£1000'); observed('two questions', out);
    expect(out.map(m => m.text).join(' ')).toMatch(AFFORD);
    expect(out.map(m => m.text).join(' ')).not.toMatch(/Dubai/i);
  });
  it('split Stash reply retains the question', async () => {
    const w = await world(); await w.say(question); await w.ask('That depends on your budget.'); await w.ask(askBack);
    const out = await w.say('£1000'); observed('split reply', out); expect(out.map(m => m.text).join(' ')).toMatch(AFFORD);
  });
  it('two quick messages keep the original question', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Tell me more about your plans.' });
    const w = await world(llm); await start(w);
    // Receive the second message before a reply can be sent to the first, as a messaging burst.
    const { recordInbound } = await import('../src/transport/outbox');
    recordInbound(w.store, w.clock, w.userId, 'with my mates', 'simulator');
    const out = await w.say('£1000'); observed('quick messages', out);
    expect(out.map(m => m.text).join(' ')).toMatch(AFFORD);
  });
  it('rent question without a prior user question', async () => {
    const w = await world(); await w.ask('How much is your rent?'); const out = await w.say('£650'); observed('rent without prior', out);
    expect(out[0].text).toBe("Thanks. I haven't counted £650 as spending.");
  });
  it('normal spend logging', async () => {
    const w = await world(); const n = w.state.txns.length; const out = await w.say('I spent £20 on lunch'); observed('normal spend', out);
    expect(w.state.txns.length).toBe(n + 1);
  });
  it('spending allowance question', async () => {
    const w = await world(); const out = await w.say('what can I spend today'); observed('allowance', out);
    expect(out.map(m => m.text).join(' ')).toMatch(/today|day/i); expect(out.map(m => m.text).join(' ')).not.toMatch(/Did you mean/);
  });
});
