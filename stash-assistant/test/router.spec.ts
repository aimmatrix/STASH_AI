import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import * as afford from '../src/copy/afford';
import { cantAdvise } from '../src/copy/replies';
import type { Deps, IntentResult, LlmClient, OutboundMessage } from '../src/types';

type PersonaId = 'sam' | 'priya' | 'jay' | 'alex';

async function setup(opts: { persona?: PersonaId; llm?: LlmClient | null; startIso?: string; settled?: boolean } = {}) {
  const store = createStore();
  const clock = createClock(opts.startIso ?? '2026-11-09T09:00:00Z');
  const logs: string[] = [];
  const deps: Deps = { store, clock, llm: opts.llm ?? null, send: createRecordingSender(store, clock), log: (l) => logs.push(l) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: opts.persona ?? 'sam', consent: true });
  const state = store.require(userId);
  // 'settled': no question waiting, so unclear text is not read as an answer to one.
  if (opts.settled) for (const q of state.questions) q.status = 'skipped';
  const say = async (text: string) => {
    const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
    for (const m of out) {
      expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
      expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
    }
    return out;
  };
  return { store, clock, deps, userId, state, logs, say };
}

const kinds = (out: OutboundMessage[]) => out.map((m) => m.kind);
const texts = (out: OutboundMessage[]) => out.map((m) => m.text).join('\n---\n');

describe('inbound plumbing', () => {
  it('records the inbound and replies, finding the user by id or phone', async () => {
    const { deps, state, userId } = await setup();
    const byId = await handleInbound(deps, { userId, text: 'what can I spend today?', channel: 'simulator' });
    expect(byId).toHaveLength(1);
    expect(byId[0].text).toContain('£32 to spend today');
    const byPhone = await handleInbound(deps, { phone: 'whatsapp:+447700900123', text: 'how am I doing', channel: 'whatsapp' });
    expect(byPhone).toHaveLength(1);
    expect(state.inbox.map((m) => m.text)).toEqual(['what can I spend today?', 'how am I doing']);
    expect(state.inbox[1].channel).toBe('whatsapp');
    expect(state.flags.lastInboundAt).toBeDefined();
  });

  it('an unknown user gets no reply', async () => {
    const { deps } = await setup();
    expect(await handleInbound(deps, { userId: 'u_nope', text: 'hi', channel: 'simulator' })).toEqual([]);
    expect(await handleInbound(deps, { phone: '+447999000111', text: 'hi', channel: 'whatsapp' })).toEqual([]);
    expect(await handleInbound(deps, { text: 'hi', channel: 'whatsapp' })).toEqual([]);
  });

  it('returns exactly what was sent', async () => {
    const { say, state } = await setup();
    const before = state.outbox.length;
    const out = await say('bills');
    expect(state.outbox.slice(before)).toEqual(out);
  });

  it('answers the simple questions from the engine', async () => {
    const { say } = await setup();
    expect(texts(await say('how am I doing'))).toContain('£0 of £230 spent');
    expect(texts(await say("what's coming out"))).toContain('Coming out this week');
    expect(texts(await say('help'))).toContain('what you can spend. Text me like a mate'); // (quality push: the help reply rewritten)
    expect(texts(await say('why'))).toContain('how I got');
    expect(texts(await say('hi'))).toContain('Hi Sam');
    expect(texts(await say('thanks'))).toContain('Any time');
    expect(await say('   ')).toEqual([]);
  });

  it('daily on and off flip the setting', async () => {
    const { say, state } = await setup();
    expect(texts(await say('daily on'))).toContain('8:30');
    expect(state.profile.dailyReminders).toBe(true);
    await say('daily off');
    expect(state.profile.dailyReminders).toBe(false);
  });
});

