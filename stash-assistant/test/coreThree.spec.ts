// Owner decision, 23 Nov 2026: the assistant launches with THREE core features (CORE_THREE_ENABLED=1).
//
//   1. Send money by text ("send £20 to Jay"), with booked payments as part of it.
//   2. Get paid: a pay link or request, split a bill, the group link.
//   3. Know where you stand: "can I afford it?", balance, what you spent, the Sunday recap.
//
// With the switch on: the welcome lists at most those three (each only when this person can use it), sign-up sends ONE first look (the
// last month and the week together) after the bank is read and is then done (no goal question, no subscriptions list, the first
// clarifying question left queued for a later message; a short week asks "Is there money I'm missing?" inside that message), and HELP
// leads with the same three. Nothing is deleted: goals and the rest still work when asked for. With it off, everything is as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import * as copy from '../src/copy/messages';
import * as lc from '../src/copy/linking';
import { coreThreeOn, featureOn } from '../src/features';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink, isLinking } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createVault } from '../src/bank/vault';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { advanceTo } from '../src/scheduler/scheduler';
import { withCurrency } from '../src/money';
import type { LinkedBank } from '../src/bank/types';
import type { Deps, OutboundMessage } from '../src/types';

const START = '2026-11-09T09:00:00Z'; // Monday
const PHONE = '+447700900123';
const TEST_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
/** Every switch the launch has on for the three features (docs/hosting.md, "Launch with the three core features"). */
const LAUNCH_ON = ['SEND_MONEY_ENABLED', 'SEND_LATER_ENABLED', 'SPLIT_ENABLED', 'REQUESTS_ENABLED', 'GROUP_REQUEST_ENABLED', 'BALANCE_ENABLED'];

afterEach(() => vi.unstubAllEnvs());

function env(on: Record<string, boolean>): void {
  for (const [name, v] of Object.entries(on)) vi.stubEnv(name, v ? '1' : '');
}
const core = (v = true) => env({ CORE_THREE_ENABLED: v });
const launch = (v = true) => env(Object.fromEntries(LAUNCH_ON.map((f) => [f, v])));

/** The count test/onboardingTrim.spec.ts uses: prose sentences only (links, bullets, numbered options and labels are not counted). */
function sentences(text: string): number {
  let n = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || /^https?:\/\/\S+$/.test(line) || /^(?:[•]|\d+\s)/.test(line) || line.endsWith(':')) continue;
    n += line.split(/(?<=[.!?])\s+/).filter((s) => /\p{L}|\p{N}/u.test(s)).length;
  }
  return n;
}

/**
 * Every message in core mode: the house checker (one '?' at most, the length limit, no banned word) and no em or en dash. Sign-up
 * messages are also two sentences at most (test/onboardingTrim.spec.ts); `anyLength` is for HELP, whose closing line is kept word for
 * word from the menu it replaces (three short sentences, as today).
 */
function expectClean(label: string, m: { kind: OutboundMessage['kind']; text: string }, anyLength = false): void {
  expect(checkMessage(m.text, m.kind), `${label} / ${m.kind}: ${m.text}`).toEqual([]);
  if (!anyLength) expect(sentences(m.text), `${label} / ${m.kind}: ${m.text}`).toBeLessThanOrEqual(2);
  expect(m.text, `${label} / ${m.kind}`).not.toMatch(/[—–]/);
}

const bullets = (text: string) => text.split('\n').filter((l) => l.startsWith('• '));

// ---------------------------------------------------------------------------

describe('the switch', () => {
  it('is on only for exactly "1"', () => {
    expect(coreThreeOn({})).toBe(false);
    for (const v of ['0', 'true', '', ' 1', '1 ', 'yes', 'on', '01']) expect(coreThreeOn({ CORE_THREE_ENABLED: v }), JSON.stringify(v)).toBe(false);
    expect(coreThreeOn({ CORE_THREE_ENABLED: '1' })).toBe(true);
    expect(featureOn({ CORE_THREE_ENABLED: '1' }, 'CORE_THREE_ENABLED')).toBe(true);
  });

  it('turns no other feature on, and no other feature turns it on', () => {
    const all = Object.fromEntries(LAUNCH_ON.map((f) => [f, '1']));
    expect(coreThreeOn(all)).toBe(false);
    for (const f of LAUNCH_ON) expect(featureOn({ CORE_THREE_ENABLED: '1' }, f as never)).toBe(false);
  });
});

