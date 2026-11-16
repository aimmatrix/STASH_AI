// Task 6.3: a shorter first chat, and the WhatsApp template decision for every kind of message.
//
//   - At most TWO messages from Stash in a row before the person can reply, on both sign-up paths (the demo bank and linking a real
//     bank in the chat), and every message at most two short sentences with one question.
//   - The two "your pay changes a lot" questions (Deliveroo and Uber) are ONE question. Nothing is dropped: "yes" settles both,
//     "no, one by one" asks about each, and no figure is guessed for a payer.
//   - A name is written the way the person typed it, except that an all-lower-case name gets its capitals (copy/format.ts displayName).
//   - Every OutboundKind in src/types.ts has a row in docs/whatsapp-templates.md.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import * as format from '../src/copy/format';
import * as copy from '../src/copy/messages';
import * as lc from '../src/copy/linking';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { refresh } from '../src/brain/context';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { analyse } from '../src/engine/analyse';
import { applyAnswer } from '../src/engine/answers';
import { PERSONAS } from '../src/fixtures/personas';
import type { Deps, OutboundMessage } from '../src/types';

const START = '2026-11-09T09:00:00Z'; // Monday
const PHONE = '+447700900123';

function setup() {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  return { store, clock, deps };
}

const say = (deps: Deps, userId: string, text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });

/**
 * THE MEASURE. A message's "short sentences" are counted on its prose only. A line is NOT counted when it is
 *   - a link,
 *   - a list item (a bullet, or a numbered option like "1 Yes"), or
 *   - a label: a line ending in a colon, which only introduces what follows (a link, a list, the question).
 * Every other line is split into sentences at . ! ? followed by a space or the end ("£10.99" and "ASOS.COM" do not split).
 * Nothing is exempt: the welcome is two sentences too (task 6.3 rework).
 */
function sentences(text: string): number {
  let n = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || /^https?:\/\/\S+$/.test(line) || /^(?:[•]|\d+\s)/.test(line) || line.endsWith(':')) continue;
    n += line.split(/(?<=[.!?])\s+/).filter((s) => /\p{L}|\p{N}/u.test(s)).length;
  }
  return n;
}

interface Turn { label: string; sent: OutboundMessage[] }

/** The demo-bank path: sign-up (welcome + first question), then "1" until nothing is asked. */
async function demoBankTurns(personaId: string, name = 'Sam') {
  const { store, deps } = setup();
  const { userId } = await onboardUser(deps, { name, phone: PHONE, personaId, consent: true });
  const turns: Turn[] = [{ label: 'sign-up', sent: [...store.require(userId).outbox] }];
  for (let k = 0; k < 6 && store.require(userId).questions.some((q) => q.status === 'asked'); k++) {
    turns.push({ label: `you: 1 (${k + 1})`, sent: await say(deps, userId, '1') });
  }
  return { store, deps, userId, turns };
}

/** The bank-in-chat path with a demo bank behind it: sign-up, the bank returns, the goal step, reminders, then the questions. */
async function bankTurns(personaId: string, o: { goal?: boolean; reminders?: string; name?: string } = {}) {
  const { store, deps } = setup();
  const { userId } = await onboardUser(deps, { name: o.name ?? 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const turns: Turn[] = [{ label: 'sign-up', sent: [...store.require(userId).outbox] }];
  const before = store.require(userId).outbox.length;
  const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: personaId } });
  await completeLink(deps, store.require(userId), linked, { personaId });
  turns.push({ label: 'the bank returns', sent: store.require(userId).outbox.slice(before) });
  const reply = async (text: string) => { turns.push({ label: `you: ${text}`, sent: await say(deps, userId, text) }); };
  if (o.goal) { await reply('£400 for a holiday by March'); await reply('1'); } else await reply('skip');
  if (store.require(userId).onboarding?.step === 'reminders') await reply(o.reminders ?? 'yes');
  for (let k = 0; k < 6 && store.require(userId).questions.some((q) => q.status === 'asked'); k++) await reply('1');
  return { store, deps, userId, turns };
}