describe('answering questions', () => {
  it('a numbered reply updates the budget, says what changed, then asks the next question', async () => {
    const { say, state } = await setup();
    const out = await say('1'); // 'Part of my income'
    expect(kinds(out)).toEqual(['answer_ack', 'question']);
    expect(out[0].text).toContain('J SMITH');
    expect(out[0].text).toMatch(/Your week is now \*£\d+\*, up £\d+/);
    expect(out[1].text).toContain('(2 of 2)');
    expect(out[1].text).toContain('Netflix');
    expect(state.rules).toContainEqual(expect.objectContaining({ key: 'J SMITH', meaning: 'income' }));
    expect(state.plan!.budget).toBeGreaterThan(23000);
    expect(out[0].text).toContain(`£${Math.round(state.plan!.available / 100)}`);
    expect(state.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('answered');
    expect(state.questions.find((q) => q.id === 'q_amount_changed_netflix')?.status).toBe('asked');
    expect(state.flags.onboardingQuestionsAsked).toBe(2);
  });

  it('the last onboarding answer sends no further question', async () => {
    const { say, state } = await setup();
    await say('1');
    const out = await say('1');
    expect(kinds(out)).toEqual(['answer_ack']);
    expect(state.questions.every((q) => q.status === 'answered')).toBe(true);
  });

  it('"someone paying me back" leaves the week alone', async () => {
    const { say, state } = await setup();
    const out = await say('2');
    expect(out[0].text).toContain('Your week stays *£230*');
    expect(state.plan!.budget).toBe(23000);
  });

  it('free text it understands answers the question', async () => {
    const { say, state } = await setup();
    const out = await say("it's my mum paying me back");
    expect(out[0].kind).toBe('answer_ack');
    expect(state.rules).toContainEqual(expect.objectContaining({ key: 'J SMITH', meaning: 'payback' }));
  });

  it('yes and no answer yes/no questions', async () => {
    const { say, state } = await setup({ persona: 'priya' });
    const out = await say('yes'); // variable pay: "Yes, that works"
    expect(out[0].kind).toBe('answer_ack');
    expect(state.questions.find((q) => q.kind === 'variable_income')?.status).toBe('answered');
  });

  it('three questions during onboarding, one per message', async () => {
    // task 6.3: Jay's Deliveroo and Uber pay are ONE question now, so he has three (not four). "The fourth waits" is kept in test/onboardingTrim.spec.ts.
    const { say, state } = await setup({ persona: 'jay' });
    expect(state.questions.filter((q) => q.status !== 'answered')).toHaveLength(3);
    const second = await say('1');
    expect(kinds(second)).toEqual(['answer_ack', 'question']);
    expect(second[1].text).toContain('(2 of 3)');
    const third = await say('1');
    expect(kinds(third)).toEqual(['answer_ack', 'question']);
    expect(third[1].text).toContain('(3 of 3)');
    const last = await say('1');
    expect(kinds(last)).toEqual(['answer_ack']);
    expect(state.flags.onboardingQuestionsAsked).toBe(3);
    expect(state.questions.filter((q) => q.status === 'queued')).toHaveLength(0);
    expect(state.questions.filter((q) => q.status === 'asked')).toHaveLength(0);
  });

  // Hardening round 3 (group 1) changed this test: free text that picks no option used to be taken as a try at the answer ("Sorry, I'll
  // ask that another way", then skipped). Now it is handled as itself and the question is offered again in one line; nothing skips it.
  it('free text it does not understand is handled as itself; the question is offered again in one line and still answers', async () => {
    const { say, state } = await setup();
    const first = await say('blah blah');
    expect(kinds(first)).toEqual(['reply', 'question']);
    expect(first[0].text).not.toContain("I'll ask that another way");
    expect(first[1].text).toBe('Still open: You get about £200 from J SMITH most months. What is it? Reply 1 for part of my income, 2 for someone paying me back or 3 for something else, or SKIP.');
    expect(state.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('asked');
    expect(state.rules).toEqual([]);
    expect(kinds(await say('1'))).toContain('answer_ack');
    expect(state.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('answered');
  });

  it('skip skips', async () => {
    const { say, state } = await setup();
    const out = await say('skip');
    expect(out[0].text).toContain("I'll leave that out for now");
    expect(state.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('skipped');
    expect(state.rules).toEqual([]);
  });

  it('a number that is not an option is asked again, not guessed', async () => {
    const { say, state } = await setup();
    const out = await say('7');
    expect(out[0].text).toContain("I'll ask that another way");
    expect(state.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('asked');
  });

  it('a clear other request while a question waits is handled, and the question stays', async () => {
    const { say, state } = await setup();
    const out = await say('what can I spend today?');
    expect(kinds(out)).toEqual(['reply']);
    expect(out[0].text).toContain('to spend today');
    expect(state.questions.find((q) => q.id === 'q_p2p_in_j_smith')?.status).toBe('asked');
    const next = await say('1');
    expect(next[0].kind).toBe('answer_ack');
  });

  it('a different amount: asks how much, then plans on it', async () => {
    const { say, state } = await setup({ persona: 'priya' });
    const ask = await say('2'); // 'Use a different amount'
    expect(kinds(ask)).toEqual(['question']);
    expect(ask[0].text).toBe('How much a week should I plan on?');
    expect(state.flow).toMatchObject({ type: 'free_text_answer', attempts: 0 });
    const done = await say('150');
    expect(done[0].kind).toBe('answer_ack');
    expect(state.rules).toContainEqual(expect.objectContaining({ key: expect.stringMatching(/BEAN/i), meaning: 'income', weeklyEstimate: 15000 }));
    expect(state.flow).toBeUndefined();
    expect(done[0].text).toContain('£150 a week');
  });

  it('a different amount: an unclear reply asks for a number once, then lets it go', async () => {
    const { say, state } = await setup({ persona: 'priya' });
    await say('2');
    const again = await say('lots');
    expect(again[0].text).toContain('I need an amount');
    expect(state.flow).toMatchObject({ attempts: 1 });
    const out = await say('no idea really');
    expect(out[0].text).toContain("I'll leave that out for now");
    expect(state.flow).toBeUndefined();
  });

  it('a stray number, yes or no with nothing waiting is just noted', async () => {
    const { say } = await setup();
    await say('1');
    await say('1');
    expect(texts(await say('2'))).toContain('Okay 👍');
    expect(texts(await say('yes'))).toContain('Okay 👍');
  });
});

describe('did you mean', () => {
  it('asks instead of guessing on an ambiguous message, and picking an option runs it', async () => {
    const { say, state } = await setup({ settled: true });
    const txns = state.txns.length;
    const out = await say('£12');
    expect(kinds(out)).toEqual(['reply']);
    expect(out[0].text).toContain('Did you mean');
    expect(out[0].text).toContain('1 Log £12 you spent');
    expect(state.txns.length).toBe(txns); // nothing logged on a guess
    expect(state.flow).toMatchObject({ type: 'clarify', originalText: '£12' });

    const picked = await say('1');
    expect(picked[0].text).toContain('Got it, £12.');
    expect(state.txns.length).toBe(txns + 1);
    expect(state.flow).toBeUndefined();
  });

  // Task 4.1 (item 4): with no model, gibberish gets a useful line (what Stash can do, with an example), not a menu of guesses.
  // With a model the menu is still the fallback (the LLM tests below), so the two most useful things stay one tap away there.
  it('gibberish with no model says what Stash can do, with an example', async () => {
    const { say, state } = await setup({ settled: true });
    const out = await say('asdfgh');
    expect(out[0].text).toBe('I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".');
    expect(state.flow).toBeUndefined();
  });

  // Hardening C10 (UX-10): was "still gets the two most useful things" (a menu of stock guesses); now the one not-sure line.
  it('gibberish with a model that offers nothing gets the one not-sure line, not a menu of guesses', async () => {
    const llm = new FakeLlm({ classify: null });
    const { say, state } = await setup({ settled: true, llm });
    const out = await say('asdfgh');
    expect(out.map((m) => m.text)).toEqual(['I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".']);
    expect(state.flow).toBeUndefined();
  });

  it('a reply that is not a number drops the offer and is read as a fresh message', async () => {
    const { say, state } = await setup({ settled: true });
    await say('asdfgh');
    const out = await say('bills');
    expect(out[0].text).toContain('Coming out this week');
    expect(state.flow).toBeUndefined();
  });

  it('a lone amount offers adding to a goal only when there is a goal', async () => {
    const { say } = await setup({ settled: true });
    const noGoal = await say('£12');
    expect(noGoal[0].text).not.toContain('goal');
    await say('2');
    await say('save £400 for a holiday by march');
    await say('1');
    const withGoal = await say('£12');
    expect(withGoal[0].text).toContain('2 Add £12 to a goal');
  });

  it('LLM: a confident classification is executed', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'week_status' }, confidence: 0.9, source: 'llm' } });
    const { say } = await setup({ llm, settled: true });
    const out = await say('whats the damage this week then');
    expect(out[0].text).toContain('spent* this week');
    expect(llm.classifyCalls).toHaveLength(1);
  });

  it('LLM: a hesitant classification becomes one of the options, never an action', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'upcoming_bills' }, confidence: 0.45, source: 'llm' } });
    const { say, state } = await setup({ llm, settled: true });
    const out = await say('the usual stuff');
    expect(out[0].text).toContain('Did you mean');
    expect(out[0].text).toContain("1 What's coming out this week");
    expect(state.flow).toMatchObject({ type: 'clarify' });
  });

  it('LLM: an amount the user never typed is rejected', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'log_spend', amount: 9900 }, confidence: 0.95, source: 'llm' } });
    const { say, state } = await setup({ llm, settled: true });
    const txns = state.txns.length;
    const out = await say('ugh money is a nightmare');
    expect(out[0].text).toMatch(/Did you mean|not sure what you mean/); // hardening C10: no stock-guess menu for text that points nowhere
    expect(state.txns.length).toBe(txns);
  });

  it('LLM: invalid intents are ignored', async () => {
    const bad = { intent: { type: 'wire_money', amount: 100 }, confidence: 0.99, source: 'llm' } as unknown as IntentResult;
    const { say } = await setup({ llm: new FakeLlm({ classify: bad }), settled: true });
    const out = await say('asdfgh');
    expect(out[0].text).toMatch(/not sure what you mean/); // hardening C10: was the stock-guess menu
  });

  it('LLM: will not pause someone\'s messages on a guess', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'pause' }, confidence: 0.8, source: 'llm' } });
    const { say, state } = await setup({ llm, settled: true });
    await say('i am so done with this');
    expect(state.profile.paused).toBe(false);
  });

  it('LLM: is not asked when the rules are sure', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'help' }, confidence: 0.99, source: 'llm' } });
    const { say } = await setup({ llm, settled: true });
    await say('what can I spend today?');
    await say('1');
    expect(llm.classifyCalls).toHaveLength(0);
  });
});