// ---------------------------------------------------------------------------

describe('the welcome in core mode', () => {
  const NO_WORDS = /goal|budget|insight/i;

  function check(text: string, label: string) {
    expect(bullets(text).length, label).toBeLessThanOrEqual(3);
    expect(text, label).not.toMatch(NO_WORDS);
    expectClean(label, { kind: 'intro', text });
    expect((text.match(/\?/g) ?? []).length, label).toBeLessThanOrEqual(1);
  }

  it('a UK person with everything on: exactly the three, word for word', () => {
    launch(); core();
    const text = lc.intro('sam', undefined, { country: 'GB' });
    expect(text).toBe([
      "Hey Sam 👋 Thank you for joining Stash, I'm so glad you're here.",
      "Here's what I can do when you text me:",
      '• Send money, now or on a day you pick: just text "send £20 to Jay"',
      '• Get paid: one link for a friend or a whole group, like "request £5 each for football"',
      '• Know where you stand: ask "can I afford it?" any time, with a recap every Sunday and a heads-up before each subscription',
      'You get 7 days free, no card needed, and you can text STOP any time to stop.',
    ].join('\n'));
    check(text, 'GB all on');
  });

  it('a UK person without booked payments: the plain send line', () => {
    launch(); core(); env({ SEND_LATER_ENABLED: false });
    const text = lc.intro('sam', undefined, { country: 'GB' });
    expect(bullets(text)[0]).toBe('• Send money: just text "send £20 to Jay"');
    check(text, 'GB no send later');
  });

  it('a UK person with send money off: get paid and know where you stand only', () => {
    launch(); core(); env({ SEND_MONEY_ENABLED: false });
    const text = lc.intro('sam', undefined, { country: 'GB' });
    expect(text).not.toMatch(/Send money|send £/);
    expect(bullets(text)).toEqual([
      '• Get paid: one link for a friend or a whole group, like "request £5 each for football"',
      '• Know where you stand: ask "can I afford it?" any time, with a recap every Sunday and a heads-up before each subscription',
    ]);
    check(text, 'GB send off');
  });

  it('a UK person with the group link off: the single request line', () => {
    launch(); core(); env({ GROUP_REQUEST_ENABLED: false });
    const text = lc.intro('sam', undefined, { country: 'GB' });
    expect(bullets(text)[1]).toBe('• Get paid: a payment link or a request for an amount, so people can pay you by transfer');
    expect(text).not.toContain('each for football');
    check(text, 'GB group off');
  });

  it('requests off: no get-paid line at all', () => {
    launch(); core(); env({ REQUESTS_ENABLED: false });
    const text = lc.intro('sam', undefined, { country: 'GB' });
    expect(text).not.toContain('Get paid');
    expect(bullets(text)).toHaveLength(2);
  });

  it('a Nigerian bank: no send money (UK only), naira in the example, never "£"', async () => {
    launch(); core();
    const text = await withCurrency('NGN', async () => lc.intro('ada', undefined, { country: 'NG' }));
    expect(text).not.toContain('£');
    expect(text).not.toContain('Send money');
    expect(bullets(text)).toEqual([
      '• Get paid: one link for a friend or a whole group, like "request ₦4,000 each for football"',
      '• Know where you stand: ask "can I afford it?" any time, with a recap every Sunday and a heads-up before each subscription',
    ]);
    check(text, 'NG');
  });

  it('a country not known yet: only knowing where you stand', () => {
    launch(); core();
    const text = lc.intro('sam', undefined, { country: null });
    expect(bullets(text)).toEqual(['• Know where you stand: ask "can I afford it?" any time, with a recap every Sunday and a heads-up before each subscription']);
    check(text, 'unknown country');
  });

  it('nothing the intro used to say is lost: Sunday recap, texting any time, the free week, no card (and a founder line keeps its own)', () => {
    launch(); core();
    const text = lc.intro('sam');
    for (const part of ['every Sunday', 'when you text me', '7 days free', 'no card needed', 'text STOP any time to stop']) expect(text).toContain(part);
    const founder = lc.intro('sam', { until: null }, { country: 'GB' });
    expect(founder).toContain('You have early access, so Stash is free until three months after launch, no card needed, and you can text STOP any time to stop.');
  });

  it('everything but the list is the same as with the switch off', () => {
    launch();
    const off = lc.intro('sam', undefined, { country: 'GB' }).split('\n');
    core();
    const on = lc.intro('sam', undefined, { country: 'GB' }).split('\n');
    expect(on.filter((l) => !l.startsWith('• '))).toEqual(off.filter((l) => !l.startsWith('• ')));
  });
});