function expectShort(path: string, turns: Turn[]) {
  for (const t of turns) {
    expect(t.sent.length, `${path} / ${t.label}: ${t.sent.length} messages in a row`).toBeLessThanOrEqual(2);
    for (const m of t.sent) {
      expect(checkMessage(m.text, m.kind), `${path} / ${t.label} / ${m.kind}`).toEqual([]);
      expect(sentences(m.text), `${path} / ${t.label} / ${m.kind}: ${m.text}`).toBeLessThanOrEqual(2);
    }
  }
}

// ---------------------------------------------------------------------------

describe('the measure itself', () => {
  it('counts prose sentences, not links, list items, numbers like £10.99, or labels', () => {
    expect(sentences('Hey Sam 👋 I\'m Stash: I\'ll tell you what you can spend.\nYou get 7 days free, no card needed.')).toBe(2);
    expect(sentences("Here's your last month:\n• £1,200 went out\n• £1,500 came in\n\nSaving for something? Reply skip.")).toBe(2);
    expect(sentences('Netflix went from £10.99 to £12.99. Has the price gone up?\n1 Yes\n2 No')).toBe(2);
    expect(sentences("Let's link your bank (read-only):\nhttps://stash.test/link/abc\n\nI'll use UK banks, or reply 2.")).toBe(1);
    expect(sentences('One. Two. Three.')).toBe(3);
  });
});

describe('the demo-bank path: two messages at most, two short sentences at most', () => {
  for (const id of ['sam', 'priya', 'jay', 'alex']) {
    it(`${id}: every turn is at most two messages, none longer than two sentences`, async () => {
      const { turns } = await demoBankTurns(id);
      expect(turns[0].sent.map((m) => m.kind)).toEqual(['welcome', 'question']);
      expectShort(`demo-bank ${id}`, turns);
    });
  }

  it('after the welcome, each answer is an acknowledgement plus the next question, then nothing more', async () => {
    const { turns } = await demoBankTurns('alex');
    expect(turns.map((t) => t.sent.map((m) => m.kind))).toEqual([
      ['welcome', 'question'], ['answer_ack', 'question'], ['answer_ack', 'question'], ['answer_ack'],
    ]);
  });
});

describe('the welcome is two sentences, and its figures are the engine\'s', () => {
  for (const id of ['sam', 'priya', 'jay', 'alex']) {
    it(`${id}: the welcome gives the week and the day from the plan, and what is not counted yet`, async () => {
      // Read straight after sign-up: an answer later moves the plan.
      const w = setup();
      const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: PHONE, personaId: id, consent: true });
      const state = w.store.require(userId);
      const welcome = state.outbox[0].text;
      const plan = state.plan!;
      expect(sentences(welcome)).toBeLessThanOrEqual(2);
      expect(welcome.split('\n')).toHaveLength(2);
      expect(welcome).toContain(`*${format.money(plan.budget)} to spend this week*`);
      expect(welcome).toContain(`about ${format.money(refresh(state, new Date(START)).day.allowanceToday)} a day`);
      for (const gone of ['Money in', 'taken care of', 'Where it usually goes']) expect(welcome).not.toContain(gone);
      if (plan.notCounted.length === 1) {
        expect(welcome).toContain(`I haven't counted the ${format.money(plan.notCounted[0].amount)} from `);
      }
    });
  }

  it('Sam and Jay still hear about the money that is not counted yet, and where the detail went', async () => {
    for (const id of ['sam', 'jay']) {
      const { turns } = await demoBankTurns(id);
      expect(turns[0].sent[0].text).toMatch(/I haven't counted the £\d+ from .* yet, question below\./);
    }
    expect(copy.help()).toContain('how did you work that out');
    expect(copy.help()).toContain('every Sunday');
  });
});