describe('hardening C10 (UX-10): emoji, rude and gibberish texts, and "neither"', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('emoji only, no tapback (reactions off): one friendly line, no menu, no model', async () => {
    const llm = new FakeLlm({ classify: null });
    const { say } = await setup({ settled: true, llm });
    // (Terra stress test, 20 Nov 2026: the help pointer is gone from these lines; the old wording was the finding.)
    for (const [t, line] of [['👍', '👍'], ['😂😂', '😄'], ['🙃', '👍']]) expect((await say(t)).map((m) => m.text)).toEqual([line]);
    expect(llm.classifyCalls).toHaveLength(0);
  });

  it('emoji only on iMessage with REACTIONS_ENABLED=1: a tapback-worthy emoji gets no text; one that gets no tapback still gets the line', async () => {
    vi.stubEnv('REACTIONS_ENABLED', '1');
    const { deps, userId } = await setup({ settled: true });
    const say = (text: string) => handleInbound(deps, { userId, text, channel: 'imessage' });
    expect(await say('👍')).toEqual([]);
    expect(await say('😂')).toEqual([]);
    expect((await say('🙃')).map((m) => m.text)).toEqual(['👍']);
    // WhatsApp gets no tapback, so the line
    expect((await handleInbound(deps, { userId, text: '👍', channel: 'whatsapp' })).map((m) => m.text)).toEqual(['👍']);
  });

  it('a rude text gets one kind line, not a menu, with or without a model', async () => {
    for (const llm of [null, new FakeLlm({ classify: null })]) {
      const { say, state } = await setup({ settled: true, llm });
      for (const t of ["you're useless", 'this is rubbish', 'f off', 'stupid bot']) {
        expect((await say(t)).map((m) => m.text)).toEqual(['Sorry I got that wrong. Tell me what you were after, or text help.']);
      }
      expect(state.flow).toBeUndefined();
    }
  });

  it('the "did you mean" menu ends with Neither; picking it by number or word drops the menu and logs nothing', async () => {
    const { say, state } = await setup({ settled: true });
    const txns = state.txns.length;
    const out = await say('£12');
    expect(out[0].text).toMatch(/\n3 Neither$/);
    expect((await say('3')).map((m) => m.text)).toEqual(['OK. Tell me what you were after in your own words, or text help.']);
    expect(state.flow).toBeUndefined();
    await say('£12');
    expect((await say('neither')).map((m) => m.text)).toEqual(['OK. Tell me what you were after in your own words, or text help.']);
    expect(state.txns.length).toBe(txns);
  });
});

describe('hardening C16 (rig T1 SPEND-21): afford over the weeks named', () => {
  it('"can I afford a £1000 trip to Dubai in 3 weeks" is spread over 3 weeks, against the full week, with no model', async () => {
    const llm = new FakeLlm({ classify: null });
    const { say, state } = await setup({ settled: true, llm });
    const out = await say('can I afford a £1000 trip to Dubai in 3 weeks');
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/in 3 weeks is about £334 a week/);
    expect(out[0].text).not.toMatch(/left this week/);
    expect(llm.replyCalls).toHaveLength(0);
    expect(state.txns.filter((t) => t.type === 'cash_manual')).toHaveLength(0);
  });

  it('with no weeks named it is still this week\'s answer', async () => {
    const { say } = await setup({ settled: true });
    expect((await say('can I afford a £1000 trip to Dubai'))[0].text).not.toMatch(/a week/);
  });
});

describe('pause and resume', () => {
  // (Production readiness R1-6, 23 Nov 2026: these pinned a day of silence after the first notice. Every message from a paused person now
  // gets the one line; nothing else is answered until they resume.)
  it('pause pauses, then every message gets the one notice until resume', async () => {
    // (STOP is no longer a pause: it is the full opt-out, task 5.1, test/stop.spec.ts. The soft pause is "pause".)
    const { say, state } = await setup();
    const paused = await say('pause');
    expect(kinds(paused)).toEqual(['system']);
    expect(paused[0].text).toContain('Text RESUME');
    expect(state.profile.paused).toBe(true);

    const notice = await say('hello?');
    expect(notice).toHaveLength(1);
    expect(notice[0].text).toBe("I'm paused. Text RESUME to start again.");
    expect(state.flags.pausedNoticeSent).toBe(true);

    expect((await say('what can I spend today?')).map((m) => m.text)).toEqual(["I'm paused. Text RESUME to start again."]);
    expect((await say('anyone there')).map((m) => m.text)).toEqual(["I'm paused. Text RESUME to start again."]);

    const resumed = await say('RESUME');
    expect(resumed[0].text).toContain('Welcome back');
    expect(state.profile.paused).toBe(false);
    expect(state.flags.pausedNoticeSent).toBe(false);
    expect(texts(await say('how am I doing'))).toContain('spent');
  });

  it('hardening C10 (UX-14): while paused, the notice (with the RESUME word) answers each message, an hour or a day later too', async () => {
    const { say, state, clock } = await setup();
    await say('pause');
    expect((await say('hello?')).map((m) => m.text)).toEqual(["I'm paused. Text RESUME to start again."]);
    clock.advanceMinutes(23 * 60);
    expect((await say('hello??')).map((m) => m.text)).toEqual(["I'm paused. Text RESUME to start again."]);
    clock.advanceMinutes(61);
    expect((await say('anyone there')).map((m) => m.text)).toEqual(["I'm paused. Text RESUME to start again."]);
    expect((await say('still there')).map((m) => m.text)).toEqual(["I'm paused. Text RESUME to start again."]);
    expect(state.profile.paused).toBe(true);
  });

  it('START resumes too, and a second pause gets a fresh notice', async () => {
    const { say } = await setup();
    await say('pause');
    await say('hi');
    expect(texts(await say('START'))).toContain('Welcome back');
    await say('pause');
    expect(texts(await say('hi'))).toContain("I'm paused");
  });

  it('the inbound is still recorded while paused', async () => {
    const { say, state } = await setup();
    await say('stop');
    await say('are you there');
    expect(state.inbox.at(-1)?.text).toBe('are you there');
  });
});