// ---------------------------------------------------------------------------

interface Turn { label: string; sent: OutboundMessage[] }

function setup() {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  return { store, clock, deps };
}

/** A short week: the demo person's history with every payment in taken out, so the bills come to more than Stash can see. */
const noIncome = (l: LinkedBank) => { l.txns = l.txns.filter((t) => t.amount < 0); };

/** The bank-in-chat path with a demo bank behind it: sign-up, then the bank comes back. Further turns are the caller's. */
async function bankSignUp(personaId: string, o: { mod?: (l: LinkedBank) => void } = {}) {
  const { store, clock, deps } = setup();
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const turns: Turn[] = [{ label: 'sign-up', sent: [...store.require(userId).outbox] }];
  const before = store.require(userId).outbox.length;
  const linked = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: personaId } });
  o.mod?.(linked);
  await completeLink(deps, store.require(userId), linked, { personaId });
  turns.push({ label: 'the bank returns', sent: store.require(userId).outbox.slice(before) });
  const s = () => store.require(userId);
  const reply = async (text: string) => {
    const sent = await handleInbound(deps, { userId, text, channel: 'simulator' });
    turns.push({ label: `you: ${text}`, sent });
    return sent;
  };
  return { store, clock, deps, userId, s, turns, reply };
}

const runOf = (turns: Turn[]) => turns.map((t) => [t.label, t.sent.map((m) => m.kind)]);

function expectShortRun(path: string, turns: Turn[]) {
  for (const t of turns) {
    expect(t.sent.length, `${path} / ${t.label}: ${t.sent.length} messages in a row`).toBeLessThanOrEqual(2);
    for (const m of t.sent) expectClean(`${path} / ${t.label}`, m);
  }
}

const GOAL_ASK = /saving for|Still want to set a goal/;

