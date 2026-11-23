// Production readiness (23 Nov 2026): routing and understanding fixes from reviews 01 and 03, each through the real router.
//  R1-2  a bare set-up answer sent more than 30 minutes late is asked again, never lost ("timed out", then "Okay").
//  R1-3  an afford question with no "?" is never logged as a spend; real spends still log.
//  R1-4  everyday wording for a new bank link sends it while a bank needs linking again.
//  R1-8  the afford reply never names the question as the item.
//  R3-3  "forget" takes the note's words out of the thread a model reads too.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, refresh } from '../src/brain/context';
import { detectTopic } from '../src/brain/rules';
import { LATE_REASK, FORGOTTEN_PLACEHOLDER } from '../src/copy/replies';
import { signUp } from './support/signUp';
import type { Deps, UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const DEMO = ['SEND_MONEY_ENABLED', 'OPEN_CHAT_ENABLED', 'SEARCH_ENABLED', 'MEDIA_ENABLED', 'SPLIT_ENABLED', 'OWE_ENABLED', 'RUNWAY_ENABLED',
  'BASKETS_ENABLED', 'BALANCE_ENABLED', 'MULTI_BANK_ENABLED', 'HOME_COUNTRY_ENABLED', 'NORTH_AMERICA_BANKS_ENABLED'];

async function world(o: { keepQuestions?: boolean; edit?: (s: UserState) => void } = {}) {
  for (const f of DEMO) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  if (!o.keepQuestions) {
    for (const q of st.questions) q.status = 'answered';
    refresh(st, clock.now());
    clock.set(londonAt('2026-11-10', '12:00').toISOString());
  }
  o.edit?.(st);
  store.put(st);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { store, clock, userId, say, s: () => store.require(userId) };
}
const spends = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual').length;

describe('R1-2: a late bare set-up answer is asked again, never lost', () => {
  it('"1" two hours after "What is it? 1 Part of my income ..." shows the question again; the next "1" answers it', async () => {
    const w = await world({ keepQuestions: true });
    const q = w.s().questions.find((x) => x.status === 'asked')!;
    const week = w.s().plan!.budget;
    w.clock.advanceMinutes(120);
    const first = await w.say('1');
    expect(first).toHaveLength(1);
    expect(first[0].startsWith(`${LATE_REASK}\n\n`)).toBe(true);
    expect(first[0]).toContain('You get about £200 from J SMITH most months. What is it?');
    expect(w.s().questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(w.s().plan!.budget).toBe(week);
    const second = await w.say('1');
    expect(second[0]).toMatch(/^Got it, I'll count J SMITH as income\./);
    expect(w.s().questions.find((x) => x.id === q.id)?.status).toBe('answered');
    expect(second.join('\n')).not.toContain('Okay 👍');
  });

  it.each(['yes', '2', '5'])('"%s" the next morning shows the question again, and never says "Okay"', async (text) => {
    const w = await world({ keepQuestions: true });
    w.clock.advanceMinutes(16 * 60);
    const out = await w.say(text);
    expect(out[0].startsWith(LATE_REASK)).toBe(true);
    expect(w.s().questions.some((x) => x.status === 'answered')).toBe(false);
  });

  it('within 30 minutes a bare answer still answers at once', async () => {
    const w = await world({ keepQuestions: true });
    w.clock.advanceMinutes(20);
    expect((await w.say('1'))[0]).toMatch(/^Got it, I'll count J SMITH as income\./);
  });
});

describe('R1-3: an afford question with no "?" is never logged', () => {
  it.each([
    'dinner tonight is 40 quid can i afford it',
    'jacket is 60 quid can i afford it',
    'i have 50 quid for the weekend can i spend it',
    'i have 50 quid to spend this weekend',
    'got 20 quid to spend',
    'ok to spend 40 on dinner',
    'alright to spend 40 on dinner',
    'got 50 quid for the weekend, is that enough',
    'i got 50 quid for friday night',
  ])('"%s" logs nothing and says no "Got it"', async (text) => {
    const w = await world();
    const before = spends(w.s());
    const out = await w.say(text);
    expect(out.join('\n')).not.toMatch(/^Got it/);
    expect(spends(w.s())).toBe(before);
  });

  it('the afford ones are answered as afford questions', async () => {
    const w = await world();
    expect((await w.say('dinner tonight is 40 quid can i afford it'))[0]).toMatch(/^A £40 dinner is more than the £\d+ you've got left today/);
    expect((await w.say('ok to spend 40 on dinner'))[0]).toMatch(/^A £40 dinner /);
  });

  it.each(['spent 40 on dinner', 'dinner 40', 'got a 40 quid jacket', 'got a coat for 50 quid', 'coffee 3.50'])(
    'a real spend still logs: "%s"', async (text) => {
      const w = await world();
      const before = spends(w.s());
      expect((await w.say(text))[0]).toMatch(/^Got it, £/);
      expect(spends(w.s())).toBe(before + 1);
    });
});

describe('R1-8: the afford reply names the thing, never the question', () => {
  it.each([
    ['dinner tonight is 40 quid, can i afford it?', 'dinner'],
    ['jacket is 60 quid can i afford it', 'jacket'],
    ['i have £50 for the weekend, can i spend it?', 'weekend'],
    ['can i afford a £30 top', 'top'],
    ['is £12 ok for lunch?', 'lunch'],
  ])('"%s" -> %s', (text, label) => {
    const t = detectTopic(text);
    expect(t).toMatchObject({ kind: 'afford' });
    expect(t && t.kind === 'afford' ? t.label : undefined).toBe(label);
  });

  it('"tickets are 80 quid can i afford them" names no item rather than "can i afford them"', async () => {
    const w = await world();
    const out = (await w.say('tickets are 80 quid can i afford them')).join('\n');
    expect(out).not.toMatch(/can i afford/i);
  });
});

describe('R1-4: asking for the bank link again in everyday words', () => {
  const broken = (s: UserState) => {
    s.bank = { provider: 'truelayer', accounts: [], ownNames: [], status: 'needs_relink', relinkToken: 'tok123', relinkTokenAt: '2026-11-10T11:00:00.000Z', lastSyncDay: '2026-11-08', lastSyncAt: '2026-11-08T13:00:00.000Z' };
  };
  it.each(['send me a new link', 'can you send me the link again', 'resend the link', 'my bank isnt connecting', 'reconnect my bank', 'my bank link expired', 'send me a link', 'link'])(
    '"%s" sends the re-link link', async (text) => {
      const w = await world({ edit: broken });
      const out = await w.say(text);
      expect(out).toHaveLength(1);
      expect(out[0]).toContain('/link/tok123');
      expect(out[0]).not.toMatch(/only help with your money|not sure what you mean/);
    });

  it('a "don\'t" or a crisis text is never answered with the link', async () => {
    const w = await world({ edit: broken });
    expect((await w.say('dont send me a link')).join('\n')).not.toContain('/link/');
    expect((await w.say('my bank isnt connecting and i want to end it all')).join('\n')).toContain('Samaritans');
  });

  it('with no bank to link again, "send me a link" is no longer refused as off-topic', async () => {
    const w = await world();
    expect((await w.say('send me a link')).join('\n')).not.toContain('I only help with your money');
    expect((await w.say('give me a link to a recipe')).join('\n')).toContain('I only help with your money');
  });
});

describe('R3-3: "forget" takes the note out of the thread too', () => {
  it('the "remember that ..." message and its "Got it" line lose their words; other notes stay', async () => {
    const w = await world();
    await w.say("remember that my sister's wedding costs me £400 and I'm paying her back");
    await w.say('remember that i like pizza');
    const turns = w.s().inbox.length + w.s().outbox.length;
    expect((await w.say('forget the wedding'))[0]).toBe('Done, forgotten.');
    const s = w.s();
    const all = [...s.inbox, ...s.outbox].map((m) => m.text).join('\n');
    // (Only their "forget the wedding" itself still names it; the note's words are gone.)
    expect(all).not.toMatch(/sister|£400|paying her back/i);
    expect(s.inbox.filter((m) => /wedding/i.test(m.text)).map((m) => m.text)).toEqual(['forget the wedding']);
    expect(all).toContain(FORGOTTEN_PLACEHOLDER);
    expect(all).toContain('i like pizza');
    expect(s.inbox.length + s.outbox.length).toBe(turns + 2); // (placeholders keep the turn count)
    const recent = buildChatContext(s, refresh(s, w.clock.now())).recent.map((r) => r.text).join('\n');
    expect(recent).not.toMatch(/sister|£400|paying her back/i);
  });

  it('"forget that" (the latest note) blanks its quoted confirmation and a later list that named it', async () => {
    const w = await world();
    await w.say('remember that i get my bonus in march');
    await w.say('what do you remember');
    await w.say('forget that');
    const all = [...w.s().inbox, ...w.s().outbox].map((m) => m.text).join('\n');
    expect(all).not.toMatch(/bonus in march/i);
  });
});

describe('live test 23 Nov: "forget that" straight after a note forgets the note, even with a set-up question still open', () => {
  it('is never read as "skip" for the older question', async () => {
    const w = await world({ keepQuestions: true });
    const first = await w.say("remember that my sister's wedding costs me 400");
    expect(first[0]).toMatch(/^Got it, I'll remember/);
    const reply = await w.say('forget that');
    expect(reply[0]).toBe('Done, forgotten.');
    expect(reply.join('\n')).not.toMatch(/leave that out/);
    expect((await w.say('what do you remember')).join('\n')).not.toMatch(/wedding/i);
  });
  it('"forget that" with no note just saved keeps its old meaning', async () => {
    const w = await world({ keepQuestions: true });
    await w.say('what can i spend today');
    expect((await w.say('forget that')).join('\n')).not.toMatch(/Done, forgotten/);
  });
});

describe('R6-3: figures from a bank not read lately say so, once an hour', () => {
  const bank = (o: { status: 'ok' | 'needs_relink'; lastSyncAt: string }) => (s: UserState) => {
    s.bank = { provider: 'truelayer', accounts: [], ownNames: [], status: o.status, relinkToken: 'tok123', relinkTokenAt: '2026-11-10T11:00:00.000Z', lastSyncDay: o.lastSyncAt.slice(0, 10), lastSyncAt: o.lastSyncAt };
  };
  const RELINK_LINE = 'I haven\'t been able to read your bank since Sunday, so this may be out of date. Text "reconnect" to link it again.';

  it('a bank that needs linking again: the answer ends with the line and the next step; not again within the hour; again after it', async () => {
    const w = await world({ edit: bank({ status: 'needs_relink', lastSyncAt: '2026-11-08T13:00:00.000Z' }) });
    const first = await w.say('what can i spend today');
    expect(first).toHaveLength(1);
    expect(first[0]).toMatch(/^\*£\d+ to spend today\.\*/);
    expect(first[0].endsWith(`\n${RELINK_LINE}`)).toBe(true);
    w.clock.advanceMinutes(20);
    expect((await w.say('how am i doing'))[0]).not.toContain('out of date');
    w.clock.advanceMinutes(45);
    expect((await w.say('how am i doing'))[0].endsWith(`\n${RELINK_LINE}`)).toBe(true);
  });

  it('a bank still linked but last read more than 36 hours ago: the line, with no relink step', async () => {
    const w = await world({ edit: bank({ status: 'ok', lastSyncAt: '2026-11-08T13:00:00.000Z' }) });
    const out = (await w.say('what can i spend today'))[0];
    expect(out.endsWith("\nI haven't been able to read your bank since Sunday, so this may be out of date.")).toBe(true);
  });

  it('a bank read this morning: no line; no bank at all: no line', async () => {
    const w = await world({ edit: bank({ status: 'ok', lastSyncAt: '2026-11-10T08:00:00.000Z' }) });
    expect((await w.say('what can i spend today'))[0]).not.toContain('out of date');
    const none = await world();
    expect((await none.say('what can i spend today'))[0]).not.toContain('out of date');
  });

  it('a logged spend carries no line (it gives no bank figure)', async () => {
    const w = await world({ edit: bank({ status: 'needs_relink', lastSyncAt: '2026-11-08T13:00:00.000Z' }) });
    expect((await w.say('spent 5 on coffee'))[0]).not.toContain('out of date');
  });
});

describe('R8-6: the advice refusal points non-UK people at a licensed adviser, not MoneyHelper', () => {
  const NON_UK = "I can't tell you which to pick or what to invest in, as that's regulated financial advice. A licensed adviser can help with that. I can show you where your money's going, though. Want to see this month?";
  it('copy: GB (and unknown) keep MoneyHelper; anyone else gets the neutral line', async () => {
    const { cantAdvise } = await import('../src/copy/replies');
    expect(cantAdvise()).toContain('MoneyHelper (moneyhelper.org.uk)');
    expect(cantAdvise('GB')).toContain('MoneyHelper (moneyhelper.org.uk)');
    for (const c of ['NG', 'US', 'CA']) expect(cantAdvise(c)).toBe(NON_UK);
  });
  it('through the router: someone living in Canada asking which fund to invest in', async () => {
    const w = await world({ edit: (s) => { s.profile.homeCountry = 'CA'; } });
    const out = (await w.say('which fund should i invest in')).join('\n');
    expect(out).toBe(NON_UK);
    const uk = await world();
    expect((await uk.say('which fund should i invest in')).join('\n')).toContain('MoneyHelper');
  });
});

describe('R1-6: a paused person is never left in silence, and can resume in their own words', () => {
  it.each(['turn it back on', 'unpause me', 'text me again', 'resume texts', 'resume the texts', 'come back', 'back on', 'start messaging me again', 'resume please'])(
    '"%s" resumes', async (text) => {
      const w = await world();
      await w.say('pause');
      await w.say('hello');
      const out = await w.say(text);
      expect(out.join('\n')).toContain('Welcome back');
      expect(w.s().profile.paused).toBe(false);
    });

  it('every other message while paused gets the one line, and nothing else', async () => {
    const w = await world();
    await w.say('pause');
    for (const text of ['hello?', 'hello?', 'what can i spend today', 'spent 5 on coffee']) {
      expect(await w.say(text), text).toEqual(["I'm paused. Text RESUME to start again."]);
    }
    expect(w.s().profile.paused).toBe(true);
  });

  it('"turn off" style words and questions are not a resume', async () => {
    const w = await world();
    await w.say('pause');
    for (const text of ['turn it off', 'dont start', 'when do you start']) {
      expect(await w.say(text), text).toEqual(["I'm paused. Text RESUME to start again."]);
    }
  });
});

describe('R1-9: a year as a goal date', () => {
  it.each([
    ['2030', '2030-12-31'], ['by 2027', '2027-12-31'], ['by the end of 2027', '2027-12-31'], ['this year', '2026-12-31'],
    ['a year from now', '2027-11-10'], ['2029 or 2030', '2030-12-31'], ['in 2027', '2027-12-31'], ['save 50k for a house by 2030', '2030-12-31'],
  ])('parseTargetDate("%s") is %s', async (text, day) => {
    const { parseTargetDate } = await import('../src/brain/rules');
    expect(parseTargetDate(text, '2026-11-10')).toBe(day);
  });
  it('a past year, or an amount that looks like a year, is no date', async () => {
    const { parseTargetDate } = await import('../src/brain/rules');
    expect(parseTargetDate('2025', '2026-11-10')).toBeUndefined();
    expect(parseTargetDate('save 2027 for a car', '2026-11-10')).toBeUndefined();
  });
  it.each(['2030', 'by the end of 2027', 'a year from now'])('"%s" at "By when?" gives the goal its read-back', async (text) => {
    const w = await world();
    await w.say('save 5000 for a house');
    const out = (await w.say(text))[0];
    expect(out).toMatch(/^House: £5,000 by \d{1,2} \w{3} 20\d\d is \*£\d+ a week\*/);
    expect(out).not.toMatch(/didn't catch a date/);
  });
});

describe('R1-11 / R3-6: refused model replies are capped and, on a live server, kept without their words', () => {
  const setupModel = async (reply: string, seed = 0) => {
    for (const f of DEMO) vi.stubEnv(f, '1');
    const { FakeLlm } = await import('../src/brain/llm');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: new FakeLlm({ reply }), send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    st.guardLog = Array.from({ length: seed }, (_, i) => ({ at: '2026-11-08T10:00:00.000Z', reply: '', reason: `old ${i}` }));
    store.put(st);
    return { say: (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' }), s: () => store.require(userId) };
  };
  const TWO_QUESTIONS = 'You have £230. Want to save some? Or spend it?';

  it('live (no SIMULATOR): the reason and time only, never the words', async () => {
    vi.stubEnv('SIMULATOR', '');
    const w = await setupModel(TWO_QUESTIONS);
    await w.say('is it normal to want a takeaway tonight?');
    const last = w.s().guardLog.at(-1)!;
    expect(last.reason).toContain("more than one '?'");
    expect(last.reply).toBe('');
  });

  it('at most 20 are kept, the newest', async () => {
    vi.stubEnv('SIMULATOR', '');
    const w = await setupModel(TWO_QUESTIONS, 25);
    await w.say('is it normal to want a takeaway tonight?');
    const log = w.s().guardLog;
    expect(log).toHaveLength(20);
    expect(log.at(-1)!.reason).toContain("more than one '?'");
    expect(log.filter((g) => g.reason.startsWith('old ')).map((g) => g.reason).at(-1)).toBe('old 24'); // (the oldest went first)
  });

  it('the simulator keeps the words, for the demo guard log', async () => {
    vi.stubEnv('SIMULATOR', '1');
    const w = await setupModel(TWO_QUESTIONS);
    await w.say('is it normal to want a takeaway tonight?');
    expect(w.s().guardLog.at(-1)?.reply).toContain('Want to save some?');
  });
});

describe('R3-13: the FCA line answers questions about Stash, not about other firms', () => {
  it.each(['are you fca regulated?', 'is stash regulated', 'is this app authorised by the fca', 'is it fca regulated?', 'fca regulated?', 'are you licensed'])(
    '"%s" gets the FCA line', async (text) => {
      const { trustAnswer } = await import('../src/brain/trustTurn');
      const { TRUST_FCA } = await import('../src/copy/trust');
      expect(trustAnswer(text)).toBe(TRUST_FCA);
    });
  it.each(['is klarna fca regulated', 'is this lender licensed', 'is monzo authorised by the fca', 'is clearpay regulated?'])(
    '"%s" is not answered with Stash\'s own line, and still gets a plain answer', async (text) => {
      const { trustAnswer } = await import('../src/brain/trustTurn');
      const { TRUST_FCA, TRUST_OTHER_FIRM, TRUST_OTHER_FIRM_UK } = await import('../src/copy/trust');
      expect(trustAnswer(text)).not.toBe(TRUST_FCA);
      expect([TRUST_OTHER_FIRM, TRUST_OTHER_FIRM_UK]).toContain(trustAnswer(text));
    });
  it('live test 23 Nov: a model reading "got 20 quid to spend" as a spend is not taken; a real spend still is', async () => {
    const { verifyLlm } = await import('../src/brain/router');
    const llm = (intent: object) => ({ intent, confidence: 0.8, source: 'llm' }) as never;
    expect(verifyLlm(llm({ type: 'log_spend', amount: 2000, label: 'spend' }), 'got 20 quid to spend', '2026-11-23')).toBeNull();
    expect(verifyLlm(llm({ type: 'log_spend', amount: 2000, label: 'lunch' }), 'spent 20 quid on lunch', '2026-11-23')).not.toBeNull();
  });
});

describe('R3-8: an open question while the AI service is paused gets a plain "trouble" line', () => {
  const setup = async () => {
    for (const f of DEMO) vi.stubEnv(f, '1');
    vi.stubEnv('LLM_PROVIDERS', 'gemini');
    vi.stubEnv('GEMINI_API_KEY', 'test-key-not-used');
    const { FakeLlm } = await import('../src/brain/llm');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: new FakeLlm({}), send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    store.put(st);
    const pause = () => store.setMeta({ model: { day: clock.now().toISOString().slice(0, 10), requests: 0, pausedUntilMs: { gemini: clock.now().getTime() + 60_000 } } as never });
    return { pause, say: async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text) };
  };
  const Q = 'can you explain how compound interest works?';

  it('paused: the trouble line, not "not sure what you mean"', async () => {
    const w = await setup();
    w.pause();
    const out = await w.say(Q);
    expect(out).toEqual(["I'm having trouble with that right now. Try again in a minute."]);
  });

  it('not paused (the model simply had no answer): as before', async () => {
    const w = await setup();
    const out = (await w.say(Q)).join('\n');
    expect(out).not.toContain('having trouble');
  });
});