describe('goals', () => {
  it('hardening C2 (MON-7): a goal whose target is already saved is not started on yes; it is said to be saved', async () => {
    const { say, state } = await setup({ settled: true });
    await say('save £400 for a holiday by March');
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'confirm' });
    const flow = state.flow as { proposal: { saved: number; target: number } };
    flow.proposal.saved = 45000; // a proposal carrying more than its target (MON-7, proved at engine level)
    const out = await say('1');
    expect(out.map((m) => m.text)).toEqual(['Holiday is already fully saved 🎉']);
    expect(state.goals).toHaveLength(0);
    expect(state.flow).toBeUndefined();
  });

  it('end to end: ask what is missing one piece at a time, confirm, activate, and the budget changes', async () => {
    const { say, state } = await setup();
    await say('1');
    await say('1'); // clear the onboarding questions
    const budgetBefore = state.plan!.budget;

    const nameAsk = await say('I want to save up');
    expect(nameAsk[0].text).toBe("What's it for?");
    const targetAsk = await say('a holiday');
    expect(targetAsk[0].text).toBe('Holiday, got it. How much do you want to save?');
    const dateAsk = await say('£400');
    expect(dateAsk[0].text).toBe('£400 for Holiday, got it. By when? Reply with a month, like "March", or SKIP.');
    const confirm = await say('march');
    expect(kinds(confirm)).toEqual(['goal_confirm']);
    expect(confirm[0].text).toContain('£400 by 1 Mar is *£25 a week*');
    expect(confirm[0].text).toContain(`Your weekly amount goes from £${budgetBefore / 100} to £${budgetBefore / 100 - 25} from now on`);
    expect(confirm[0].text).toContain('1 Yes, start it');
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'confirm' });
    expect(state.goals).toHaveLength(0); // only confirm activates

    const started = await say('1');
    expect(kinds(started)).toEqual(['goal_update']);
    expect(started[0].text).toContain('Holiday is on');
    expect(started[0].text).toContain('*£25 a week*');
    expect(state.goals).toHaveLength(1);
    expect(state.goals[0]).toMatchObject({ name: 'Holiday', target: 40000, targetDate: '2027-03-01', weeklyContribution: 2500, status: 'active', saved: 0 });
    expect(state.plan!.budget).toBe(budgetBefore - 2500);
    expect(state.plan!.goalsWeekly).toBe(2500);
    expect(state.flow).toBeUndefined();
  });

  it('everything in one message goes straight to the confirmation', async () => {
    const { say, state } = await setup();
    const out = await say('I want to save £400 for a holiday by March');
    expect(kinds(out)).toEqual(['goal_confirm']);
    expect(out[0].text).toContain('£400 by 1 Mar');
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'confirm', draft: { name: 'Holiday', target: 40000, targetDate: '2027-03-01' } });
  });

  it('a laugh while the goal waits for 1/2/3 is chat: the proposal is not sent again, and it stays open', async () => {
    const { say, state } = await setup({ settled: true });
    await say('I want to save £400 for a holiday by March');
    for (const t of ['lol', 'hahaha', '😂']) {
      const out = await say(t);
      expect(kinds(out), t).not.toContain('goal_confirm');
      expect(state.flow, t).toMatchObject({ type: 'goal', awaiting: 'confirm' });
    }
    expect(kinds(await say('1'))).toEqual(['goal_update']);
  });

  it('no date: SKIP, and Stash suggests a pace', async () => {
    const { say } = await setup();
    await say('save £400 for a holiday');
    const out = await say('skip');
    expect(out[0].kind).toBe('goal_confirm');
    expect(out[0].text).toMatch(/takes about \d+ weeks/);
  });

  it('"whenever" means no date', async () => {
    const { say } = await setup();
    await say('save £400 for a holiday');
    const out = await say('whenever');
    expect(out[0].kind).toBe('goal_confirm');
    expect(out[0].text).toMatch(/takes about \d+ weeks/);
  });

  it('a date it cannot read is asked again, without a new question mark', async () => {
    const { say, state } = await setup();
    await say('save £400 for a bike');
    const again = await say('purple');
    expect(again[0].text).toBe(`I didn't catch a date. Try a month like "March", or reply SKIP.`);
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'date' });
    const ok = await say('in 3 months');
    expect(ok[0].kind).toBe('goal_confirm');
    expect(ok[0].text).toContain('£400 by 9 Feb');
  });

  it('a target that is not an amount is asked again', async () => {
    const { say } = await setup();
    await say('save for a holiday');
    const out = await say('lots');
    expect(out[0].text).toContain('I need an amount');
  });

  it('2 "Make it smaller" asks for a new amount, then confirms again', async () => {
    const { say, state } = await setup();
    await say('save £400 for a holiday by march');
    const ask = await say('2');
    expect(ask[0].text).toBe('How much do you want to save?');
    const confirm = await say('£200');
    expect(confirm[0].kind).toBe('goal_confirm');
    expect(confirm[0].text).toContain('£200 by 1 Mar');
    expect(state.goals).toHaveLength(0);
    await say('1');
    expect(state.goals[0].target).toBe(20000);
  });

  it('3 cancels, and so does "cancel" at any point', async () => {
    const { say, state } = await setup();
    await say('save £400 for a holiday by march');
    const out = await say('3');
    expect(out[0].kind).toBe('goal_update');
    expect(out[0].text).toContain("I've dropped");
    expect(state.flow).toBeUndefined();
    expect(state.goals).toHaveLength(0);

    await say('save for a holiday');
    const out2 = await say('cancel');
    expect(out2[0].text).toContain("I've dropped");
    expect(state.flow).toBeUndefined();
  });

  it('when the goal is too tight, 2 uses the later date', async () => {
    const { say, state } = await setup();
    const out = await say('save £5,000 for a house by december');
    // (Hardening C2: this goal takes the whole week, so it says that, and offers no "Yes, start it"; 2 still uses the later date.)
    expect(out[0].text).toContain('That takes your whole weekly amount');
    expect(out[0].text).not.toContain('1 Yes, start it');
    expect(out[0].text).toContain('2 Use ');
    const flow = state.flow as { proposal?: { laterDate?: string; laterWeekly?: number } };
    expect(flow.proposal?.laterDate).toBeDefined();
    await say('2');
    expect(state.goals).toHaveLength(1);
    expect(state.goals[0].targetDate).toBe(flow.proposal!.laterDate);
    expect(state.goals[0].weeklyContribution).toBe(flow.proposal!.laterWeekly);
  });

  it('other requests during a goal flow are answered and the goal flow stays', async () => {
    const { say, state } = await setup();
    await say('save for a holiday');
    const out = await say('what can I spend today?');
    expect(out[0].text).toContain('to spend today');
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'target' });
    const next = await say('£300');
    expect(next[0].text).toContain('By when?');
  });

  it('anything else at the confirmation shows it again', async () => {
    const { say } = await setup();
    await say('save £400 for a holiday by march');
    const out = await say('hmm what');
    expect(out[0].kind).toBe('goal_confirm');
  });

  it('putting money in a goal, until it is done', async () => {
    const { say, state } = await setup();
    await say('save £100 for a gift by march');
    await say('1');
    const budget = state.plan!.budget;
    const added = await say('put £20 in gift');
    expect(added[0].kind).toBe('goal_update');
    expect(added[0].text).toContain('Added £20 to Gift');
    expect(added[0].text).toContain('£20 of £100');
    expect(state.goals[0].saved).toBe(2000);
    const done = await say('add £80 to my gift pot');
    expect(done[0].text).toContain('You did it!');
    expect(state.goals[0].status).toBe('done');
    expect(state.plan!.budget).toBeGreaterThan(budget); // its weekly amount is free again
  });

  it('a goal name that does not exist, no goals at all, and which goal', async () => {
    const { say, state } = await setup();
    expect(texts(await say('put £20 in holiday'))).toContain("don't have a goal yet");
    await say('save £100 for a gift by march');
    await say('1');
    expect(texts(await say('put £20 in holiday'))).toContain("I can't find that goal. You've got Gift.");
    // One goal and none named: that goal.
    expect(texts(await say('add £5 to my goal'))).toContain('Added £5 to Gift');
    // Two goals and none named: ask which, never pick.
    await say('save £50 for a bike by march');
    await say('1');
    expect(state.goals).toHaveLength(2);
    // (Owner phone test, 17 Nov 2026: one numbered question naming the goals, answered by the next message.)
    const ask = await say('add £5 to my goal');
    expect(ask[0].text).toContain('Which goal should the £5 go into?');
    expect(ask[0].text).toContain('1 Gift (');
    expect(ask[0].text).toContain('2 Bike (');
    const before = state.goals.map((g) => g.saved);
    expect(state.goals.map((g) => g.saved)).toEqual(before); // nothing moved yet
    await say('2');
    expect(state.goals.find((g) => g.name === 'Bike')?.saved).toBe(500);
  });

  it('lists goals', async () => {
    const { say } = await setup();
    expect(texts(await say('my goals'))).toContain('No goals yet');
    await say('save £400 for a holiday by march');
    await say('1');
    const out = await say('my goals');
    expect(out[0].text).toContain('Holiday: £0 of £400 saved, by 1 Mar, £25 a week');
  });

  it('the leftover offer from the weekly review: 1 moves it, 2 keeps it', async () => {
    const { say, state } = await setup();
    await say('save £400 for a holiday by march');
    await say('1');
    const goalId = state.goals[0].id;

    state.flow = { type: 'leftover', amount: 3200, goalId };
    const moved = await say('1');
    expect(moved[0].text).toBe('Done, *£32* moved into Holiday.');
    expect(state.goals[0].saved).toBe(3200);
    expect(state.flow).toBeUndefined();

    state.flow = { type: 'leftover', amount: 3200, goalId };
    const kept = await say('no');
    expect(kept[0].text).toBe('Okay, *£32* stays with you.');
    expect(state.goals[0].saved).toBe(3200);
    expect(state.flow).toBeUndefined();

    state.flow = { type: 'leftover', amount: 3200, goalId };
    const yes = await say('yes');
    expect(yes[0].text).toContain('moved into Holiday');
    expect(state.goals[0].saved).toBe(6400);
  });

  // (Merge M4, MR2b F12, the owner's decision, expectation changed: the offer no longer waits unasked under a text of its own; it is let
  // go with its amount-free line, after the answer.)
  it('leftover: other messages are answered and the offer is let go with its line', async () => {
    const { say, state } = await setup();
    await say('save £400 for a holiday by march');
    await say('1');
    state.flow = { type: 'leftover', amount: 3200, goalId: state.goals[0].id };
    const out = await say('how am I doing');
    expect(out[0].text).toContain('spent');
    expect(out.at(-1)?.text).toBe("I've let the earlier question go, so nothing was saved from it.");
    expect(state.flow).toBeUndefined();
  });
});