describe('a goal named while linking, and then the budget', () => {
  async function probe(...replies: string[]) {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
    const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
    await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
    let last: OutboundMessage[] = [];
    for (const r of replies) last = await say(deps, userId, r);
    return last;
  }

  it('a goal that takes the week to nothing is named in the budget, not left out', async () => {
    const out = await probe('£3000 for a car by December', '1');
    expect(out.map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    expect(out[0].text).toContain('Your bills and your car goal come to more than I can see coming in');
    expect(out[0].text).toContain('*£0*');
    expect(sentences(out[0].text)).toBeLessThanOrEqual(2);
  });

  it('a goal called off while linking gets one short acknowledgement in the budget', async () => {
    const out = await probe('£3000 for a car by December', '3');
    expect(out.map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    expect(out[0].text).toMatch(/^No goal for now, so you can spend about \*£\d+\* this week/);
    expect(sentences(out[0].text)).toBeLessThanOrEqual(2);
  });

  it('skipping the goal question gets no such line, and a goal that was set still reads as before', async () => {
    expect((await probe('skip'))[0].text).toMatch(/^You can spend about/);
    const set = await probe('£400 for a holiday by March', '1');
    expect(set[0].text).toContain('a week goes to your holiday goal');
    expect(set[0].text).not.toContain('No goal');
  });

  it('the budget copy, every shape, is two sentences at most', () => {
    const plan = (o: object) => ({ budget: 23000, available: 23000, obligationsWeekly: 23900, goalsWeekly: 2500, shortfall: false, ...o }) as never;
    const goal = [{ status: 'active', weeklyContribution: 2500, name: 'Car' }] as never;
    for (const goalDropped of [false, true]) {
      for (const p of [plan({}), plan({ shortfall: true, budget: 0, available: 0 }), plan({ obligationsWeekly: 0 })]) {
        for (const goals of [[], goal]) {
          const text = lc.budget({ plan: p, allowanceToday: 3200, goals, goalDropped });
          expect(sentences(text), text).toBeLessThanOrEqual(2);
          expect(checkMessage(text, 'budget'), text).toEqual([]);
        }
      }
    }
  });
});

describe('the short answers that follow the first questions', () => {
  it('"Got it," joins a note that starts with I, so the acknowledgement is two sentences', () => {
    expect(copy.answerAck({ before: 23000, after: 23000, note: "I'll count J SMITH as income." })).toBe("Got it, I'll count J SMITH as income. Your week stays *£230*.");
    expect(copy.answerAck({ before: 23000, after: 21400, note: "I've stopped setting money aside for Disney+." })).toBe("Got it, I've stopped setting money aside for Disney+. Your week is now *£214*, down £16.");
    expect(copy.answerAck({ before: 23000, after: 23000 })).toBe('Got it. Your week stays *£230*.');
  });

  it('every answer to every question the four demo people are asked reads as two sentences at most', () => {
    const ASOF = '2026-11-09';
    let checked = 0;
    for (const id of ['sam', 'priya', 'jay', 'alex'] as const) {
      const a = analyse({ txns: PERSONAS[id].history(ASOF), asOf: ASOF, mergeVariableIncome: true });
      for (const q of a.questions) {
        for (const o of q.options) {
          const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: o.key, freeText: q.kind === 'variable_income' ? '£100 a week' : undefined, at: '2026-11-09T09:00:00.000Z' });
          if (!r.ok) continue;
          const text = copy.answerAck({ before: 23000, after: 21400, note: r.note });
          expect(sentences(text), `${id} / ${q.kind} / option ${o.key}: ${text}`).toBeLessThanOrEqual(2);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(20);
  });

  it('the shortfall question and its two answers are two sentences at most', () => {
    for (const text of [copy.shortfallQuestion(), copy.shortfallYes(), copy.shortfallNo()]) expect(sentences(text), text).toBeLessThanOrEqual(2);
  });
});

describe('the bank-in-chat path: two messages at most, two short sentences at most', () => {
  for (const id of ['sam', 'priya', 'jay', 'alex']) {
    for (const path of [{ goal: false, label: 'goal skipped' }, { goal: true, label: 'a goal set' }, { goal: false, reminders: 'no', label: 'reminders refused' }]) {
      it(`${id}, ${path.label}`, async () => {
        const { turns } = await bankTurns(id, path);
        expectShort(`bank ${id} (${path.label})`, turns);
      });
    }
  }

  it('Sam, goal skipped: the exact run of messages, turn by turn', async () => {
    const { turns } = await bankTurns('sam');
    expect(turns.map((t) => [t.label, t.sent.map((m) => m.kind)])).toEqual([
      ['sign-up', ['intro', 'link']],
      ['the bank returns', ['bank_linked', 'digest']],
      ['you: skip', ['budget', 'subscriptions']],
      ['you: yes', ['reply', 'question']],
      ['you: 1', ['answer_ack', 'question']],
      ['you: 1', ['answer_ack']],
    ]);
  });

  it('Jay (no subscriptions to list): the budget and his first question, two messages, and the reminders step is skipped', async () => {
    const { turns, store, userId } = await bankTurns('jay');
    expect(turns[2].sent.map((m) => m.kind)).toEqual(['budget', 'question']);
    expect(store.require(userId).onboarding?.step).toBe('done');
  });

  it('a goal named while linking: the budget carries the goal, and the goal has no text of its own (so no third message)', async () => {
    const { turns } = await bankTurns('sam', { goal: true });
    const confirm = turns.find((t) => t.label === 'you: £400 for a holiday by March')!;
    expect(confirm.sent.map((m) => m.kind)).toEqual(['goal_confirm']);
    const started = turns.find((t) => t.label === 'you: 1')!;
    expect(started.sent.map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    expect(started.sent[0].text).toContain('a week goes to your holiday goal');
  });

  it('nothing the intro used to say is lost: Sunday recap, texting any time, the free week, no card', () => {
    const text = lc.intro('sam');
    expect(text).toContain('every Sunday');
    expect(text).toContain('when you text me');
    expect(text).toContain('7 days free');
    expect(text).toContain('no card needed');
  });

  it('the link text still says it is read-only and still offers the other country (one way out, not a question)', () => {
    const text = lc.linkAsk('GB', 'https://stash.test/link/abc', true);
    expect(text).toContain('read-only');
    expect(text).toContain("can't move money");
    expect(text).toContain('reply 2 if you bank in Nigeria');
    expect(text).not.toContain('?');
  });

  it('P3 (owner answer 192): the link line follows SEND_MONEY_ENABLED; unset it is word for word as before', () => {
    const url = 'https://stash.test/link/abc';
    const before = "Let's link your bank (read-only, so I can't move money):";
    expect(lc.linkAsk('GB', url, false, false).split('\n')[0]).toBe(before);
    expect(lc.linkAsk('GB', url, false)).toBe(lc.linkAsk('GB', url, false, false)); // the env read here has the switch unset
    const on = lc.linkAsk('GB', url, true, true);
    expect(on.split('\n')[0]).toBe("Let's link your bank (read-only, and I never move money without your approval):");
    expect(on).not.toContain("can't move money");
    expect(on).toContain('reply 2 if you bank in Nigeria');
    expect(on).not.toContain('?');
  });
});

// ---------------------------------------------------------------------------

describe('one question for all the pay that changes a lot', () => {
  const ASOF = '2026-11-09';
  const variableOf = (a: ReturnType<typeof analyse>) => a.questions.filter((q) => q.kind === 'variable_income');

  it('the engine, with the chat setting: Deliveroo and Uber are ONE question; without it, one each (as before)', () => {
    const txns = PERSONAS.jay.history(ASOF);
    expect(variableOf(analyse({ txns, asOf: ASOF }))).toHaveLength(2);
    const merged = variableOf(analyse({ txns, asOf: ASOF, mergeVariableIncome: true }));
    expect(merged).toHaveLength(1);
    expect(merged[0].subjectId).toBe('ROOFOODS LTD+UBER BV');
    expect(merged[0].prompt).toBe("Your pay from Deliveroo and Uber changes a lot, so I'll plan on £194 a week for Deliveroo and £107 for Uber (your quieter weeks). OK?");
    expect(merged[0].options.map((o) => o.label)).toEqual(['Yes, that works', 'No, ask me one by one']);
    const estimates = analyse({ txns, asOf: ASOF }).incomes.filter((s) => /ROOFOODS|UBER BV/.test(s.key)).map((s) => s.weeklyEstimate);
    expect(merged[0].impactWeekly).toBe(estimates[0] + estimates[1]);
  });

  it('one pay that changes a lot is asked on its own, as before (Priya)', () => {
    const a = analyse({ txns: PERSONAS.priya.history(ASOF), asOf: ASOF, mergeVariableIncome: true });
    expect(variableOf(a).map((q) => q.id)).toEqual(['q_variable_income_bean_there_cafe_ltd']);
  });

  it('a pay that already has an answer is not in the merged question (Jay, Deliveroo answered: Uber alone)', () => {
    const txns = PERSONAS.jay.history(ASOF);
    const rules = [{ key: 'ROOFOODS LTD', meaning: 'income' as const, direction: 'in' as const, weeklyEstimate: 19404 }];
    const a = analyse({ txns, asOf: ASOF, rules, mergeVariableIncome: true });
    expect(variableOf(a).map((q) => q.subjectId)).toEqual(['UBER BV']);
  });

  /** Jay has just signed up (the demo bank): the welcome and the first question have gone, nothing is answered yet. */
  async function jay() {
    const w = setup();
    const { userId } = await onboardUser(w.deps, { name: 'Jay', phone: PHONE, personaId: 'jay', consent: true });
    return { deps: w.deps, userId, state: () => w.store.require(userId), turns: [{ label: 'sign-up', sent: [...w.store.require(userId).outbox] }] };
  }

  it('Jay is asked once, in one message, with one question mark', async () => {
    const { state, turns } = await jay();
    const asked = state().questions.filter((q) => q.kind === 'variable_income' && q.status !== 'answered');
    expect(asked).toHaveLength(1);
    const first = turns[0].sent[1].text;
    expect(first).toContain('Deliveroo and Uber');
    expect((first.match(/\?/g) ?? []).length).toBe(1);
    // The old second question ("Your Uber pay...") is not asked as well.
    expect(state().outbox.filter((m) => m.kind === 'question' && m.text.includes('Your Uber pay'))).toHaveLength(0);
  });

  it('"yes" settles BOTH pays at the figures shown, each under its own key, and the week does not move', async () => {
    const { state, deps, userId } = await jay();
    const before = state().plan!.available;
    const [ack] = await say(deps, userId, '1');
    expect(ack.kind).toBe('answer_ack');
    expect(ack.text).toBe(`Got it, I'll plan on £194 a week from Deliveroo and £107 from Uber. Your week stays *£${before / 100}*.`);
    const incomes = state().analysis!.incomes;
    for (const key of ['ROOFOODS LTD', 'UBER BV']) {
      const stream = incomes.find((s) => s.key === key)!;
      expect(state().rules).toContainEqual(expect.objectContaining({ key, meaning: 'income', direction: 'in', weeklyEstimate: stream.weeklyEstimate }));
    }
    expect(state().rules.filter((r) => r.meaning === 'income')).toHaveLength(2);
    expect(state().plan!.available).toBe(before);
  });

  it('"no, one by one" changes nothing yet, and then each pay is asked about on its own: none is dropped', async () => {
    const { state, deps, userId } = await jay();
    const out = await say(deps, userId, '2');
    expect(out.map((m) => m.kind)).toEqual(['answer_ack', 'question']);
    expect(out[0].text).toMatch(/^Got it, I'll ask about them one by one\. Your week stays /);
    expect(state().rules.filter((r) => r.meaning === 'income')).toHaveLength(0);
    expect(out[1].text).toContain('Your Deliveroo pay changes a lot');
    const next = await say(deps, userId, '1');
    expect(next[1].text).toContain('Your Uber pay changes a lot');
    await say(deps, userId, '1');
    expect(state().rules.filter((r) => r.meaning === 'income').map((r) => r.key).sort()).toEqual(['ROOFOODS LTD', 'UBER BV']);
  });

  it('an amount typed to the merged question is NOT applied to either payer: it asks about them one by one', async () => {
    const { state, deps, userId } = await jay();
    const out = await say(deps, userId, '£250 a week');
    expect(out[0].text).toContain("I'll ask about them one by one");
    expect(state().rules.some((r) => r.weeklyEstimate === 25000)).toBe(false);
    expect(state().rules.filter((r) => r.meaning === 'income')).toHaveLength(0);
  });

  it('three questions in the first chat still stop at three, and a fourth waits to ride on a message', async () => {
    const w = setup();
    const { userId } = await onboardUser(w.deps, { name: 'Jay', phone: PHONE, personaId: 'jay', consent: true });
    // A big one-off the engine will ask about as well: now Jay has the merged pay question, K AHMED, the ASOS credit and this.
    const state = w.store.require(userId);
    state.txns.push({ id: 'x-currys', date: '2026-11-03', amount: -90_000, description: 'CURRYS ONLINE', type: 'card' });
    refresh(state, w.clock.now());
    w.store.put(state);
    expect(state.questions.filter((q) => q.status !== 'answered')).toHaveLength(4);
    await say(w.deps, userId, '1');
    await say(w.deps, userId, '1');
    const last = await say(w.deps, userId, '1');
    expect(last.map((m) => m.kind)).toEqual(['answer_ack']);
    expect(w.store.require(userId).flags.onboardingQuestionsAsked).toBe(3);
    expect(w.store.require(userId).questions.filter((q) => q.status === 'queued')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------

describe('the name is written the way it was typed (all-lower-case names get capitals)', () => {
  it('the rule', () => {
    const rule = format.displayName;
    expect(rule('sam')).toBe('Sam');
    expect(rule('Sam')).toBe('Sam');
    expect(rule('SAM')).toBe('SAM');
    expect(rule('sAm')).toBe('sAm');
    expect(rule('McDonald')).toBe('McDonald');
    expect(rule('DJ')).toBe('DJ');
    expect(rule('  mary-jane   smith ')).toBe('Mary-Jane Smith');
    expect(rule('émile')).toBe('Émile');
    expect(rule("o'brien")).toBe("O'brien");
    expect(rule('')).toBe('');
    expect(rule(rule('sam'))).toBe('Sam');
  });

  it('the demo-bank sign-up stores it that way and the welcome greets with it', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'sam', phone: PHONE, personaId: 'sam', consent: true });
    expect(store.require(userId).profile.name).toBe('Sam');
    expect(store.require(userId).outbox[0].text).toContain('Hey Sam 👋');
  });

  it('the bank-in-chat sign-up too, and its intro', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'mary-jane smith', phone: PHONE, personaId: 'bank', consent: true, email: 'a@example.com' });
    expect(store.require(userId).profile.name).toBe('Mary-Jane Smith');
    expect(store.require(userId).outbox[0].text).toContain('Hey Mary-Jane Smith 👋');
  });

  it('a name typed with its own capitals is left alone', async () => {
    for (const name of ['McDonald', 'DJ', 'Sam']) {
      const { store, deps } = setup();
      const { userId } = await onboardUser(deps, { name, phone: PHONE, personaId: 'sam', consent: true });
      expect(store.require(userId).profile.name).toBe(name);
      expect(store.require(userId).outbox[0].text).toContain(`Hey ${name} 👋`);
    }
  });

  it('every text that greets someone reads the same, even for a name stored in lower case before this rule', async () => {
    const { store, deps } = setup();
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true });
    const state = store.require(userId);
    state.profile.name = 'sam'; // a record saved before the rule
    const snap = refresh(state, deps.clock.now());
    const greetings = [
      copy.welcome({ name: state.profile.name, plan: snap.plan, allowanceToday: snap.day.allowanceToday, usualWeek: snap.usualWeek, questionCount: 1 }),
      lc.intro(state.profile.name),
      copy.dailyReminder({ name: state.profile.name, day: snap.day, billsSoon: [], today: snap.today }),
      copy.smalltalk({ name: state.profile.name }),
    ];
    for (const g of greetings) expect(g).toMatch(/\bSam\b/);
    for (const g of greetings) expect(g).not.toMatch(/\bsam\b/);
  });
});

// ---------------------------------------------------------------------------

describe('docs/whatsapp-templates.md decides every kind of message', () => {
  // Read inside each test, so a missing document fails the document's tests only.
  const readDoc = () => readFileSync(new URL('../docs/whatsapp-templates.md', import.meta.url), 'utf8');
  const declaredKinds = (): string[] => {
    const types = readFileSync(new URL('../src/types.ts', import.meta.url), 'utf8');
    const block = /export type OutboundKind =([\s\S]*?);/.exec(types)?.[1] ?? '';
    return [...block.replace(/\/\/.*$/gm, '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  };
  const tableRows = () => new Map([...readDoc().matchAll(/^\| `([a-z_]+)` \| (.*?) \| (.*?) \|$/gm)].map((m) => [m[1], { templates: m[2].trim(), outside: m[3].trim() }]));

  it('reads the kinds from the type', () => {
    const declared = declaredKinds();
    expect(declared.length).toBeGreaterThanOrEqual(24);
    expect(declared).toContain('weekly_review');
    expect(declared).toContain('optout');
  });

  it('every OutboundKind has a row, with a decision for outside the window', () => {
    const rows = tableRows();
    for (const kind of declaredKinds()) {
      expect(rows.has(kind), `docs/whatsapp-templates.md has no row for the kind "${kind}"`).toBe(true);
      expect(rows.get(kind)!.outside.length, `the row for "${kind}" says nothing about outside the window`).toBeGreaterThan(0);
    }
  });

  it('no row is for a kind that no longer exists', () => {
    const declared = declaredKinds();
    for (const kind of tableRows().keys()) expect(declared, `the table names "${kind}", which is not an OutboundKind`).toContain(kind);
    expect(tableRows().size).toBeGreaterThan(0);
  });

  it('every template a row names has its own section, and every section is named by a row', () => {
    const doc = readDoc();
    const named = new Set([...tableRows().values()].flatMap((r) => [...r.templates.matchAll(/`(stash_[a-z_]+)`/g)].map((m) => m[1])));
    const sections = new Set([...doc.matchAll(/^#### (stash_[a-z_]+)$/gm)].map((m) => m[1]));
    expect(named.size).toBeGreaterThan(0);
    for (const t of named) expect(sections.has(t), `no section for ${t}`).toBe(true);
    for (const t of sections) expect(named.has(t), `${t} is not in the table`).toBe(true);
  });

  it('every template section has a category, a body that does not start or end with a variable, and a variable example for each variable', () => {
    const parts = readDoc().split(/^#### /m).slice(1).filter((p) => p.startsWith('stash_'));
    expect(parts.length).toBeGreaterThanOrEqual(20);
    for (const part of parts) {
      const name = part.split('\n')[0];
      expect(part, `${name}: category`).toMatch(/\*\*Category:\*\* (?:UTILITY|MARKETING)/);
      const body = /\*\*Body:\*\* `([^`]+)`/.exec(part)?.[1];
      expect(body, `${name}: body`).toBeDefined();
      expect(body!, `${name}: starts with a variable`).not.toMatch(/^\{\{/);
      expect(body!, `${name}: ends with a variable`).not.toMatch(/\}\}$/);
      expect(body!.length, `${name}: body length`).toBeLessThanOrEqual(1024);
      const numbers = [...body!.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      expect(numbers, `${name}: variables run 1, 2, 3...`).toEqual(numbers.map((_, i) => i + 1));
      if (numbers.length > 0) {
        const vars = /\*\*Variables:\*\* (.*)/.exec(part)?.[1] ?? '';
        for (const n of numbers) expect(vars, `${name}: example for {{${n}}}`).toMatch(new RegExp(`(?:^|;\\s*)${n} [^;]*\`[^\`]+\``));
      }
    }
  });
});