describe('sign-up in core mode, turn by turn', () => {
  it('Sam: the bank comes back with one first look, and sign-up is done (today: a goal question, then three more turns)', async () => {
    launch(false); core();
    const w = await bankSignUp('sam');
    expect(runOf(w.turns)).toEqual([
      ['sign-up', ['intro', 'link']],
      ['the bank returns', ['bank_linked', 'digest']],
    ]);
    expect(w.turns[1].sent[1].text).toBe([
      "Here's your last 30 days:",
      '• £1,753 went out. Biggest: 🏠 Housing (£850), 🍔 Food (£291) and 🚆 Transport (£154)',
      '• £2,140 came in',
      '• 3 subscriptions, about £49 a month',
      '',
      'You can spend about *£230* this week, roughly *£32* a day, after £239 a week for rent, bills and subscriptions.',
      'Want a reminder the day before each subscription comes out, yes or no?',
    ].join('\n'));
    expect(w.s().onboarding!.step).toBe('done');
    expect(isLinking(w.s())).toBe(false);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().flags.subReminders).toBeUndefined(); // asked in that message, not answered yet
    // The first clarifying questions all wait in the queue; none was asked, none was dropped.
    expect(w.s().questions.filter((q) => q.status === 'asked')).toEqual([]);
    expect(w.s().questions.filter((q) => q.status === 'queued').length).toBeGreaterThan(0);
    for (const t of w.turns) for (const m of t.sent) expect(m.text).not.toMatch(GOAL_ASK);
    expectShortRun('core sam', w.turns);
  });

  it('Sam with the switch off: today\'s run, unchanged (the comparison)', async () => {
    launch(false);
    const w = await bankSignUp('sam');
    await w.reply('skip');
    await w.reply('yes');
    await w.reply('1');
    await w.reply('1');
    expect(runOf(w.turns)).toEqual([
      ['sign-up', ['intro', 'link']],
      ['the bank returns', ['bank_linked', 'digest']],
      ['you: skip', ['budget', 'subscriptions']],
      ['you: yes', ['reply', 'question']],
      ['you: 1', ['answer_ack', 'question']],
      ['you: 1', ['answer_ack']],
    ]);
    expect(w.turns[1].sent[1].text).toMatch(/Is there something you're saving for\?/);
  });

  it('Jay (no subscriptions): the same two messages, done, his merged pay question still queued', async () => {
    launch(false); core();
    const w = await bankSignUp('jay');
    expect(runOf(w.turns)).toEqual([
      ['sign-up', ['intro', 'link']],
      ['the bank returns', ['bank_linked', 'digest']],
    ]);
    expect(w.turns[1].sent[1].text).toContain('• No subscriptions that I can see');
    expect(w.turns[1].sent[1].text).not.toContain('?'); // nothing to remind about: no reminder question
    expect(w.turns[1].sent[1].text).not.toMatch(/reminder/i);
    expect(w.s().onboarding!.step).toBe('done');
    expect(w.s().questions.some((q) => q.kind === 'variable_income' && q.status === 'queued')).toBe(true);
    expectShortRun('core jay', w.turns);
  });

  it('a short week: the budget part explains it and asks "Is there money I\'m missing?" as the turn\'s one question', async () => {
    launch(false); core();
    const w = await bankSignUp('sam', { mod: noIncome });
    expect(runOf(w.turns)).toEqual([
      ['sign-up', ['intro', 'link']],
      ['the bank returns', ['bank_linked', 'digest']],
    ]);
    const look = w.turns[1].sent[1].text;
    // (New-user review, 3 Dec 2026: with no regular money in, that is the reason said, never "your bills come to more than I can see".)
    expect(look.endsWith("I can't see regular money coming in yet, so I've set your week at *£0* for now. Is there money I'm missing?\n1 Yes\n2 No, it's tight right now")).toBe(true);
    expect(look).not.toContain('You can spend about');
    expect(look).not.toContain(lc.REMINDER_ASK); // one question a message: the short week's own
    expect(w.s().onboarding!.step).toBe('done');
    expect(w.s().flow?.type).toBe('shortfall');
    expect(w.s().flags.onboardingQuestionsAsked).toBe(1);
    // Its answer, then the first clarifying question follows as before (two messages).
    const out = await w.reply('2');
    expect(out.map((m) => m.kind)).toEqual(['reply', 'question']);
    expect(out[0].text).toBe(copy.shortfallNo());
    expect(w.s().questions.filter((q) => q.status === 'asked')).toHaveLength(1);
    expectShortRun('core shortfall', w.turns);
  });

  // Owner, 24 Nov 2026: "can we still have the subscription reminder, under feature 3". The question is the first look's last line.
  describe('the subscription reminder question', () => {
    it('"yes": reminders on, one reply, sign-up still done and the clarifying questions still queued', async () => {
      launch(false); core();
      const w = await bankSignUp('sam');
      expect(w.turns[1].sent[1].text.endsWith(lc.REMINDER_ASK)).toBe(true);
      const out = await w.reply('yes');
      expect(out.map((m) => [m.kind, m.text])).toEqual([['reply', lc.remindersOn()]]);
      expect(w.s().flags.subReminders).toBe(true);
      expect(w.s().onboarding!.step).toBe('done');
      expect(w.s().questions.filter((q) => q.status === 'asked')).toEqual([]);
      expectShortRun('core reminder yes', w.turns);
    });

    it('with reminders on, the day-before text goes out', async () => {
      launch(false); core();
      const w = await bankSignUp('priya'); // a subscription inside her free week (test/dailycap.spec.ts: Wed 11 Nov)
      expect(w.turns[1].sent[1].text.endsWith(lc.REMINDER_ASK)).toBe(true);
      await w.reply('yes');
      const before = w.s().outbox.length;
      await advanceTo(w.deps, londonAt('2026-11-12', '21:00'), { everyday: false });
      expect(w.s().outbox.slice(before).some((m) => /comes out tomorrow|coming out tomorrow/.test(m.text))).toBe(true);
    });

    for (const word of ['no', 'not now', 'Nope']) {
      it(`"${word}": reminders off, one reply`, async () => {
        launch(false); core();
        const w = await bankSignUp('sam');
        const out = await w.reply(word);
        expect(out.map((m) => [m.kind, m.text])).toEqual([['reply', lc.remindersOff()]]);
        expect(w.s().flags.subReminders).toBe(false);
      });
    }

    it('never answered: no day-before text is sent, and the Sunday recap still goes', async () => {
      launch(false); core();
      const w = await bankSignUp('priya');
      const before = w.s().outbox.length;
      await advanceTo(w.deps, londonAt('2026-11-15', '21:00'), { everyday: false });
      const later = w.s().outbox.slice(before);
      expect(later.some((m) => /comes out tomorrow|coming out tomorrow/.test(m.text))).toBe(false);
      expect(later.some((m) => m.kind === 'weekly_review')).toBe(true);
      expect(w.s().flags.subReminders).toBeUndefined();
    });

    it('another text is answered as itself and the question is not asked again', async () => {
      launch(false); core();
      const w = await bankSignUp('sam');
      const out = await w.reply('can I afford a £20 jumper');
      expect(out.length).toBeGreaterThan(0);
      for (const m of out) expect(m.text).not.toMatch(/reminder/i);
      expect(w.s().flags.subReminders).toBeUndefined();
      // The question is no longer the last thing said: a later bare "yes" is not taken for it.
      await w.reply('yes');
      expect(w.s().flags.subReminders).toBeUndefined();
      // The word that works any time.
      const on = await w.reply('reminders on');
      expect(on.map((m) => m.text)).toEqual([lc.remindersOn()]);
      expect(w.s().flags.subReminders).toBe(true);
    });

    it('a "yes" to something Stash sent since (the Sunday recap\'s question) is not taken for the reminder', async () => {
      launch(false); core();
      const w = await bankSignUp('sam');
      await advanceTo(w.deps, londonAt('2026-11-15', '18:00'), { everyday: false });
      await w.reply('1');
      expect(w.s().flags.subReminders).toBeUndefined();
    });

    it('a doubtful yes ("yes?") is not a yes', async () => {
      launch(false); core();
      const w = await bankSignUp('sam');
      await w.reply('yes?');
      expect(w.s().flags.subReminders).toBeUndefined();
    });

    it('with the switch off the first look has no reminder line (the old run asks it at its own step)', async () => {
      launch(false);
      const w = await bankSignUp('sam');
      expect(w.turns[1].sent[1].text).not.toContain(lc.REMINDER_ASK);
    });
  });

  it('the first clarifying question is not lost: it rides a later message (here the Sunday recap), and its answer works as before', async () => {
    launch(false); core();
    const w = await bankSignUp('sam');
    const first = w.s().questions.find((q) => q.status === 'queued')!;
    await advanceTo(w.deps, londonAt('2026-11-15', '18:00'), { everyday: false });
    const carried = w.s().outbox.filter((m) => m.text.includes(`Quick one: ${first.prompt.split('?')[0]}`));
    expect(carried.length).toBe(1);
    expect(w.s().questions.find((q) => q.id === first.id)!.status).toBe('asked');
    const out = await w.reply('1');
    expect(out[0].kind).toBe('answer_ack');
    expect(out.length).toBeLessThanOrEqual(2);
    expect(w.s().questions.find((q) => q.id === first.id)!.status).toBe('answered');
  });

  for (const id of ['sam', 'priya', 'jay', 'alex']) {
    it(`${id}: every sign-up turn is two messages at most, each two sentences at most, with no goal question`, async () => {
      launch(false); core();
      const w = await bankSignUp(id);
      expect(w.s().onboarding!.step).toBe('done');
      for (const t of w.turns) for (const m of t.sent) expect(m.text).not.toMatch(GOAL_ASK);
      expectShortRun(`core ${id}`, w.turns);
    });
  }
});