describe('cash spends', () => {
  it('logs the spend as cash and replies with what is left today', async () => {
    const { say, state } = await setup();
    const out = await say('spent £12 on lunch');
    expect(kinds(out)).toEqual(['reply']);
    expect(out[0].text).toBe("Got it, £12 on lunch. £20 left for today.");
    const txn = state.txns.at(-1)!;
    expect(txn).toMatchObject({ type: 'cash_manual', amount: -1200, date: '2026-11-09', description: 'LUNCH', category: 'Food' });
    const week = await say('how am I doing');
    expect(week[0].text).toContain('£12 of £230 spent');
  });

  it('categories and labels', async () => {
    const { say, state } = await setup();
    await say('spent £8 cash on a haircut');
    expect(state.txns.at(-1)).toMatchObject({ description: 'HAIRCUT', category: 'Health', amount: -800 });
    await say('12 quid on a taxi');
    expect(state.txns.at(-1)).toMatchObject({ description: 'TAXI', category: 'Transport', amount: -1200 });
    await say('paid £30 for shoes');
    expect(state.txns.at(-1)).toMatchObject({ description: 'SHOES', category: 'Shopping' });
    await say('£4.50 coffee');
    expect(state.txns.at(-1)).toMatchObject({ amount: -450, category: 'Food' });
  });

  it('going over says so in the reply, sets overAlertDay, and sends no separate alert', async () => {
    const { say, state } = await setup();
    const out = await say('spent £47 on shoes');
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('reply');
    expect(out[0].text).toContain("That's £15 over today's £32");
    expect(state.flags.overAlertDay).toBe('2026-11-09');
    expect(state.outbox.some((m) => m.kind === 'over_alert')).toBe(false);
  });

  it('going past the week says so', async () => {
    const { say, state } = await setup();
    const out = await say('spent £300 on a jacket');
    expect(out[0].text).toContain("past this week's amount");
    expect(state.flags.overWeekAlertWeek).toBe('2026-11-09');
    expect(out).toHaveLength(1);
  });

  it('the logged spend changes tomorrow\'s amount too', async () => {
    const { say } = await setup();
    await say('spent £47 on shoes');
    const out = await say('what can I spend today?');
    expect(out[0].text).toContain('over today');
  });
});

describe('open questions: can I afford...', () => {
  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed the next three: an afford answer is the code's, against what is left
  // today and this week, with its figures. The model is never asked whether something fits, so its reply is never sent and never logged.
  const JACKET = "A £60 jacket is more than the £32 you've got left today, but it fits this week: it would leave you *£170* for the rest of the week, about £24 a day.";

  it('with a model: the model is never asked; the code\'s answer goes, with today\'s and the week\'s figures', async () => {
    const llm = new FakeLlm({ reply: 'Yeah, that £60 jacket fits your week. Go for it if you want.' });
    const { say, state } = await setup({ llm });
    const out = await say('can I afford a £60 jacket this week?');
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('reply');
    expect(out[0].text).toBe(JACKET);
    expect(llm.replyCalls).toHaveLength(0);
    expect(llm.classifyCalls).toHaveLength(0);
    expect(state.guardLog).toEqual([]);
  });

  it('a model that would invent a figure is never asked, so nothing is logged', async () => {
    const llm = new FakeLlm({ reply: 'A £60 jacket would leave you £999 for the rest of the week.' });
    const { say, state, logs } = await setup({ llm });
    const out = await say('can I afford a £60 jacket this week?');
    expect(out[0].text).toBe(JACKET);
    expect(state.guardLog).toEqual([]);
    expect(logs.filter((l) => l.startsWith('model call:'))).toEqual([]);
  });

  it('with the LLM giving nothing (timeout): the same answer', async () => {
    const llm = new FakeLlm({ reply: null });
    const { say, state } = await setup({ llm });
    const out = await say('can I afford a £60 jacket this week?');
    expect(out[0].text).toBe(JACKET);
    expect(state.guardLog).toEqual([]);
  });

  it('with llm null: the same answer', async () => {
    const { say } = await setup({ llm: null });
    const out = await say('can I afford a £60 jacket this week?');
    expect(kinds(out)).toEqual(['reply']);
    expect(out[0].text).toBe(JACKET);
  });

  it('within what is left today: says so, with today\'s figure and the week\'s', async () => {
    const { say } = await setup({ llm: null });
    const out = await say('can I afford a £20 jacket?');
    expect(out[0].text).toBe("A £20 jacket fits: you've got £32 left today. It would leave you *£210* for the rest of the week, about £30 a day.");
  });

  it('when it does not fit: kind, no shame, says what is left', async () => {
    const { say } = await setup();
    await say('spent £195 on a coat'); // £35 left this week
    const out = await say('can I afford a £60 jacket?');
    expect(out[0].text).toBe("That's more than the £35 you've got left this week. It's your call. Next week starts fresh on Monday.");
  });

  it('when the week is already used up', async () => {
    const { say } = await setup();
    await say('spent £300 on a coat');
    const out = await say('can I afford £20 this week?');
    expect(out[0].text).toMatch(/^You're already £\d[\d,]* over this week's amount, so £20 would be on top\./); // live 17 Nov: the figure is said
  });

  it('uses what is left after today\'s spending, not the full week', async () => {
    const { say } = await setup();
    await say('spent £30 on lunch');
    const out = await say('could I spend £50 on shoes');
    expect(out[0].text).toContain('£150'); // 230 - 30 - 50
  });

  it('any other open question: LLM answer when it passes the guard, else what we know', async () => {
    const good = new FakeLlm({ reply: 'You have £230 this week, so a normal week is fine.' });
    const a = await setup({ llm: good });
    expect((await a.say('is it normal to want a takeaway tonight?'))[0].text).toBe('You have £230 this week, so a normal week is fine.');

    const bad = new FakeLlm({ reply: 'You have £777 this week.' });
    const b = await setup({ llm: bad });
    // Owner phone test, 17 Nov 2026: never "Good question. Here's what I know:"; a spending question gets the week, said plainly as not exact.
    const out = await b.say('is it normal to want a takeaway tonight?');
    expect(out[0].text).toContain("I can't answer that exactly, but here's your week:");
    expect(b.state.guardLog).toHaveLength(1);

    const c = await setup({ llm: null });
    expect((await c.say('is it normal to want a takeaway tonight?'))[0].text).toContain("I can't answer that exactly, but here's your week:");
  });

  it('an LLM reply with two questions is rejected', async () => {
    const llm = new FakeLlm({ reply: 'You have £230. Want to save some? Or spend it?' });
    const { say, state } = await setup({ llm });
    const out = await say('is it normal to want a takeaway tonight?');
    expect(out[0].text).toContain("here's your week"); // (owner phone test, 17 Nov 2026: was "Good question")
    expect(state.guardLog[0].reason).toContain("more than one '?'");
  });
});

describe('advice topics', () => {
  it.each([
    'should I invest my leftover?',
    'is bitcoin a good idea',
    'can I get a loan',
    'which credit card is best',
    'what should I do about my pension',
    'should I open an ISA',
    'how do I pay less tax',
  ])('%s -> cannot advise, and the LLM is never called', async (text) => {
    const llm = new FakeLlm({ reply: 'You should put it all in crypto', classify: { intent: { type: 'help' }, confidence: 0.99, source: 'llm' } });
    const { say } = await setup({ llm });
    const out = await say(text);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe(cantAdvise());
    expect(out[0].text).toMatch(/regulated financial advice/); // (Terra stress test, 20 Nov 2026: the refusal says why)
    expect(llm.replyCalls).toHaveLength(0);
    expect(llm.classifyCalls).toHaveLength(0);
  });
});

describe('state is saved', () => {
  it('flows and answers survive in the store between messages', async () => {
    const { say, store, userId } = await setup();
    await say('save for a holiday');
    expect(store.require(userId).flow).toMatchObject({ type: 'goal', awaiting: 'target' });
    await say('£400');
    expect(store.require(userId).flow).toMatchObject({ type: 'goal', awaiting: 'date', draft: { name: 'Holiday', target: 40000 } });
  });

  it('every message sent in a long conversation passes the copy checks', async () => {
    const { say } = await setup({ persona: 'alex' });
    for (const text of ['1', '2', '1', 'bills', 'spent £9 on lunch', 'save £500 for a trip by june', '1', 'my goals', 'how am I doing',
      'put £40 in trip', 'daily on', 'why', 'help', 'can I afford a £30 dinner?', 'asdf', '1', 'stop', 'hi', 'resume']) {
      await say(text);
    }
  });
});