// ---------------------------------------------------------------------------

/** The real-bank path with the payment profile (REQUESTS_ENABLED=1): a Plaid-like bank that gives the account's own number. */
async function signUpWithProfile(o: { own: boolean; mod?: (l: LinkedBank) => void }) {
  const store = createStore();
  const clock = createClock(START);
  const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test',
    bank: { providers: {} as never, vault },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam Rivers', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const turns: Turn[] = [{ label: 'sign-up', sent: [...store.require(userId).outbox] }];
  const demo = await createDemoBank(() => new Date(START)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
  const linked: LinkedBank = {
    ...demo, provider: 'plaid', institution: 'Monzo', credential: 'access-sandbox',
    accounts: [{ id: 'cur', name: 'Current', type: 'TRANSACTION', currency: 'GBP', balance: 0, used: true, ...(o.own ? { own: { sortCode: '401162', accountNumber: '87654321' } } : {}) }],
  };
  o.mod?.(linked);
  const before = store.require(userId).outbox.length;
  await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
  turns.push({ label: 'the bank returns', sent: store.require(userId).outbox.slice(before) });
  const s = () => store.require(userId);
  const reply = async (text: string) => {
    const sent = await handleInbound(deps, { userId, text, channel: 'simulator' });
    turns.push({ label: `you: ${text}`, sent });
    return sent;
  };
  return { s, turns, reply };
}

describe('sign-up in core mode with the payment profile first (REQUESTS_ENABLED=1)', () => {
  it('the profile question, then its answer and the first look: two messages, done', async () => {
    launch(); core();
    const w = await signUpWithProfile({ own: true });
    await w.reply('yes');
    expect(runOf(w.turns)).toEqual([
      ['sign-up', ['intro', 'link']],
      ['the bank returns', ['bank_linked', 'question']],
      ['you: yes', ['reply', 'digest']],
    ]);
    expect(w.s().payee).toMatchObject({ accountName: 'Sam Rivers', source: 'bank' });
    expect(w.s().onboarding!.step).toBe('done');
    expect(w.turns[2].sent[1].text).toContain('You can spend about *£230* this week');
    expectShortRun('core profile yes', w.turns);
  });

  it('"skip", and a text about something else, both move on to the first look in two messages at most', async () => {
    launch(); core();
    const a = await signUpWithProfile({ own: false });
    expect((await a.reply('skip')).map((m) => m.kind)).toEqual(['reply', 'digest']);
    expect(a.s().onboarding!.step).toBe('done');
    expectShortRun('core profile skip', a.turns);
    const b = await signUpWithProfile({ own: true });
    const out = await b.reply('spent £5 on coffee');
    expect(out.at(-1)!.kind).toBe('digest');
    expect(out.length).toBeLessThanOrEqual(2);
    expect(b.s().txns.some((t) => t.amount === -500 && t.type === 'cash_manual')).toBe(true);
    expect(b.s().onboarding!.step).toBe('done');
    expectShortRun('core profile other text', b.turns);
  });

  it('a short week: the profile answer, then the first look carrying the shortfall question (the flow is open on it)', async () => {
    launch(); core();
    const w = await signUpWithProfile({ own: true, mod: noIncome });
    const out = await w.reply('yes');
    expect(out.map((m) => m.kind)).toEqual(['reply', 'digest']);
    expect(out[1].text).toContain("Is there money I'm missing?");
    expect(w.s().flow?.type).toBe('shortfall');
    expect((await w.reply('1'))[0].text).toBe(copy.shortfallYes());
    expectShortRun('core profile shortfall', w.turns);
  });
});

// ---------------------------------------------------------------------------

describe('goals still work in core mode', () => {
  it('a goal typed after sign-up gets the ordinary goal flow', async () => {
    launch(); core();
    const w = await bankSignUp('sam');
    const ask = await w.reply('save £400 for a holiday by March');
    expect(ask.map((m) => m.kind)).toContain('goal_confirm');
    await w.reply('1');
    expect(w.s().goals.filter((g) => g.status === 'active').map((g) => g.name.toLowerCase())).toEqual(['holiday']);
    expect(w.s().onboarding!.step).toBe('done');
    expect(w.s().flow).toBeUndefined();
  });

  it('a goal typed at the payment-profile step: the goal question and the first look (two messages), then the goal is set and sign-up is done', async () => {
    launch(); core();
    const w = await signUpWithProfile({ own: true });
    const out = await w.reply('save £400 for a holiday by March');
    expect(out.length).toBeLessThanOrEqual(2);
    expect(out.map((m) => m.kind)).toEqual(['goal_confirm', 'digest']);
    expect(w.s().onboarding!.step).toBe('done');
    expect(w.s().flow?.type).toBe('goal');
    await w.reply('1');
    expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(1);
    expect(isLinking(w.s())).toBe(false);
    expect(w.s().flow).toBeUndefined();
    expectShortRun('core goal at profile step', w.turns);
  });
});

// ---------------------------------------------------------------------------

describe('someone mid sign-up when the switch goes on finishes normally', () => {
  async function atGoalStep() {
    launch(false);
    const w = await bankSignUp('sam');
    expect(w.s().onboarding!.step).toBe('goal');
    core();
    return w;
  }

  it('at the goal question: "skip" goes on exactly as today (budget, subscriptions, reminders), then done', async () => {
    const w = await atGoalStep();
    expect((await w.reply('skip')).map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    expect(w.s().onboarding!.step).toBe('reminders');
    expect((await w.reply('yes')).map((m) => m.kind)).toEqual(['reply', 'question']);
    expect(w.s().onboarding!.step).toBe('done');
    expectShortRun('flip at goal, skip', w.turns.slice(2));
  });

  it('at the goal question: a goal typed starts the goal flow as today and sign-up still ends', async () => {
    const w = await atGoalStep();
    await w.reply('£400 for a holiday by March');
    expect(w.s().onboarding!.step).toBe('goal_flow');
    expect((await w.reply('1')).map((m) => m.kind)).toEqual(['budget', 'subscriptions']);
    await w.reply('no');
    expect(w.s().onboarding!.step).toBe('done');
    expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(1);
  });

  it('at the goal question: any other text is answered, the goal question is NOT offered again, and sign-up ends with the budget', async () => {
    const w = await atGoalStep();
    const out = await w.reply('how am I doing');
    expect(out).toHaveLength(2);
    expect(out[1].kind).toBe('budget');
    expect(out[1].text).toMatch(/^You can spend about \*£\d+\* this week/);
    for (const m of out) expect(m.text).not.toMatch(GOAL_ASK);
    expect(w.s().onboarding!.step).toBe('done');
    expectShortRun('flip at goal, other text', w.turns.slice(2));
  });

  it('at the reminders question: answered as today, then the first question, done', async () => {
    launch(false);
    const w = await bankSignUp('sam');
    await w.reply('skip');
    expect(w.s().onboarding!.step).toBe('reminders');
    core();
    expect((await w.reply('no')).map((m) => m.kind)).toEqual(['reply', 'question']);
    expect(w.s().flags.subReminders).toBe(false);
    expect(w.s().onboarding!.step).toBe('done');
  });
});

// ---------------------------------------------------------------------------

describe('HELP in core mode', () => {
  const ask = async (o: { mod?: (l: LinkedBank) => void } = {}) => {
    const w = await bankSignUp('sam', o);
    return (await w.reply('what can you do'))[0];
  };

  it('a UK person with everything on: the three things, word for word, and the closing line unchanged', async () => {
    launch(); core();
    const m = await ask();
    expect(m.text).toBe([
      "Here's what I can do when you text me:",
      '',
      '• Send money, now or on a day you pick: "send £20 to Jay" or "send £20 to Jay tomorrow at 11am"',
      '• Get paid: "request £20 from Jay" or "split £60 dinner with Jay", or one link for a group: "request £5 each for football"',
      '• Know where you stand: "can I afford a £60 jacket", "what\'s my balance", "what did I spend this month", or "reminders on" for a heads-up before each subscription',
      '',
      'I send a recap every Sunday. Ask me anything about your money. Text STOP any time to stop.',
    ].join('\n'));
    expect(m.text).not.toMatch(/goal|budget|deals|find|receipt|basket|insight/i);
    expect(m.text).not.toContain('?');
    expectClean('help', m, true);
  });

  it('gated as the welcome is: send money off, the group off, balance off', async () => {
    launch(); core(); env({ SEND_MONEY_ENABLED: false, GROUP_REQUEST_ENABLED: false, BALANCE_ENABLED: false });
    const m = await ask();
    expect(m.text).not.toContain('Send money');
    expect(m.text).toContain('• Get paid: "request £20 from Jay" or "split £60 dinner with Jay"\n');
    expect(m.text).toContain('"how am I doing", "what did I spend this month", or "reminders on"');
    expect(m.text).not.toContain('each for football');
    expectClean('help gated', m, true);
  });

  it('the examples it gives are read as what they say', async () => {
    launch(); core();
    const w = await bankSignUp('sam');
    expect((await w.reply('can I afford a £60 jacket'))[0].text).toMatch(/^A £60 jacket (?:is|fits)/);
    expect((await w.reply('what did I spend this month'))[0].text).toMatch(/^\*£[\d,.]+ spent this month so far\.\*/);
    expect((await w.reply("what's my balance"))[0].text).not.toMatch(/not sure/i);
    // (The demo bank cannot pay, so it is the send step's own line: read as a send, never logged as a spend.)
    const spends = w.s().txns.length;
    expect((await w.reply('send £20 to Jay')).map((m) => m.text).join('\n')).toMatch(/Sending money|Jay/);
    expect(w.s().txns.length).toBe(spends);
  });

  it('with the switch off the help reply is exactly as before', async () => {
    launch();
    const m = await ask();
    expect(m.text).toBe(copy.help({ split: true, send: true, receipts: false, find: false }));
  });
});

// ---------------------------------------------------------------------------

describe('flag off and flag on, the same texts: they differ only in the documented places', () => {
  const TEXTS = ['how am I doing', 'spent £5 on coffee', "what's coming out", 'reminders on', 'save £400 for a holiday by March', '1', 'what can I spend today', 'help', 'request £20 from Jay', 'split £60 dinner with Jay'];

  /** A linked person past sign-up, the same in both worlds (the step set straight to done, as test/support/fakeBank.ts does). */
  async function settled(on: boolean) {
    vi.unstubAllEnvs();
    launch();
    const w = await bankSignUp('sam');
    w.s().onboarding!.step = 'done';
    for (const q of w.s().questions) q.status = 'answered';
    core(on);
    const out: string[][] = [];
    for (const t of TEXTS) out.push((await w.reply(t)).map((m) => `[${m.kind}] ${m.text}`));
    return out;
  }

  it('after sign-up only the help reply differs', async () => {
    const off = await settled(false);
    const on = await settled(true);
    const differ = TEXTS.filter((_, i) => JSON.stringify(off[i]) !== JSON.stringify(on[i]));
    expect(differ).toEqual(['help']);
  });

  it('the demo-bank sign-up (the simulator welcome) is the same either way', async () => {
    const run = async (on: boolean) => {
      vi.unstubAllEnvs(); launch(); core(on);
      const { store, deps } = setup();
      const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true });
      const sent = [...store.require(userId).outbox];
      for (const t of ['1', '1', '1']) sent.push(...await handleInbound(deps, { userId, text: t, channel: 'simulator' }));
      return sent.map((m) => `[${m.kind}] ${m.text}`);
    };
    expect(await run(true)).toEqual(await run(false));
  });

  it('the bank-in-chat sign-up differs only in the welcome list and the first look (and what follows from it)', async () => {
    const run = async (on: boolean) => {
      vi.unstubAllEnvs(); launch(false); core(on);
      return bankSignUp('sam');
    };
    const off = await run(false);
    const on = await run(true);
    const notList = (t: string) => t.split('\n').filter((l) => !l.startsWith('• '));
    expect(on.turns[0].sent[0].text).not.toBe(off.turns[0].sent[0].text); // the welcome's list…
    expect(notList(on.turns[0].sent[0].text)).toEqual(notList(off.turns[0].sent[0].text)); // …and only the list
    const noToken = (t: string) => t.replace(/\/link\/\S+/, '/link/<token>');
    expect(noToken(on.turns[0].sent[1].text)).toBe(noToken(off.turns[0].sent[1].text)); // the link
    expect(on.turns[1].sent[0].text).toBe(off.turns[1].sent[0].text); // bank_linked
    expect(on.turns[1].sent[1].text).not.toBe(off.turns[1].sent[1].text); // the first look
  });
});