describe('copy/afford wording', () => {
  const cases: [string, string][] = [
    [afford.afford({ amount: 6000, label: 'jacket', remainingWeek: 18300, daysLeft: 5 }), 'A £60 jacket would leave you *£123* for the rest of the week, about £24 a day.'],
    [afford.afford({ amount: 8000, label: 'jacket', remainingWeek: 18300, daysLeft: 5 }), 'An £80 jacket would leave you *£103* for the rest of the week, about £20 a day.'],
    [afford.afford({ amount: 6000, remainingWeek: 18300, daysLeft: 5 }), 'Spending £60 would leave you *£123* for the rest of the week, about £24 a day.'],
    [afford.afford({ amount: 6000, label: 'jacket', remainingWeek: 18300, daysLeft: 1 }), 'A £60 jacket would leave you *£123* for the rest of the week.'],
    [afford.afford({ amount: 6000, label: 'jacket', remainingWeek: 6000, daysLeft: 3 }), "A £60 jacket would use up everything you've got left this week."],
    [afford.afford({ amount: 6000, label: 'jacket', remainingWeek: 4500, daysLeft: 3 }), "That's more than the £45 you've got left this week. It's your call. Next week starts fresh on Monday."],
    [afford.afford({ amount: 6000, label: 'jacket', remainingWeek: 0, daysLeft: 3 }), "You've used all of this week's amount, so a £60 jacket would be on top. Next week starts fresh on Monday."],
    [afford.afford({ amount: 6000, label: 'jacket', remainingWeek: -500, daysLeft: 3 }), "You're already £5 over this week's amount, so a £60 jacket would be on top. Next week starts fresh on Monday."],
    [afford.afford({ amount: 450, label: 'coffee', remainingWeek: 18300, daysLeft: 5 }), 'A £4.50 coffee would leave you *£178* for the rest of the week, about £35 a day.'],
    [afford.askWeeklyAmount(), 'How much a week should I plan on?'],
    [afford.amountAgain(), 'I need an amount, like £150. How much a week should I plan on?'],
    [afford.goalTargetAgain(), 'I need an amount, like £400. How much do you want to save?'],
    [afford.goalDateAgain(), `I didn't catch a date. Try a month like "March", or reply SKIP.`],
    [afford.newThingLead(), 'I spotted something new.'],
    [afford.thanks(), "Any time 😊 I'm here whenever you need me."],
    [afford.noted(), 'Okay 👍'],
    [afford.noGoalYet(), 'You don\'t have a goal yet. Text something like "save £400 for a holiday by March" to start one.'],
    [afford.goalNotFound({ names: ['Holiday', 'Bike'] }), "I can't find that goal. You've got Holiday, Bike."],
    [afford.goalAlreadyDone({ name: 'Holiday' }), 'Holiday is already fully saved 🎉'],
  ];

  it.each(cases)('%s', (text, expected) => {
    expect(text).toBe(expected);
    expect(checkMessage(text, 'reply'), text).toEqual([]);
    expect((text.match(/\?/g) ?? []).length).toBeLessThanOrEqual(1);
  });
});

describe('real iMessage test, 9 Nov (jay)', () => {
  // (Merge M6, MR3a finding 1, the decided rule, expectation changed: a request after the yes is neither a joined sure spend nor a question
  // the code answers, so "Yeah that works I want set a goal…" is no clear yes: nothing is applied and nothing is started; the question is
  // asked again. The goal said on its own still starts, below.)
  it('"Yeah that works I want set a goal…" is no clear yes: nothing answered, no goal started, the question asked again', async () => {
    const { say, state } = await setup({ persona: 'jay', startIso: '2026-11-09T16:41:00Z' });
    const asked = state.questions.find((q) => q.status === 'asked');
    expect(asked).toBeDefined();
    const out = await say('Yeah that works I want set a goal for £500 next summary to go Italy');
    expect(state.questions.find((q) => q.id === asked!.id)?.status).toBe('asked');
    expect(state.flow?.type).not.toBe('goal');
    expect(texts(out)).toContain(asked!.prompt.split('\n')[0]);
  });

  it('"I want to set a goal to save £500 so I can go to Italy" knows what it is for', async () => {
    const { say, state } = await setup({ persona: 'jay', settled: true });
    const out = await say('I want to set a goal to save £500 so I can go to Italy');
    expect(texts(out)).not.toContain("What's it for?");
    expect(state.flow).toMatchObject({ type: 'goal', draft: { name: 'Italy', target: 50000 } });
  });

  it('a plain yes still just answers, and "yes thanks" is not split', async () => {
    const { say } = await setup({ persona: 'jay' });
    expect(kinds(await say('yes thank you so much'))).toEqual(['answer_ack', 'question']);
  });
});

describe('more natural goal phrasings (9 Nov)', () => {
  const goalDraft = async (text: string) => {
    const { say, state } = await setup({ settled: true });
    const out = await say(text);
    return { out, flow: state.flow, state };
  };

  it.each([
    ['I need £200 for my mums birthday', { name: 'Mums birthday', target: 20000 }],
    ['help me save up £1000 for a new laptop by march', { name: 'New laptop', target: 100000, targetDate: '2027-03-01' }],
    ['can you help me save for a car', { name: 'Car' }],
    ['goal: £800 holiday', { name: 'Holiday', target: 80000 }],
    ['start a pot for a holiday', { name: 'Holiday' }],
    ['I want to go to Italy next summer, need about £500', { name: 'Italy', target: 50000, targetDate: '2027-06-01' }],
  ] as const)('"%s" starts a goal, never logs a spend', async (text, draft) => {
    const { out, flow, state } = await goalDraft(text);
    expect(flow).toMatchObject({ type: 'goal', draft });
    expect(state.txns.some((t) => t.type === 'cash_manual')).toBe(false);
    expect(texts(out)).not.toContain('Did you mean');
  });

  // (Terra round 5, F3: this pinned the old behaviour, a pace alone asked "How much do you want to save?" and "make it 30 a week" then
  // dropped the goal. A pace is enough: it runs 3 months (said so), and the pace is never taken as the target.)
  it('"£50 a week for a wedding" is a pace, not the target: it runs 3 months, said so', async () => {
    const { out, flow } = await goalDraft('id like to put away £50 a week for a wedding');
    expect(flow).toMatchObject({ type: 'goal', awaiting: 'confirm', draft: { name: 'Wedding', target: 65000, pace: { each: 5000, unit: 'week', defaulted: true } } });
    expect(out[0].text).toMatch(/^Wedding: £650 by .* is \*£50 a week\*\./);
    expect(out[0].text).toContain("I've set it for 3 months at £50 a week.");
  });

  it('a follow-up question says back what it already understood', async () => {
    const { out } = await goalDraft('I need £200 for my mums birthday');
    expect(out[0].text).toBe('£200 for Mums birthday, got it. By when? Reply with a month, like "March", or SKIP.');
  });

  it('a new goal request replaces a half-finished one instead of becoming its name (9 Nov iMessage)', async () => {
    const { say, state } = await setup();
    await say('1');
    await say('1');
    const ask = await say('I want to save £500 so I can go to Italy');
    expect(ask[0].text).toContain('£500 for Italy');
    state.flow = { type: 'goal', awaiting: 'name', draft: { target: 50000 } };
    await say('Hey stash ?');
    const out = await say('Can you make me a goal for £1500 Abu Dhabi');
    expect(state.flow).toMatchObject({ type: 'goal', awaiting: 'date', draft: { name: 'Abu Dhabi', target: 150000 } });
    expect(out[0].text).toBe('£1,500 for Abu Dhabi, got it. By when? Reply with a month, like "March", or SKIP.');
  });

  it('a sentence answering "What\'s it for?" gives a short name, never a cut-off sentence', async () => {
    const { say, state } = await setup();
    await say('1');
    await say('1');
    await say('I want to save up');
    await say('its for a trip to see my family in Pakistan next year');
    const name = (state.flow as { draft: { name?: string } }).draft.name ?? '';
    expect(name.length).toBeLessThanOrEqual(30);
    expect(name).not.toMatch(/\d/);
    expect(name.endsWith(' ')).toBe(false);
  });

  it('"lol ok" is an acknowledgement, not a "Did you mean"', async () => {
    const { out } = await goalDraft('lol ok');
    expect(texts(out)).not.toContain('Did you mean');
  });

  it('a spend is still a spend', async () => {
    const { say, state } = await setup({ settled: true });
    await say('spent 12 on lunch');
    await say('just paid £8.50 for a cab');
    expect(state.txns.filter((t) => t.type === 'cash_manual')).toHaveLength(2);
    expect(state.flow).toBeUndefined();
  });

  it('"yes, and…" to a question that is not yes/no does not answer it with "yes"', async () => {
    const { say, state } = await setup({ persona: 'sam' });
    const asked = state.questions.find((q) => q.status === 'asked')!;
    const out = await say('Yeah that works I want set a goal for £500 next summary to go Italy');
    expect(texts(out)).not.toContain("I'll ask that another way");
    expect(state.questions.find((q) => q.id === asked.id)?.status).toBe('asked');
    expect(state.flow).toMatchObject({ type: 'goal', draft: { name: 'Italy', target: 50000 } });
  });
});

describe('smalltalk that is not a hello (live test 15 Nov: "lol" got "Hi Sam, text help")', () => {
  const smalltalk: IntentResult = { intent: { type: 'smalltalk' }, confidence: 0.9, source: 'llm' };
  const withOpenChat = async <T>(fn: () => Promise<T>): Promise<T> => {
    const before = process.env.OPEN_CHAT_ENABLED;
    process.env.OPEN_CHAT_ENABLED = '1';
    try { return await fn(); } finally { if (before === undefined) delete process.env.OPEN_CHAT_ENABLED; else process.env.OPEN_CHAT_ENABLED = before; }
  };

  // 3 Dec 2026: a bare laugh is answered by code (a smile back): on WhatsApp, where Stash cannot react, the model answered "lol" with a
  // list of what Stash does. A laugh with words after it is still the model's.
  it('open chat on: "haha that\'s mad" gets the model\'s answer, not the greeting; a bare "lol" gets a smile by code', async () => {
    await withOpenChat(async () => {
      const llm = new FakeLlm({ classify: smalltalk, reply: 'Haha, glad something made you smile.' });
      const { say } = await setup({ llm, settled: true });
      const out = await say("haha that's mad");
      expect(texts(out)).not.toMatch(/^Hi /);
      expect(llm.replyCalls.length).toBeGreaterThan(0);
      const calls = llm.replyCalls.length;
      expect(texts(await say('lol'))).toBe('😄');
      expect(llm.replyCalls).toHaveLength(calls);
    });
  });

  it('open chat on: "hi" still gets the plain greeting, with no model reply', async () => {
    await withOpenChat(async () => {
      const llm = new FakeLlm({ classify: smalltalk, reply: 'should not be used' });
      const { say } = await setup({ llm, settled: true });
      expect(texts(await say('hi'))).toMatch(/^Hi Sam/);
      expect(llm.replyCalls).toHaveLength(0);
    });
  });

  it('open chat on but no model answer: "haha that\'s mad" falls back to the greeting', async () => {
    await withOpenChat(async () => {
      const { say } = await setup({ llm: new FakeLlm({ classify: smalltalk, reply: null }), settled: true });
      expect(texts(await say("haha that's mad"))).toMatch(/^Hi Sam/);
    });
  });
});

describe('open chat never answers split talk (live iMessage test 15 Nov)', () => {
  const unknown: IntentResult = { intent: { type: 'unknown' }, confidence: 0.3, source: 'llm' };
  const withOpenChat = async <T>(fn: () => Promise<T>): Promise<T> => {
    const before = { open: process.env.OPEN_CHAT_ENABLED, split: process.env.SPLIT_ENABLED };
    process.env.OPEN_CHAT_ENABLED = '1';
    process.env.SPLIT_ENABLED = '1';
    try { return await fn(); } finally {
      if (before.open === undefined) delete process.env.OPEN_CHAT_ENABLED; else process.env.OPEN_CHAT_ENABLED = before.open;
      if (before.split === undefined) delete process.env.SPLIT_ENABLED; else process.env.SPLIT_ENABLED = before.split;
    }
  };

  it('"split shift" and "can we split it?" never get a model reply claiming a split', async () => {
    await withOpenChat(async () => {
      for (const t of ['split shift', 'can we split it differently?', 'how do halves work?']) {
        const llm = new FakeLlm({ classify: unknown, reply: 'Sure, split it as £12 each with Sam.' });
        const { say } = await setup({ llm, settled: true });
        expect(texts(await say(t)), t).not.toMatch(/Sure, split it/);
      }
    });
  });

  it('"Can we go halves on £24 for pizza with Sam?" is a real split read-back', async () => {
    await withOpenChat(async () => {
      const llm = new FakeLlm({ classify: unknown, reply: 'Sure, split it as £12 each with Sam.' });
      const { say } = await setup({ llm, settled: true });
      expect(texts(await say('Can we go halves on £24 for pizza with Sam?'))).toMatch(/Split £24 for the pizza: £12 each for you and Sam\. Shall I save it\?/);
      expect(llm.replyCalls).toHaveLength(0);
    });
  });
});

